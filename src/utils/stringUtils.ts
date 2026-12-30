import type { Benefit, CreditCard } from '../types/index';

/** Display the product name; the issuer is rendered in its own line. */
export const getDisplayCardName = (cardName: string, issuer: string) => {
  const aliases: Record<string, string[]> = {
    'american express': ['American Express', 'Amex'],
    'bank of america': ['Bank of America', 'BofA', 'BoA'],
    'capital one': ['Capital One', 'Cap1'],
  };
  const name = cardName.trim().replace(/\s*\(.*\)$/, '');
  // “Discover it” is the product's brand, not a redundant bank prefix.
  if (/^Discover it\b/i.test(name)) return name;
  const prefixes = aliases[issuer.toLowerCase()] ?? [issuer];
  const prefix = prefixes.find(value => value && name.toLowerCase().startsWith(`${value.toLowerCase()} `));
  return prefix ? name.slice(prefix.length).trimStart() : name;
};

export const getCardTitle = (card: CreditCard): string =>
  card.details?.nickname?.trim() || getDisplayCardName(card.name, card.issuer);

export const validLastFour = (value: string): boolean => /^\d{4}$/.test(value);
export const accountSuffix = (lastFour?: string): string => lastFour && validLastFour(lastFour) ? ` (...${lastFour})` : '';

/** Personal account labels distinguish copies throughout benefit tracking. */
export const getCardLabel = (card: CreditCard): string => {
  const name = getCardTitle(card);
  return name + accountSuffix(card.details?.lastFour);
};

/** One type-then-value title format, shared by single benefits and grouped awards. */
export function getAwardTitle(benefit: Benefit, quantity = 1): string {
  const points = benefit.certificatePointLimit;
  const limit = points ? points % 1000 === 0 ? `${points / 1000}K` : points.toLocaleString('en-US') : null;
  if (benefit.certificateType === 'companion_award') return `Companion ${quantity > 1 ? 'Awards' : 'Award'}${limit ? ` · ${limit} points` : ''}`;
  if (benefit.certificateType === 'companion_fare') return `Companion Fare${benefit.certificateCashPrice !== undefined ? ` · $${benefit.certificateCashPrice}` : ''}`;
  if (benefit.certificateType === 'nightly_upgrade') return `Nightly Upgrade ${quantity > 1 ? 'Awards' : 'Award'}`;
  if (benefit.certificateType === 'free_night') return `Free Night ${quantity > 1 ? 'Awards' : 'Award'}${limit ? ` · ${limit} points` : ''}`;
  return benefit.name;
}
