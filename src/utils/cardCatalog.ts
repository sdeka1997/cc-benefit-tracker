import { catalogConfiguration } from './catalogConfiguration';
import type { CreditCard } from '../types/index.ts';

/** Create independent accounts; never reuse template benefit IDs or usage arrays. */
export function createCardAccounts(template: CreditCard, count: number): CreditCard[] {
  if (!Number.isInteger(count) || count < 0 || count > 20) throw new RangeError('Choose between 0 and 20 copies.');
  return Array.from({ length: count }, () => ({
    ...structuredClone(template),
    id: crypto.randomUUID(),
    templateId: template.id,
    dataSchemaVersion: 3,
    annualFeeDate: '',
    isAnnualFeeDateSet: false,
    benefits: template.benefits.map(b => ({ ...structuredClone(b), id: crypto.randomUUID(), catalogBaseline: catalogConfiguration(b), usedAmount: 0, usages: [] })),
  }));
}
