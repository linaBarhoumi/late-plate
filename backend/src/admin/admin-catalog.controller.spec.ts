import { Repository } from 'typeorm';
import { Offer } from '../offers/offer.entity';
import { Shop } from '../shops/shop.entity';
import { User } from '../users/user.entity';
import { AdminCatalogController } from './admin-catalog.controller';
import { AdminCatalogService } from './admin-catalog.service';
import { ListAdminShopsDto } from './dto/admin-catalog.dto';

describe('AdminCatalogController shops', () => {
  it('marks the admin shops response as non-cacheable', () => {
    const headers = Reflect.getMetadata('__headers__', AdminCatalogController.prototype.listShops);
    expect(headers).toContainEqual({ name: 'Cache-Control', value: 'no-store' });
  });
});

describe('AdminCatalogService shops', () => {
  it('returns the paginated envelope without exposing the merchant email', async () => {
    const shop = {
      id: 'shop-id', name: 'Test bakery', category: 'bakery', description: 'Bread',
      address: 'Tunis', imageUrl: null, createdAt: new Date('2026-12-01T12:00:00Z'),
      owner: { id: 'owner-id', fullName: 'Shop Owner', email: 'private@example.test', isActive: true },
    } as unknown as Shop;
    const query = {
      innerJoinAndSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[shop], 1]),
    };
    const shopsRepository = { createQueryBuilder: jest.fn().mockReturnValue(query) };
    const service = new AdminCatalogService(
      shopsRepository as unknown as Repository<Shop>,
      {} as Repository<Offer>,
    );

    const result = await service.listShops({ page: 1, limit: 20 } as ListAdminShopsDto);

    expect(shopsRepository.createQueryBuilder).toHaveBeenCalledWith('shop');
    expect(query.skip).toHaveBeenCalledWith(0);
    expect(query.take).toHaveBeenCalledWith(20);
    expect(result).toMatchObject({ items: [{ id: 'shop-id', owner: { id: 'owner-id', fullName: 'Shop Owner', isActive: true } }], total: 1, page: 1, limit: 20 });
    expect(result.items[0].owner).not.toHaveProperty('email');
  });
});
