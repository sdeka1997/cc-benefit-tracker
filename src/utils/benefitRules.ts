import { isValid, parseISO } from 'date-fns';
import type { Benefit, CreditCard } from '../types/index';
import { creditAnchor, savedDate } from './dateUtils';

function needsAccountAnniversary(benefit: Benefit) {
  return benefit.frequency === 'anniversary' && !benefit.requiresIssuance && !benefit.scheduleOnly && !creditAnchor(benefit);
}

export function accountAnniversary(card: CreditCard): string | undefined {
  const value = card.details?.anniversaryOn || card.details?.openedOn;
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value)) ? value : undefined;
}

/** Add account context without manufacturing dates or rewriting saved expirations. */
export function withAccountBenefitRules(card: CreditCard, benefit: Benefit): Benefit {
  const anniversary = accountAnniversary(card);
  const rule = benefit.accountRule;
  const endsOn = rule && card.details?.[rule.selectionField] === rule.selectedValue ? card.details?.[rule.effectiveDateField] : undefined;
  return {
    ...benefit,
    accountAnniversary: anniversary,
    scheduleOpenedOn: benefit.startsAfterFirstAnniversary ? card.details?.openedOn : undefined,
    needsAccountAnniversary: needsAccountAnniversary({ ...benefit, accountAnniversary: anniversary }),
    scheduledEndsOn: typeof endsOn === 'string' ? endsOn : undefined,
  };
}

export function annualCertificateExpirationNeeded(benefit: Benefit): boolean {
  return !!benefit.annualCardBenefit && !!benefit.certificateType && !benefit.requiresIssuance && !(benefit.isExpirationSet && savedDate(benefit.expirationDate));
}

export function benefitDateNeeded(benefit: Benefit): boolean {
  return annualCertificateExpirationNeeded(benefit) || needsAccountAnniversary(benefit);
}
