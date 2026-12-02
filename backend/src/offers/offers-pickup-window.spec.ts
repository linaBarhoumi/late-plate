import { BadRequestException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { Reservation } from '../reservations/reservation.entity';
import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';
import { Shop } from '../shops/shop.entity';
import { CreateOfferDto } from './create-offer.dto';
import { Offer } from './offer.entity';
import { OfferStatus } from './offer-status.enum';
import { OfferType } from './offer-type.enum';
import { OffersService } from './offers.service';

describe('OffersService pickup window validation', () => {
  const now = new Date('2030-06-15T12:00:00.000Z');
  const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000);

  let service: OffersService;
  let offer: Offer;
  let offersRepository: {
    create: jest.Mock;
    save: jest.Mock;
    findOne: jest.Mock;
    query: jest.Mock;
  };
  let transactionalOffersRepository: {
    findOne: jest.Mock;
    save: jest.Mock;
  };

  const merchant = { id: 'merchant-id', role: UserRole.MERCHANT } as User;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);

    offer = {
      id: 'offer-id',
      shop: { id: 'shop-id' } as Shop,
      type: OfferType.PRODUCT,
      title: 'Bread basket',
      description: null,
      discountedPrice: '2.000',
      originalPrice: '5.000',
      quantityAvailable: 5,
      pickupStart: at(60),
      pickupEnd: at(120),
      diet: null,
      imageUrl: null,
      status: OfferStatus.ACTIVE,
      createdAt: now,
    };

    transactionalOffersRepository = {
      findOne: jest.fn().mockImplementation(async (options) => {
        if (options.relations) {
          return {
            ...offer,
            shop: { id: 'shop-id', owner: { id: 'merchant-id' } },
          };
        }
        return offer;
      }),
      save: jest.fn(async (entity) => entity),
    };

    offersRepository = {
      create: jest.fn((input) => ({
        id: 'offer-id',
        status: OfferStatus.ACTIVE,
        createdAt: now,
        ...input,
      })),
      save: jest.fn(async (entity) => entity),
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
    };

    const reservationsRepository = {
      createQueryBuilder: jest.fn(),
    };
    const dataSource = {
      transaction: jest.fn(async (callback) =>
        callback({
          getRepository: (entity: unknown) =>
            entity === Offer
              ? transactionalOffersRepository
              : reservationsRepository,
        }),
      ),
    };

    service = new OffersService(
      offersRepository as unknown as Repository<Offer>,
      {
        findOne: jest.fn().mockResolvedValue({
          id: 'shop-id',
          owner: { id: 'merchant-id' },
        }),
      } as unknown as Repository<Shop>,
      {} as Repository<Reservation>,
      dataSource as unknown as DataSource,
      { emit: jest.fn() } as never,
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function createDto(start: Date, end: Date): CreateOfferDto {
    return {
      shopId: 'shop-id',
      type: OfferType.PRODUCT,
      title: 'Bread basket',
      discountedPrice: 2,
      originalPrice: 5,
      quantityAvailable: 4,
      pickupStart: start.toISOString(),
      pickupEnd: end.toISOString(),
    };
  }

  it('accepts a valid future pickup window on creation', async () => {
    const dto = createDto(at(30), at(90));

    await service.create(dto, merchant);

    expect(offersRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        pickupStart: at(30),
        pickupEnd: at(90),
      }),
    );
  });

  it('rejects a pickup start in the past on creation', async () => {
    await expect(
      service.create(createDto(at(-30), at(30)), merchant),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(offersRepository.save).not.toHaveBeenCalled();
  });

  it('rejects a pickup end in the past on creation', async () => {
    await expect(
      service.create(createDto(at(30), at(-10)), merchant),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(offersRepository.save).not.toHaveBeenCalled();
  });

  it('rejects a pickup end before the start on creation', async () => {
    await expect(
      service.create(createDto(at(60), at(30)), merchant),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(offersRepository.save).not.toHaveBeenCalled();
  });

  it('accepts a partial update that changes only pickupStart', async () => {
    await service.update(
      'offer-id',
      { pickupStart: at(30).toISOString() },
      merchant,
    );

    expect(offer.pickupStart).toEqual(at(30));
    expect(offer.pickupEnd).toEqual(at(120));
  });

  it('accepts a partial update that changes only pickupEnd', async () => {
    await service.update(
      'offer-id',
      { pickupEnd: at(180).toISOString() },
      merchant,
    );

    expect(offer.pickupStart).toEqual(at(60));
    expect(offer.pickupEnd).toEqual(at(180));
  });

  it('rejects a partial update whose resulting window ends before it starts', async () => {
    await expect(
      service.update(
        'offer-id',
        { pickupStart: at(150).toISOString() },
        merchant,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transactionalOffersRepository.save).not.toHaveBeenCalled();
  });

  it('rejects a partial update that moves pickupEnd before the stored start', async () => {
    await expect(
      service.update(
        'offer-id',
        { pickupEnd: at(30).toISOString() },
        merchant,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transactionalOffersRepository.save).not.toHaveBeenCalled();
  });

  it('accepts a normal update when the existing complete window is valid', async () => {
    await service.update('offer-id', { title: 'Updated title' }, merchant);

    expect(offer.title).toBe('Updated title');
    expect(offer.pickupStart).toEqual(at(60));
    expect(offer.pickupEnd).toEqual(at(120));
    expect(offer.status).toBe(OfferStatus.ACTIVE);
  });

  it.each([OfferStatus.EXPIRED, OfferStatus.CANCELLED])(
    'does not reactivate a %s offer during a non-date update',
    async (status) => {
      offer.status = status;

      await service.update('offer-id', { title: 'Updated title' }, merchant);

      expect(offer.status).toBe(status);
    },
  );
});
