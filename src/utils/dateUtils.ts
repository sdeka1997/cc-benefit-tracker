import { addDays, addMonths, differenceInCalendarMonths, addQuarters, addYears, differenceInDays, endOfDay, isValid, parseISO, startOfDay, startOfMonth, startOfQuarter, startOfYear, subDays } from 'date-fns';
import type { Benefit } from '../types/index';
import { annualAwardPeriod } from './annualAward';
import { STATUS_COLORS } from '../constants';

export function savedDate(value?: string): Date | null {
  if (!value || typeof value !== 'string') return null;
  const date = parseISO(value);
  return isValid(date) ? date : null;
}
const intervalMonths = (benefit: Benefit) => Number.isInteger(benefit.resetIntervalMonths) && benefit.resetIntervalMonths! > 0 ? benefit.resetIntervalMonths! : null;

/** The account date starts a period. A confirmed legacy deadline ends one. */
export function creditAnchor(benefit: Benefit) {
  const start = savedDate(benefit.accountAnniversary);
  if (start) return { date: start, isEnd: false };
  // parseISO also accepts a bare year or month, which has no known reset day.
  const deadline = benefit.expirationDate;
  if (!benefit.isExpirationSet || !deadline || !/^\d{4}-\d{2}-\d{2}(?:$|T| )/.test(deadline)) return null;
  const end = savedDate(deadline);
  return end ? { date: end, isEnd: true } : null;
}

function creditPeriod(benefit: Benefit, now: Date) {
  const anchor = creditAnchor(benefit);
  if (!anchor) return null;
  const months = intervalMonths(benefit) ?? 12;
  const origin = startOfDay(anchor.date);
  // An opening date is the first eligible day. A saved expiration is the
  // last eligible day. Shift each occurrence independently for leap years.
  const boundary = (offset: number) => addDays(addMonths(origin, offset), anchor.isEnd ? 1 : 0);
  let offset = Math.floor(differenceInCalendarMonths(now, origin) / months) * months;
  if (boundary(offset) > now) offset -= months;
  return { start: boundary(offset), end: subDays(boundary(offset + months), 1) };
}

/** Unknown receipt dates remain unknown; expiration is never used to invent issuance. */
export const getPeriodStartDate = (benefit: Benefit, _legacyFeeDate?: string, now = new Date()): Date | null => {
  if (benefit.requiresIssuance) return savedDate(benefit.issueDate) ?? savedDate(benefit.annualAwardPeriodStart);
  if (benefit.startsAfterFirstAnniversary) return annualAwardPeriod(benefit.scheduleOpenedOn, now, benefit.accountAnniversary)?.start ?? null;
  if (benefit.frequency === 'anniversary') return creditPeriod(benefit, now)?.start ?? null;
  if (benefit.frequency === 'interval') {
    const dates = benefit.usages.filter(usage => Number.isFinite(usage.amount) && usage.amount > 0).map(usage => savedDate(usage.date)).filter((date): date is Date => !!date && date <= endOfDay(now));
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
    case 'anniversary': end = creditPeriod(benefit, now)?.end ?? null; break;
    case 'interval': if (intervalMonths(benefit)) end = subDays(addMonths(start, intervalMonths(benefit)!), 1); break;
  }
  const offerEnd = savedDate(benefit.offerEndsOn);
  const transitionDate = savedDate(benefit.scheduledEndsOn);
  const transitionEnd = transitionDate ? subDays(transitionDate, 1) : null;
  for (const limit of [offerEnd, transitionEnd]) if (limit && (!end || limit < end)) end = limit;
  return end;
};

export const getDaysRemaining = (benefit: Benefit, legacyFeeDate?: string, now = new Date()): number => {
  const end = getPeriodEndDate(benefit, legacyFeeDate, now);
  return end ? Math.max(0, differenceInDays(endOfDay(end), startOfDay(now))) : Infinity;
};
export const getStatusColor = (days: number, isFullyUsed?: boolean): string => {
  if (isFullyUsed || days <= 7) return STATUS_COLORS.DANGER;
  if (days <= 14) return STATUS_COLORS.WARNING;
  return STATUS_COLORS.SUCCESS;
};
