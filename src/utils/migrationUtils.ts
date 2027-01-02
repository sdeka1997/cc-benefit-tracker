import { RESET_FREQUENCIES, WALLET_SCHEMA_VERSION } from '../types/index';
import { legacyCatalogMetadata } from './legacyCatalogMetadata';
import { savedDate } from './dateUtils';
import type { Benefit, CreditCard, DataReviewIssue, ResetFrequency } from '../types/index';
import { PREPOPULATED_CARDS } from '../data/prepopulatedCards';
import { withAccountBenefitRules } from './benefitRules';
import { catalogConfiguration, reconcileConfiguration } from './catalogConfiguration';
import { BENEFIT_NAMES } from '../constants';
import { isBiltCash } from './cashBalances';

const CALENDAR_FREQUENCIES = new Set(['monthly', 'quarterly', 'semi_annually', 'annually']);

/** Structural legacy migration only. Labels never determine financial behavior. */
export const normalizeBenefit = (benefit: Benefit, issuer?: string): Benefit => {
  void issuer;
  const frequency = (benefit.frequency as string) === 'calendar_year' ? 'annually' : benefit.frequency;
  return {
    ...benefit,
    frequency: frequency as ResetFrequency,
    periodType: benefit.periodType ?? (CALENDAR_FREQUENCIES.has(frequency) ? 'calendar' : 'rolling'),
    unit: benefit.unit ?? '$',
    usages: benefit.usages ?? [],
    usedAmount: benefit.usedAmount ?? 0,
  };
};

/**
 * Saved snapshots are authoritative. Stable IDs link catalog definitions; exact
 * names are used ONLY to attach an unambiguous legacy record before schema v3.
 * Unknown and discontinued records are retained and flagged, never hidden.
 */
export const normalizeCard = (card: CreditCard): CreditCard => {
  const legacy = card as CreditCard & { anniversaryDate?: string; isAnniversarySet?: boolean };
  const template = PREPOPULATED_CARDS.find(item => item.id === (card.templateId || card.id));
  const issues: DataReviewIssue[] = [];
  const annualFeeDate = card.annualFeeDate || legacy.anniversaryDate || '';
  const confirmed = !!annualFeeDate && (card.isAnnualFeeDateSet ?? legacy.isAnniversarySet ?? true);
  const isLegacy = (card.dataSchemaVersion ?? 0) < WALLET_SCHEMA_VERSION;
  const stored = (card.benefits ?? []).map(benefit => {
    const saved = normalizeBenefit(isLegacy ? legacyCatalogMetadata(card.templateId || card.id, benefit) : benefit);
    if (template?.id === 'citi-strata-elite' && !saved.isCustom && saved.name === '4 Admirals Club Passes' &&
        (saved.catalogBenefitId === 'admirals-club-passes' || (isLegacy && !saved.catalogBenefitId))) {
      return { ...saved, name: BENEFIT_NAMES.ADMIRALS_CLUB_PASSES };
    }
    return saved;
  });
  const matched = new Set<Benefit>();
  const result: Benefit[] = [];
  if (template) for (const published of template.benefits) {
    const candidates = stored.filter(benefit => !benefit.isCustom && !(benefit.requiresIssuance && !benefit.manualOnly) && (
      benefit.catalogBenefitId ? benefit.catalogBenefitId === published.catalogBenefitId
        : isLegacy && benefit.name.trim().toLowerCase() === published.name.trim().toLowerCase()
    ));
    if (candidates.length > 1) {
      issues.push({ code: 'catalog-ambiguous', message: `${published.name}: multiple saved records match. They have been kept separately; choose which is the recurring benefit.` });
      for (const benefit of candidates) { matched.add(benefit); result.push(benefit); }
      continue;
    }
    const saved = candidates[0];
    if (saved) {
      const merged = reconcileConfiguration(saved, published);
      // Compatibility for already confirmed catalog awards. Never assign a year
      // or source here: those require an explicit confirmation by the user.
      const issued = !!((published.annualCardBenefit || published.scheduleOnly || published.manualOnly) && saved.isExpirationSet && saved.expirationDate);
      if (merged.catalogUpdate) issues.push({ code: 'catalog-difference', benefitId: saved.id, message: `${saved.name}: your saved settings differ from the published benefit. Your settings have been kept.` });
      if (!issued) {
        matched.add(saved);
        result.push(merged);
        continue;
      }
      // Keep the fixed certificate in the personal records below and initialize
      // its independent catalog schedule on this read, even after a cold reload.
      stored[stored.indexOf(saved)] = { ...merged, isCustom: true, requiresIssuance: true, manualOnly: false, scheduleOnly: false, startsAfterFirstAnniversary: false };
    }
    const baseId = `${card.id}:catalog:${published.catalogBenefitId}`;
    let id = baseId, suffix = 0;
    while (stored.some(benefit => benefit.id === id)) id = `${baseId}:renewal:${++suffix}`;
    result.push({ ...published, id, catalogBaseline: catalogConfiguration(published), usages: [], usedAmount: 0, isCustom: false });
  }
  for (const benefit of stored) {
    if (matched.has(benefit)) continue;
    const retired = !!template && !!benefit.catalogBenefitId && !template.benefits.some(published => published.catalogBenefitId === benefit.catalogBenefitId);
    result.push({ ...benefit, ...(retired ? { catalogRetired: true } : {}) });
    if (retired || (template && !benefit.isCustom && !benefit.requiresIssuance && !benefit.catalogBenefitId)) issues.push({ code: 'unlinked-benefit', benefitId: benefit.id, message: `${benefit.name}: this saved benefit has no current catalog match. It is retained with its saved rules.` });
  }
  for (const benefit of result) {
    if (!RESET_FREQUENCIES.includes(benefit.frequency)) issues.push({code:'unknown-frequency',benefitId:benefit.id,message:`${benefit.name}: confirm its reset schedule. The saved schedule is unchanged.`});
    if (benefit.frequency === 'interval' && (!Number.isInteger(benefit.resetIntervalMonths) || benefit.resetIntervalMonths! <= 0)) issues.push({code:'invalid-interval',benefitId:benefit.id,message:`${benefit.name}: confirm its reimbursement interval.`});
    if (new Set(benefit.usages.map(usage=>usage.id)).size !== benefit.usages.length) issues.push({code:'duplicate-usage-id',benefitId:benefit.id,message:`${benefit.name}: some history entries share an identifier. They are preserved; resolve the duplicate before editing.`});
    if (!Number.isFinite(benefit.totalAmount) || benefit.totalAmount < 0 || (benefit.totalAmount === 0 && !isBiltCash(benefit))) issues.push({code:'invalid-allowance',benefitId:benefit.id,message:`${benefit.name}: the saved allowance is invalid. Enter the actual allowance.`});
    for (const [label,value] of [['issuance',benefit.issueDate],['expiration',benefit.expirationDate]] as const) if (value && !savedDate(value)) issues.push({code:'invalid-benefit-date',benefitId:benefit.id,message:`${benefit.name}: its saved ${label} date needs review.`});
    if (benefit.requiresIssuance && !benefit.certificateType && benefit.unit !== '$' && !benefit.cashCreditType) issues.push({code:'unknown-award-type',benefitId:benefit.id,message:`${benefit.name}: confirm its award type before grouping it with other certificates.`});
    const expiry=benefit.requiresIssuance && benefit.isExpirationSet ? savedDate(benefit.expirationDate) : null, issued=savedDate(benefit.issueDate) ?? savedDate(benefit.annualAwardPeriodStart);
    for(const usage of benefit.usages) {
      const day=savedDate(usage.date);
      if(!day || !Number.isFinite(usage.amount) || usage.amount<=0 || day>new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate(),23,59,59) || (issued && day<issued) || (expiry && day>new Date(expiry.getFullYear(),expiry.getMonth(),expiry.getDate(),23,59,59))) issues.push({code:'historical-usage-review',benefitId:benefit.id,message:`${benefit.name}: a saved usage has an invalid amount/date or falls outside known availability. It has not been removed.`});
    }
  }
  if(card.details?.earningRates && !card.details.earningRatesSource) issues.push({code:'earning-source-unknown',message:'Your saved earning rates have no published/custom selection. They are preserved; choose Use published rates if you want catalog updates.'});
  const ids = result.map(benefit => benefit.id);
  if (new Set(ids).size !== ids.length) issues.push({ code: 'duplicate-benefit-id', message: 'Some saved benefits share an identifier. Their records are preserved; resolve the duplicate before editing those benefits.' });
  if (annualFeeDate && !Number.isFinite(new Date(annualFeeDate).getTime())) issues.push({ code: 'invalid-fee-date', message: 'The saved annual fee date is invalid. Enter the actual date; no replacement has been assumed.' });
  for (const [label,value] of [['opening',card.details?.openedOn],['anniversary',card.details?.anniversaryOn],['closing',card.closedDate]] as const) if (value && !savedDate(value)) issues.push({code:'invalid-account-date',message:`The saved ${label} date needs review. No replacement has been assumed.`});
  if (template && card.annualFeeAmount !== template.annualFeeAmount) issues.push({ code: 'annual-fee-difference', message: `Your saved annual fee is $${card.annualFeeAmount}; the catalog lists $${template.annualFeeAmount}. Your saved fee is unchanged.` });
  return {
    ...card,
    templateId: card.templateId ?? template?.id,
    dataSchemaVersion: WALLET_SCHEMA_VERSION,
    annualFeeDate,
    isAnnualFeeDateSet: confirmed,
    reviewIssues: issues,
    benefits: result.map(benefit => withAccountBenefitRules(card, benefit)),
  };
};
