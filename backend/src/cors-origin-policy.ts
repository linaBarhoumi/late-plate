const BUILT_IN_ORIGINS = new Set([
  'http://localhost',
  'https://localhost',
  'capacitor://localhost',
  'ionic://localhost',
]);

const LOCAL_DEVELOPMENT_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/;

/**
 * Creates an exact-origin allowlist from CORS_ORIGIN while preserving the
 * existing local and Capacitor origins. No wildcard matching is performed.
 */
export function createCorsOriginPolicy(configuredOrigins = ''): (origin?: string) => boolean {
  const configured = new Set(
    configuredOrigins
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  );

  return (origin?: string): boolean => {
    // Non-browser requests do not carry Origin and are not governed by CORS.
    if (origin === undefined) return true;
    return LOCAL_DEVELOPMENT_ORIGIN.test(origin)
      || BUILT_IN_ORIGINS.has(origin)
      || configured.has(origin);
  };
}
