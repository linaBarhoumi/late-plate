import { join } from 'path';

/** Match migration implementations in source and compiled output, excluding tests. */
export function migrationImplementationGlob(directory: string): string {
  return join(directory, '!(*.spec).{ts,js}').replace(/\\/g, '/');
}
