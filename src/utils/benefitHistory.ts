import { belongsToAward } from './annualAward';
import { endOfDay, parseISO, startOfDay } from 'date-fns';
import type { Benefit } from '../types/index.ts';
import { getPeriodEndDate, getPeriodStartDate } from './dateUtils.ts';

export function benefitHistory(benefit: Benefit, annualFeeDate: string | undefined, scope: 'period' | 'all', now = new Date()) {
  const periodStart = getPeriodStartDate(benefit, annualFeeDate, now);
  const start = periodStart ? startOfDay(periodStart) : null;
  const periodEnd = getPeriodEndDate(benefit, annualFeeDate, now);
  const end = periodEnd ? endOfDay(periodEnd) : null;
  if (scope === 'period' && benefit.frequency === 'interval' && !benefit.requiresIssuance && end && end < now) return [];
  const usages = scope === 'all' ? benefit.usages : benefit.usages.filter(usage => {
    if (benefit.requiresIssuance) return belongsToAward(benefit, usage);
    const date = parseISO(usage.date);
    return !!start && date >= start && (!end || date <= end);
  });
  return [...usages].sort((a, b) => parseISO(b.date).getTime() - parseISO(a.date).getTime());
}
