import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, Repository } from 'typeorm';
import { Offer } from './offer.entity';
import { OfferStatus } from './offer-status.enum';

@Injectable()
export class OffersExpiryService {
  private readonly logger = new Logger(OffersExpiryService.name);

  constructor(
    @InjectRepository(Offer)
    private readonly offersRepository: Repository<Offer>,
  ) {}

  // Every minute: ended active or sold-out offers become expired.
  @Cron(CronExpression.EVERY_MINUTE)
  async expireOffers(): Promise<void> {
    const now = new Date();
    const result = await this.offersRepository.update(
      {
        status: In([OfferStatus.ACTIVE, OfferStatus.SOLD_OUT]),
        pickupEnd: LessThan(now),
      },
      { status: OfferStatus.EXPIRED },
    );

    if (result.affected) {
      this.logger.log(`${result.affected} offre(s) passée(s) à expired`);
    }
  }
}
