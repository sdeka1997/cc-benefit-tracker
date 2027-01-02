import { belongsToAward } from './annualAward';
import { isBeforeOpening } from './accountDates';
import { canonicalJson } from './structuralData';
import { RESET_FREQUENCIES } from '../types/index';
import { addMonths, endOfDay, startOfDay } from 'date-fns';
import type { Benefit, CreditCard } from '../types/index';
import { creditAnchor, getPeriodEndDate, getPeriodStartDate, savedDate } from './dateUtils';
import { benefitDateNeeded, withAccountBenefitRules } from './benefitRules';
import { isBenefitAvailable } from './cardStatus';
import { isBiltCash } from './cashBalances';

function outsideAccountWindow(card: CreditCard, benefit: Benefit, day: Date) {
  if (isBeforeOpening(card, day)) return 'The redemption date is before this account or award was available.';
  const closed = savedDate(card.closedDate);
  if (closed && !benefit.requiresIssuance && day >= startOfDay(closed)) return 'This recurring benefit stopped when the card was closed.';
  const transition = savedDate(benefit.scheduledEndsOn);
  if (transition && day >= startOfDay(transition)) return 'This benefit was no longer available on that date.';
}

// Recheck the same recorded purchases under both schedules. Ignore unrelated
// legacy errors, but never introduce a new conflict by editing account dates.
export function validateAccountWindowChange(before: CreditCard, after: CreditCard) {
  const lifetimeChanged = before.closedDate !== after.closedDate || before.details?.openedOn !== after.details?.openedOn;
  if (lifetimeChanged) {
    const opening = savedDate(after.details?.openedOn);
    const closing = savedDate(after.closedDate);
    if (opening && closing && startOfDay(opening) > startOfDay(closing)) {
      throw new Error('The closing date cannot precede the opening date.');
    }
  }
  for (const benefit of after.benefits) {
    if (!benefit.usages.length) continue;
    // Keep the same ledger and catalog rules, but compare the actual saved
    // dates on each side, including legacy period ends edited in the tracker.
    const saved = before.benefits.find(item => item.id === benefit.id);
    const prior = withAccountBenefitRules(before, {
      ...benefit, expirationDate: saved?.expirationDate, isExpirationSet: saved?.isExpirationSet,
    });
    let moved = false;
    if (benefit.frequency === 'anniversary' && !benefit.requiresIssuance && !benefit.annualCardBenefit) {
      const oldAnchor = creditAnchor(prior);
      const newAnchor = creditAnchor(benefit);
      moved = !!newAnchor && (oldAnchor?.isEnd !== newAnchor.isEnd || oldAnchor.date.getTime() !== newAnchor.date.getTime());
    }
    if (!lifetimeChanged && !moved && prior.scheduledEndsOn === benefit.scheduledEndsOn) continue;
    for (const usage of benefit.usages) {
      const day = savedDate(usage.date);
      if (!day || !Number.isFinite(usage.amount) || usage.amount <= 0) continue;
      const excluded = outsideAccountWindow(after, benefit, day) && !outsideAccountWindow(before, prior, day);
      if (excluded) {
        throw new Error(`These account dates exclude a recorded use of ${benefit.name} on ${usage.date.slice(0, 10)}. Review the entry or the dates.`);
      }
      if (moved) {
        const others = benefit.usages.filter(item => item.id !== usage.id);
        const conflict = periodLimitError({ ...benefit, usages: others }, day, usage.amount);
        if (conflict && !periodLimitError({ ...prior, usages: others }, day, usage.amount)) {
          throw new Error(`The new anniversary puts recorded uses of ${benefit.name} over the limit in the period containing ${usage.date.slice(0, 10)}. Review the entries or the anniversary.`);
        }
      }
    }
  }
}

/** One gate for every newly recorded redemption, including cash allocations. */
export function validateBenefitUsage(card: CreditCard, benefit: Benefit, amount: number, date: string, now = new Date()): void {
  const day = savedDate(date);
  if (!day || !Number.isFinite(amount) || amount <= 0) throw new Error('Enter a valid positive amount and date.');
  if (!RESET_FREQUENCIES.includes(benefit.frequency)) throw new Error('Confirm the reset schedule before recording use.');
  if (benefit.usages.some(usage => !savedDate(usage.date) || !Number.isFinite(usage.amount) || usage.amount <= 0)) throw new Error('Review the invalid saved history before recording another use.');
  if (!Number.isFinite(benefit.totalAmount) || benefit.totalAmount <= 0) throw new Error('Confirm the benefit allowance before recording use.');
  if (startOfDay(day) > startOfDay(now)) throw new Error('A redemption cannot be recorded in the future.');
  if (benefitDateNeeded(benefit) || benefit.manualOnly || benefit.scheduleOnly) throw new Error('Confirm this benefit and its required dates before recording use.');
  const units = benefit.unit && benefit.unit !== '$';
  if (units && !Number.isInteger(amount)) throw new Error('Use a whole number of certificates or passes.');
  if (!units && Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7) throw new Error('Enter currency amounts to the nearest cent.');
  const accountError = outsideAccountWindow(card, benefit, day);
  if (accountError) throw new Error(accountError);
  const issued = savedDate(benefit.issueDate);
  const cycle = savedDate(benefit.annualAwardPeriodStart);
  for (const minimum of [issued, cycle]) if (minimum && startOfDay(day) < startOfDay(minimum)) throw new Error('The redemption date is before this account or award was available.');
  const actualExpiry = benefit.requiresIssuance ? savedDate(benefit.expirationDate) : null;
  if (benefit.requiresIssuance && (!benefit.isExpirationSet || !actualExpiry)) throw new Error('Add the actual certificate expiration before recording use.');
  if (actualExpiry && startOfDay(day) > endOfDay(actualExpiry)) throw new Error('The redemption date is after this award expired.');
  if (benefit.earnedMonth && date.slice(0, 7) < benefit.earnedMonth) throw new Error('This cash had not been earned in the selected month.');
  const offerEnd = savedDate(benefit.offerEndsOn);
  if (offerEnd && day > endOfDay(offerEnd)) throw new Error('This benefit was no longer available on that date.');
  if (benefit.frequency === 'interval' && !benefit.requiresIssuance) {
    const months = benefit.resetIntervalMonths;
    if (!months || !Number.isInteger(months) || months <= 0) throw new Error('Confirm the reimbursement interval first.');
    for (const usage of benefit.usages) {
      const previous = savedDate(usage.date);
      if (previous && usage.amount > 0 && startOfDay(day) < addMonths(startOfDay(previous), months) && startOfDay(previous) < addMonths(startOfDay(day), months)) throw new Error('An application reimbursement is already recorded within this eligibility interval.');
    }
  }
  const limitError = periodLimitError(benefit, day, amount);
  if (limitError) throw new Error(limitError);
  // Closed-card issued certificates remain usable until their own expiration.
  if (!benefit.requiresIssuance && !isBenefitAvailable(card, benefit) && !savedDate(card.closedDate) && !offerEnd && !savedDate(benefit.scheduledEndsOn)) throw new Error('This benefit is not available.');
}

function periodLimitError(benefit: Benefit, day: Date, amount: number) {
  const start = getPeriodStartDate(benefit, undefined, day);
  const end = getPeriodEndDate(benefit, undefined, day);
  const usages = benefit.usages.filter(usage => {
    const existing = savedDate(usage.date);
    // The overlap check above already rejects every use within an application
    // reimbursement's interval. Older eligible intervals do not consume it.
    if (benefit.frequency === 'interval' && !benefit.requiresIssuance) return false;
    if (benefit.requiresIssuance) return belongsToAward(benefit, usage);
    return existing && usage.amount > 0 && start && existing >= startOfDay(start) && (!end || existing <= endOfDay(end));
  });
  if (benefit.redemptionMode === 'single_use' && usages.length) return 'This coupon has already been used in that period.';
  const total = usages.reduce((sum, usage) => sum + usage.amount, 0);
  if (Math.round((total + amount) * 100) > Math.round(benefit.totalAmount * 100)) return 'The amount exceeds the remaining benefit balance.';
}

/** Local edits and sync merges must enforce the same limits without revalidating unrelated legacy history. */
export function validateUsageChanges(card: CreditCard, before: Benefit | undefined, next: Benefit): void {
  if (before && isBiltCash(next) && next.totalAmount < before.totalAmount) {
    const used = next.usages.reduce((cents, usage) => cents + (Number.isFinite(usage.amount) && usage.amount > 0 ? Math.round(usage.amount * 100) : 0), 0);
    if (used > Math.round(next.totalAmount * 100)) throw new Error('This balance change would leave recorded Bilt Cash redemptions uncovered.');
  }
  const previous = new Map((before?.usages ?? []).map(usage => [usage.id, usage]));
  if (previous.size !== (before?.usages?.length ?? 0) || new Set(next.usages.map(usage => usage.id)).size !== next.usages.length) {
    throw new Error('Review duplicate history entries before editing this benefit.');
  }
  const expiry = next.requiresIssuance && next.expirationDate !== before?.expirationDate
    ? savedDate(next.expirationDate) : null;
  const unchanged: Benefit['usages'] = [];
  const changed: Benefit['usages'] = [];
  for (const usage of next.usages) {
    const date = savedDate(usage.date);
    if (expiry && date && date > endOfDay(expiry)) throw new Error('Expiration cannot be earlier than a recorded redemption.');
    if (canonicalJson(previous.get(usage.id)) === canonicalJson(usage)) unchanged.push(usage);
    else changed.push(usage);
  }
  const checked = { ...next, usages: unchanged };
  for (const usage of changed) {
    validateBenefitUsage(card, checked, usage.amount, usage.date);
    checked.usages.push(usage);
  }
}
