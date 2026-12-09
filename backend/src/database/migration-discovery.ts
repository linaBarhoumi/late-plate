/** Match migration implementations in source and compiled output, excluding tests. */
export function migrationImplementationGlob(): string {
  return '!(*.spec).{ts,js}';
}
