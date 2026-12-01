import { randomBytes } from 'node:crypto';

// 256 bits d'entropie, encodés en 43 caractères URL-safe.
export const PICKUP_CODE_LENGTH = 43;

export function generatePickupCode(): string {
  return randomBytes(32).toString('base64url');
}
