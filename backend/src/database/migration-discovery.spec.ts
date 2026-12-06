import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { basename, join } from 'path';
import { globSync } from 'tinyglobby';
import { migrationImplementationGlob } from './migration-discovery';

describe('migration implementation discovery', () => {
  const migrationsDirectory = join(__dirname, '..', 'migrations');

  function relativeGlob(directory: string): string {
    const normalizedDirectory = directory.replace(/\\/g, '/');
    return migrationImplementationGlob(directory).slice(
      normalizedDirectory.length + 1,
    );
  }

  it('includes every existing migration implementation and excludes specs', () => {
    const discovered = globSync(
      relativeGlob(migrationsDirectory),
      { cwd: migrationsDirectory },
    )
      .map((file) => basename(file))
      .sort();
    const expected = readdirSync(migrationsDirectory)
      .filter(
        (file) =>
          /^\d.*\.(ts|js)$/.test(file) &&
          !file.endsWith('.spec.ts') &&
          !file.endsWith('.spec.js'),
      )
      .sort();

    expect(discovered).toEqual(expected);
    expect(discovered).toContain('1796400000000-CreateUserIdentities.ts');
    expect(
      discovered.some(
        (file) => file.endsWith('.spec.ts') || file.endsWith('.spec.js'),
      ),
    ).toBe(false);
  });

  it('supports TypeScript and compiled JavaScript implementations', () => {
    const fixtureDirectory = mkdtempSync(join(tmpdir(), 'late-plate-migrations-'));
    try {
      for (const filename of [
        'ExampleMigration1234567890123.ts',
        'ExampleMigration1234567890123.js',
        'ExampleMigration1234567890123.spec.ts',
        'ExampleMigration1234567890123.spec.js',
      ]) {
        writeFileSync(join(fixtureDirectory, filename), '');
      }

      expect(
        globSync(relativeGlob(fixtureDirectory), { cwd: fixtureDirectory })
          .map((file) => basename(file))
          .sort(),
      ).toEqual([
        'ExampleMigration1234567890123.js',
        'ExampleMigration1234567890123.ts',
      ]);
    } finally {
      rmSync(fixtureDirectory, { recursive: true, force: true });
    }
  });
});
