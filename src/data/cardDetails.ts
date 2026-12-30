import type { CardDetails, CreditCard, EarningRate } from '../types/index';
import { format } from 'date-fns';

import type { CardReference } from '../types/cardReference.ts';
import { WALLET_ONLY_REFERENCES } from './walletOnlyCards.ts';

const rate = (rate: string, category: string, details = ''): EarningRate => ({ rate, category, details });
const BILT_COMMON_RATES = [rate('Up to 5x', 'Bilt Neighborhood Dining', 'Participating partners and eligible offers only; includes card earnings. Not a universal dining rate.'), rate('4x', 'Hotels through Bilt Travel & Lyft'), rate('3x', 'Flights through Bilt Travel'), rate('2x', 'Everyday purchases')];
const BILT_COMMON_HIGHLIGHTS = ['Priority Pass membership', 'Bilt Cash expires at month-end 12 months after issuance. Record cash actually received; hotel redemptions spend the same cash balance.', 'Issuer-defined anniversary is the billing-cycle start following the opening-date anniversary; it can differ from the fee posting date'];
export const CARD_DETAILS_VERIFIED = '2026-12-29';
export const CARD_REFERENCES: Record<string, CardReference> = {
  ...WALLET_ONLY_REFERENCES,
  'chase-ink-unlimited': {
    color: 'ink', rewardProgram: 'Chase Ultimate Rewards', notes: '',
    source: 'https://creditcards.chase.com/business-credit-cards/ink/unlimited',
    highlights: ['Business cash back', 'No annual fee'],
    earningRates: [rate('1.5%', 'All purchases', 'Unlimited cash back, earned as Ultimate Rewards points.'), rate('5%', 'Lyft', 'Through September 30, 2027.')],
  },
  'chase-ink-preferred': {
    anniversaryInfo: { flag: 'Spending cap follows billing cycles', explanation: 'The 3x spending cap uses an account anniversary year: opening through the first statement after the opening anniversary, then each 12 billing cycles. This timing concerns the spending cap; the DoorDash benefit resets by calendar month.', source: 'https://asset.chase.com/content/dam/card/rulesregulations/en/RPA0514_0515_Web.pdf' },
    color: 'ocean', rewardProgram: 'Chase Ultimate Rewards', notes: '',
    source: 'https://creditcards.chase.com/business-credit-cards/ink/business-preferred',
    highlights: ['Travel partner transfers', 'Business rewards'],
    earningRates: [rate('3x', 'Travel & select business spending', 'First $150,000 combined each account anniversary year: travel, shipping, internet/cable/phone and search engine/social media advertising.'), rate('5x', 'Lyft', 'Through September 30, 2027.'), rate('1x', 'Other purchases & spending above the cap')],
  },
  'chase-freedom-flex': {
    color: 'sky', rewardProgram: 'Chase Ultimate Rewards', notes: '',
    source: 'https://creditcards.chase.com/cash-back-credit-cards/freedom/flex',
    highlights: ['Quarterly activation required', 'No annual fee'],
    earningRates: [rate('5%', 'Rotating categories', 'Activate each quarter. First $1,500 in combined eligible purchases, then 1%.'), rate('5%', 'Chase Travel'), rate('3%', 'Dining & drugstores'), rate('2%', 'Lyft', 'Through September 30, 2027.'), rate('1%', 'All other purchases')],
  },
  'chase-sapphire-preferred': {
    color: 'ocean', rewardProgram: 'Chase Ultimate Rewards', notes: '',
    source: 'https://www.chase.com/sapphire-cards/personal/preferred',
    highlights: ['Travel partner transfers', '$100 Chase Travel hotel credit each account anniversary year', 'Up to $120 Global Entry, TSA PreCheck or NEXUS application reimbursement every 4 years', 'One-year Apple TV offer: activate by December 31, 2026', 'Travel protections; terms apply'],
    earningRates: [rate('5x', 'Chase Travel'), rate('5x', 'Lyft', 'Through September 30, 2027.'), rate('5x', 'Eligible Peloton equipment & accessories over $150', 'Through December 31, 2027; maximum 25,000 points under the offer.'), rate('3x', 'Dining, gas & EV charging'), rate('3x', 'Online groceries & select streaming', 'Online groceries exclude Target, Walmart and wholesale clubs.'), rate('3x', 'Eligible vacation home brands'), rate('2x', 'Other travel'), rate('1x', 'All other purchases')],
  },
  'cap1-venture-x': {
    anniversaryInfo: { explanation: 'The travel credit follows the account-opening anniversary year. Use the exact expiration displayed in Capital One Travel if it differs from the default calculation; annual fee posting does not set the reset date.', source: 'https://www.capitalone.com/credit-cards/travel-and-miles/' },
    color: 'slate', rewardProgram: 'Capital One Miles', notes: '',
    source: 'https://www.capitalone.com/credit-cards/venture-x/',
    highlights: ['$300 Capital One Travel credit', '10,000 anniversary miles', 'Primary cardholder access to Capital One Lounges/Landings and enrolled Priority Pass lounges', 'Additional cardholder lounge access costs $125 per person per year, up to four additional cardholders', 'Capital One Lounge/Landing complimentary guest access requires $75,000 account spending per calendar year; up to two Lounge guests or one Landing guest. Otherwise guest fees apply.', 'Priority Pass guests cost $35 per person per visit; the $75,000 spending guest benefit does not apply to Priority Pass'],
    additionalSources: [{ label: 'Current lounge access rules', url: 'https://www.capitalone.com/travel/airport-lounges/lounge-access-guide/' }],
    earningRates: [rate('10x', 'Hotels & rental cars', 'Book through Capital One Travel.'), rate('5x', 'Flights, vacation rentals & activities', 'Book through Capital One Travel.'), rate('2x', 'All other purchases')],
  },
  'atmos-summit': {
    manualAwardTypes: ['companion_award_25k', 'companion_award'],
    color: 'aurora', rewardProgram: 'Atmos Rewards', notes: '',
    source: 'https://www.bankofamerica.com/credit-cards/products/alaska-airlines-infinite-credit-card/',
    highlights: ['8 Alaska Lounge passes per year, two each calendar quarter', '25,000-point companion award each account anniversary; annual tracking begins after the first anniversary; use the actual deposited award expiration when available', '100,000-point companion award after $60,000 anniversary-year spending; record manually once issued', '10,000 status points each account anniversary', '$50 Instant Travel Delay Credit for qualifying flight cancellation or departure delay of 2+ hours', 'Free checked bag and preferred boarding for the cardholder and up to 6 guests on the same eligible paid reservation', 'Waived same-day confirmed Alaska flight-change fees', 'Two single-flight Wi-Fi passes each calendar quarter; unused passes expire at quarter-end'],
    earningRates: [rate('3x', 'Dining, foreign purchases & eligible Alaska / Hawaiian purchases'), rate('1x', 'All other purchases', 'Eligible Bank of America accounts receive a 10% rewards bonus on purchase points.')],
  },
  'atmos-ascent': {
    manualAwardTypes: ['companion_fare'],
    color: 'forest', rewardProgram: 'Atmos Rewards', notes: '',
    source: 'https://www.bankofamerica.com/credit-cards/products/alaska-airlines-credit-card/',
    highlights: ['Companion fare after $6,000 prior anniversary-year spending under current public terms; legacy terms can differ. Record manually when issued.', 'Checked bag benefit; terms apply', '20% back on eligible Alaska and Hawaiian inflight purchases', '$100 discount on an annual Alaska Lounge+ membership; qualifying purchase required'],
    earningRates: [rate('3x', 'Eligible Alaska & Hawaiian purchases'), rate('2x', 'Gas, EV charging, cable, streaming & local transit'), rate('1x', 'All other purchases', 'Eligible Bank of America accounts receive a 10% rewards bonus on purchase points.')],
  },
  'bilt-palladium': {
    anniversaryInfo: { flag: 'Billing-cycle anniversary', explanation: 'Bilt uses the first day of the billing cycle following your opening-date anniversary. Enter the actual anniversary supplied by Bilt if it differs. The fee posting date is separate.', source: 'https://support.biltrewards.com/hc/en-us/articles/42897766682381-Bilt-Card-2-0-Program-Overview' },
    supportsCashBalance: true,
    color: 'silver', rewardProgram: 'Bilt Rewards', notes: '',
    source: 'https://www.bilt.com/card/palladium',
    highlights: [...BILT_COMMON_HIGHLIGHTS, 'Legacy: $200 hotel credit each calendar half-year plus $200 annual Bilt Cash', 'Refreshed: $600 annual Bilt Cash replaces hotel credits; select the applicable plan and effective date'],
    earningRates: BILT_COMMON_RATES,
    planVariants: {
      selectionField: 'biltBenefitPlan', effectiveDateField: 'biltEffectiveOn',
      description: 'Use your confirmed selection and effective date from Bilt. Its anniversary follows the billing-cycle start after the opening anniversary; fee posting is separate.',
      variants: {
        legacy: { label: 'Hotel credits + $200 annual Bilt Cash', note: 'Legacy · Flexible Bilt Cash', earningRates: [...BILT_COMMON_RATES, rate('4% Bilt Cash', 'Everyday purchases', 'In addition to eligible Bilt Points; housing payments do not earn Bilt Cash.'), rate('Up to 1x', 'Rent & mortgage', 'Redeem $3 of Bilt Cash to unlock 100 Bilt Points, up to 1 point per dollar of housing payments.')], highlights: [...BILT_COMMON_HIGHLIGHTS, '$200 hotel credit each calendar half-year for qualifying stays of 2+ nights, plus $200 annual Bilt Cash', 'Flexible Bilt Cash earns 4% Bilt Cash on everyday spend in addition to card points; housing points require cash redemption.'] },
        refreshed: { label: '$600 annual Bilt Cash', note: 'Refreshed · Housing-only rewards', requiresEffectiveDate: true, earningRates: [...BILT_COMMON_RATES, rate('Up to 1.25x', 'Rent & mortgage', 'Per billing cycle: everyday spend at 25%, 50%, 75% or 100% of housing earns 0.5x, 0.75x, 1x or 1.25x respectively. No 4% Bilt Cash on everyday spend.')], highlights: [...BILT_COMMON_HIGHLIGHTS, '$600 annual Bilt Cash replaces hotel credits and the legacy annual cash award on the confirmed effective date.'] },
      },
    },
  },
  'citi-strata-elite': {
    color: 'slate', rewardProgram: 'Citi ThankYou Rewards', notes: '',
    source: 'https://www.citi.com/credit-cards/citi-strata-elite-credit-card',
    additionalSources: [{ label: 'Detailed offer and benefit terms', url: 'https://online.citi.com/US/nga/cards/displayterms?HKOP=81cde09446287772300bfcc08768da4bcb0372f9e66676fec62bbc0695a144fc&app=UNSOL' }],
    highlights: ['Priority Pass membership', '4 Admirals Club passes per calendar year', 'Qualifying Citigold clients: $145 annual banking relationship credit; qualifying Citigold Private Clients: $595 first year and $145 thereafter. Assessed annual fee and relationship eligibility required.', 'Travel & shopping protections; terms apply'],
    earningRates: [rate('12x', 'Citi Travel hotels, rental cars & attractions'), rate('6x', 'Citi Travel flights'), rate('6x', 'Citi Nights dining', 'Friday & Saturday, 6 p.m. to 6 a.m. Eastern.'), rate('3x', 'Dining at other times'), rate('1.5x', 'All other purchases')],
  },
  'chase-bonvoy-boundless': {
    anniversaryInfo: { explanation: 'Chase defines this award anniversary as 12 months after account opening and the same date each year. Certificate deposit can take up to 8 weeks; that does not change the account anniversary. Each issued certificate has its own expiration.', source: 'https://marriott.chase.com/boundless/benefits' },
    manualAwardTypes: ['free_night', 'nightly_upgrade'],
    color: 'plum', rewardProgram: 'Marriott Bonvoy', notes: '',
    source: 'https://marriott.chase.com/boundless',
    highlights: ['Free night up to 35,000 points after the first account anniversary; allow up to 8 weeks for deposit. Welcome-offer certificates are separate. Top up an award with up to 25,000 Marriott points.', '15 Elite Night Credits each calendar year', 'One additional Elite Night Credit per $5,000 in eligible spending', 'Automatic Silver Elite status; Gold Elite after $35,000 eligible calendar-year spending'],
    earningRates: [rate('6x', 'Participating Marriott Bonvoy hotels', 'Card earnings only; hotel membership earnings are separate.'), rate('3x', 'Gas, groceries & dining', 'First $6,000 combined annually, then 2x.'), rate('2x', 'All other purchases')],
  },
};

export const getCardReference = (card: CreditCard): CardReference | undefined => {
  const reference = CARD_REFERENCES[card.templateId || card.id];
  if (!reference?.planVariants) return reference;
  const plans = reference.planVariants;
  const selection = card.details?.[plans.selectionField];
  const selected = typeof selection === 'string' ? plans.variants[selection] : undefined;
  if (!selected) return { ...reference, variantNote: 'Select your confirmed benefit plan in Edit card.' };
  const effective = card.details?.[plans.effectiveDateField];
  if (selected.requiresEffectiveDate && typeof effective === 'string' && effective > format(new Date(), 'yyyy-MM-dd')) return { ...reference, earningRates: [], variantNote: `${selected.note} begins ${effective}. Your current earning election is not recorded; saved custom rates are preserved.` };
  return { ...reference, earningRates: selected.earningRates, highlights: selected.highlights, variantNote: selected.note };
};

/** Compare editor values without inferring ownership of a saved rate snapshot. */
export function sameEarningRates(left: EarningRate[] | undefined, right: EarningRate[] | undefined): boolean {
  return !!left && !!right && left.length === right.length && left.every((row, index) => row.rate === right[index].rate && row.category === right[index].category && row.details === right[index].details);
}

function hasPublishedRates(card: CreditCard): boolean {
  return !card.details?.earningRates || card.details.earningRatesSource === 'published';
}

export const getCardDetails = (card: CreditCard): CardDetails => {
  const reference = getCardReference(card);
  const details = card.details ?? reference;
  const published = hasPublishedRates(card);
  // Keep published rules and provenance out of the user's editable snapshot.
  return {
    nickname: details?.nickname ?? '',
    lastFour: details?.lastFour ?? '',
    openedOn: details?.openedOn ?? '',
    anniversaryOn: details?.anniversaryOn ?? '',
    biltBenefitPlan: details?.biltBenefitPlan,
    biltEffectiveOn: details?.biltEffectiveOn ?? '',
    rewardProgram: details?.rewardProgram ?? '',
    earningRates: published ? reference?.earningRates ?? details?.earningRates ?? [] : details?.earningRates ?? [],
    earningRatesSource: published ? 'published' : details?.earningRatesSource,
    notes: details?.notes ?? '',
  };
};
