import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, Repository } from 'typeorm';
import { Payment } from '../payments/payment.entity';
import { PaymentMethod } from '../payments/payment-method.enum';
import { PaymentStatus } from '../payments/payment-status.enum';
import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';
import { FulfillmentType } from './fulfillment-type.enum';
import { Reservation } from './reservation.entity';
import { ReservationStatus } from './reservation-status.enum';
import { buildPickupQrUrl, ReservationsService } from './reservations.service';

const TOKEN = 'uHxuVzuXgLpyT0H7Xz3l9bLt5gZrwrzrYBS7Wv3HqYo';
const client = { id: 'client-1', role: UserRole.CLIENT } as User;
const merchant = { id: 'merchant-1', role: UserRole.MERCHANT } as User;
const otherMerchant = { id: 'merchant-2', role: UserRole.MERCHANT } as User;

function makeReservation(
  overrides: Partial<Reservation> = {},
): Reservation {
  return {
    id: 'reservation-1',
    pickupCode: TOKEN,
    pickedUpAt: null,
    quantity: 1,
    unitPrice: '2.000',
    totalPrice: '2.000',
    status: ReservationStatus.CONFIRMED,
    fulfillmentType: FulfillmentType.PICKUP,
    createdAt: new Date(),
    updatedAt: new Date(),
    user: { id: client.id, fullName: 'Client' } as User,
    offer: {
      id: 'offer-1',
      title: 'Panier',
      pickupStart: new Date(),
      pickupEnd: new Date(Date.now() + 60_000),
      shop: { id: 'shop-1', name: 'Shop', owner: merchant } as any,
    } as any,
    ...overrides,
  } as Reservation;
}

function createService(
  reservation: Reservation,
  serializeTransactions = false,
  webUrl: string | null = 'https://late-plate.vercel.app',
) {
  const repository = {
    findOne: jest.fn(async () => reservation),
    save: jest.fn(async (value: Reservation) => {
      Object.assign(reservation, value);
      return reservation;
    }),
  };
  const paymentUpdate = {
    update: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  const manager = {
    getRepository: jest.fn(() => repository),
    createQueryBuilder: jest.fn(() => paymentUpdate),
  };
  const events = { emit: jest.fn() };

  const detailsQuery = {
    innerJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([]),
  };
  let transactionQueue = Promise.resolve();
  const dataSource = {
    transaction: jest.fn(async (callback: (transactionManager: any) => unknown) => {
      const run = async () => {
        const originalStatus = reservation.status;
        const originalPickedUpAt = reservation.pickedUpAt;
        try {
          return await callback(manager);
        } catch (error) {
          // Model the database transaction rollback for these unit tests.
          reservation.status = originalStatus;
          reservation.pickedUpAt = originalPickedUpAt;
          throw error;
        }
      };
      if (!serializeTransactions) return run();
      const previous = transactionQueue;
      let release!: () => void;
      transactionQueue = new Promise<void>((resolve) => (release = resolve));
      await previous;
      try {
        return await run();
      } finally {
        release();
      }
    }),
    getRepository: jest.fn(() => ({ createQueryBuilder: () => detailsQuery })),
  };
  const service = new ReservationsService(
    repository as unknown as Repository<Reservation>,
    dataSource as unknown as DataSource,
    events as any,
    { get: jest.fn().mockReturnValue(webUrl ?? undefined) } as unknown as ConfigService,
  );

  return { service, repository, manager, paymentUpdate, events };
}

describe('ReservationsService pickup QR', () => {
  it('returns a PNG QR only to the owning client for an active pickup', async () => {
    const { service } = createService(makeReservation());

    const result = await service.getPickupQrCode('reservation-1', client);

    expect(result.reservationId).toBe('reservation-1');
    expect(result.format).toBe('image/png');
    expect(result.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(buildPickupQrUrl('https://late-plate.vercel.app', TOKEN))
      .toBe(`https://late-plate.vercel.app/merchant/reservations#${TOKEN}`);
  });

  it('requires a valid public web URL before generating the QR', async () => {
    const { service: missingUrlService } = createService(makeReservation(), false, null);
    await expect(missingUrlService.getPickupQrCode('reservation-1', client))
      .rejects.toBeInstanceOf(InternalServerErrorException);

    const { service: invalidUrlService } = createService(makeReservation(), false, 'not a URL');
    await expect(invalidUrlService.getPickupQrCode('reservation-1', client))
      .rejects.toBeInstanceOf(InternalServerErrorException);
    expect(() => buildPickupQrUrl('javascript:alert(1)', TOKEN))
      .toThrow(InternalServerErrorException);
  });

  it('does not allow another client to read the QR', async () => {
    const { service } = createService(makeReservation());
    await expect(
      service.getPickupQrCode('reservation-1', {
        id: 'another-client',
        role: UserRole.CLIENT,
      } as User),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('does not provide a QR for a delivery', async () => {
    const { service, events } = createService(
      makeReservation({ fulfillmentType: FulfillmentType.DELIVERY }),
    );
    await expect(
      service.getPickupQrCode('reservation-1', client),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('does not provide a QR before a pickup reservation is confirmed', async () => {
    const { service } = createService(
      makeReservation({ status: ReservationStatus.PENDING }),
    );
    await expect(
      service.getPickupQrCode('reservation-1', client),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it.each([null, 'not-a-valid-token'])(
    'does not provide a QR when the confirmed pickup token is ineligible (%s)',
    async (pickupCode) => {
      const { service } = createService(
        makeReservation({ pickupCode: pickupCode as string | null }),
      );
      await expect(
        service.getPickupQrCode('reservation-1', client),
      ).rejects.toBeInstanceOf(ConflictException);
    },
  );

  it.each([ReservationStatus.CANCELLED, ReservationStatus.COMPLETED])(
    'does not provide a usable QR for a %s reservation',
    async (status) => {
      const { service } = createService(makeReservation({ status }));
      await expect(
        service.getPickupQrCode('reservation-1', client),
      ).rejects.toBeInstanceOf(ConflictException);
    },
  );

  it('rejects malformed and unknown QR tokens', async () => {
    const { service } = createService(makeReservation());
    await expect(
      service.validatePickupQrCode({ qrToken: 'not-a-token' }, merchant),
    ).rejects.toBeInstanceOf(BadRequestException);

    const unknown = createService(makeReservation());
    unknown.repository.findOne.mockResolvedValueOnce(null as any);
    await expect(
      unknown.service.validatePickupQrCode({ qrToken: TOKEN }, merchant),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('requires the merchant who owns the offer shop', async () => {
    const { service } = createService(makeReservation());
    await expect(
      service.validatePickupQrCode({ qrToken: TOKEN }, otherMerchant),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('requires a confirmed pickup reservation', async () => {
    for (const status of [
      ReservationStatus.PENDING,
      ReservationStatus.CANCELLED,
      ReservationStatus.COMPLETED,
    ]) {
      const { service, events } = createService(makeReservation({ status }));
      await expect(
        service.validatePickupQrCode({ qrToken: TOKEN }, merchant),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(events.emit).not.toHaveBeenCalled();
    }
  });

  it('completes the pickup atomically and pays only pending cash', async () => {
    const reservation = makeReservation();
    const { service, repository, paymentUpdate, events } = createService(reservation);

    const result = await service.validatePickupQrCode(
      { qrToken: TOKEN },
      merchant,
    );

    expect(reservation.status).toBe(ReservationStatus.COMPLETED);
    expect(reservation.pickedUpAt).toBeInstanceOf(Date);
    expect(repository.findOne).toHaveBeenCalledWith({
      where: { pickupCode: TOKEN },
      lock: { mode: 'pessimistic_write' },
    });
    expect(paymentUpdate.update).toHaveBeenCalledWith(Payment);
    expect(paymentUpdate.set).toHaveBeenCalledWith({
      status: PaymentStatus.PAID,
      paidAt: reservation.pickedUpAt,
    });
    expect(paymentUpdate.andWhere).toHaveBeenCalledWith(
      'method = :method',
      { method: PaymentMethod.CASH },
    );
    expect(paymentUpdate.andWhere).toHaveBeenCalledWith(
      'status = :pending',
      { pending: PaymentStatus.PENDING },
    );
    expect(events.emit).toHaveBeenCalledWith('reservation.completed', { reservationId: reservation.id });
    expect(result.status).toBe(ReservationStatus.COMPLETED);
    expect(result.pickupCode).toBeNull();
  });

  it('rejects the second scan and serializes concurrent scans', async () => {
    const { service, events } = createService(makeReservation(), true);
    const results = await Promise.allSettled([
      service.validatePickupQrCode({ qrToken: TOKEN }, merchant),
      service.validatePickupQrCode({ qrToken: TOKEN }, merchant),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(events.emit).toHaveBeenCalledTimes(1);
    const rejected = results.find((result) => result.status === 'rejected');
    expect(rejected?.status).toBe('rejected');
    if (rejected?.status === 'rejected') {
      expect(rejected.reason).toBeInstanceOf(ConflictException);
    }
  });

  it('keeps pickup completed when completion rewards throw after the transaction commits', async () => {
    const reservation = makeReservation();
    const { service, paymentUpdate, events } = createService(reservation);
    events.emit.mockImplementation(() => { throw new Error('points service failed'); });

    const result = await service.validatePickupQrCode({ qrToken: TOKEN }, merchant);

    expect(result.status).toBe(ReservationStatus.COMPLETED);
    expect(reservation.status).toBe(ReservationStatus.COMPLETED);
    expect(paymentUpdate.execute).toHaveBeenCalledTimes(1);
  });

  it('refuses the QR API for non-merchants', async () => {
    const { service } = createService(makeReservation());
    await expect(
      service.validatePickupQrCode({ qrToken: TOKEN }, client),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});