import { belongsToAward } from './annualAward';
import { endOfDay, startOfDay } from 'date-fns';
import type { Benefit, BenefitUsage } from '../types/index';
import { getPeriodEndDate, getPeriodStartDate, savedDate } from './dateUtils';

function validUsages(benefit: Benefit, now: Date): BenefitUsage[] {
  return benefit.usages.filter(usage => {
    const date = savedDate(usage.date);
    return Number.isFinite(usage.amount) && usage.amount > 0 && date && date <= endOfDay(now);
  });
}
function total(benefit: Benefit, usages: BenefitUsage[]): number {
  const amount = usages.reduce((sum, usage) => sum + usage.amount, 0);
  return !benefit.unit || benefit.unit === '$' ? Math.round(amount * 100) / 100 : amount;
}

/** Raw history stays intact; invalid and future entries cannot inflate a displayed total. */
export function calculateLifetimeUsedAmount(benefit: Benefit, now = new Date()): number {
  return total(benefit, validUsages(benefit, now));
}

export function calculateCurrentUsedAmount(benefit: Benefit, legacyFeeDate?: string, now = new Date()): number {
  const usages = validUsages(benefit, now);
  if (benefit.requiresIssuance) return total(benefit, usages.filter(usage => belongsToAward(benefit, usage)));
  const start = getPeriodStartDate(benefit, legacyFeeDate, now);
  const end = getPeriodEndDate(benefit, legacyFeeDate, now);
  if (!start || (benefit.frequency === 'interval' && end && endOfDay(end) < now)) return 0;
  return total(benefit, usages.filter(usage => {
    const date = savedDate(usage.date)!;
    return date >= startOfDay(start) && (!end || date <= endOfDay(end));
  }));
}
