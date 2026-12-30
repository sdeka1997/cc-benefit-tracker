import { endOfDay, parseISO, startOfDay, format } from 'date-fns';
import type { Benefit, CreditCard } from '../types/index';
import { annualAwardPeriod } from './annualAward';
import { withAccountBenefitRules } from './benefitRules';

/**
 * On a closed card, recurring perks stop. The only things that survive are
 * anniversary benefits that were already issued with an explicit expiry
 * (e.g. a companion certificate) — they last until the expiry of the period
 * that was current when the card was closed, and never roll forward.
 */
export const getClosedCardBenefitExpiry = (benefit: Benefit, closedDate: string): Date | null => {
  void closedDate;
  return benefit.requiresIssuance && benefit.isExpirationSet && benefit.expirationDate ? parseISO(benefit.expirationDate) : null;
};

/** Whether a benefit can still be used, given the card's template and open/closed status. */
export const isBenefitAvailable = (card: CreditCard, benefit: Benefit): boolean => {
  if (benefit.manualOnly || benefit.scheduleOnly) return false;
  if (benefit.offerEndsOn && endOfDay(parseISO(benefit.offerEndsOn)) < new Date()) return false;
  const scheduledEndsOn = withAccountBenefitRules(card, benefit).scheduledEndsOn;
  if (scheduledEndsOn && startOfDay(parseISO(scheduledEndsOn)) <= new Date()) return false;
  if (benefit.startsAfterFirstAnniversary && !annualAwardPeriod(card.details?.openedOn, new Date(), card.details?.anniversaryOn)?.eligible) return false;
  // Only an explicitly assigned annual certificate replaces this year's pending benefit.
  // Welcome awards, unknown legacy origins, and prior years never suppress a renewal.
  const annualPeriod = benefit.annualCardBenefit ? annualAwardPeriod(card.details?.openedOn, new Date(), card.details?.anniversaryOn) : null;
  if (annualPeriod && benefit.annualCardBenefit && !benefit.requiresIssuance && card.benefits.some(existing =>
    existing.id !== benefit.id && existing.requiresIssuance && existing.isExpirationSet && existing.expirationDate && existing.awardSource === 'annual' &&
    existing.annualAwardPeriodStart === format(annualPeriod.start, 'yyyy-MM-dd') &&
    existing.certificateType === benefit.certificateType && existing.certificatePointLimit === benefit.certificatePointLimit
  )) return false;
  if (benefit.requiresIssuance) {
    if (!benefit.isExpirationSet || !benefit.expirationDate) return false;
    if (benefit.issueDate && startOfDay(parseISO(benefit.issueDate)) > new Date()) return false;
    const expiry = parseISO(benefit.expirationDate);
    return Number.isFinite(expiry.getTime()) && endOfDay(expiry) >= startOfDay(new Date());
  }
  if (!card.closedDate) return true;
  const expiry = getClosedCardBenefitExpiry(benefit, card.closedDate);
  return expiry !== null && endOfDay(expiry) >= startOfDay(new Date());
};

/** Wallet configuration includes scheduled perks even before they become usable. */
export const getManagedBenefits = (card: CreditCard): Benefit[] => card.benefits.filter(benefit =>
   !benefit.manualOnly && (isBenefitAvailable(card, benefit) || (!card.closedDate && (benefit.scheduleOnly || benefit.annualCardBenefit)))
);
