import { OfferStatus } from './offer-status.enum';

export interface OfferAvailability {
  status: OfferStatus;
  isAvailable: boolean;
}

export type OfferAvailabilitySource = {
  status: OfferStatus;
  quantityAvailable: number;
  pickupStart: Date;
  pickupEnd: Date;
};

/** Resolve the public status without mutating persisted offer state. */
export function resolveOfferAvailability(
  offer: OfferAvailabilitySource,
  now: Date = new Date(),
): OfferAvailability {
  let status = offer.status;
  const startTime = offer.pickupStart.getTime();
  const endTime = offer.pickupEnd.getTime();
  const validWindow =
    Number.isFinite(startTime) &&
    Number.isFinite(endTime) &&
    endTime > startTime;

  if (
    (status === OfferStatus.ACTIVE || status === OfferStatus.SOLD_OUT) &&
    Number.isFinite(endTime) &&
    endTime <= now.getTime()
  ) {
    status = OfferStatus.EXPIRED;
  } else if (
    status === OfferStatus.ACTIVE &&
    offer.quantityAvailable <= 0
  ) {
    status = OfferStatus.SOLD_OUT;
  }

  return {
    status,
    isAvailable:
      status === OfferStatus.ACTIVE &&
      offer.quantityAvailable > 0 &&
      validWindow &&
      endTime > now.getTime(),
  };
}
