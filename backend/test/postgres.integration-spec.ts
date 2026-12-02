import { randomBytes } from 'node:crypto';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { User } from '../src/users/user.entity';
import { UserRole } from '../src/users/user-role.enum';
import { Shop } from '../src/shops/shop.entity';
import { Offer } from '../src/offers/offer.entity';
import { OfferStatus } from '../src/offers/offer-status.enum';
import { OfferType } from '../src/offers/offer-type.enum';
import { OffersService } from '../src/offers/offers.service';
import { OffersExpiryService } from '../src/offers/offers-expiry.service';
import { Reservation } from '../src/reservations/reservation.entity';
import { Delivery } from '../src/deliveries/delivery.entity';
import { Payment } from '../src/payments/payment.entity';
import { Notification } from '../src/notifications/notification.entity';
import { ReservationStatus } from '../src/reservations/reservation-status.enum';
import { ReservationsService } from '../src/reservations/reservations.service';
import { EnableRequiredExtensions1795300000000 } from '../src/migrations/1795300000000-EnableRequiredExtensions';
import { CreateUsersAndShops1795381049635 } from '../src/migrations/1795381049635-CreateUsersAndShops';
import { CreateOffers1795422195507 } from '../src/migrations/1795422195507-CreateOffers';
import { CreateReservations1795422195508 } from '../src/migrations/1795422195508-CreateReservations';
import { CreateFavorites1795562727331 } from '../src/migrations/1795562727331-CreateFavorites';
import { AddDeliveriesAndPayments1796036528011 } from '../src/migrations/1796036528011-AddDeliveriesAndPayments';
import { AddPickupCodeToReservations1796151000000 } from '../src/migrations/1796151000000-AddPickupCodeToReservations';
import { AddIsActiveToUsers1796190000000 } from '../src/migrations/1796190000000-AddIsActiveToUsers';
import { UpgradePickupCodeForQr1796240000000 } from '../src/migrations/1796240000000-UpgradePickupCodeForQr';
import { CreateNotifications1796300000000 } from '../src/migrations/1796300000000-CreateNotifications';
import { AddNotificationIdempotency1796301000000 } from '../src/migrations/1796301000000-AddNotificationIdempotency';

jest.setTimeout(120_000);

const migrationClasses = [
  EnableRequiredExtensions1795300000000,
  CreateUsersAndShops1795381049635,
  CreateOffers1795422195507,
  CreateReservations1795422195508,
  CreateFavorites1795562727331,
  AddDeliveriesAndPayments1796036528011,
  AddPickupCodeToReservations1796151000000,
  AddIsActiveToUsers1796190000000,
  UpgradePickupCodeForQr1796240000000,
  CreateNotifications1796300000000,
  AddNotificationIdempotency1796301000000,
];
const migrationNames = [
  'EnableRequiredExtensions1795300000000',
  'CreateUsersAndShops1795381049635',
  'CreateOffers1795422195507',
  'CreateReservations1795422195508',
  'CreateFavorites1795562727331',
  'AddDeliveriesAndPayments1796036528011',
  'AddPickupCodeToReservations1796151000000',
  'AddIsActiveToUsers1796190000000',
  'UpgradePickupCodeForQr1796240000000',
  'CreateNotifications1796300000000',
  'AddNotificationIdempotency1796301000000',
];

describe('isolated PostgreSQL integration', () => {
  let container: StartedTestContainer | undefined;
  let dataSource: DataSource | undefined;
  let reservationsService: ReservationsService;
  let offersService: OffersService;
  let expiryService: OffersExpiryService;
  let fixtureUserIds: string[] = [];
  let fixtureShopIds: string[] = [];
  let fixtureOfferIds: string[] = [];

  beforeAll(async () => {
    if (process.env.LATE_PLATE_RUN_INTEGRATION_TESTS !== 'true') {
      throw new Error(
        'Integration tests are opt-in. Set LATE_PLATE_RUN_INTEGRATION_TESTS=true to start a disposable PostGIS container.',
      );
    }

    const suffix = randomBytes(12).toString('hex');
    const databaseName = `late_plate_it_${suffix}`;
    const bootstrapDatabase = `late_plate_it_bootstrap_${suffix}`;
    const username = `late_it_${suffix}`;
    const password = randomBytes(32).toString('hex');

    try {
      container = await new GenericContainer('postgis/postgis:16-3.4')
        .withEnvironment({
          POSTGRES_DB: bootstrapDatabase,
          POSTGRES_USER: username,
          POSTGRES_PASSWORD: password,
        })
        .withExposedPorts(5432)
        .withWaitStrategy(
          Wait.forLogMessage(
            /database system is ready to accept connections/,
            2,
          ),
        )
        .withStartupTimeout(120_000)
        .start();
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Could not start the isolated PostGIS test container. Verify that Docker is installed and its daemon is running. No database fallback is permitted. Details: ${detail}`,
      );
    }

    const host = container.getHost();
    const port = container.getMappedPort(5432);
    if (
      !/^late_plate_it_[a-f0-9]{24}$/.test(databaseName) ||
      !/^late_plate_it_bootstrap_[a-f0-9]{24}$/.test(bootstrapDatabase) ||
      !/^late_it_[a-f0-9]{24}$/.test(username) ||
      !Number.isInteger(port) ||
      port < 1 ||
      /supabase|pooler/i.test(host)
    ) {
      await container.stop();
      container = undefined;
      throw new Error(
        'Refusing unsafe integration database connection details.',
      );
    }

    // The PostGIS image initializes POSTGRES_DB with PostGIS in public. Create
    // the actual migration target from template0 so the migration exercises its
    // CREATE EXTENSION statements on a genuinely empty database.
    const bootstrapDataSource = new DataSource({
      type: 'postgres',
      host,
      port,
      username,
      password,
      database: bootstrapDatabase,
      ssl: false,
    });
    try {
      await bootstrapDataSource.initialize();
      const bootstrapIdentity = (await bootstrapDataSource.query(
        'SELECT current_database() AS database, current_user AS username, inet_server_port() AS server_port',
      )) as { database: string; username: string; server_port: number }[];
      if (
        bootstrapIdentity.length !== 1 ||
        bootstrapIdentity[0].database !== bootstrapDatabase ||
        bootstrapIdentity[0].username !== username ||
        Number(bootstrapIdentity[0].server_port) !== 5432
      ) {
        throw new Error(
          'Bootstrap connection does not match the test-owned container.',
        );
      }
      await bootstrapDataSource.query(
        `CREATE DATABASE "${databaseName}" TEMPLATE template0`,
      );
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      await container.stop();
      container = undefined;
      throw new Error(
        `Could not create a fresh isolated integration database inside the test container: ${detail}`,
      );
    } finally {
      if (bootstrapDataSource.isInitialized) {
        await bootstrapDataSource.destroy();
      }
    }

    dataSource = new DataSource({
      type: 'postgres',
      host,
      port,
      username,
      password,
      database: databaseName,
      ssl: false,
      installExtensions: false,
      extra: {
        options: '-c search_path=public,extensions',
        max: 10,
      },
      entities: [User, Shop, Offer, Reservation, Delivery, Payment, Notification],
      migrations: migrationClasses,
      migrationsTableName: 'integration_migrations',
      migrationsRun: false,
      synchronize: false,
      dropSchema: false,
      logging: false,
    });

    try {
      await dataSource.initialize();
      const identity = (await dataSource.query(
        'SELECT current_database() AS database, current_user AS username, inet_server_port() AS server_port',
      )) as { database: string; username: string; server_port: number }[];
      if (
        identity.length !== 1 ||
        identity[0].database !== databaseName ||
        identity[0].username !== username ||
        Number(identity[0].server_port) !== 5432
      ) {
        throw new Error(
          'Connected PostgreSQL identity does not match the test-owned container.',
        );
      }

      const installedBeforeMigrations = (await dataSource.query(
        `SELECT extname FROM pg_extension WHERE extname IN ('uuid-ossp', 'postgis') ORDER BY extname`,
      )) as { extname: string }[];
      expect(installedBeforeMigrations).toEqual([]);

      const completedMigrations = await dataSource.runMigrations({
        transaction: 'all',
      });
      expect(completedMigrations.map((migration) => migration.name)).toEqual(
        migrationNames,
      );
      const extensionRows = (await dataSource.query(
        `SELECT ext.extname, namespace.nspname AS schema
         FROM pg_extension ext
         JOIN pg_namespace namespace ON namespace.oid = ext.extnamespace
         WHERE ext.extname IN ('uuid-ossp', 'postgis')
         ORDER BY ext.extname`,
      )) as { extname: string; schema: string }[];
      expect(extensionRows).toEqual([
        { extname: 'postgis', schema: 'extensions' },
        { extname: 'uuid-ossp', schema: 'extensions' },
      ]);
      const uuidCheck = (await dataSource.query(
        'SELECT uuid_generate_v4() AS id',
      )) as { id: string }[];
      expect(uuidCheck[0].id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
      const spatialCheck = (await dataSource.query(
        `SELECT ST_Distance(
          ST_SetSRID(ST_MakePoint(0, 0), 4326)::geography,
          ST_SetSRID(ST_MakePoint(1, 0), 4326)::geography
        ) AS meters`,
      )) as { meters: number }[];
      expect(Number(spatialCheck[0].meters)).toBeGreaterThan(100_000);
      const geographyColumn = (await dataSource.query(
        `SELECT type_namespace.nspname AS schema
         FROM pg_attribute column_info
         JOIN pg_type column_type ON column_type.oid = column_info.atttypid
         JOIN pg_namespace type_namespace ON type_namespace.oid = column_type.typnamespace
         WHERE column_info.attrelid = 'shops'::regclass
           AND column_info.attname = 'location'
           AND NOT column_info.attisdropped`,
      )) as { schema: string }[];
      expect(geographyColumn).toEqual([{ schema: 'extensions' }]);

      reservationsService = new ReservationsService(
        dataSource.getRepository(Reservation),
        dataSource,
      );
      offersService = new OffersService(
        dataSource.getRepository(Offer),
        dataSource.getRepository(Shop),
        dataSource.getRepository(Reservation),
        dataSource,
        { emit: () => undefined } as never,
      );
      expiryService = new OffersExpiryService(dataSource.getRepository(Offer));
    } catch (error) {
      if (dataSource.isInitialized) await dataSource.destroy();
      dataSource = undefined;
      await container.stop();
      container = undefined;
      throw error;
    }
  });

  beforeEach(() => {
    fixtureUserIds = [];
    fixtureShopIds = [];
    fixtureOfferIds = [];
  });

  afterEach(async () => {
    if (!dataSource?.isInitialized) return;
    if (fixtureOfferIds.length) {
      await dataSource
        .getRepository(Reservation)
        .createQueryBuilder()
        .delete()
        .from(Reservation)
        .where('offer_id IN (:...offerIds)', { offerIds: fixtureOfferIds })
        .execute();
    }
    if (fixtureOfferIds.length) {
      await dataSource.getRepository(Offer).delete({
        id: In(fixtureOfferIds),
      });
    }
    if (fixtureShopIds.length) {
      await dataSource.getRepository(Shop).delete({
        id: In(fixtureShopIds),
      });
    }
    if (fixtureUserIds.length) {
      await dataSource.getRepository(User).delete({
        id: In(fixtureUserIds),
      });
    }
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
    if (container) await container.stop();
  });

  async function createUser(role: UserRole): Promise<User> {
    const users = dataSource!.getRepository(User);
    const user = await users.save(
      users.create({
        email: `${randomBytes(12).toString('hex')}@integration.invalid`,
        passwordHash: 'integration-only-hash',
        fullName: `Integration ${role}`,
        phone: null,
        role,
      }),
    );
    fixtureUserIds.push(user.id);
    return user;
  }

  async function createOffer(
    owner: User,
    options: {
      quantity?: number;
      status?: OfferStatus;
      pickupEnd?: Date;
    } = {},
  ): Promise<{ offer: Offer; shop: Shop }> {
    const shopRepository = dataSource!.getRepository(Shop);
    const shop = await shopRepository.save(
      shopRepository.create({
        owner,
        name: `Integration shop ${randomBytes(4).toString('hex')}`,
        description: null,
        category: null,
        address: 'Test-only address',
        location: null,
        imageUrl: null,
      }),
    );
    fixtureShopIds.push(shop.id);

    const offerRepository = dataSource!.getRepository(Offer);
    const offer = await offerRepository.save(
      offerRepository.create({
        shop,
        type: OfferType.PRODUCT,
        title: 'Integration offer',
        description: null,
        discountedPrice: '2.000',
        originalPrice: '4.000',
        quantityAvailable: options.quantity ?? 5,
        pickupStart:
          options.pickupEnd && options.pickupEnd <= new Date()
            ? new Date(Date.now() - 120_000)
            : new Date(Date.now() + 60_000),
        pickupEnd: options.pickupEnd ?? new Date(Date.now() + 3_600_000),
        diet: null,
        imageUrl: null,
        status: options.status ?? OfferStatus.ACTIVE,
      }),
    );
    fixtureOfferIds.push(offer.id);
    return { offer, shop };
  }

  async function reserve(
    offer: Offer,
    client: User,
    quantity = 1,
  ): Promise<{ id: string; status: ReservationStatus; pickupCode: string | null }> {
    const result = await reservationsService.create(
      { offerId: offer.id, quantity },
      client,
    );
    return result;
  }

  it('serializes simultaneous reservations against limited stock', async () => {
    const merchant = await createUser(UserRole.MERCHANT);
    const { offer } = await createOffer(merchant, { quantity: 2 });
    const clients = await Promise.all(
      Array.from({ length: 8 }, () => createUser(UserRole.CLIENT)),
    );

    const attempts = await Promise.allSettled(
      clients.map((client) => reserve(offer, client)),
    );
    const succeeded = attempts.filter(
      (attempt) => attempt.status === 'fulfilled',
    );
    const rejected = attempts.filter(
      (attempt) => attempt.status === 'rejected',
    );

    expect(succeeded).toHaveLength(2);
    expect(rejected).toHaveLength(6);
    for (const attempt of rejected) {
      expect(attempt.reason).toBeInstanceOf(BadRequestException);
    }

    const savedOffer = await dataSource!.getRepository(Offer).findOneByOrFail({
      id: offer.id,
    });
    const reservations = await dataSource!.getRepository(Reservation).findBy({
      offer: { id: offer.id },
    });
    expect(savedOffer.quantityAvailable).toBe(0);
    expect(savedOffer.status).toBe(OfferStatus.SOLD_OUT);
    expect(reservations).toHaveLength(2);
  });

  it('restores cancelled reservation stock exactly once', async () => {
    const merchant = await createUser(UserRole.MERCHANT);
    const client = await createUser(UserRole.CLIENT);
    const { offer } = await createOffer(merchant, { quantity: 5 });
    const reservation = await reserve(offer, client, 2);

    await reservationsService.remove(reservation.id, client);
    await expect(
      reservationsService.remove(reservation.id, client),
    ).rejects.toBeInstanceOf(BadRequestException);

    const savedOffer = await dataSource!.getRepository(Offer).findOneByOrFail({
      id: offer.id,
    });
    const savedReservation = await dataSource!
      .getRepository(Reservation)
      .findOneByOrFail({ id: reservation.id });
    expect(savedOffer.quantityAvailable).toBe(5);
    expect(savedReservation.status).toBe(ReservationStatus.CANCELLED);
  });

  it('rejects capacity below existing reservations and applies a valid total capacity', async () => {
    const merchant = await createUser(UserRole.MERCHANT);
    const client = await createUser(UserRole.CLIENT);
    const concurrentClient = await createUser(UserRole.CLIENT);
    const { offer } = await createOffer(merchant, { quantity: 5 });
    await reserve(offer, client, 2);

    await expect(
      offersService.update(offer.id, { quantityAvailable: 1 }, merchant),
    ).rejects.toBeInstanceOf(ConflictException);

    await Promise.all([
      offersService.update(offer.id, { quantityAvailable: 6 }, merchant),
      reserve(offer, concurrentClient, 1),
    ]);
    const savedOffer = await dataSource!.getRepository(Offer).findOneByOrFail({
      id: offer.id,
    });
    const reservations = await dataSource!.getRepository(Reservation).findBy({
      offer: { id: offer.id },
      status: In([
        ReservationStatus.PENDING,
        ReservationStatus.CONFIRMED,
        ReservationStatus.COMPLETED,
      ]),
    });
    const reservedQuantity = reservations.reduce(
      (total, reservation) => total + reservation.quantity,
      0,
    );
    expect(savedOffer.quantityAvailable + reservedQuantity).toBe(6);
  });

  it('expires active and sold-out offers without changing reservation history or stock', async () => {
    const merchant = await createUser(UserRole.MERCHANT);
    const client = await createUser(UserRole.CLIENT);
    const active = await createOffer(merchant, {
      quantity: 3,
      pickupEnd: new Date(Date.now() - 60_000),
    });
    const soldOut = await createOffer(merchant, {
      quantity: 0,
      status: OfferStatus.SOLD_OUT,
      pickupEnd: new Date(Date.now() - 60_000),
    });
    const completedReservation = await dataSource!
      .getRepository(Reservation)
      .save(
        dataSource!.getRepository(Reservation).create({
          user: client,
          offer: active.offer,
          quantity: 1,
          unitPrice: '2.000',
          totalPrice: '2.000',
          status: ReservationStatus.COMPLETED,
        }),
      );
    await expiryService.expireOffers();
    await expiryService.expireOffers();

    const expiredActive = await dataSource!
      .getRepository(Offer)
      .findOneByOrFail({
        id: active.offer.id,
      });
    const expiredSoldOut = await dataSource!
      .getRepository(Offer)
      .findOneByOrFail({ id: soldOut.offer.id });
    const preservedReservation = await dataSource!
      .getRepository(Reservation)
      .findOneByOrFail({ id: completedReservation.id });
    expect(expiredActive.status).toBe(OfferStatus.EXPIRED);
    expect(expiredSoldOut.status).toBe(OfferStatus.EXPIRED);
    expect(expiredActive.quantityAvailable).toBe(3);
    expect(expiredSoldOut.quantityAvailable).toBe(0);
    expect(preservedReservation.status).toBe(ReservationStatus.COMPLETED);
  });

  it('cancels pending and confirmed reservations while preserving completed history', async () => {
    const merchant = await createUser(UserRole.MERCHANT);
    const clients = await Promise.all([
      createUser(UserRole.CLIENT),
      createUser(UserRole.CLIENT),
      createUser(UserRole.CLIENT),
    ]);
    const { offer } = await createOffer(merchant, { quantity: 6 });
    const completed = await reserve(offer, clients[0], 1);
    const pending = await reserve(offer, clients[1], 2);
    const confirmed = await reserve(offer, clients[2], 1);

    await reservationsService.updateStatus(
      completed.id,
      { status: ReservationStatus.CONFIRMED },
      merchant,
    );
    await reservationsService.validatePickupQrCode(
      { qrToken: completed.pickupCode! },
      merchant,
    );
    await reservationsService.updateStatus(
      confirmed.id,
      { status: ReservationStatus.CONFIRMED },
      merchant,
    );

    const racingClient = await createUser(UserRole.CLIENT);
    const [cancelResult, reservationResult] = await Promise.allSettled([
      offersService.cancel(offer.id, merchant),
      reserve(offer, racingClient, 1),
    ]);
    expect(cancelResult.status).toBe('fulfilled');
    if (reservationResult.status === 'rejected') {
      expect(reservationResult.reason).toBeInstanceOf(BadRequestException);
    }

    const savedOffer = await dataSource!.getRepository(Offer).findOneByOrFail({
      id: offer.id,
    });
    const statuses = await dataSource!.getRepository(Reservation).findBy({
      offer: { id: offer.id },
    });
    expect(savedOffer.status).toBe(OfferStatus.CANCELLED);
    expect(savedOffer.quantityAvailable).toBe(
      reservationResult.status === 'fulfilled' ? 1 : 2,
    );
    expect(statuses.find(({ id }) => id === completed.id)?.status).toBe(
      ReservationStatus.COMPLETED,
    );
    expect(statuses.find(({ id }) => id === pending.id)?.status).toBe(
      ReservationStatus.CANCELLED,
    );
    expect(statuses.find(({ id }) => id === confirmed.id)?.status).toBe(
      ReservationStatus.CANCELLED,
    );
    expect(
      statuses.some(
        ({ status }) =>
          status === ReservationStatus.PENDING ||
          status === ReservationStatus.CONFIRMED,
      ),
    ).toBe(false);
  });
});
