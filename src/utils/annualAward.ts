import { addYears, differenceInCalendarDays, isValid, parseISO, startOfDay } from 'date-fns';
import type { Benefit, BenefitUsage, CreditCard } from '../types/index';

/** Clamp Feb 29 only in non-leap years. Never reuse the shortened occurrence as the anchor. */
export function anniversaryInYear(anchor: Date, year: number) {
  return addYears(startOfDay(anchor), year - anchor.getFullYear());
}

// Map a corrected month/day to the closest occurrence, including corrections
// across New Year. Prefer the same calendar year in a tie.
function nearestAnniversary(anchor: Date, reference: Date) {
  const year = reference.getFullYear();
  const distance = (date: Date) => Math.abs(differenceInCalendarDays(date, reference));
  return [year, year - 1, year + 1].map(y => anniversaryInYear(anchor, y))
    .reduce((closest, date) => distance(date) < distance(closest) ? date : closest);
}

export function annualAwardPeriod(openedOn: string | undefined, now = new Date(), anniversaryOn?: string) {
  if (!openedOn || !/^\d{4}-\d{2}-\d{2}$/.test(openedOn)) return null;
  const opening = parseISO(openedOn);
  if (!isValid(opening)) return null;
  const override = anniversaryOn && parseISO(anniversaryOn);
  const anchor = override && isValid(override) ? override : opening;
  const firstAward = nearestAnniversary(anchor, addYears(opening, 1));
  const today = startOfDay(now);
  const eligible = today >= firstAward;
  const year = eligible
    ? today.getFullYear() - Number(anniversaryInYear(anchor, today.getFullYear()) > today)
    : firstAward.getFullYear();
  return { eligible, firstAward, start: anniversaryInYear(anchor, year), end: anniversaryInYear(anchor, year + 1) };
}

// Preserve original IDs and old history on upgraded schedules. A redemption
// predating this specific issuance cannot spend it or be undone from its tile.
export function belongsToAward(benefit: Benefit, usage: BenefitUsage) {
  const cycle = benefit.annualAwardPeriodStart && parseISO(benefit.annualAwardPeriodStart);
  return !cycle || !isValid(cycle) || parseISO(usage.date) >= startOfDay(cycle);
}

/** An issuer date correction within a renewal year does not mint another award. */
export function hasAnnualAward(card: CreditCard, schedule: Benefit, start: Date) {
  return card.benefits.some(item =>
    item.id !== schedule.id && item.requiresIssuance && item.isExpirationSet && item.expirationDate &&
    item.awardSource === 'annual' && item.annualAwardPeriodStart &&
    nearestAnniversary(start, parseISO(item.annualAwardPeriodStart)).getFullYear() === start.getFullYear() &&
    (item.catalogBenefitId && schedule.catalogBenefitId
      ? item.catalogBenefitId === schedule.catalogBenefitId
      : item.certificateType === schedule.certificateType && item.certificatePointLimit === schedule.certificatePointLimit)
  );
}
