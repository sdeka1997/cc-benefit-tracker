import { endOfDay, parseISO, startOfDay } from 'date-fns';
import type { Benefit, CreditCard } from '../types/index';
import { isCardClosed, isBeforeOpening } from './accountDates';
import { annualAwardPeriod, hasAnnualAward } from './annualAward';
import { withAccountBenefitRules } from './benefitRules';

/** Whether a benefit can still be used, given the card's template and open/closed status. */
export const isBenefitAvailable = (card: CreditCard, benefit: Benefit, now = new Date()): boolean => {
  if (isBeforeOpening(card, now) || benefit.manualOnly || benefit.scheduleOnly) return false;
  if (benefit.offerEndsOn && endOfDay(parseISO(benefit.offerEndsOn)) < now) return false;
  const scheduledEndsOn = withAccountBenefitRules(card, benefit).scheduledEndsOn;
  if (scheduledEndsOn && startOfDay(parseISO(scheduledEndsOn)) <= now) return false;
  if (benefit.startsAfterFirstAnniversary && !annualAwardPeriod(card.details?.openedOn, now, card.details?.anniversaryOn)?.eligible) return false;
  // Only an explicitly assigned annual certificate replaces this year's pending benefit.
  // Welcome awards, unknown legacy origins, and prior years never suppress a renewal.
  const annualPeriod = benefit.annualCardBenefit ? annualAwardPeriod(card.details?.openedOn, now, card.details?.anniversaryOn) : null;
  if (annualPeriod && !benefit.requiresIssuance && hasAnnualAward(card, benefit, annualPeriod.start)) return false;
  if (benefit.requiresIssuance) {
    if (!benefit.isExpirationSet || !benefit.expirationDate) return false;
    if (benefit.issueDate && startOfDay(parseISO(benefit.issueDate)) > now) return false;
    const expiry = parseISO(benefit.expirationDate);
    return Number.isFinite(expiry.getTime()) && endOfDay(expiry) >= startOfDay(now);
  }
  return !isCardClosed(card, now);
};

export function isExpiredCertificate(benefit: Benefit, now = new Date()): boolean {
  return !!(benefit.requiresIssuance && benefit.certificateType && benefit.isExpirationSet &&
    benefit.expirationDate && endOfDay(parseISO(benefit.expirationDate)) < now);
}

/** Wallet configuration includes scheduled perks even before they become usable. */
export const getManagedBenefits = (card: CreditCard, now = new Date()): Benefit[] => {
  const period = annualAwardPeriod(card.details?.openedOn, now, card.details?.anniversaryOn);
  return card.benefits.filter(benefit => {
    if (benefit.manualOnly) return false;
    if (isBenefitAvailable(card, benefit, now) || isExpiredCertificate(benefit, now)) return true;
    if (isCardClosed(card, now) || benefit.requiresIssuance) return false;
    return benefit.scheduleOnly || (benefit.annualCardBenefit && !period?.eligible);
  });
};

/** The same visibility rule drives dashboard totals and all tracker groupings. */
export const getTrackedBenefits = (card: CreditCard, now = new Date()): Benefit[] => card.benefits.filter(benefit => !benefit.isHidden && isBenefitAvailable(card, benefit, now));
