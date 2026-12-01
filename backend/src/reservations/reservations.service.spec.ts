import { BadRequestException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { Delivery } from '../deliveries/delivery.entity';
import { DeliveryStatus } from '../deliveries/delivery-status.enum';
import { Offer } from '../offers/offer.entity';
import { OfferStatus } from '../offers/offer-status.enum';
import { Payment } from '../payments/payment.entity';
import { PaymentMethod } from '../payments/payment-method.enum';
import { PaymentStatus } from '../payments/payment-status.enum';
import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';
import { FulfillmentType } from './fulfillment-type.enum';
import { Reservation } from './reservation.entity';
import { ReservationStatus } from './reservation-status.enum';
import { ReservationsService } from './reservations.service';


// Faux QueryBuilder : toutes les méthodes de chaînage renvoient le builder,
// seules getOne / getMany / execute renvoient une valeur.
function createBuilder(results: { getOne?: unknown; getMany?: unknown[] } = {}) {
  const methods: Record<string, jest.Mock> = {};
  const terminals: Record<string, jest.Mock> = {
    getOne: jest.fn().mockResolvedValue(results.getOne ?? null),
    getMany: jest.fn().mockResolvedValue(results.getMany ?? []),
    execute: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  const builder: Record<string, jest.Mock> = new Proxy(
    {} as Record<string, jest.Mock>,
    {
      get: (_target, property) => {
        if (typeof property !== 'string' || property === 'then') {
          return undefined;
        }
        if (property in terminals) {
          return terminals[property];
        }
        if (!methods[property]) {
          methods[property] = jest.fn(() => builder);
        }
        return methods[property];
      },
    },
  );
  return { builder, methods, terminals };
}

// Monte le service avec une transaction simulée.
function setup(options: {
  offer: Offer;
  reservationsRepository: Record<string, jest.Mock>;
  delivery?: unknown; // résultat du verrou sur la livraison (annulation)
  payments?: unknown[]; // lignes lues par GET (détails)
  deliveries?: unknown[]; // lignes lues par GET (détails)
}) {
  const offerRepository = {
    findOne: jest.fn().mockResolvedValue(options.offer),
    save: jest.fn(async (entity) => entity),
  };
  const deliveryLookup = createBuilder({ getOne: options.delivery ?? null });
  const deliveriesRepository = {
    create: jest.fn((entity) => entity),
    save: jest.fn(async (entity) => entity),
    createQueryBuilder: jest.fn(() => deliveryLookup.builder),
  };
  const paymentsRepository = {
    create: jest.fn((entity) => entity),
    save: jest.fn(async (entity) => entity),
  };
  // Mises à jour en masse (livraisons / paiements)
  const writeBuilder = createBuilder();
  const manager = {
    getRepository: (entity: unknown) => {
      if (entity === Offer) return offerRepository;
      if (entity === Delivery) return deliveriesRepository;
      if (entity === Payment) return paymentsRepository;
      return options.reservationsRepository;
    },
    createQueryBuilder: jest.fn(() => writeBuilder.builder),
  };
  const detailsPayments = createBuilder({ getMany: options.payments ?? [] });
  const detailsDeliveries = createBuilder({
    getMany: options.deliveries ?? [],
  });
  const dataSource = {
    transaction: jest.fn(async (callback) => callback(manager)),
    getRepository: (entity: unknown) => ({
      createQueryBuilder: jest.fn(() =>
        entity === Payment ? detailsPayments.builder : detailsDeliveries.builder,
      ),
    }),
  };
  const service = new ReservationsService(
    options.reservationsRepository as unknown as Repository<Reservation>,
    dataSource as unknown as DataSource,
  );

  return {
    service,
    offerRepository,
    deliveriesRepository,
    paymentsRepository,
    writeBuilder,
  };
}

describe('ReservationsService stock handling', () => {
  it('decrements stock when creating a reservation under the offer lock', async () => {
    const offer = {
      id: 'offer-id',
      status: OfferStatus.ACTIVE,
      pickupStart: new Date(Date.now() + 1_000),
      pickupEnd: new Date(Date.now() + 3_600_000),
      discountedPrice: '2.000',
      quantityAvailable: 5,
    } as Offer;
    const reservation = {
      id: 'reservation-id',
      quantity: 2,
      unitPrice: '2.000',
      totalPrice: '4.000',
      status: ReservationStatus.PENDING,
      fulfillmentType: FulfillmentType.PICKUP,
      createdAt: new Date('2026-11-26T12:00:00.000Z'),
      user: { id: 'client-id', fullName: 'Client Name' },
      offer: {
        id: 'offer-id',
        title: 'Bread basket',
        pickupStart: new Date(Date.now() + 1_000),
        pickupEnd: offer.pickupEnd,
        shop: { id: 'shop-id', name: 'Shop', owner: { id: 'merchant-id' } },
      },
    };
    const reservationsRepository = {
      create: jest.fn((entity) => entity),
      save: jest.fn().mockResolvedValue({ id: 'reservation-id' }),
      findOne: jest.fn().mockResolvedValue(reservation),
    };
    const { service, offerRepository, deliveriesRepository, paymentsRepository } =
      setup({
        offer,
        reservationsRepository,
        payments: [
          {
            reservation: { id: 'reservation-id' },
            method: PaymentMethod.CASH,
            status: PaymentStatus.PENDING,
            amount: '4.000',
            paidAt: null,
          },
        ],
      });

    const result = await service.create(
      { offerId: 'offer-id', quantity: 2 },
      { id: 'client-id', role: UserRole.CLIENT } as User,
    );

    expect(offerRepository.findOne).toHaveBeenCalledWith({
      where: { id: 'offer-id' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(offer.quantityAvailable).toBe(3);
    expect(reservationsRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ quantity: 2, status: ReservationStatus.PENDING }),
    );
    expect(reservationsRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        pickupCode: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      }),
    );
    // Retrait en magasin payé en espèces par défaut : pas de livraison
    expect(deliveriesRepository.save).not.toHaveBeenCalled();
    expect(paymentsRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        method: PaymentMethod.CASH,
        amount: '4.000',
        status: PaymentStatus.PENDING,
      }),
    );
    expect(result.totalPrice).toBe(4);
    expect(result.delivery).toBeNull();
    expect(result.payment).toEqual({
      method: PaymentMethod.CASH,
      status: PaymentStatus.PENDING,
      amount: 4,
      paidAt: null,
    });
    expect(result.amountToPay).toBe(4);
  });

  it('adds the delivery fee and creates a delivery when delivery is chosen', async () => {
    const previousFee = process.env.DELIVERY_FEE;
    process.env.DELIVERY_FEE = '3';
    try {
      const offer = {
        id: 'offer-id',
        status: OfferStatus.ACTIVE,
        pickupStart: new Date(Date.now() + 1_000),
        pickupEnd: new Date(Date.now() + 3_600_000),
        discountedPrice: '2.000',
        quantityAvailable: 5,
      } as Offer;
      const reservation = {
        id: 'reservation-id',
        quantity: 2,
        unitPrice: '2.000',
        totalPrice: '4.000',
        status: ReservationStatus.PENDING,
        fulfillmentType: FulfillmentType.DELIVERY,
        createdAt: new Date('2026-11-26T12:00:00.000Z'),
        user: { id: 'client-id', fullName: 'Client Name' },
        offer: {
          id: 'offer-id',
          title: 'Bread basket',
          pickupStart: new Date(Date.now() + 1_000),
          pickupEnd: offer.pickupEnd,
          shop: { id: 'shop-id', name: 'Shop', owner: { id: 'merchant-id' } },
        },
      };
      const reservationsRepository = {
        create: jest.fn((entity) => entity),
        save: jest.fn().mockResolvedValue({ id: 'reservation-id' }),
        findOne: jest.fn().mockResolvedValue(reservation),
      };
      const { service, deliveriesRepository, paymentsRepository } = setup({
        offer,
        reservationsRepository,
        payments: [
          {
            reservation: { id: 'reservation-id' },
            method: PaymentMethod.CARD,
            status: PaymentStatus.PENDING,
            amount: '7.000',
            paidAt: null,
          },
        ],
        deliveries: [
          {
            reservation: { id: 'reservation-id' },
            status: DeliveryStatus.REQUESTED,
            deliveryAddress: '12 rue de Tunis',
            deliveryFee: '3.000',
          },
        ],
      });

      const result = await service.create(
        {
          offerId: 'offer-id',
          quantity: 2,
          fulfillmentType: FulfillmentType.DELIVERY,
          deliveryAddress: '12 rue de Tunis',
          paymentMethod: PaymentMethod.CARD,
        },
        { id: 'client-id', role: UserRole.CLIENT } as User,
      );

      expect(deliveriesRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          deliveryAddress: '12 rue de Tunis',
          deliveryFee: '3.000',
          status: DeliveryStatus.REQUESTED,
        }),
      );
      expect(reservationsRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ pickupCode: null }),
      );
      expect(paymentsRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          method: PaymentMethod.CARD,
          amount: '7.000',
          status: PaymentStatus.PENDING,
        }),
      );
      // Les frais ne sont pas inclus dans le total du panier
      expect(result.totalPrice).toBe(4);
      expect(result.deliveryFee).toBe(3);
      expect(result.amountToPay).toBe(7);
      expect(result.delivery).toEqual({
        status: DeliveryStatus.REQUESTED,
        address: '12 rue de Tunis',
        fee: 3,
      });
    } finally {
      if (previousFee === undefined) {
        delete process.env.DELIVERY_FEE;
      } else {
        process.env.DELIVERY_FEE = previousFee;
      }
    }
  });

  it('rejects a delivery reservation without an address', async () => {
    const offer = {
      id: 'offer-id',
      status: OfferStatus.ACTIVE,
      pickupStart: new Date(Date.now() + 1_000),
      pickupEnd: new Date(Date.now() + 3_600_000),
      discountedPrice: '2.000',
      quantityAvailable: 5,
    } as Offer;
    const reservationsRepository = {
      create: jest.fn((entity) => entity),
      save: jest.fn(),
      findOne: jest.fn(),
    };
    const { service, offerRepository } = setup({ offer, reservationsRepository });

    await expect(
      service.create(
        {
          offerId: 'offer-id',
          quantity: 1,
          fulfillmentType: FulfillmentType.DELIVERY,
        },
        { id: 'client-id', role: UserRole.CLIENT } as User,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(offerRepository.save).not.toHaveBeenCalled();
    expect(reservationsRepository.save).not.toHaveBeenCalled();
  });

  it.each([
    OfferStatus.SOLD_OUT,
    OfferStatus.EXPIRED,
    OfferStatus.CANCELLED,
  ])('rejects reservation creation for a %s offer', async (status) => {
    const now = Date.now();
    const offer = {
      id: 'offer-id',
      status,
      pickupStart: new Date(now + 60_000),
      pickupEnd: new Date(now + 3_600_000),
      discountedPrice: '2.000',
      quantityAvailable: status === OfferStatus.SOLD_OUT ? 0 : 5,
    } as Offer;
    const reservationsRepository = {
      create: jest.fn((entity) => entity),
      save: jest.fn(),
    };
    const { service, offerRepository } = setup({ offer, reservationsRepository });

    await expect(
      service.create(
        { offerId: 'offer-id', quantity: 1 },
        { id: 'client-id', role: UserRole.CLIENT } as User,
      ),
    ).rejects.toThrow();
    expect(offerRepository.save).not.toHaveBeenCalled();
    expect(reservationsRepository.save).not.toHaveBeenCalled();
  });

  it('rejects an active offer after pickupEnd even before persisted expiry', async () => {
    const now = Date.now();
    const offer = {
      id: 'offer-id',
      status: OfferStatus.ACTIVE,
      pickupStart: new Date(now - 2 * 60_000),
      pickupEnd: new Date(now - 60_000),
      discountedPrice: '2.000',
      quantityAvailable: 5,
    } as Offer;
    const reservationsRepository = {
      create: jest.fn((entity) => entity),
      save: jest.fn(),
    };
    const { service, offerRepository } = setup({ offer, reservationsRepository });

    await expect(
      service.create(
        { offerId: 'offer-id', quantity: 1 },
        { id: 'client-id', role: UserRole.CLIENT } as User,
      ),
    ).rejects.toThrow('Cette offre a expiré');
    expect(offerRepository.save).not.toHaveBeenCalled();
    expect(reservationsRepository.save).not.toHaveBeenCalled();
  });

  it('restores stock once when the owning client cancels a reservation', async () => {
    const offer = {
      id: 'offer-id',
      status: OfferStatus.ACTIVE,
      pickupEnd: new Date(Date.now() + 3_600_000),
      quantityAvailable: 4,
    } as Offer;
    const reservation = {
      id: 'reservation-id',
      quantity: 2,
      status: ReservationStatus.PENDING,
      user: { id: 'client-id' },
      offer: { id: 'offer-id' },
    } as Reservation;
    const reservationsRepository = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce({
          ...reservation,
          user: { id: 'client-id' },
          offer: { id: 'offer-id' },
        })
        .mockResolvedValueOnce(reservation),
      save: jest.fn(async (entity) => entity),
    };
    const { service, offerRepository, writeBuilder } = setup({
      offer,
      reservationsRepository,
    });

    await service.remove('reservation-id', {
      id: 'client-id',
      role: UserRole.CLIENT,
    } as User);

    expect(offerRepository.findOne).toHaveBeenCalledWith({
      where: { id: 'offer-id' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(offer.quantityAvailable).toBe(6);
    expect(reservation.status).toBe(ReservationStatus.CANCELLED);
    expect(offerRepository.save).toHaveBeenCalledTimes(1);
    expect(reservationsRepository.save).toHaveBeenCalledTimes(1);
    // livraisons, paiements en attente, paiements encaissés
    expect(writeBuilder.terminals.execute).toHaveBeenCalledTimes(3);
  });

  it('refuses to cancel a reservation whose delivery is already picked up', async () => {
    const offer = {
      id: 'offer-id',
      status: OfferStatus.ACTIVE,
      pickupEnd: new Date(Date.now() + 3_600_000),
      quantityAvailable: 4,
    } as Offer;
    const reservation = {
      id: 'reservation-id',
      quantity: 2,
      status: ReservationStatus.CONFIRMED,
      user: { id: 'client-id' },
      offer: { id: 'offer-id' },
    } as Reservation;
    const reservationsRepository = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce({
          ...reservation,
          user: { id: 'client-id' },
          offer: { id: 'offer-id' },
        })
        .mockResolvedValueOnce(reservation),
      save: jest.fn(async (entity) => entity),
    };
    const { service, offerRepository, writeBuilder } = setup({
      offer,
      reservationsRepository,
      delivery: { status: DeliveryStatus.PICKED_UP },
    });

    await expect(
      service.remove('reservation-id', {
        id: 'client-id',
        role: UserRole.CLIENT,
      } as User),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(offer.quantityAvailable).toBe(4);
    expect(offerRepository.save).not.toHaveBeenCalled();
    expect(reservationsRepository.save).not.toHaveBeenCalled();
    expect(writeBuilder.terminals.execute).not.toHaveBeenCalled();
  });

  it.each([OfferStatus.EXPIRED, OfferStatus.CANCELLED])(
    'does not restore stock when cancelling a reservation on a %s offer',
    async (offerStatus) => {
      const offer = {
        id: 'offer-id',
        status: offerStatus,
        pickupEnd: new Date(Date.now() + 3_600_000),
        quantityAvailable: 4,
      } as Offer;
      const reservation = {
        id: 'reservation-id',
        quantity: 2,
        status: ReservationStatus.PENDING,
        user: { id: 'client-id' },
        offer: { id: 'offer-id' },
      } as Reservation;
      const reservationsRepository = {
        findOne: jest
          .fn()
          .mockResolvedValueOnce({
            ...reservation,
            user: { id: 'client-id' },
            offer: { id: 'offer-id' },
          })
          .mockResolvedValueOnce(reservation),
        save: jest.fn(async (entity) => entity),
      };
      const { service, offerRepository } = setup({
        offer,
        reservationsRepository,
      });

      await service.remove('reservation-id', {
        id: 'client-id',
        role: UserRole.CLIENT,
      } as User);

      expect(offer.quantityAvailable).toBe(4);
      expect(offerRepository.save).not.toHaveBeenCalled();
      expect(reservation.status).toBe(ReservationStatus.CANCELLED);
      expect(reservationsRepository.save).toHaveBeenCalledTimes(1);
    },
  );

  it.each([OfferStatus.EXPIRED, OfferStatus.CANCELLED])(
    'does not restore stock through merchant status cancellation on a %s offer',
    async (offerStatus) => {
      const offer = {
        id: 'offer-id',
        status: offerStatus,
        pickupEnd: new Date(Date.now() + 3_600_000),
        quantityAvailable: 4,
      } as Offer;
      const reservationRecord = {
        id: 'reservation-id',
        quantity: 2,
        unitPrice: '2.000',
        totalPrice: '4.000',
        createdAt: new Date('2026-11-26T12:00:00.000Z'),
        status: ReservationStatus.PENDING,
        user: { id: 'client-id', fullName: 'Client Name' },
        offer: {
          id: 'offer-id',
          title: 'Bread basket',
          pickupStart: new Date(Date.now() + 1_000),
          pickupEnd: offer.pickupEnd,
          shop: { id: 'shop-id', name: 'Shop', owner: { id: 'merchant-id' } },
        },
      };
      const lockedReservation = {
        ...reservationRecord,
        user: undefined,
        offer: { id: 'offer-id' },
      };
      const responseReservation = {
        ...reservationRecord,
        status: ReservationStatus.CANCELLED,
      };
      const reservationsRepository = {
        findOne: jest
          .fn()
          .mockResolvedValueOnce(reservationRecord)
          .mockResolvedValueOnce(lockedReservation)
          .mockResolvedValueOnce(responseReservation),
        save: jest.fn(async (entity) => entity),
      };
      const { service, offerRepository, writeBuilder } = setup({
        offer,
        reservationsRepository,
      });

      await service.updateStatus(
        'reservation-id',
        { status: ReservationStatus.CANCELLED },
        { id: 'merchant-id', role: UserRole.MERCHANT } as User,
      );

      expect(offer.quantityAvailable).toBe(4);
      expect(offerRepository.save).not.toHaveBeenCalled();
      expect(lockedReservation.status).toBe(ReservationStatus.CANCELLED);
      expect(reservationsRepository.save).toHaveBeenCalledTimes(1);
      expect(writeBuilder.terminals.execute).toHaveBeenCalledTimes(3);
    },
  );

  describe('completing a reservation', () => {
    function completionFixtures(fulfillmentType: FulfillmentType) {
      const offer = {
        id: 'offer-id',
        status: OfferStatus.ACTIVE,
        pickupEnd: new Date(Date.now() + 3_600_000),
        quantityAvailable: 4,
      } as Offer;
      const reservationRecord = {
        id: 'reservation-id',
        quantity: 2,
        unitPrice: '2.000',
        totalPrice: '4.000',
        createdAt: new Date('2026-11-26T12:00:00.000Z'),
        status: ReservationStatus.CONFIRMED,
        fulfillmentType,
        user: { id: 'client-id', fullName: 'Client Name' },
        offer: {
          id: 'offer-id',
          title: 'Bread basket',
          pickupStart: new Date(Date.now() - 1_000),
          pickupEnd: offer.pickupEnd,
          shop: { id: 'shop-id', name: 'Shop', owner: { id: 'merchant-id' } },
        },
      };
      const lockedReservation = {
        ...reservationRecord,
        user: undefined,
        offer: { id: 'offer-id' },
      };
      const responseReservation = {
        ...reservationRecord,
        status: ReservationStatus.COMPLETED,
      };
      const reservationsRepository = {
        findOne: jest
          .fn()
          .mockResolvedValueOnce(reservationRecord)
          .mockResolvedValueOnce(lockedReservation)
          .mockResolvedValueOnce(responseReservation),
        save: jest.fn(async (entity) => entity),
      };
      return { offer, lockedReservation, reservationsRepository };
    }

    const merchantUser = { id: 'merchant-id', role: UserRole.MERCHANT } as User;

    it('requires the pickup QR token instead of allowing manual completion', async () => {
      const { offer, lockedReservation, reservationsRepository } =
        completionFixtures(FulfillmentType.PICKUP);
      const { service, writeBuilder } = setup({ offer, reservationsRepository });

      await expect(
        service.updateStatus(
          'reservation-id',
          { status: ReservationStatus.COMPLETED },
          merchantUser,
        ),
      ).rejects.toThrow('QR code');

      expect(lockedReservation.status).toBe(ReservationStatus.CONFIRMED);
      expect(reservationsRepository.save).not.toHaveBeenCalled();
      expect(writeBuilder.terminals.execute).not.toHaveBeenCalled();
    });

    it('does not let the merchant complete a delivery reservation', async () => {
      const { offer, reservationsRepository } = completionFixtures(
        FulfillmentType.DELIVERY,
      );
      const { service, writeBuilder } = setup({ offer, reservationsRepository });

      await expect(
        service.updateStatus(
          'reservation-id',
          { status: ReservationStatus.COMPLETED },
          merchantUser,
        ),
      ).rejects.toThrow('terminée par le livreur');

      expect(reservationsRepository.save).not.toHaveBeenCalled();
      expect(writeBuilder.terminals.execute).not.toHaveBeenCalled();
    });
  });
});
