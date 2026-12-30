import type { CreditCard } from '../types/index.ts';

/** Date-only values are calendar dates. Legacy timestamps retain their existing local interpretation. */
export function parseAnnualFeeDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const iso = feeDateToISO(value);
    return iso ? new Date(iso) : new Date(NaN);
  }
  return new Date(value);
}

export function formatAnnualFeeDate(value: string, options?: Intl.DateTimeFormatOptions): string {
  return parseAnnualFeeDate(value).toLocaleDateString(undefined, options);
}

/** An unconfirmed legacy/template date is not the account's saved fee date. */
export function annualFeeDateInput(card: Pick<CreditCard, 'annualFeeDate' | 'isAnnualFeeDateSet'>): string {
  if (!card.isAnnualFeeDateSet || !card.annualFeeDate) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(card.annualFeeDate) && feeDateToISO(card.annualFeeDate)) return card.annualFeeDate;
  const date = parseAnnualFeeDate(card.annualFeeDate);
  if (!Number.isFinite(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function feeDateToISO(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1000) return null;
  const date = new Date(year, month - 1, day, 12);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date.toISOString();
}

/** Update exactly the account selected, preserving all other accounts and their order. */
export function withAnnualFeeDate(cards: CreditCard[], cardId: string, value: string): CreditCard[] {
  if (!feeDateToISO(value)) return cards;
  // A fee anniversary is a calendar date, not an instant in a timezone.
  return cards.map(card => card.id === cardId ? { ...card, annualFeeDate: value, isAnnualFeeDateSet: true } : card);
}
