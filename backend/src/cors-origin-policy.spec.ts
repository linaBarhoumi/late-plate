import { createCorsOriginPolicy } from './cors-origin-policy';

describe('CORS origin policy', () => {
  const productionOrigin = 'https://late-plate.vercel.app';
  const previewOrigin = 'https://late-plate-bg1bxfs6y-linabarhoumi1998-1950s-projects.vercel.app';

  it('allows only the exact configured production and Preview origins', () => {
    const allowOrigin = createCorsOriginPolicy(`${productionOrigin}, ${previewOrigin}`);

    expect(allowOrigin(productionOrigin)).toBe(true);
    expect(allowOrigin(previewOrigin)).toBe(true);
    expect(allowOrigin('https://late-plate-other.vercel.app')).toBe(false);
    expect(allowOrigin('https://evil.example')).toBe(false);
  });

  it('preserves the existing local and Capacitor origins', () => {
    const allowOrigin = createCorsOriginPolicy();

    expect(allowOrigin('http://localhost:4200')).toBe(true);
    expect(allowOrigin('http://127.0.0.1:8100')).toBe(true);
    expect(allowOrigin('capacitor://localhost')).toBe(true);
    expect(allowOrigin('ionic://localhost')).toBe(true);
    expect(allowOrigin('https://localhost')).toBe(true);
    expect(allowOrigin('https://another-app.vercel.app')).toBe(false);
  });

  it('does not treat a wildcard entry as an origin pattern', () => {
    const allowOrigin = createCorsOriginPolicy('*');

    expect(allowOrigin('https://unlisted.example')).toBe(false);
  });

  it('does not reject non-browser requests without an Origin header', () => {
    expect(createCorsOriginPolicy()()).toBe(true);
  });
});
