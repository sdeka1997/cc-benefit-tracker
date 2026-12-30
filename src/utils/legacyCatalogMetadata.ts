import type { Benefit } from '../types/index';

/** Bounded compatibility for labels emitted by older versions of this app.
 * Never changes money, dates, names, history, source, or anniversary year.
 * This is not used to classify new or arbitrary custom benefits.
 */
export function legacyCatalogMetadata(productId: string | undefined, benefit: Benefit): Benefit {
  if (!benefit.requiresIssuance) {
    // The old catalog emitted an automatic Ascent placeholder. Its spend
    // requirement is now manual, as approved; actual issued records are separate.
    if (productId === 'atmos-ascent' && benefit.name === 'Companion Fare' && !benefit.isCustom && !benefit.catalogBaseline) return { ...benefit, annualCardBenefit: false, manualOnly: true, scheduleOnly: false, startsAfterFirstAnniversary: false };
    return benefit;
  }
  if (productId === 'bilt-palladium' && benefit.name === 'Bilt Cash' && (!benefit.unit || benefit.unit === '$')) return { ...benefit, cashCreditType: benefit.cashCreditType ?? 'bilt_cash' };
  if (productId === 'atmos-ascent' && benefit.name === 'Companion Fare') return { ...benefit, certificateType: benefit.certificateType ?? 'companion_fare', certificateCashPrice: benefit.certificateCashPrice ?? 99 };
  if (productId === 'atmos-summit') {
    const limits: Record<string, number> = { '25K Companion Award': 25000, '100K Companion Award': 100000 };
    if (limits[benefit.name]) return { ...benefit, certificateType: benefit.certificateType ?? 'companion_award', certificatePointLimit: benefit.certificatePointLimit ?? limits[benefit.name] };
  }
  if (productId === 'chase-bonvoy-boundless' && benefit.unit === 'nights') {
    const emitted = benefit.name.match(/^(?:(?:Welcome )?Free Night Award|Welcome bonus free night) \(up to ([\d,]+) points\)$/);
    if (emitted) {
      const points = Number(emitted[1].replaceAll(',', ''));
      if (Number.isInteger(points) && points > 0) return { ...benefit, certificateType: benefit.certificateType ?? 'free_night', certificatePointLimit: benefit.certificatePointLimit ?? points };
    }
  }
  return benefit;
}
