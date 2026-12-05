import { getMetadataArgsStorage } from 'typeorm';
import { User } from './user.entity';

describe('User entity', () => {
  it('declares passwordHash as a nullable varchar column', () => {
    const passwordHash = getMetadataArgsStorage().columns.find(
      (column) => column.target === User && column.propertyName === 'passwordHash',
    );

    expect(passwordHash?.options).toMatchObject({
      name: 'password_hash',
      type: 'varchar',
      nullable: true,
    });
  });
});
