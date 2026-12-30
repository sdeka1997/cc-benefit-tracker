import { canonicalJson } from './structuralData';
import type { Benefit, CatalogBenefitConfiguration } from '../types/index';

export const CATALOG_FIELDS = ['name', 'totalAmount', 'frequency', 'periodType', 'category', 'unit', 'resetIntervalMonths', 'redemptionMode', 'terms', 'offerEndsOn', 'certificateType', 'certificatePointLimit', 'certificateCashPrice', 'annualCardBenefit', 'manualOnly', 'scheduleOnly', 'requiresIssuance', 'startsAfterFirstAnniversary', 'cashCreditType', 'accountRule'] as const;

export function catalogConfiguration(benefit: Benefit): CatalogBenefitConfiguration {
  return Object.fromEntries(CATALOG_FIELDS.filter(key => benefit[key] !== undefined).map(key => [key, benefit[key]])) as CatalogBenefitConfiguration;
}

const OPTIONAL_FLAGS = new Set(['annualCardBenefit', 'manualOnly', 'scheduleOnly', 'requiresIssuance', 'startsAfterFirstAnniversary']);
const sameField = (key: string, left: unknown, right: unknown) => OPTIONAL_FLAGS.has(key) ? (left ?? false) === (right ?? false) : canonicalJson(left) === canonicalJson(right);

/** Follow a published change only when the saved field still equals its known baseline. */
export function reconcileConfiguration(saved: Benefit, published: Benefit): Benefit {
  const result = { ...saved };
  const update: Partial<CatalogBenefitConfiguration> = {};
  for (const key of CATALOG_FIELDS) {
    const current = saved[key], next = published[key];
    if (current === undefined || (saved.catalogBaseline && sameField(key, current, saved.catalogBaseline[key]))) {
      Object.assign(result, { [key]: next });
    } else if (!sameField(key, current, next)) {
      Object.assign(update, { [key]: next });
    }
  }
  return { ...result, catalogBenefitId: published.catalogBenefitId, catalogBaseline: catalogConfiguration(published), catalogUpdate: Object.keys(update).length ? update : undefined };
}
