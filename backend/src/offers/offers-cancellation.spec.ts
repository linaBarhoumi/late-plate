import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Reservation } from '../reservations/reservation.entity';
import { ReservationStatus } from '../reservations/reservation-status.enum';
import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';
import { Offer } from './offer.entity';
import { OfferStatus } from './offer-status.enum';
import { OfferType } from './offer-type.enum';
import { OffersService } from './offers.service';

describe('OffersService cancellation', () => {
  let service: OffersService;
  let offer: Offer;
  let offerRepository: {
    findOne: jest.Mock;
    query: jest.Mock;
    save: jest.Mock;
    manager: { transaction: jest.Mock };
  };
  let reservationUpdateBuilder: Record<string, jest.Mock>;

  beforeEach(() => {
    offer = {
      id: 'offer-id',
      shop: { id: 'shop-id' } as Offer['shop'],
      type: OfferType.PRODUCT,
      title: 'Bread basket',
      description: null,
      discountedPrice: '2.000',
      originalPrice: '5.000',
      quantityAvailable: 0,
      pickupStart: new Date(Date.now() - 3_600_000),
      pickupEnd: new Date(Date.now() + 3_600_000),
      diet: null,
      imageUrl: null,
      status: OfferStatus.ACTIVE,
      createdAt: new Date('2026-11-26T12:00:00.000Z'),
    };

    const savedOfferRepository = {
      findOne: jest.fn(async (options) => {
        if (options.relations) {
          return {
            ...offer,
            shop: { ...offer.shop, owner: { id: 'merchant-id' } },
          };
        }
        return offer;
      }),
      save: jest.fn(async (entity) => entity),
    };

    reservationUpdateBuilder = {
      update: jest.fn(),
      set: jest.fn(),
      where: jest.fn(),
      andWhere: jest.fn(),
      execute: jest.fn().mockResolvedValue({ affected: 2 }),
    };
    for (const method of ['update', 'set', 'where', 'andWhere']) {
      reservationUpdateBuilder[method].mockReturnValue(
        reservationUpdateBuilder,
      );
    }
    const reservationsRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(reservationUpdateBuilder),
    };

    const transaction = jest.fn(async (callback) =>
      callback({
        getRepository: (entity: unknown) =>
          entity === Offer ? savedOfferRepository : reservationsRepository,
      }),
    );
    offerRepository = {
      findOne: jest.fn(async () => ({
        ...offer,
        shop: {
          id: 'shop-id',
          name: 'Late Plate Shop',
          description: null,
          category: null,
          address: 'Main Street',
          imageUrl: null,
        },
      })),
      query: jest.fn().mockResolvedValue([{ lat: '36.8', lng: '10.1' }]),
      save: savedOfferRepository.save,
      manager: { transaction },
    };
    offerRepository.findOne.mockImplementation(async (_options) => ({
      ...offer,
      shop: {
        id: 'shop-id',
        name: 'Late Plate Shop',
        description: null,
        category: null,
        address: 'Main Street',
        imageUrl: null,
      },
    }));
    // The service's transactional repository is exposed through TypeORM's manager.
    offerRepository.manager.transaction = transaction;
    service = new OffersService(
      offerRepository as unknown as Repository<Offer>,
      {} as Repository<Offer['shop']>,
      {} as Repository<Reservation>,
      {} as never,
    );
  });

  const merchant = { id: 'merchant-id', role: UserRole.MERCHANT } as User;

  it.each([OfferStatus.ACTIVE, OfferStatus.SOLD_OUT])(
    'cancels a %s offer and cancels only pending/confirmed reservations',
    async (status) => {
      offer.status = status;
      offer.quantityAvailable = status === OfferStatus.SOLD_OUT ? 0 : 3;

      const result = await service.cancel('offer-id', merchant);

      expect(offer.status).toBe(OfferStatus.CANCELLED);
      expect(result.status).toBe(OfferStatus.CANCELLED);
      expect(reservationUpdateBuilder.set).toHaveBeenCalledWith({
        status: ReservationStatus.CANCELLED,
      });
      expect(reservationUpdateBuilder.andWhere).toHaveBeenCalledWith(
        'status IN (:...statuses)',
        {
          statuses: [ReservationStatus.PENDING, ReservationStatus.CONFIRMED],
        },
      );
      expect(offer.quantityAvailable).toBe(
        status === OfferStatus.SOLD_OUT ? 0 : 3,
      );
    },
  );

  it.each([OfferStatus.EXPIRED, OfferStatus.CANCELLED])(
    'rejects cancellation of a %s offer without changing it',
    async (status) => {
      offer.status = status;

      await expect(service.cancel('offer-id', merchant)).rejects.toBeInstanceOf(
        BadRequestException,
      );

      expect(offer.status).toBe(status);
      expect(offerRepository.save).not.toHaveBeenCalled();
      expect(reservationUpdateBuilder.update).not.toHaveBeenCalled();
    },
  );

  it('allows an admin to cancel an offer owned by another merchant', async () => {
    const admin = { id: 'admin-id', role: UserRole.ADMIN } as User;

    const result = await service.cancel('offer-id', admin);

    expect(result.status).toBe(OfferStatus.CANCELLED);
  });
});
