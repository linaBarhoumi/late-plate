import { DataSource, Repository } from 'typeorm';
import { Offer } from '../offers/offer.entity';
import { OfferStatus } from '../offers/offer-status.enum';
import { OfferType } from '../offers/offer-type.enum';
import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';
import { Reservation } from './reservation.entity';
import { ReservationStatus } from './reservation-status.enum';
import { ReservationsService } from './reservations.service';

describe('ReservationsService stock handling', () => {
  it('decrements stock when creating a reservation under the offer lock', async () => {
    const offer = {
      id: 'offer-id',
      status: OfferStatus.ACTIVE,
      pickupStart: new Date(Date.now() + 1_000),
      pickupEnd: new Date(Date.now() + 3_600_000),
      discountedPrice: '2.000',
      quantityAvailable: 5,
    } as Offer;
    const reservation = {
      id: 'reservation-id',
      quantity: 2,
      unitPrice: '2.000',
      totalPrice: '4.000',
      status: ReservationStatus.PENDING,
      createdAt: new Date('2026-11-26T12:00:00.000Z'),
      user: { id: 'client-id', fullName: 'Client Name' },
      offer: {
        id: 'offer-id',
        title: 'Bread basket',
        pickupStart: new Date(Date.now() + 1_000),
        pickupEnd: offer.pickupEnd,
        shop: { id: 'shop-id', name: 'Shop', owner: { id: 'merchant-id' } },
      },
    };
    const offerRepository = {
      findOne: jest.fn().mockResolvedValue(offer),
      save: jest.fn(async (entity) => entity),
    };
    const reservationsRepository = {
      create: jest.fn((entity) => entity),
      save: jest.fn().mockResolvedValue({ id: 'reservation-id' }),
      findOne: jest.fn().mockResolvedValue(reservation),
    };
    const dataSource = {
      transaction: jest.fn(async (callback) =>
        callback({
          getRepository: (entity: unknown) =>
            entity === Offer ? offerRepository : reservationsRepository,
        }),
      ),
    };
    const service = new ReservationsService(
      reservationsRepository as unknown as Repository<Reservation>,
      dataSource as unknown as DataSource,
    );

    const result = await service.create(
      { offerId: 'offer-id', quantity: 2 },
      { id: 'client-id', role: UserRole.CLIENT } as User,
    );

    expect(offerRepository.findOne).toHaveBeenCalledWith({
      where: { id: 'offer-id' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(offer.quantityAvailable).toBe(3);
    expect(reservationsRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ quantity: 2, status: ReservationStatus.PENDING }),
    );
    expect(result.totalPrice).toBe(4);
  });

  it.each([
    OfferStatus.SOLD_OUT,
    OfferStatus.EXPIRED,
    OfferStatus.CANCELLED,
  ])('rejects reservation creation for a %s offer', async (status) => {
    const now = Date.now();
    const offer = {
      id: 'offer-id',
      status,
      pickupStart: new Date(now + 60_000),
      pickupEnd: new Date(now + 3_600_000),
      discountedPrice: '2.000',
      quantityAvailable: status === OfferStatus.SOLD_OUT ? 0 : 5,
    } as Offer;
    const offerRepository = {
      findOne: jest.fn().mockResolvedValue(offer),
      save: jest.fn(),
    };
    const reservationsRepository = {
      create: jest.fn((entity) => entity),
      save: jest.fn(),
    };
    const dataSource = {
      transaction: jest.fn(async (callback) =>
        callback({
          getRepository: (entity: unknown) =>
            entity === Offer ? offerRepository : reservationsRepository,
        }),
      ),
    };
    const service = new ReservationsService(
      reservationsRepository as unknown as Repository<Reservation>,
      dataSource as unknown as DataSource,
    );

    await expect(
      service.create(
        { offerId: 'offer-id', quantity: 1 },
        { id: 'client-id', role: UserRole.CLIENT } as User,
      ),
    ).rejects.toThrow();
    expect(offerRepository.save).not.toHaveBeenCalled();
    expect(reservationsRepository.save).not.toHaveBeenCalled();
  });

  it('rejects an active offer after pickupEnd even before persisted expiry', async () => {
    const now = Date.now();
    const offer = {
      id: 'offer-id',
      status: OfferStatus.ACTIVE,
      pickupStart: new Date(now - 2 * 60_000),
      pickupEnd: new Date(now - 60_000),
      discountedPrice: '2.000',
      quantityAvailable: 5,
    } as Offer;
    const offerRepository = {
      findOne: jest.fn().mockResolvedValue(offer),
      save: jest.fn(),
    };
    const reservationsRepository = {
      create: jest.fn((entity) => entity),
      save: jest.fn(),
    };
    const dataSource = {
      transaction: jest.fn(async (callback) =>
        callback({
          getRepository: (entity: unknown) =>
            entity === Offer ? offerRepository : reservationsRepository,
        }),
      ),
    };
    const service = new ReservationsService(
      reservationsRepository as unknown as Repository<Reservation>,
      dataSource as unknown as DataSource,
    );

    await expect(
      service.create(
        { offerId: 'offer-id', quantity: 1 },
        { id: 'client-id', role: UserRole.CLIENT } as User,
      ),
    ).rejects.toThrow('Cette offre a expiré');
    expect(offerRepository.save).not.toHaveBeenCalled();
    expect(reservationsRepository.save).not.toHaveBeenCalled();
  });

  it('restores stock once when the owning client cancels a reservation', async () => {
    const offer = {
      id: 'offer-id',
      status: OfferStatus.ACTIVE,
      pickupEnd: new Date(Date.now() + 3_600_000),
      quantityAvailable: 4,
    } as Offer;
    const reservation = {
      id: 'reservation-id',
      quantity: 2,
      status: ReservationStatus.PENDING,
      user: { id: 'client-id' },
      offer: { id: 'offer-id' },
    } as Reservation;
    const offerRepository = {
      findOne: jest.fn().mockResolvedValue(offer),
      save: jest.fn(async (entity) => entity),
    };
    const reservationsRepository = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce({
          ...reservation,
          user: { id: 'client-id' },
          offer: { id: 'offer-id' },
        })
        .mockResolvedValueOnce(reservation),
      save: jest.fn(async (entity) => entity),
    };
    const dataSource = {
      transaction: jest.fn(async (callback) =>
        callback({
          getRepository: (entity: unknown) =>
            entity === Offer ? offerRepository : reservationsRepository,
        }),
      ),
    };
    const service = new ReservationsService(
      reservationsRepository as unknown as Repository<Reservation>,
      dataSource as unknown as DataSource,
    );

    await service.remove('reservation-id', {
      id: 'client-id',
      role: UserRole.CLIENT,
    } as User);

    expect(offerRepository.findOne).toHaveBeenCalledWith({
      where: { id: 'offer-id' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(offer.quantityAvailable).toBe(6);
    expect(reservation.status).toBe(ReservationStatus.CANCELLED);
    expect(offerRepository.save).toHaveBeenCalledTimes(1);
    expect(reservationsRepository.save).toHaveBeenCalledTimes(1);
  });

  it.each([OfferStatus.EXPIRED, OfferStatus.CANCELLED])(
    'does not restore stock when cancelling a reservation on a %s offer',
    async (offerStatus) => {
      const offer = {
        id: 'offer-id',
        status: offerStatus,
        pickupEnd: new Date(Date.now() + 3_600_000),
        quantityAvailable: 4,
      } as Offer;
      const reservation = {
        id: 'reservation-id',
        quantity: 2,
        status: ReservationStatus.PENDING,
        user: { id: 'client-id' },
        offer: { id: 'offer-id' },
      } as Reservation;
      const offerRepository = {
        findOne: jest.fn().mockResolvedValue(offer),
        save: jest.fn(async (entity) => entity),
      };
      const reservationsRepository = {
        findOne: jest
          .fn()
          .mockResolvedValueOnce({
            ...reservation,
            user: { id: 'client-id' },
            offer: { id: 'offer-id' },
          })
          .mockResolvedValueOnce(reservation),
        save: jest.fn(async (entity) => entity),
      };
      const dataSource = {
        transaction: jest.fn(async (callback) =>
          callback({
            getRepository: (entity: unknown) =>
              entity === Offer ? offerRepository : reservationsRepository,
          }),
        ),
      };
      const service = new ReservationsService(
        reservationsRepository as unknown as Repository<Reservation>,
        dataSource as unknown as DataSource,
      );

      await service.remove('reservation-id', {
        id: 'client-id',
        role: UserRole.CLIENT,
      } as User);

      expect(offer.quantityAvailable).toBe(4);
      expect(offerRepository.save).not.toHaveBeenCalled();
      expect(reservation.status).toBe(ReservationStatus.CANCELLED);
      expect(reservationsRepository.save).toHaveBeenCalledTimes(1);
    },
  );

  it.each([OfferStatus.EXPIRED, OfferStatus.CANCELLED])(
    'does not restore stock through merchant status cancellation on a %s offer',
    async (offerStatus) => {
      const offer = {
        id: 'offer-id',
        status: offerStatus,
        pickupEnd: new Date(Date.now() + 3_600_000),
        quantityAvailable: 4,
      } as Offer;
      const reservationRecord = {
        id: 'reservation-id',
        quantity: 2,
        unitPrice: '2.000',
        totalPrice: '4.000',
        createdAt: new Date('2026-11-26T12:00:00.000Z'),
        status: ReservationStatus.PENDING,
        user: { id: 'client-id', fullName: 'Client Name' },
        offer: {
          id: 'offer-id',
          title: 'Bread basket',
          pickupStart: new Date(Date.now() + 1_000),
          pickupEnd: offer.pickupEnd,
          shop: { id: 'shop-id', name: 'Shop', owner: { id: 'merchant-id' } },
        },
      };
      const lockedReservation = {
        ...reservationRecord,
        user: undefined,
        offer: { id: 'offer-id' },
      };
      const responseReservation = {
        ...reservationRecord,
        status: ReservationStatus.CANCELLED,
      };
      const offerRepository = {
        findOne: jest.fn().mockResolvedValue(offer),
        save: jest.fn(async (entity) => entity),
      };
      const reservationsRepository = {
        findOne: jest
          .fn()
          .mockResolvedValueOnce(reservationRecord)
          .mockResolvedValueOnce(lockedReservation)
          .mockResolvedValueOnce(responseReservation),
        save: jest.fn(async (entity) => entity),
      };
      const dataSource = {
        transaction: jest.fn(async (callback) =>
          callback({
            getRepository: (entity: unknown) =>
              entity === Offer ? offerRepository : reservationsRepository,
          }),
        ),
      };
      const service = new ReservationsService(
        reservationsRepository as unknown as Repository<Reservation>,
        dataSource as unknown as DataSource,
      );

      await service.updateStatus(
        'reservation-id',
        { status: ReservationStatus.CANCELLED },
        { id: 'merchant-id', role: UserRole.MERCHANT } as User,
      );

      expect(offer.quantityAvailable).toBe(4);
      expect(offerRepository.save).not.toHaveBeenCalled();
      expect(lockedReservation.status).toBe(ReservationStatus.CANCELLED);
      expect(reservationsRepository.save).toHaveBeenCalledTimes(1);
    },
  );
});
