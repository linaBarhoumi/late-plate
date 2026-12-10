import {
  Injectable,
  HttpException,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  Optional,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import { Reservation } from './reservation.entity';
import { ReservationStatus } from './reservation-status.enum';

import { Offer } from '../offers/offer.entity';
import { OfferStatus } from '../offers/offer-status.enum';
import { resolveOfferAvailability } from '../offers/offer-availability';

import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';

import { CreateReservationDto } from './dto/create-reservation.dto';
import { UpdateReservationStatusDto } from './dto/update-reservation-status.dto';
import { Delivery } from '../deliveries/delivery.entity';
import { DeliveryStatus } from '../deliveries/delivery-status.enum';
import { Payment } from '../payments/payment.entity';
import { PaymentMethod } from '../payments/payment-method.enum';
import { PaymentStatus } from '../payments/payment-status.enum';
import { FulfillmentType } from './fulfillment-type.enum';
import { getDeliveryFee } from './delivery-fee';
import {
  assertCanCancelDelivery,
  cancelDeliveryAndPayment,
} from './reservation-cancellation';
import {
  PICKUP_CODE_LENGTH,
  generatePickupCode,
} from './pickup-code';
import { ValidatePickupQrCodeDto } from './dto/validate-pickup-qr-code.dto';
import * as QRCode from 'qrcode';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { RESERVATION_CANCELLED, RESERVATION_COMPLETED } from '../points/points-events';
import { LOYALTY_CONFIG } from '../impact/loyalty-impact.config';

type PaymentInfo = {
  method: PaymentMethod;
  status: PaymentStatus;
  amount: number;
  paidAt: Date | null;
};

type DeliveryInfo = {
  status: DeliveryStatus;
  address: string;
  fee: number;
};

type CheckoutDetails = {
  payment: PaymentInfo | null;
  delivery: DeliveryInfo | null;
};

export function buildPickupQrUrl(
  configuredUrl: string | undefined,
  token: string,
): string {
  if (!configuredUrl) {
    throw new InternalServerErrorException(
      'LATE_PLATE_WEB_URL must be configured to generate pickup QR codes',
    );
  }

  let appUrl: URL;
  try {
    appUrl = new URL(configuredUrl);
  } catch {
    throw new InternalServerErrorException(
      'LATE_PLATE_WEB_URL must be a valid absolute URL',
    );
  }
  if (appUrl.protocol !== 'http:' && appUrl.protocol !== 'https:') {
    throw new InternalServerErrorException(
      'LATE_PLATE_WEB_URL must use HTTP or HTTPS',
    );
  }
  if (appUrl.username || appUrl.password) {
    throw new InternalServerErrorException(
      'LATE_PLATE_WEB_URL must not contain credentials',
    );
  }

  appUrl.pathname = '/merchant/reservations';
  appUrl.search = '';
  appUrl.hash = token;
  return appUrl.toString();
}

@Injectable()
export class ReservationsService {
  private readonly logger = new Logger(ReservationsService.name);
  constructor(
    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,

    private readonly dataSource: DataSource,
    @Optional() private readonly events?: EventEmitter2,
    @Optional() private readonly config?: ConfigService,
  ) {}

  // 1. Créer une réservation
  async create(dto: CreateReservationDto, user: User) {
    if (user.role !== UserRole.CLIENT) {
      throw new ForbiddenException(
        'Seuls les clients peuvent créer une réservation',
      );
    }

    const fulfillmentType = dto.fulfillmentType ?? FulfillmentType.PICKUP;
    if (dto.paymentMethod && dto.paymentMethod !== PaymentMethod.CASH) {
      throw new BadRequestException('Le paiement par carte n’est pas disponible');
    }
    const paymentMethod = PaymentMethod.CASH;
    const isDelivery = fulfillmentType === FulfillmentType.DELIVERY;
    const deliveryAddress = dto.deliveryAddress?.trim();

    if (isDelivery && !deliveryAddress) {
      throw new BadRequestException(
        'Une adresse de livraison est obligatoire',
      );
    }

    const checkout = await this.dataSource.transaction(
      async (manager) => {
        const offersRepository = manager.getRepository(Offer);
        const reservationsRepository =
          manager.getRepository(Reservation);
        const deliveriesRepository = manager.getRepository(Delivery);
        const paymentsRepository = manager.getRepository(Payment);

        // Verrouiller l'offre pendant la réservation
        const offer = await offersRepository.findOne({
          where: { id: dto.offerId },
          lock: { mode: 'pessimistic_write' },
        });

                if (!offer) {
          throw new NotFoundException('Offre introuvable');
        }

        // Les offres d'un marchand suspendu ne sont plus réservables
        const ownerRows: { isActive: boolean }[] = await manager.query(
          `SELECT u.is_active AS "isActive"
           FROM offers o
           JOIN shops s ON s.id = o.shop_id
           JOIN users u ON u.id = s.owner_id
           WHERE o.id = $1`,
          [offer.id],
        );
        if (ownerRows[0]?.isActive === false) {
          throw new BadRequestException('Cette offre n’est plus disponible');
        }

        const availability = resolveOfferAvailability(offer);
        if (!availability.isAvailable) {
          if (availability.status === OfferStatus.EXPIRED) {
            throw new BadRequestException(
              'Cette offre a expiré',
            );
          }
          if (offer.quantityAvailable <= 0) {
            throw new BadRequestException(
              `Stock insuffisant. Quantité disponible : ${offer.quantityAvailable}`,
            );
          }
          throw new BadRequestException(
            'Cette offre n’est plus disponible',
          );
        }

        if (dto.quantity > offer.quantityAvailable) {
          throw new BadRequestException(
            `Stock insuffisant. Quantité disponible : ${offer.quantityAvailable}`,
          );
        }

        const unitPrice = Number(offer.discountedPrice);
        const totalPrice = unitPrice * dto.quantity;
        const deliveryFee = isDelivery ? getDeliveryFee() : 0;
        let loyaltyDiscountTnd = 0;
        let pointsToRedeem = 0;
        if (dto.redeemPoints) {
          await manager.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [user.id]);
          const [balanceRow] = await manager.query(
            'SELECT COALESCE(SUM(points), 0)::int AS balance FROM points_transactions WHERE user_id = $1',
            [user.id],
          );
          const balance = Math.max(0, Number(balanceRow?.balance ?? 0));
          const availableRedemptions = Math.floor(balance / LOYALTY_CONFIG.redemptionPoints);
          const basketRedemptions = Math.floor(totalPrice / LOYALTY_CONFIG.redemptionDiscountTnd);
          pointsToRedeem = Math.min(availableRedemptions, basketRedemptions) * LOYALTY_CONFIG.redemptionPoints;
          if (pointsToRedeem <= 0) {
            throw new BadRequestException(
              `Il faut au moins ${LOYALTY_CONFIG.redemptionPoints} points et un panier d'au moins ${LOYALTY_CONFIG.redemptionDiscountTnd} TND pour utiliser la récompense.`,
            );
          }
          loyaltyDiscountTnd = (pointsToRedeem / LOYALTY_CONFIG.redemptionPoints) * LOYALTY_CONFIG.redemptionDiscountTnd;
        }
        const amountToPay = Math.max(0, totalPrice + deliveryFee - loyaltyDiscountTnd);

        const reservation = reservationsRepository.create({
          user: { id: user.id },
          offer: { id: offer.id },
          quantity: dto.quantity,
          unitPrice: unitPrice.toFixed(3),
          totalPrice: totalPrice.toFixed(3),
          status: ReservationStatus.PENDING,
          fulfillmentType,
          pickupCode: isDelivery ? null : generatePickupCode(),
        });

        // Diminuer le stock
        offer.quantityAvailable -= dto.quantity;
        if (offer.quantityAvailable === 0) {
          offer.status = OfferStatus.SOLD_OUT;
        }

        await offersRepository.save(offer);

        const savedReservation =
          await reservationsRepository.save(reservation);

        if (pointsToRedeem > 0) {
          await manager.query(
            `INSERT INTO points_transactions (user_id, reservation_id, type, points, reason)
             VALUES ($1, $2, 'redeem', $3, 'redemption-500-points-for-2-tnd')`,
            [user.id, savedReservation.id, -pointsToRedeem],
          );
        }

        // Livraison demandée : une ligne en attente d'un livreur
        if (isDelivery) {
          await deliveriesRepository.save(
            deliveriesRepository.create({
              reservation: { id: savedReservation.id },
              deliveryAddress: deliveryAddress ?? '',
              deliveryFee: deliveryFee.toFixed(3),
              status: DeliveryStatus.REQUESTED,
            }),
          );
        }

        // Paiement en attente (carte : Konnect plus tard ; espèces : à la remise)
        await paymentsRepository.save(
          paymentsRepository.create({
            reservation: { id: savedReservation.id },
            method: paymentMethod,
            amount: amountToPay.toFixed(3),
            status: amountToPay === 0 ? PaymentStatus.PAID : PaymentStatus.PENDING,
            paidAt: amountToPay === 0 ? new Date() : null,
          }),
        );

        return {
          reservationId: savedReservation.id,
          deliveryFee,
          amountToPay: Number(amountToPay.toFixed(3)),
          loyaltyDiscountTnd,
        };
      },
    );

    // Relire après la fin de la transaction
    const reservation = await this.findOne(checkout.reservationId, user);

    return {
      ...reservation,
      paymentMethod,
      deliveryFee: checkout.deliveryFee,
      amountToPay: checkout.amountToPay,
      loyaltyDiscountTnd: checkout.loyaltyDiscountTnd,
    };
  }

  // 2. Consulter les réservations accessibles à l'utilisateur
  async findAll(user: User) {
    const query = this.reservationsRepository
      .createQueryBuilder('reservation')
      .leftJoinAndSelect('reservation.user', 'user')
      .leftJoinAndSelect('reservation.offer', 'offer')
      .leftJoinAndSelect('offer.shop', 'shop')
      .leftJoinAndSelect('shop.owner', 'owner');

    if (user.role === UserRole.CLIENT) {
      query.where('user.id = :userId', {
        userId: user.id,
      });
    } else if (user.role === UserRole.MERCHANT) {
      query.where('owner.id = :userId', {
        userId: user.id,
      });
    } else if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException(
        'Vous ne pouvez pas consulter les réservations',
      );
    }

    const reservations = await query
      .orderBy('reservation.createdAt', 'DESC')
      .getMany();

    const details = await this.loadCheckoutDetails(
      reservations.map((reservation) => reservation.id),
    );

    return reservations.map((reservation) =>
      this.toResponse(reservation, user, details.get(reservation.id)),
    );
  }

  // 3. Consulter une réservation précise
  async findOne(id: string, user: User) {
    const reservation = await this.reservationsRepository.findOne({
      where: { id },
      relations: {
        user: true,
        offer: {
          shop: {
            owner: true,
          },
        },
      },
    });

    if (!reservation) {
      throw new NotFoundException(
        'Réservation introuvable',
      );
    }

    this.checkAccess(reservation, user);

    const details = await this.loadCheckoutDetails([reservation.id]);

    return this.toResponse(reservation, user, details.get(reservation.id));
  }

  // 3 bis. Générer le QR pour le client propriétaire de la réservation.
  async getPickupQrCode(reservationId: string, user: User) {
    if (user.role !== UserRole.CLIENT) {
      throw new ForbiddenException('Seul le client peut consulter son QR code');
    }

    const reservation = await this.reservationsRepository.findOne({
      where: { id: reservationId },
      relations: { user: true },
    });
    if (!reservation) {
      throw new NotFoundException('Réservation introuvable');
    }
    if (reservation.user.id !== user.id) {
      throw new ForbiddenException('Cette réservation ne vous appartient pas');
    }
    if (reservation.fulfillmentType !== FulfillmentType.PICKUP) {
      throw new BadRequestException(
        'Aucun QR code de retrait pour une réservation en livraison',
      );
    }
    if (
      reservation.status !== ReservationStatus.CONFIRMED ||
      !reservation.pickupCode ||
      reservation.pickupCode.length !== PICKUP_CODE_LENGTH ||
      !/^[A-Za-z0-9_-]+$/.test(reservation.pickupCode)
    ) {
      throw new ConflictException('Le QR code de cette réservation n’est plus disponible');
    }

    const qrUrl = buildPickupQrUrl(
      this.config?.get<string>('LATE_PLATE_WEB_URL'),
      reservation.pickupCode,
    );
    return {
      reservationId: reservation.id,
      qrCodeDataUrl: await QRCode.toDataURL(qrUrl, {
        errorCorrectionLevel: 'M',
        type: 'image/png',
      }),
      format: 'image/png',
    };
  }

  // 3 ter. Valider un retrait de manière atomique à partir du jeton QR.
  async validatePickupQrCode(dto: ValidatePickupQrCodeDto, user: User) {
    let step = 'authorization';
    let reservationId = 'unknown';
    this.logger.log(`Pickup QR validation started; step=${step}`);
    try {
      if (user.role !== UserRole.MERCHANT) {
        throw new ForbiddenException('Seul le commerçant peut valider un retrait');
      }
      if (dto.qrToken.length !== PICKUP_CODE_LENGTH || !/^[A-Za-z0-9_-]+$/.test(dto.qrToken)) {
        throw new BadRequestException({ code: 'INVALID_QR', message: 'Jeton QR invalide' });
      }

      step = 'database_transaction';
      reservationId = await this.dataSource.transaction(async (manager) => {
        const repository = manager.getRepository(Reservation);
        step = 'find_reservation';
        const reservation = await repository.findOne({
          where: { pickupCode: dto.qrToken },
          lock: { mode: 'pessimistic_write' },
        });
        if (!reservation) {
          throw new NotFoundException({ code: 'PICKUP_NOT_FOUND', message: 'QR code introuvable pour cette boutique' });
        }

        step = 'check_shop_ownership';
        const withOwner = await repository.findOne({
          where: { id: reservation.id },
          relations: { user: true, offer: { shop: { owner: true } } },
        });
        if (!withOwner || withOwner.offer.shop.owner.id !== user.id) {
          // Keep the response identical for unknown tokens and another merchant's code.
          throw new NotFoundException({ code: 'PICKUP_NOT_FOUND', message: 'QR code introuvable pour cette boutique' });
        }
        if (withOwner.fulfillmentType !== FulfillmentType.PICKUP) {
          throw new BadRequestException({ code: 'INVALID_QR', message: 'Ce QR code ne correspond pas à un retrait' });
        }
        if (withOwner.status === ReservationStatus.COMPLETED) {
          throw new ConflictException({ code: 'QR_ALREADY_USED', message: 'Ce QR code a déjà été utilisé' });
        }
        if (withOwner.status === ReservationStatus.CANCELLED) {
          throw new ConflictException({ code: 'QR_EXPIRED', message: 'Cette réservation a été annulée et son QR code a expiré' });
        }
        if (withOwner.status !== ReservationStatus.CONFIRMED) {
          throw new ConflictException({ code: 'PICKUP_NOT_CONFIRMED', message: 'La réservation doit être confirmée avant le retrait' });
        }
        if (withOwner.offer.pickupEnd && new Date(withOwner.offer.pickupEnd) < new Date()) {
          throw new ConflictException({ code: 'QR_EXPIRED', message: 'Le créneau de retrait est terminé et le QR code a expiré' });
        }

        step = 'complete_reservation';
        reservation.status = ReservationStatus.COMPLETED;
        reservation.pickedUpAt = new Date();
        await repository.save(reservation);

        step = 'settle_cash_payment';
        await manager.createQueryBuilder()
          .update(Payment)
          .set({ status: PaymentStatus.PAID, paidAt: reservation.pickedUpAt })
          .where('reservation_id = :reservationId', { reservationId: reservation.id })
          .andWhere('method = :method', { method: PaymentMethod.CASH })
          .andWhere('status = :pending', { pending: PaymentStatus.PENDING })
          .execute();
        return reservation.id;
      });

      step = 'emit_completion_event';
      try {
        this.events?.emit(RESERVATION_COMPLETED, { reservationId });
      } catch (error) {
        this.logger.error(`Pickup completed but completion event failed; reservationId=${reservationId}; step=${step}`, error instanceof Error ? error.stack : String(error));
      }
      step = 'load_completed_reservation';
      return this.findOne(reservationId, user);
    } catch (error) {
      const status = error instanceof HttpException ? error.getStatus() : 500;
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Pickup QR validation failed; reservationId=${reservationId}; step=${step}; status=${status}; error=${message}`, error instanceof Error ? error.stack : undefined);
      throw error;
    }
  }
  // 4. Modifier le statut d'une réservation
  async updateStatus(
    id: string,
    dto: UpdateReservationStatusDto,
    user: User,
  ) {
    if (
      user.role !== UserRole.MERCHANT &&
      user.role !== UserRole.ADMIN
    ) {
      throw new ForbiddenException(
        'Seuls les marchands et administrateurs peuvent modifier le statut',
      );
    }

    const reservationId = await this.dataSource.transaction(
      async (manager) => {
        const repository = manager.getRepository(Reservation);
        const offersRepository = manager.getRepository(Offer);

        const initialReservation = await repository.findOne({
          where: { id },
          relations: { user: true, offer: { shop: { owner: true } } },
        });

        if (!initialReservation) {
          throw new NotFoundException(
            'Réservation introuvable',
          );
        }

        this.checkAccess(initialReservation, user);

        // Keep the global stock lock order consistent: offer first, then
        // reservation. This serializes restoration with edits and new bookings.
        const offer = await offersRepository.findOne({
          where: { id: initialReservation.offer.id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!offer) {
          throw new NotFoundException('Offre introuvable');
        }

        const reservation = await repository.findOne({
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!reservation) {
          throw new NotFoundException('Réservation introuvable');
        }

        if (
          reservation.status === ReservationStatus.CANCELLED ||
          reservation.status === ReservationStatus.COMPLETED
        ) {
          throw new BadRequestException(
            'Cette réservation est déjà terminée ou annulée',
          );
        }

        const allowedTransitions: Record<
          ReservationStatus,
          ReservationStatus[]
        > = {
          [ReservationStatus.PENDING]: [
            ReservationStatus.CONFIRMED,
            ReservationStatus.CANCELLED,
          ],
          [ReservationStatus.CONFIRMED]: [
            ReservationStatus.COMPLETED,
            ReservationStatus.CANCELLED,
          ],
          [ReservationStatus.CANCELLED]: [],
          [ReservationStatus.COMPLETED]: [],
        };

        if (
          !allowedTransitions[reservation.status].includes(dto.status)
        ) {
          throw new BadRequestException(
            'Transition de statut non autorisée',
          );
        }

        // Les retraits magasin doivent obligatoirement passer par le jeton QR.
        if (
          dto.status === ReservationStatus.COMPLETED &&
          reservation.fulfillmentType === FulfillmentType.PICKUP
        ) {
          throw new BadRequestException(
            'Validez le retrait avec le QR code de la réservation',
          );
        }

        // Une livraison est terminée par le livreur, pas par le commerçant.
        if (
          dto.status === ReservationStatus.COMPLETED &&
          reservation.fulfillmentType === FulfillmentType.DELIVERY
        ) {
          throw new BadRequestException(
            'Une réservation en livraison est terminée par le livreur',
          );
        }

        if (dto.status === ReservationStatus.CANCELLED) {
          await assertCanCancelDelivery(manager, reservation.id);
        }

        // Restituer le stock si la réservation est annulée
        if (dto.status === ReservationStatus.CANCELLED) {
          if (this.canRestoreOfferStock(offer)) {
            offer.quantityAvailable += reservation.quantity;
            if (offer.status === OfferStatus.SOLD_OUT) {
              offer.status = OfferStatus.ACTIVE;
            }
            await offersRepository.save(offer);
          }
        }

        reservation.status = dto.status;

        const saved = await repository.save(reservation);

        if (dto.status === ReservationStatus.CANCELLED) {
          await cancelDeliveryAndPayment(manager, [saved.id]);
        }

        return saved.id;
      },
    );

    if (dto.status === ReservationStatus.CANCELLED) this.events?.emit(RESERVATION_CANCELLED, { reservationId });
    if (dto.status === ReservationStatus.COMPLETED) this.events?.emit(RESERVATION_COMPLETED, { reservationId });

    // Relire après la fin de la transaction
    return this.findOne(reservationId, user);
  }

  // 5. Annuler une réservation
  async remove(id: string, user: User): Promise<void> {
    if (
      user.role !== UserRole.CLIENT &&
      user.role !== UserRole.ADMIN
    ) {
      throw new ForbiddenException(
        'Vous ne pouvez pas annuler cette réservation',
      );
    }

    await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Reservation);
      const offersRepository = manager.getRepository(Offer);

      const initialReservation = await repository.findOne({
        where: { id },
        relations: { user: true, offer: true },
      });

      if (!initialReservation) {
        throw new NotFoundException(
          'Réservation introuvable',
        );
      }

      if (
        user.role !== UserRole.ADMIN &&
        initialReservation.user.id !== user.id
      ) {
        throw new ForbiddenException(
          'Cette réservation ne vous appartient pas',
        );
      }

      // Use the same offer-then-reservation lock order as stock edits,
      // reservation creation, and merchant status changes.
      const offer = await offersRepository.findOne({
        where: { id: initialReservation.offer.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!offer) {
        throw new NotFoundException('Offre introuvable');
      }

      const reservation = await repository.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!reservation) {
        throw new NotFoundException('Réservation introuvable');
      }

      if (
        reservation.status === ReservationStatus.CANCELLED ||
        reservation.status === ReservationStatus.COMPLETED
      ) {
        throw new BadRequestException(
          'Cette réservation ne peut plus être annulée',
        );
      }

      await assertCanCancelDelivery(manager, reservation.id);

      if (this.canRestoreOfferStock(offer)) {
        offer.quantityAvailable += reservation.quantity;
        if (offer.status === OfferStatus.SOLD_OUT) {
          offer.status = OfferStatus.ACTIVE;
        }
        await offersRepository.save(offer);
      }

      // Conserver la réservation dans l'historique
      reservation.status = ReservationStatus.CANCELLED;

      await repository.save(reservation);

      await cancelDeliveryAndPayment(manager, [reservation.id]);
    });
    this.events?.emit(RESERVATION_CANCELLED, { reservationId: id });
  }

  // 6. Vérifier les droits d'accès
  private checkAccess(
    reservation: Reservation,
    user: User,
  ): void {
    const isClient = reservation.user.id === user.id;

    const isMerchant =
      reservation.offer.shop.owner.id === user.id;

    const isAdmin = user.role === UserRole.ADMIN;

    if (!isClient && !isMerchant && !isAdmin) {
      throw new ForbiddenException(
        'Vous ne pouvez pas accéder à cette réservation',
      );
    }
  }

  private canRestoreOfferStock(offer: Offer): boolean {
    return (
      (offer.status === OfferStatus.ACTIVE ||
        offer.status === OfferStatus.SOLD_OUT) &&
      offer.pickupEnd > new Date()
    );
  }

  // 7. Charger le paiement et la livraison de plusieurs réservations
  private async loadCheckoutDetails(
    reservationIds: string[],
  ): Promise<Map<string, CheckoutDetails>> {
    const details = new Map<string, CheckoutDetails>();
    for (const id of reservationIds) {
      details.set(id, { payment: null, delivery: null });
    }
    if (reservationIds.length === 0) {
      return details;
    }

    // Plusieurs paiements possibles par réservation : on garde le plus récent
    const payments = await this.dataSource
      .getRepository(Payment)
      .createQueryBuilder('payment')
      .innerJoinAndSelect('payment.reservation', 'reservation')
      .where('reservation.id IN (:...ids)', { ids: reservationIds })
      .orderBy('payment.createdAt', 'DESC')
      .getMany();

    for (const payment of payments) {
      const entry = details.get(payment.reservation.id);
      if (entry && entry.payment === null) {
        entry.payment = {
          method: payment.method,
          status: payment.status,
          amount: Number(payment.amount),
          paidAt: payment.paidAt,
        };
      }
    }

    const deliveries = await this.dataSource
      .getRepository(Delivery)
      .createQueryBuilder('delivery')
      .innerJoinAndSelect('delivery.reservation', 'reservation')
      .where('reservation.id IN (:...ids)', { ids: reservationIds })
      .getMany();

    for (const delivery of deliveries) {
      const entry = details.get(delivery.reservation.id);
      if (entry) {
        entry.delivery = {
          status: delivery.status,
          address: delivery.deliveryAddress,
          fee: Number(delivery.deliveryFee),
        };
      }
    }

    return details;
  }

  // 8. Préparer la réponse sans exposer le mot de passe
  private toResponse(
    reservation: Reservation,
    viewer: User,
    details?: CheckoutDetails,
  ) {
    // Le code de retrait n'est visible que par le client propriétaire (ou un
    // admin), pour un retrait encore actif : jamais par le marchand.
    const canSeePickupCode =
      viewer.role === UserRole.CLIENT && reservation.user.id === viewer.id;
    const isPickupActive =
      reservation.fulfillmentType === FulfillmentType.PICKUP &&
      (reservation.status === ReservationStatus.PENDING ||
        reservation.status === ReservationStatus.CONFIRMED);

    return {
      id: reservation.id,
      quantity: reservation.quantity,
      unitPrice: Number(reservation.unitPrice),
      totalPrice: Number(reservation.totalPrice),
      status: reservation.status,
      fulfillmentType: reservation.fulfillmentType,
      createdAt: reservation.createdAt,

      pickupCode:
        canSeePickupCode && isPickupActive ? reservation.pickupCode : null,
      payment: details?.payment ?? null,
      delivery: details?.delivery ?? null,

      client: {
        id: reservation.user.id,
        fullName: reservation.user.fullName,
      },

      offer: {
        id: reservation.offer.id,
        title: reservation.offer.title,
        pickupStart: reservation.offer.pickupStart,
        pickupEnd: reservation.offer.pickupEnd,

        shop: {
          id: reservation.offer.shop.id,
          name: reservation.offer.shop.name,
        },
      },
    };
  }
}