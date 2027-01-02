import { format } from 'date-fns';
import type { Benefit, CreditCard } from '../types/index';
import { normalizeCard } from './migrationUtils';
import { annualAwardPeriod, hasAnnualAward } from './annualAward';
import { savedDate } from './dateUtils';
import { validateAccountWindowChange, validateUsageChanges } from './usageValidation';

export interface BenefitUpdate { benefitId: string; updates: Partial<Benefit>; }
export type BenefitUpdateHandler = (cardId: string, benefitId: string, updates: Partial<Benefit>, additional?: BenefitUpdate[]) => void;

/** Validate every affected grant before returning one atomic account update. */
export function applyBenefitUpdates(raw: CreditCard, changes: BenefitUpdate[]): CreditCard {
  const card = normalizeCard(raw);
  const byId = new Map(changes.map(change => [change.benefitId, change.updates]));
  if (byId.size !== changes.length) throw new Error('A benefit can only be updated once in a batch.');
  for (const id of byId.keys()) {
    if (card.benefits.filter(b => b.id === id).length !== 1) {
      throw new Error('This benefit cannot be identified uniquely. Review duplicate benefits before editing.');
    }
  }

  const benefits = card.benefits.map(benefit => {
    const updates = byId.get(benefit.id);
    if (!updates) return benefit;
    if (updates.id !== undefined && updates.id !== benefit.id) throw new Error('Benefit identifiers cannot be changed.');
    const next = { ...benefit, ...updates };
    if (updates.expirationDate) {
      const expiry = savedDate(updates.expirationDate);
      const issued = savedDate(next.issueDate) ?? savedDate(next.annualAwardPeriodStart);
      if (!expiry || (issued && expiry < issued)) throw new Error('Use a valid expiration on or after issuance.');
      if (benefit.annualCardBenefit && !benefit.requiresIssuance && updates.isExpirationSet) {
        const now = new Date();
        const requestedStart = updates.annualAwardPeriodStart;
        const period = annualAwardPeriod(card.details?.openedOn, savedDate(requestedStart) ?? now, card.details?.anniversaryOn);
        if (!period?.eligible) throw new Error('Confirm the opening date and first anniversary before adding the annual award.');
        const start = format(period.start, 'yyyy-MM-dd');
        if (period.start > now || (requestedStart !== undefined && requestedStart !== start)) {
          throw new Error('The award year no longer matches the account anniversary. Reopen the expiration editor.');
        }
        if (expiry < period.start) throw new Error('This expiration is before the anniversary year being confirmed. Add an older issued certificate separately.');
        if (hasAnnualAward(card, benefit, period.start)) throw new Error('This renewal is already recorded.');
        next.awardSource = 'annual';
        next.annualAwardPeriodStart = start;
      }
    }
    if (updates.usages || updates.expirationDate || updates.totalAmount !== undefined) validateUsageChanges(card, benefit, next);
    next.usedAmount = next.usages.reduce((sum, usage) => sum + usage.amount, 0);
    return next;
  });
  const updated = { ...card, benefits };
  if (changes.some(({ updates }) => updates.expirationDate !== undefined || updates.isExpirationSet !== undefined)) {
    validateAccountWindowChange(card, updated);
  }
  return updated;
}
