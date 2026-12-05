import { getMetadataArgsStorage } from 'typeorm';
import { UserIdentity } from './user-identity.entity';

describe('UserIdentity entity', () => {
  it('maps the provider identity fields and unique provider subject key', () => {
    const metadata = getMetadataArgsStorage();
    const table = metadata.tables.find((entry) => entry.target === UserIdentity);
    const columns = metadata.columns.filter(
      (entry) => entry.target === UserIdentity,
    );
    const unique = metadata.uniques.find(
      (entry) => entry.target === UserIdentity,
    );
    const relation = metadata.relations.find(
      (entry) => entry.target === UserIdentity && entry.propertyName === 'user',
    );

    expect(table?.name).toBe('user_identities');
    expect(columns.map((column) => column.propertyName)).toEqual(
      expect.arrayContaining([
        'id',
        'userId',
        'provider',
        'providerSubject',
        'email',
        'createdAt',
        'updatedAt',
      ]),
    );
    expect(unique?.name).toBe('UQ_user_identities_provider_subject');
    expect(unique?.columns).toEqual(['provider', 'providerSubject']);
    expect(relation?.relationType).toBe('many-to-one');
    expect(relation?.options?.onDelete).toBe('CASCADE');
  });
});
