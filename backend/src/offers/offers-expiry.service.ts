import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { Offer } from './offer.entity';
import { OfferStatus } from './offer-status.enum';

@Injectable()
export class OffersExpiryService {
  private readonly logger = new Logger(OffersExpiryService.name);

  constructor(
    @InjectRepository(Offer)
    private readonly offersRepository: Repository<Offer>,
  ) {}

  // Toutes les minutes : les offres actives dont le créneau est fini passent à "expired"
  @Cron(CronExpression.EVERY_MINUTE)
  async expireOffers(): Promise<void> {
    const result = await this.offersRepository.update(
      { status: OfferStatus.ACTIVE, pickupEnd: LessThan(new Date()) },
      { status: OfferStatus.EXPIRED },
    );

    if (result.affected) {
      this.logger.log(`${result.affected} offre(s) passée(s) à expired`);
    }
  }
}