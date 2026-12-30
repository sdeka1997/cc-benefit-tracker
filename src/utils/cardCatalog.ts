import { ENTRY_LIMITS } from '../constants';
import { WALLET_SCHEMA_VERSION } from '../types/index';
import { catalogConfiguration } from './catalogConfiguration';
import type { CreditCard } from '../types/index.ts';

/** Create independent accounts; never reuse template benefit IDs or usage arrays. */
export function createCardAccounts(template: CreditCard, count: number): CreditCard[] {
  if (!Number.isInteger(count) || count < 0 || count > ENTRY_LIMITS.cardCopies) throw new RangeError(`Choose between 0 and ${ENTRY_LIMITS.cardCopies} copies.`);
  return Array.from({ length: count }, () => ({
    ...structuredClone(template),
    id: crypto.randomUUID(),
    templateId: template.id,
    dataSchemaVersion: WALLET_SCHEMA_VERSION,
    annualFeeDate: '',
    isAnnualFeeDateSet: false,
    benefits: template.benefits.map(b => ({ ...structuredClone(b), id: crypto.randomUUID(), catalogBaseline: catalogConfiguration(b), usedAmount: 0, usages: [] })),
  }));
}

/** The picker sends selections, never a replacement snapshot of an existing wallet. */
export function createSelectedCardAccounts(catalog: CreditCard[], quantities: Record<string, number>): CreditCard[] {
  return Object.entries(quantities).flatMap(([id, count]) => {
    const template = catalog.find(card => card.id === id);
    if (!template) throw new Error('The selected card is no longer in the catalog.');
    return createCardAccounts(template, count);
  });
}
