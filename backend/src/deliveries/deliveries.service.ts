import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

import { Payment } from '../payments/payment.entity';
import { PaymentMethod } from '../payments/payment-method.enum';
import { PaymentStatus } from '../payments/payment-status.enum';
import { Reservation } from '../reservations/reservation.entity';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { User } from '../users/user.entity';
import { DeliveryDto } from './delivery.dto';
import { DeliveryStatus } from './delivery-status.enum';
import { Delivery } from './delivery.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Optional } from '@nestjs/common';
import { RESERVATION_COMPLETED } from '../points/points-events';

@Injectable()
export class DeliveriesService {
  constructor(
    @InjectRepository(Delivery)
    private readonly deliveriesRepository: Repository<Delivery>,
    @InjectRepository(Payment)
    private readonly paymentsRepository: Repository<Payment>,
    private readonly dataSource: DataSource,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  // Livraisons à prendre : demandées, et le marchand a confirmé la réservation
  async findAvailable(): Promise<DeliveryDto[]> {
    const deliveries = await this.deliveriesRepository
      .createQueryBuilder('delivery')
      .innerJoinAndSelect('delivery.reservation', 'reservation')
      .innerJoinAndSelect('reservation.offer', 'offer')
      .innerJoinAndSelect('offer.shop', 'shop')
      .where('delivery.status = :status', {
        status: DeliveryStatus.REQUESTED,
      })
      .andWhere('reservation.status = :reservationStatus', {
        reservationStatus: ReservationStatus.CONFIRMED,
      })
      .orderBy('delivery.createdAt', 'ASC')
      .getMany();

    const payments = await this.latestPayments(
      deliveries.map((d) => d.reservation.id),
    );

    return deliveries.map((delivery) =>
      this.toDto(delivery, payments.get(delivery.reservation.id), false),
    );
  }

  // Livraisons prises par ce livreur (avec les coordonnées du client)
  async findMine(courier: User): Promise<DeliveryDto[]> {
    const deliveries = await this.deliveriesRepository
      .createQueryBuilder('delivery')
      .innerJoin('delivery.courier', 'courier')
      .innerJoinAndSelect('delivery.reservation', 'reservation')
      .innerJoinAndSelect('reservation.user', 'client')
      .innerJoinAndSelect('reservation.offer', 'offer')
      .innerJoinAndSelect('offer.shop', 'shop')
      .where('courier.id = :courierId', { courierId: courier.id })
      .orderBy('delivery.createdAt', 'DESC')
      .getMany();

    const payments = await this.latestPayments(
      deliveries.map((d) => d.reservation.id),
    );

    return deliveries.map((delivery) =>
      this.toDto(delivery, payments.get(delivery.reservation.id), true),
    );
  }

  // Prendre une livraison. Un seul livreur peut gagner : la condition est
  // dans l'UPDATE lui-même, donc la base tranche si deux livreurs cliquent
  // en même temps.
  async accept(id: string, courier: User): Promise<DeliveryDto> {
    const result = await this.deliveriesRepository
      .createQueryBuilder()
      .update(Delivery)
      .set({
        status: DeliveryStatus.ASSIGNED,
        courier: { id: courier.id },
      })
      .where('id = :id', { id })
      .andWhere('status = :requested', {
        requested: DeliveryStatus.REQUESTED,
      })
      .andWhere(
        'reservation_id IN (SELECT id FROM reservations WHERE status = :confirmed)',
        { confirmed: ReservationStatus.CONFIRMED },
      )
      .execute();

    if (!result.affected) {
                 const exists =
        (await this.deliveriesRepository.count({ where: { id } })) > 0;
      if (!exists) {
        throw new NotFoundException('Livraison introuvable');
      }
      throw new ConflictException(
        'Cette livraison a déjà été prise ou n’est plus disponible',
      );
    }

    return this.findOneForCourier(id);
  }

  // Le livreur a récupéré le panier chez le commerçant
  async pickup(id: string, courier: User): Promise<DeliveryDto> {
    const result = await this.deliveriesRepository
      .createQueryBuilder()
      .update(Delivery)
      .set({ status: DeliveryStatus.PICKED_UP, pickedUpAt: new Date() })
      .where('id = :id', { id })
      .andWhere('courier_id = :courierId', { courierId: courier.id })
      .andWhere('status = :assigned', { assigned: DeliveryStatus.ASSIGNED })
      .execute();

    if (!result.affected) {
      await this.explainFailure(
        id,
        courier,
        'Cette livraison ne peut pas être récupérée dans son état actuel',
      );
    }

    return this.findOneForCourier(id);
  }

  // Remise au client : livraison, réservation et paiement changent ensemble
  async deliver(id: string, courier: User): Promise<DeliveryDto> {
    const reservationId = await this.dataSource.transaction(async (manager) => {
      const deliveriesRepository = manager.getRepository(Delivery);
      const reservationsRepository = manager.getRepository(Reservation);
      const paymentsRepository = manager.getRepository(Payment);

      const found = await deliveriesRepository.findOne({
        where: { id },
        relations: { reservation: true, courier: true },
      });
      if (!found) {
        throw new NotFoundException('Livraison introuvable');
      }
      if (found.courier?.id !== courier.id) {
        throw new ForbiddenException(
          'Cette livraison ne vous est pas attribuée',
        );
      }

      // Même ordre de verrous que le reste du projet : réservation, puis livraison
      const reservation = await reservationsRepository.findOne({
        where: { id: found.reservation.id },
        lock: { mode: 'pessimistic_write' },
      });
      const delivery = await deliveriesRepository.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!reservation || !delivery) {
        throw new NotFoundException('Livraison introuvable');
      }

      if (delivery.status !== DeliveryStatus.PICKED_UP) {
        throw new ConflictException(
          'Le panier doit d’abord être récupéré chez le commerçant',
        );
      }
      if (reservation.status !== ReservationStatus.CONFIRMED) {
        throw new ConflictException('Cette réservation n’est plus valide');
      }

      delivery.status = DeliveryStatus.DELIVERED;
      delivery.deliveredAt = new Date();
      await deliveriesRepository.save(delivery);

      reservation.status = ReservationStatus.COMPLETED;
      await reservationsRepository.save(reservation);

      // Espèces : le livreur vient d'encaisser. (La carte sera traitée avec Konnect.)
      const payment = await paymentsRepository.findOne({
        where: {
          reservation: { id: reservation.id },
          status: PaymentStatus.PENDING,
        },
        order: { createdAt: 'DESC' },
      });
      if (payment && payment.method === PaymentMethod.CASH) {
        payment.status = PaymentStatus.PAID;
        payment.paidAt = new Date();
        await paymentsRepository.save(payment);
      }
      return reservation.id;
    });

    this.events?.emit(RESERVATION_COMPLETED, { reservationId });

    return this.findOneForCourier(id);
  }

  // Pourquoi une action a échoué : introuvable, pas la mienne, ou mauvais état
  private async explainFailure(
    id: string,
    courier: User,
    conflictMessage: string,
  ): Promise<never> {
    const delivery = await this.deliveriesRepository.findOne({
      where: { id },
      relations: { courier: true },
    });
    if (!delivery) {
      throw new NotFoundException('Livraison introuvable');
    }
    if (delivery.courier?.id !== courier.id) {
      throw new ForbiddenException(
        'Cette livraison ne vous est pas attribuée',
      );
    }
    throw new ConflictException(conflictMessage);
  }

  // Une livraison prise : elle montre les coordonnées du client
  private async findOneForCourier(id: string): Promise<DeliveryDto> {
    const delivery = await this.deliveriesRepository.findOne({
      where: { id },
      relations: { reservation: { user: true, offer: { shop: true } } },
    });
    if (!delivery) {
      throw new NotFoundException('Livraison introuvable');
    }

    const payments = await this.latestPayments([delivery.reservation.id]);
    return this.toDto(delivery, payments.get(delivery.reservation.id), true);
  }

  // Dernier paiement de chaque réservation (une réservation peut en avoir plusieurs)
  private async latestPayments(
    reservationIds: string[],
  ): Promise<Map<string, Payment>> {
    const latest = new Map<string, Payment>();
    if (reservationIds.length === 0) {
      return latest;
    }

    const payments = await this.paymentsRepository.find({
      where: { reservation: { id: In(reservationIds) } },
      relations: { reservation: true },
      order: { createdAt: 'DESC' },
    });

    for (const payment of payments) {
      if (!latest.has(payment.reservation.id)) {
        latest.set(payment.reservation.id, payment);
      }
    }
    return latest;
  }

  private toDto(
    delivery: Delivery,
    payment: Payment | undefined,
    includeClient: boolean,
  ): DeliveryDto {
    const reservation = delivery.reservation;
    const offer = reservation.offer;

    // Le livreur n'encaisse que les espèces pas encore payées
    const mustCollect =
      payment?.method === PaymentMethod.CASH &&
      payment.status === PaymentStatus.PENDING;

    return {
      id: delivery.id,
      status: delivery.status,
      deliveryAddress: delivery.deliveryAddress,
      deliveryFee: Number(delivery.deliveryFee),
      reservationId: reservation.id,
      quantity: reservation.quantity,
      offerTitle: offer.title,
      pickupStart: offer.pickupStart.toISOString(),
      pickupEnd: offer.pickupEnd.toISOString(),
      shopId: offer.shop.id,
      shopName: offer.shop.name,
      shopAddress: offer.shop.address,
      paymentMethod: payment?.method ?? null,
      amountToCollect: mustCollect ? Number(payment.amount) : null,
      clientName: includeClient ? reservation.user.fullName : null,
      clientPhone: includeClient ? reservation.user.phone : null,
      createdAt: delivery.createdAt.toISOString(),
      pickedUpAt: delivery.pickedUpAt?.toISOString() ?? null,
      deliveredAt: delivery.deliveredAt?.toISOString() ?? null,
    };
  }
}
