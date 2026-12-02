import { Repository } from 'typeorm';
import { Reservation } from '../reservations/reservation.entity';
import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';
import { Shop } from './shop.entity';
import { ShopsService } from './shops.service';

describe('ShopsService creation notification event', () => {
  it('emits shop.created only after the shop has been inserted', async () => {
    const shop = {
      id: 'shop-id',
      name: 'Bakery',
      description: null,
      category: 'bakery',
      address: 'Main Street, Tunis',
      imageUrl: null,
      owner: { id: 'merchant-id' },
      createdAt: new Date(),
    };
    const query = jest
      .fn()
      .mockResolvedValueOnce([{ id: 'shop-id' }])
      .mockResolvedValueOnce([{ id: 'shop-id', lat: 36.8, lng: 10.1 }]);
    const shopsRepository = {
      query,
      findOne: jest.fn().mockResolvedValue(shop),
    };
    const eventEmitter = { emit: jest.fn() };
    const service = new ShopsService(
      shopsRepository as unknown as Repository<Shop>,
      {} as Repository<Reservation>,
      eventEmitter as never,
    );

    await service.create(
      {
        name: 'Bakery',
        address: 'Main Street, Tunis',
        latitude: 36.8,
        longitude: 10.1,
        category: 'bakery',
      },
      { id: 'merchant-id', role: UserRole.MERCHANT } as User,
    );

    expect(query.mock.invocationCallOrder[0]).toBeLessThan(
      eventEmitter.emit.mock.invocationCallOrder[0],
    );
    expect(eventEmitter.emit).toHaveBeenCalledWith('shop.created', {
      shopId: 'shop-id',
    });
  });
});
