import type { TransferSource } from '../types/transfers.ts';

export type ValueSourceId = 'nerdwallet' | 'awardwallet' | 'tpg' | 'frequentmiler';
export interface ValueObservation { source: ValueSourceId; cents: number }
export interface PartnerValueEvidence { observations: ValueObservation[]; note?: string }
export const VALUE_RESEARCHED_ON = '2026-12-24';
export const VALUE_SOURCES: Record<ValueSourceId, TransferSource & { date: string; method: string }> = {
  nerdwallet: {
    title: 'NerdWallet', date: '2026-11-16',
    url: 'https://www.nerdwallet.com/travel/learn/airline-miles-and-hotel-points-valuations',
    method: 'Median cash-versus-award comparisons; airline figures sample main-cabin economy. Hotel data comes from Gondola.',
  },
  awardwallet: {
    title: 'AwardWallet', date: '2026-12-01', url: 'https://awardwallet.com/point-mile-values',
    method: 'Observed member bookings, averaged across trip types and cabins. This sample can favor experienced award travelers.',
  },
  tpg: {
    title: 'The Points Guy', date: '2026-10-01', url: 'https://thepointsguy.com/credit-cards/credit-card-transfer-partners',
    method: 'Published October 2026 editorial estimates; not a guaranteed redemption price.',
  },
  frequentmiler: {
    title: 'Frequent Miler', date: '2026-12-24', url: 'https://frequentmiler.com/reasonable-redemption-values-rrvs/',
    method: 'Reasonable Redemption Value estimate; checked December 24, 2026.',
  },
};

// Independent research snapshots, never the colors or rankings from the supplied PDF.
// These are the spread of published estimates, not a statistical confidence interval.
const observed = (nerdwallet: number, awardwallet: number, note?: string): PartnerValueEvidence => ({
  observations: [{ source: 'nerdwallet', cents: nerdwallet }, { source: 'awardwallet', cents: awardwallet }], note,
});
const editorialAndObserved = (tpg: number, awardwallet: number, note?: string): PartnerValueEvidence => ({
  observations: [{ source: 'tpg', cents: tpg }, { source: 'awardwallet', cents: awardwallet }], note,
});

export const PARTNER_VALUE_EVIDENCE: Record<string, PartnerValueEvidence> = {
  aeroplan: observed(1.1, 1.87),
  'flying-blue': observed(1, 2.25),
  atmos: observed(1.8, 2.4),
  american: observed(1.9, 2.56),
  avianca: observed(1.3, 2.78),
  'british-airways': observed(1.2, 2.55),
  delta: observed(1, 1.42),
  emirates: observed(1, 1.56, 'Carrier surcharges and the cabin booked can change the result considerably.'),
  jetblue: observed(1.4, 1.24),
  southwest: observed(1.4, 1.5),
  united: observed(1.2, 2.18),
  'virgin-atlantic': observed(0.8, 3.38, 'The sources differ sharply. Cabin, route, award pricing and surcharges matter; a blanket good-value label is not justified.'),
  choice: observed(0.8, 1.21),
  hilton: observed(0.4, 0.62, 'Exceptional stays and fifth-night benefits can outperform these estimates.'),
  ihg: observed(0.6, 0.7),
  marriott: observed(0.7, 0.93),
  hyatt: observed(1.6, 2.19, 'The bank-to-Hyatt ratio matters: 4:3 delivers 25% fewer Hyatt points than 1:1.'),
  wyndham: observed(0.6, 1.34),
  'aer-lingus': editorialAndObserved(1.4, 3.73, 'AwardWallet’s snapshot has only 149 bookings; treat the upper estimate cautiously.'),
  cathay: editorialAndObserved(1.3, 3.19),
  iberia: editorialAndObserved(1.4, 3.45),
  singapore: editorialAndObserved(1.3, 2.59),
  lufthansa: { observations: [{ source: 'frequentmiler', cents: 1.3 }, { source: 'awardwallet', cents: 3.2 }], note: 'Surcharges and the cabin booked can outweigh an attractive mileage price.' },
};
