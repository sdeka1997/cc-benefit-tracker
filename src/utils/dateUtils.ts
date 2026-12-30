import { addMonths, addQuarters, addYears, differenceInDays, endOfDay, isAfter, isValid, parseISO, startOfDay, startOfMonth, startOfQuarter, startOfYear, subDays } from 'date-fns';
import type { Benefit } from '../types/index';
import { annualAwardPeriod } from './annualAward';
import { STATUS_COLORS } from '../constants';
export { parseISO, isAfter };

export function savedDate(value?: string): Date | null {
  if (!value || typeof value !== 'string') return null;
  const date = parseISO(value);
  return isValid(date) ? date : null;
}
const intervalMonths = (benefit: Benefit) => Number.isInteger(benefit.resetIntervalMonths) && benefit.resetIntervalMonths! > 0 ? benefit.resetIntervalMonths! : null;

/** Unknown receipt dates remain unknown; expiration is never used to invent issuance. */
export const getPeriodStartDate = (benefit: Benefit, _legacyFeeDate?: string, now = new Date()): Date | null => {
  if (benefit.requiresIssuance) return savedDate(benefit.issueDate) ?? savedDate(benefit.annualAwardPeriodStart);
  if (benefit.startsAfterFirstAnniversary) return annualAwardPeriod(benefit.scheduleOpenedOn, now, benefit.accountAnniversary)?.start ?? null;
  if (benefit.frequency === 'anniversary') {
    const anchor = savedDate(benefit.accountAnniversary);
    // Old recurring records may have an explicit period-end anchor. Preserve it,
    // but never fall back to a fee date or today's date.
    const legacyEnd = benefit.isExpirationSet ? savedDate(benefit.expirationDate) : null;
    if (!anchor && !legacyEnd) return null;
    const months = intervalMonths(benefit) ?? 12;
    let start = startOfDay(anchor ?? addMonths(legacyEnd!, -months));
    while (start > now) start = addMonths(start, -months);
    while (addMonths(start, months) <= now) start = addMonths(start, months);
    return start;
  }
  if (benefit.frequency === 'interval') {
    const dates = benefit.usages.map(usage => savedDate(usage.date)).filter((date): date is Date => !!date && date <= endOfDay(now));
    return dates.length ? new Date(Math.max(...dates.map(date => date.getTime()))) : null;
  }
  switch (benefit.frequency) {
    case 'monthly': return startOfMonth(now);
    case 'quarterly': return startOfQuarter(now);
    case 'semi_annually': return new Date(now.getFullYear(), now.getMonth() < 6 ? 0 : 6, 1);
    case 'annually': return startOfYear(now);
    default: return null;
  }
};

/** Null means no known deadline, not an arbitrary date years in the future. */
export const getPeriodEndDate = (benefit: Benefit, legacyFeeDate?: string, now = new Date()): Date | null => {
  let end: Date | null = null;
  const start = getPeriodStartDate(benefit, legacyFeeDate, now);
  if (benefit.requiresIssuance) end = benefit.isExpirationSet ? savedDate(benefit.expirationDate) : null;
  else if (benefit.annualCardBenefit && benefit.certificateType) end = benefit.isExpirationSet ? savedDate(benefit.expirationDate) : null;
  else if (start) switch (benefit.frequency) {
    case 'monthly': end = subDays(addMonths(start, 1), 1); break;
    case 'quarterly': end = subDays(addQuarters(start, 1), 1); break;
    case 'semi_annually': end = subDays(addMonths(start, 6), 1); break;
    case 'annually': end = subDays(addYears(start, 1), 1); break;
    case 'anniversary': end = subDays(addMonths(start, intervalMonths(benefit) ?? 12), 1); break;
    case 'interval': if (intervalMonths(benefit)) end = subDays(addMonths(start, intervalMonths(benefit)!), 1); break;
  }
  const offerEnd = savedDate(benefit.offerEndsOn);
  const transitionDate = savedDate(benefit.scheduledEndsOn);
  const transitionEnd = transitionDate ? subDays(transitionDate, 1) : null;
  for (const limit of [offerEnd, transitionEnd]) if (limit && (!end || limit < end)) end = limit;
  return end;
};

export const calculateCurrentUsedAmount = (benefit: Benefit, legacyFeeDate?: string, now = new Date()): number => {
  const valid = benefit.usages.filter(usage => Number.isFinite(usage.amount) && usage.amount > 0 && !!savedDate(usage.date) && savedDate(usage.date)! <= endOfDay(now));
  if (benefit.requiresIssuance) return valid.reduce((sum, usage) => sum + usage.amount, 0);
  const start = getPeriodStartDate(benefit, legacyFeeDate, now);
  const end = getPeriodEndDate(benefit, legacyFeeDate, now);
  if (benefit.frequency === 'interval' && end && endOfDay(end) < now) return 0;
  if (!start) return 0;
  return valid.filter(usage => savedDate(usage.date)! >= startOfDay(start) && (!end || savedDate(usage.date)! <= endOfDay(end))).reduce((sum, usage) => sum + usage.amount, 0);
};

export const getDaysRemaining = (benefit: Benefit, legacyFeeDate?: string): number => {
  const end = getPeriodEndDate(benefit, legacyFeeDate);
  return end ? Math.max(0, differenceInDays(endOfDay(end), startOfDay(new Date()))) : Infinity;
};
export const getStatusColor = (days: number, isFullyUsed?: boolean): string => {
  if (isFullyUsed || days <= 7) return STATUS_COLORS.DANGER;
  if (days <= 14) return STATUS_COLORS.WARNING;
  return STATUS_COLORS.SUCCESS;
};
