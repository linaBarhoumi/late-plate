import { DataSource, Repository } from 'typeorm';
import { Reservation } from '../reservations/reservation.entity';
import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';
import { Offer } from './offer.entity';
import { OfferType } from './offer-type.enum';
import { OffersService } from './offers.service';

describe('OffersService creation notification event', () => {
  it('emits offer.created only after the offer has been saved', async () => {
    const savedOffer = {
      id: 'offer-id',
      shop: { id: 'shop-id', name: 'Shop', category: 'bakery' },
      type: OfferType.PRODUCT,
      title: 'Bread basket',
      description: null,
      discountedPrice: '2.000',
      originalPrice: '5.000',
      quantityAvailable: 3,
      pickupStart: new Date(Date.now() + 60_000),
      pickupEnd: new Date(Date.now() + 3_600_000),
      diet: 'vegan',
      imageUrl: null,
      status: 'active',
      createdAt: new Date(),
    };
    const offersRepository = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ ...value, id: savedOffer.id })),
      findOne: jest.fn().mockResolvedValue(savedOffer),
      query: jest.fn().mockResolvedValue([{ lat: 36.8, lng: 10.1 }]),
    };
    const shopsRepository = {
      findOne: jest.fn().mockResolvedValue({
        id: 'shop-id',
        owner: { id: 'merchant-id' },
      }),
    };
    const eventEmitter = { emit: jest.fn() };
    const service = new OffersService(
      offersRepository as unknown as Repository<Offer>,
      shopsRepository as unknown as Repository<Offer['shop']>,
      {} as Repository<Reservation>,
      {} as DataSource,
      eventEmitter as never,
    );

    await service.create(
      {
        shopId: 'shop-id',
        type: OfferType.PRODUCT,
        title: 'Bread basket',
        discountedPrice: 2,
        originalPrice: 5,
        quantityAvailable: 3,
        pickupStart: new Date(Date.now() + 60_000).toISOString(),
        pickupEnd: new Date(Date.now() + 3_600_000).toISOString(),
        diet: 'vegan',
      },
      { id: 'merchant-id', role: UserRole.MERCHANT } as User,
    );

    expect(offersRepository.save).toHaveBeenCalledTimes(1);
    expect(eventEmitter.emit).toHaveBeenCalledWith('offer.created', {
      offerId: 'offer-id',
    });
    expect(offersRepository.save.mock.invocationCallOrder[0]).toBeLessThan(
      eventEmitter.emit.mock.invocationCallOrder[0],
    );
  });
});
