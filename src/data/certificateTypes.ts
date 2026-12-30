import type { Benefit, CertificateEntryType } from '../types/index';

/** Explicit entry types, independent of editable labels. */
export const CERTIFICATE_TYPES: Record<CertificateEntryType, { label: string; name: string; unit: string; category: string; source: Benefit['awardSource']; type?: Benefit['certificateType']; points?: number; price?: number }> = {
  free_night: { label: 'Free Night Award', name: 'Free Night Award', unit: 'nights', category: 'Lodging', source: 'welcome', type: 'free_night' },
  nightly_upgrade: { label: 'Nightly Upgrade Award', name: 'Nightly Upgrade Award', unit: 'awards', category: 'Lodging', source: 'manual', type: 'nightly_upgrade' },
  companion_award: { label: 'Companion Award · 100K points', name: '100K Companion Award', unit: 'passes', category: 'Air Travel', source: 'earned', type: 'companion_award', points: 100000 },
  companion_award_25k: { label: 'Welcome Companion Award · 25K points', name: '25K Companion Award', unit: 'passes', category: 'Air Travel', source: 'welcome', type: 'companion_award', points: 25000 },
  companion_fare: { label: 'Companion Fare', name: 'Companion Fare', unit: 'passes', category: 'Air Travel', source: 'earned', type: 'companion_fare', price: 99 },
  bilt_cash: { label: 'Bilt Cash', name: 'Bilt Cash', unit: '$', category: 'Travel Credit', source: 'manual' },
};
