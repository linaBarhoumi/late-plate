import { LessThan, Repository } from 'typeorm';
import { Offer } from './offer.entity';
import { OfferStatus } from './offer-status.enum';
import { OffersExpiryService } from './offers-expiry.service';

describe('OffersExpiryService', () => {
  it('expires active and sold-out offers without changing stock or reservations', async () => {
    const offersRepository = {
      update: jest.fn().mockResolvedValue({ affected: 2 }),
    };
    const service = new OffersExpiryService(
      offersRepository as unknown as Repository<Offer>,
    );

    await service.expireOffers();

    const [criteria, changes] = offersRepository.update.mock.calls[0];
    expect(criteria.status).toEqual(
      expect.objectContaining({ _type: 'in', _value: [OfferStatus.ACTIVE, OfferStatus.SOLD_OUT] }),
    );
    expect(criteria.pickupEnd).toBeInstanceOf(Object);
    expect(changes).toEqual({ status: OfferStatus.EXPIRED });
    expect(criteria.pickupEnd).toEqual(LessThan(expect.any(Date)));
  });

  it('is safe to run repeatedly because it only targets active/sold-out offers', async () => {
    const offersRepository = {
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const service = new OffersExpiryService(
      offersRepository as unknown as Repository<Offer>,
    );

    await service.expireOffers();
    await service.expireOffers();

    expect(offersRepository.update).toHaveBeenCalledTimes(2);
    expect(offersRepository.update.mock.calls[0][1]).toEqual({
      status: OfferStatus.EXPIRED,
    });
    expect(offersRepository.update.mock.calls[1][1]).toEqual({
      status: OfferStatus.EXPIRED,
    });
  });
});
