import { DataSource, Repository } from 'typeorm';
import { Payment } from '../payments/payment.entity';
import { PaymentMethod } from '../payments/payment-method.enum';
import { PaymentStatus } from '../payments/payment-status.enum';
import { Reservation } from '../reservations/reservation.entity';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { User } from '../users/user.entity';
import { DeliveryStatus } from './delivery-status.enum';
import { Delivery } from './delivery.entity';
import { DeliveriesService } from './deliveries.service';

describe('DeliveriesService Rescue Club eligibility', () => {
  it('completes a delivery without creating a pickup points award', async () => {
    const reservation = {
      id: 'reservation-1',
      status: ReservationStatus.CONFIRMED,
      fulfillmentType: 'delivery',
      user: { id: 'customer-1', fullName: 'Customer', phone: null },
      offer: {
        id: 'offer-1',
        title: 'Basket',
        pickupStart: new Date('2026-12-05T10:00:00.000Z'),
        pickupEnd: new Date('2026-12-05T12:00:00.000Z'),
        shop: { id: 'shop-1', name: 'Shop', address: 'Street' },
      },
    } as unknown as Reservation;
    const delivery = {
      id: 'delivery-1',
      reservation,
      courier: { id: 'courier-1' } as User,
      status: DeliveryStatus.PICKED_UP,
      deliveryAddress: 'Customer address',
      deliveryFee: '2.000',
      pickedUpAt: new Date('2026-12-05T11:00:00.000Z'),
      deliveredAt: null,
      createdAt: new Date('2026-12-05T09:00:00.000Z'),
    } as Delivery;
    const cashPayment = {
      reservation,
      method: PaymentMethod.CASH,
      status: PaymentStatus.PENDING,
      amount: '12.000',
      createdAt: new Date(),
    } as unknown as Payment;

    const deliveryRepository = {
      findOne: jest.fn().mockResolvedValue(delivery),
      save: jest.fn(async (value: Delivery) => Object.assign(delivery, value)),
    };
    const reservationRepository = {
      findOne: jest.fn().mockResolvedValue(reservation),
      save: jest.fn(async (value: Reservation) => Object.assign(reservation, value)),
    };
    const paymentRepository = {
      findOne: jest.fn().mockResolvedValue(cashPayment),
      save: jest.fn(async (value: Payment) => Object.assign(cashPayment, value)),
    };
    const repositoryByEntity = new Map<unknown, unknown>([
      [Delivery, deliveryRepository],
      [Reservation, reservationRepository],
      [Payment, paymentRepository],
    ]);
    const manager = {
      getRepository: jest.fn((entity: unknown) => repositoryByEntity.get(entity)),
    };
    const dataSource = {
      transaction: jest.fn((callback: (transactionManager: any) => unknown) => callback(manager)),
    };
    const service = new DeliveriesService(
      deliveryRepository as unknown as Repository<Delivery>,
      { find: jest.fn().mockResolvedValue([]) } as unknown as Repository<Payment>,
      dataSource as unknown as DataSource,
    );

    const result = await service.deliver('delivery-1', { id: 'courier-1' } as User);

    expect(result.status).toBe(DeliveryStatus.DELIVERED);
    expect(reservation.status).toBe(ReservationStatus.COMPLETED);
    expect(cashPayment.status).toBe(PaymentStatus.PAID);
    expect(manager.getRepository.mock.calls.map(([entity]) => entity)).toEqual([
      Delivery,
      Reservation,
      Payment,
    ]);
  });
});
