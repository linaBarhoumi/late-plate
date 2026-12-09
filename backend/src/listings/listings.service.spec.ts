import { Repository } from 'typeorm';
import { Offer } from '../offers/offer.entity';
import { OfferStatus } from '../offers/offer-status.enum';
import { OfferType } from '../offers/offer-type.enum';
import { ListingSort } from './listing-filters.dto';
import { ListingsService } from './listings.service';

const now = new Date();

describe('ListingsService sorting', () => {
  const offers = [
    makeOffer('newest', '2', new Date(now.getTime() - 1_000)),
    makeOffer('middle', '1', new Date(now.getTime() - 2_000)),
    makeOffer('oldest', '2', new Date(now.getTime() - 3_000)),
  ];
  let service: ListingsService;
  let queryBuilder: Record<string, jest.Mock>;
  let repository: { createQueryBuilder: jest.Mock; query: jest.Mock };

  beforeEach(() => {
    queryBuilder = {
      innerJoinAndSelect: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue(offers),
    };
    repository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
      query: jest.fn().mockResolvedValue([
        { id: 'shop-newest', km: '5' },
        { id: 'shop-middle', km: '1' },
        { id: 'shop-oldest', km: '2' },
      ]),
    };
    service = new ListingsService(repository as unknown as Repository<Offer>);
  });

  it('sorts by discounted price ascending, then by creation date descending', async () => {
    const result = await service.findAll(undefined, undefined, {
      sort: ListingSort.PRICE_ASC,
    });

    expect(result.map((listing) => listing.id)).toEqual([
      'middle',
      'newest',
      'oldest',
    ]);
  });

  it('sorts by discounted price descending, then by creation date descending', async () => {
    const result = await service.findAll(undefined, undefined, {
      sort: ListingSort.PRICE_DESC,
    });

    expect(result.map((listing) => listing.id)).toEqual([
      'newest',
      'oldest',
      'middle',
    ]);
  });

  it('keeps the existing creation-date order when sort is omitted and no location is given', async () => {
    const result = await service.findAll();

    expect(result.map((listing) => listing.id)).toEqual([
      'newest',
      'middle',
      'oldest',
    ]);
  });

  it('uses distance to break equal-price ties when coordinates are given', async () => {
    const result = await service.findAll(36.8, 10.1, {
      sort: ListingSort.PRICE_ASC,
    });

    expect(result.map((listing) => listing.id)).toEqual([
      'middle',
      'oldest',
      'newest',
    ]);
  });

  it('only lists offers of merchants whose account is active', async () => {
    await service.findAll();

    expect(queryBuilder.where).toHaveBeenCalledWith('offer.status = :status', {
      status: OfferStatus.ACTIVE,
    });
    expect(queryBuilder.innerJoin).toHaveBeenCalledWith('shop.owner', 'owner');
    expect(queryBuilder.andWhere).toHaveBeenCalledWith('owner.isActive = true');
    expect(queryBuilder.andWhere).toHaveBeenCalledWith('offer.quantityAvailable > 0');
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'offer.pickupEnd > :now',
      expect.objectContaining({ now: expect.any(Date) }),
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'offer.pickupStart < offer.pickupEnd',
    );
  });

  it('applies validated chatbot filters and a maximum result limit in the listing query', async () => {
    const createdAfter = new Date('2026-03-05T23:00:00.000Z');
    const createdBefore = new Date('2026-03-06T23:00:00.000Z');
    await service.findAll(undefined, undefined, {
      createdAfter,
      createdBefore,
      diet: 'vegetarian',
      category: 'bakery',
      maxPrice: 8,
      sort: ListingSort.PRICE_ASC,
    }, 5);

    expect(queryBuilder.andWhere).toHaveBeenCalledWith('offer.createdAt >= :createdAfter', { createdAfter });
    expect(queryBuilder.andWhere).toHaveBeenCalledWith('offer.createdAt < :createdBefore', { createdBefore });
    expect(queryBuilder.andWhere).toHaveBeenCalledWith('LOWER(offer.diet) = LOWER(:diet)', { diet: 'vegetarian' });
    expect(queryBuilder.andWhere).toHaveBeenCalledWith('LOWER(shop.category) = LOWER(:category)', { category: 'bakery' });
    expect(queryBuilder.andWhere).toHaveBeenCalledWith('offer.discountedPrice <= :maxPrice', { maxPrice: 8 });
    expect(queryBuilder.take).toHaveBeenCalledWith(5);
  });

  it('returns the pickup availability deadline as an ISO timestamp', async () => {
    const result = await service.findAll();

    expect(result[0].pickupEnd).toBe(offers[0].pickupEnd.toISOString());
    expect(Number.isNaN(Date.parse(result[0].pickupEnd))).toBe(false);
  });

  it('queries discounted, available offers closing within 24 hours independently of Explore filters', async () => {
    await service.findFlashDeals();

    expect(queryBuilder.where).toHaveBeenCalledWith('offer.status = :status', {
      status: OfferStatus.ACTIVE,
    });
    expect(queryBuilder.andWhere).toHaveBeenCalledWith('owner.isActive = true');
    expect(queryBuilder.andWhere).toHaveBeenCalledWith('offer.quantityAvailable > 0');
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'offer.pickupEnd > :now',
      expect.objectContaining({ now: expect.any(Date) }),
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'offer.pickupEnd <= :windowEnd',
      expect.objectContaining({ windowEnd: expect.any(Date) }),
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'offer.originalPrice > offer.discountedPrice',
    );
    expect(queryBuilder.orderBy).toHaveBeenCalledWith('offer.pickupEnd', 'ASC');
    expect(queryBuilder.take).toHaveBeenCalledWith(4);
  });

  it('excludes expired, sold-out and non-discounted offers from Flash Deals', async () => {
    const eligible = makeOffer('eligible', '2', new Date(now.getTime() - 1_000));
    const expired = {
      ...makeOffer('expired', '2', new Date(now.getTime() - 2_000)),
      pickupEnd: new Date(now.getTime() - 1),
    };
    const soldOut = {
      ...makeOffer('sold-out', '2', new Date(now.getTime() - 3_000)),
      quantityAvailable: 0,
    };
    const notDiscounted = {
      ...makeOffer('not-discounted', '5', new Date(now.getTime() - 4_000)),
      originalPrice: '5',
    };
    queryBuilder.getMany.mockResolvedValue([
      eligible,
      expired,
      soldOut,
      notDiscounted,
    ]);

    const result = await service.findFlashDeals();

    expect(result.map((listing) => listing.id)).toEqual(['eligible']);
  });
});

function makeOffer(id: string, discountedPrice: string, createdAt: Date): Offer {
  const pickupStart = new Date(now.getTime() - 60_000);
  return {
    id,
    shop: {
      id: `shop-${id}`,
      name: `Shop ${id}`,
      address: 'Tunis',
      imageUrl: null,
      category: 'bakery',
    } as Offer['shop'],
    type: OfferType.PRODUCT,
    title: `Offer ${id}`,
    description: null,
    discountedPrice,
    originalPrice: '5',
    quantityAvailable: 1,
    pickupStart,
    pickupEnd: new Date(now.getTime() + 60_000),
    diet: null,
    imageUrl: null,
    status: OfferStatus.ACTIVE,
    createdAt,
  };
}
