import { ConflictException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { Reservation } from '../reservations/reservation.entity';
import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';
import { Offer } from './offer.entity';
import { OfferStatus } from './offer-status.enum';
import { OfferType } from './offer-type.enum';
import { OffersService } from './offers.service';

describe('OffersService stock updates', () => {
  let service: OffersService;
  let offer: Offer;
  let offerRepository: {
    findOne: jest.Mock;
    save: jest.Mock;
    query: jest.Mock;
  };
  let offerTransactionRepository: {
    findOne: jest.Mock;
    save: jest.Mock;
  };
  let reservationQueryBuilder: Record<string, jest.Mock>;
  let dataSource: { transaction: jest.Mock };

  beforeEach(() => {
    offer = {
      id: 'offer-id',
      shop: { id: 'shop-id' } as Offer['shop'],
      type: OfferType.PRODUCT,
      title: 'Bread basket',
      description: null,
      discountedPrice: '2.000',
      originalPrice: '5.000',
      quantityAvailable: 5,
      pickupStart: new Date(Date.now() + 60_000),
      pickupEnd: new Date(Date.now() + 3_600_000),
      diet: null,
      imageUrl: null,
      status: OfferStatus.ACTIVE,
      createdAt: new Date('2026-11-26T12:00:00.000Z'),
    };

    offerTransactionRepository = {
      findOne: jest.fn().mockImplementation(async (options) => {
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

    const detailOffer = () => ({
      ...offer,
      shop: {
        id: 'shop-id',
        name: 'Late Plate Shop',
        description: null,
        category: null,
        address: 'Main Street',
        imageUrl: null,
      },
    });
    offerRepository = {
      findOne: jest.fn(async () => detailOffer()),
      save: jest.fn(),
      query: jest.fn().mockResolvedValue([{ lat: '36.8', lng: '10.1' }]),
    };

    reservationQueryBuilder = {
      select: jest.fn(),
      where: jest.fn(),
      andWhere: jest.fn(),
      getRawOne: jest.fn().mockResolvedValue({ reservedQuantity: '0' }),
    };
    for (const method of ['select', 'where', 'andWhere']) {
      reservationQueryBuilder[method].mockReturnValue(reservationQueryBuilder);
    }
    const reservationRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(reservationQueryBuilder),
    };

    dataSource = {
      transaction: jest.fn(async (callback) =>
        callback({
          getRepository: (entity: unknown) =>
            entity === Offer
              ? offerTransactionRepository
              : reservationRepository,
        }),
      ),
    };

    service = new OffersService(
      offerRepository as unknown as Repository<Offer>,
      {} as Repository<Offer['shop']>,
      {} as Repository<Reservation>,
      dataSource as unknown as DataSource,
      {} as never,
    );
  });

  const merchant = { id: 'merchant-id', role: UserRole.MERCHANT } as User;

  it('increases total capacity without recreating already reserved stock', async () => {
    offer.quantityAvailable = 3;
    reservationQueryBuilder.getRawOne.mockResolvedValue({
      reservedQuantity: '2',
    });

    await service.update('offer-id', { quantityAvailable: 10 }, merchant);

    expect(offer.quantityAvailable).toBe(8);
    expect(offerTransactionRepository.findOne).toHaveBeenCalledWith({
      where: { id: 'offer-id' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(reservationQueryBuilder.andWhere).toHaveBeenCalledWith(
      'reservation.status <> :cancelled',
      { cancelled: 'CANCELLED' },
    );
  });

  it('reduces capacity when there are no reservations', async () => {
    offer.quantityAvailable = 8;

    await service.update('offer-id', { quantityAvailable: 5 }, merchant);

    expect(offer.quantityAvailable).toBe(5);
  });

  it('rejects capacity below outstanding reserved or completed quantities', async () => {
    offer.quantityAvailable = 2;
    reservationQueryBuilder.getRawOne.mockResolvedValue({
      reservedQuantity: '3',
    });

    await expect(
      service.update('offer-id', { quantityAvailable: 2 }, merchant),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(offerTransactionRepository.save).not.toHaveBeenCalled();
  });

  it('keeps committed quantities accounted for when capacity is edited', async () => {
    offer.quantityAvailable = 3;
    reservationQueryBuilder.getRawOne.mockResolvedValue({
      reservedQuantity: '2',
    });

    await service.update('offer-id', { quantityAvailable: 5 }, merchant);

    expect(offer.quantityAvailable).toBe(3);
    expect(offerTransactionRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ quantityAvailable: 3 }),
    );
  });
});
