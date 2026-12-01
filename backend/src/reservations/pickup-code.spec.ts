import {
  PICKUP_CODE_LENGTH,
  generatePickupCode,
} from './pickup-code';

describe('pickup code', () => {
  it('generates a URL-safe 256-bit token of the expected length', () => {
    for (let i = 0; i < 200; i += 1) {
      const code = generatePickupCode();
      expect(code).toHaveLength(PICKUP_CODE_LENGTH);
      expect(code).toMatch(/^[A-Za-z0-9_-]{43}$/);
    }
  });

  it('generates different codes', () => {
    const codes = new Set(
      Array.from({ length: 200 }, () => generatePickupCode()),
    );
    expect(codes.size).toBe(200);
  });

});
