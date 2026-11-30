const DEFAULT_DELIVERY_FEE = 3;

// Frais fixes lus dans .env (DELIVERY_FEE), jamais dans la requête du client
export function getDeliveryFee(): number {
  const raw = process.env.DELIVERY_FEE;
  if (raw === undefined || raw.trim() === '') {
    return DEFAULT_DELIVERY_FEE;
  }
  const fee = Number(raw);
  return Number.isFinite(fee) && fee >= 0 ? fee : DEFAULT_DELIVERY_FEE;
}