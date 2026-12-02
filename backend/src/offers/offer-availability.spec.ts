import { Offer } from './offer.entity';
import { OfferStatus } from './offer-status.enum';
import { resolveOfferAvailability } from './offer-availability';
import { DataSource, Repository } from 'typeorm';
import { Reservation } from '../reservations/reservation.entity';
import { Shop } from '../shops/shop.entity';
import { OffersService } from './offers.service';

describe('resolveOfferAvailability', () => {
  const now = new Date('2030-06-15T12:00:00.000Z');
  const offer = (status: OfferStatus, changes: Partial<Offer> = {}) =>
    ({
      status,
      quantityAvailable: 4,
      pickupStart: new Date('2030-06-15T13:00:00.000Z'),
      pickupEnd: new Date('2030-06-15T14:00:00.000Z'),
      ...changes,
    }) as Offer;

  it('marks an active offer with stock and a valid future end as reservable', () => {
    expect(resolveOfferAvailability(offer(OfferStatus.ACTIVE), now)).toEqual({
      status: OfferStatus.ACTIVE,
      isAvailable: true,
    });
  });

  it('keeps a sold-out offer unavailable', () => {
    expect(resolveOfferAvailability(offer(OfferStatus.SOLD_OUT), now)).toEqual({
      status: OfferStatus.SOLD_OUT,
      isAvailable: false,
    });
  });

  it('keeps a persisted expired offer expired even if its dates are future', () => {
    expect(resolveOfferAvailability(offer(OfferStatus.EXPIRED), now)).toEqual({
      status: OfferStatus.EXPIRED,
      isAvailable: false,
    });
  });

  it('keeps a cancelled offer unavailable', () => {
    expect(resolveOfferAvailability(offer(OfferStatus.CANCELLED), now)).toEqual({
      status: OfferStatus.CANCELLED,
      isAvailable: false,
    });
  });

  it('reports an active offer as expired when pickupEnd has passed before the cron runs', () => {
    expect(
      resolveOfferAvailability(
        offer(OfferStatus.ACTIVE, {
          pickupStart: new Date('2030-06-15T10:00:00.000Z'),
          pickupEnd: new Date('2030-06-15T11:00:00.000Z'),
        }),
        now,
      ),
    ).toEqual({ status: OfferStatus.EXPIRED, isAvailable: false });
  });

  it('does not report an invalid pickup window as available', () => {
    expect(
      resolveOfferAvailability(
        offer(OfferStatus.ACTIVE, {
          pickupStart: new Date('2030-06-15T14:00:00.000Z'),
          pickupEnd: new Date('2030-06-15T13:00:00.000Z'),
        }),
        now,
      ).isAvailable,
    ).toBe(false);
  });
});

describe('OffersService detail availability', () => {
  it('exposes an effective expired status for an active offer after pickupEnd', async () => {
    const offer = {
      id: 'offer-id',
      status: OfferStatus.ACTIVE,
      type: 'product',
      title: 'Bread basket',
      description: null,
      discountedPrice: '2.000',
      originalPrice: '5.000',
      quantityAvailable: 3,
      pickupStart: new Date(Date.now() - 2 * 60_000),
      pickupEnd: new Date(Date.now() - 60_000),
      diet: null,
      imageUrl: null,
      createdAt: new Date(),
      shop: {
        id: 'shop-id',
        name: 'Bakery',
        address: 'Main Street',
        description: null,
        category: null,
        imageUrl: null,
      },
    } as Offer;
    const offersRepository = {
      findOne: jest.fn().mockResolvedValue(offer),
      query: jest.fn().mockResolvedValue([{ lat: '36.8', lng: '10.1' }]),
    };
    const service = new OffersService(
      offersRepository as unknown as Repository<Offer>,
      {} as Repository<Shop>,
      {} as Repository<Reservation>,
      {} as DataSource,
      {} as never,
    );

    const detail = await service.findOne('offer-id');

    expect(detail.status).toBe(OfferStatus.EXPIRED);
    expect(detail.isAvailable).toBe(false);
  });
});
