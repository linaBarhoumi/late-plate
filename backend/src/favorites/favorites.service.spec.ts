import { Repository } from 'typeorm';
import { ListingsService } from '../listings/listings.service';
import { Offer } from '../offers/offer.entity';
import { OfferStatus } from '../offers/offer-status.enum';
import { OfferType } from '../offers/offer-type.enum';
import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';
import { Favorite } from './favorite.entity';
import { FavoritesService } from './favorites.service';

describe('FavoritesService availability responses', () => {
  it('retains unavailable favorites and reports their status', async () => {
    const offer = {
      id: 'offer-id',
      status: OfferStatus.CANCELLED,
      type: OfferType.PRODUCT,
      title: 'Saved bread bundle',
      description: null,
      discountedPrice: '2.000',
      originalPrice: '5.000',
      quantityAvailable: 3,
      pickupStart: new Date(Date.now() + 60_000),
      pickupEnd: new Date(Date.now() + 3_600_000),
      diet: null,
      imageUrl: null,
      createdAt: new Date(),
      shop: {
        id: 'shop-id',
        name: 'Bakery',
        address: 'Main Street',
        imageUrl: null,
      },
    } as Offer;
    const favoritesRepository = {
      find: jest.fn().mockResolvedValue([{ offer }]),
    };
    const listingsService = new ListingsService({} as Repository<Offer>);
    const service = new FavoritesService(
      favoritesRepository as unknown as Repository<Favorite>,
      {} as Repository<Offer>,
      listingsService,
    );

    const favorites = await service.findAll({
      id: 'user-id',
      role: UserRole.CLIENT,
    } as User);

    expect(favorites).toHaveLength(1);
    expect(favorites[0]).toEqual(
      expect.objectContaining({
        id: 'offer-id',
        status: OfferStatus.CANCELLED,
        isAvailable: false,
      }),
    );
  });
});
