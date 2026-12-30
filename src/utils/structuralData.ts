/** Canonical field order avoids false changes when Firestore reorders map keys. */
export function cleanData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(item => item === undefined ? null : cleanData(item));
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, cleanData(item)]));
  return value;
}
export function canonicalJson(value: unknown): string { return JSON.stringify(cleanData(value)) ?? 'undefined'; }

/** Check the envelope before rendering or replacing a wallet; keep malformed raw data intact. */
export function assertWalletShape(value: unknown): asserts value is import('../types/index').CreditCard[] {
  const object = (item: unknown): item is Record<string, unknown> => !!item && typeof item === 'object' && !Array.isArray(item);
  const usage = (item: unknown) => object(item) && typeof item.id === 'string' && typeof item.date === 'string' && typeof item.amount === 'number';
  const benefit = (item: unknown) => object(item) && typeof item.id === 'string' && typeof item.name === 'string' && (item.usages === undefined || (Array.isArray(item.usages) && item.usages.every(usage)));
  const card = (item: unknown) => object(item) && typeof item.id === 'string' && typeof item.name === 'string' && Array.isArray(item.benefits) && item.benefits.every(benefit);
  if (!Array.isArray(value) || !value.every(card)) throw new Error('The saved wallet has an unreadable structure. Its data has not been replaced.');
}
