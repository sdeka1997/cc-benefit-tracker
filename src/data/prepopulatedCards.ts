import type { CreditCard, Benefit, PeriodType, ResetFrequency } from '../types/index';
import { BENEFIT_NAMES, DEFAULT_INTERVALS } from '../constants.ts';
import { WALLET_ONLY_CARDS } from './walletOnlyCards.ts';

const createBenefit = (
  catalogBenefitId: string,
  name: string, 
  amount: number, 
  frequency: ResetFrequency, 
  category: string, 
  periodType: PeriodType = 'calendar',
  intervalMonths?: number,
  unit: string = '$',
  issueDate?: string
): Benefit => ({
  id: `catalog:${catalogBenefitId}`,
  catalogBenefitId,
  name,
  totalAmount: amount,
  usedAmount: 0,
  frequency,
  periodType,
  category,
  usages: [],
  lastResetDate: new Date().toISOString(),
  resetIntervalMonths: intervalMonths,
  issueDate,
  unit,
});

export const PREPOPULATED_CARDS: CreditCard[] = [
  ...WALLET_ONLY_CARDS,
  {
    id: 'citi-strata-elite',
    name: 'Citi Strata Elite',
    issuer: 'Citi',
    annualFeeDate: '',
    isAnnualFeeDateSet: false,
    annualFeeAmount: 595,
    benefits: [
      { ...createBenefit('hotel-credit', BENEFIT_NAMES.HOTEL_CREDIT, 300, 'annually', 'Lodging', 'calendar'), redemptionMode: 'balance', terms: 'Up to $300 each calendar year on qualifying stays of at least 2 nights through Citi Travel, excluding taxes and fees. If a reservation uses less than $300, the remaining amount is available for another qualifying booking in the same calendar year.' },
      { ...createBenefit('splurge-credit', BENEFIT_NAMES.SPLURGE_CREDIT, 200, 'annually', 'Shopping', 'calendar'), terms: 'Select up to two eligible brands: 1stDibs, American Airlines, Best Buy, Future Personal Training or Live Nation. Merchant exclusions apply.' },
      createBenefit('blacklane-credit', BENEFIT_NAMES.BLACKLANE_CREDIT, 100, 'semi_annually', 'Travel Credit', 'calendar'),
      createBenefit('admirals-club-passes', BENEFIT_NAMES.ADMIRALS_CLUB_PASSES, 4, 'annually', 'Air Travel', 'calendar', undefined, 'passes'),
      createBenefit('application-credit', BENEFIT_NAMES.GLOBAL_ENTRY, 120, 'interval', 'Air Travel', 'rolling', DEFAULT_INTERVALS.GLOBAL_ENTRY),
    ]
  },
  {
    id: 'chase-ink-unlimited',
    name: 'Chase Ink Business Unlimited',
    issuer: 'Chase',
    annualFeeDate: '',
    isAnnualFeeDateSet: false,
    annualFeeAmount: 0,
    benefits: [
      { ...createBenefit('instacart-credit', BENEFIT_NAMES.INSTACART_CREDIT, 20, 'monthly', 'Shopping', 'calendar'), redemptionMode: 'single_use', offerEndsOn: '2027-12-31', terms: 'Activate the Chase Instacart+ benefit and maintain an active membership. One monthly in-app coupon; unused value does not roll over. Benefits end December 31, 2027. Complimentary membership lasts 3 months, then renews at the paid rate unless canceled.' },
    ]
  },
  {
    id: 'chase-ink-preferred',
    name: 'Chase Ink Business Preferred',
    issuer: 'Chase',
    annualFeeDate: '',
    isAnnualFeeDateSet: false,
    annualFeeAmount: 95,
    benefits: [
      { ...createBenefit('doordash-credit', BENEFIT_NAMES.DOORDASH_CREDIT, 10, 'monthly', 'Shopping', 'calendar'), redemptionMode: 'single_use', terms: 'Activate eligible DashPass by December 31, 2027. One $10 monthly discount on a qualifying grocery or retail order, not restaurant orders. Active eligible membership required; unused discount does not carry over.' },
    ]
  },
  {
    id: 'chase-freedom-flex',
    name: 'Chase Freedom Flex',
    issuer: 'Chase',
    annualFeeDate: '',
    isAnnualFeeDateSet: false,
    annualFeeAmount: 0,
    benefits: [
      { ...createBenefit('doordash-credit', BENEFIT_NAMES.DOORDASH_CREDIT, 10, 'quarterly', 'Shopping', 'calendar'), redemptionMode: 'single_use', offerEndsOn: '2027-12-31', terms: 'Requires activated eligible DashPass. One qualifying non-restaurant order per calendar quarter; fees, taxes and tips excluded. Any unused portion of the $10 discount is forfeited.' },
    ]
  },
  {
    id: 'cap1-venture-x',
    name: 'Capital One Venture X',
    issuer: 'Capital One',
    annualFeeDate: '',
    isAnnualFeeDateSet: false,
    annualFeeAmount: 395,
    benefits: [
      { ...createBenefit('travel-credit', BENEFIT_NAMES.TRAVEL_CREDIT, 300, 'anniversary', 'Travel Credit', 'rolling', DEFAULT_INTERVALS.ANNUAL_ROLLING), terms: 'Use through Capital One Travel. Each account-year credit expires the day before the next account-opening anniversary at 11:59 p.m. Eastern.' },
      createBenefit('application-credit', BENEFIT_NAMES.GLOBAL_ENTRY, 120, 'interval', 'Air Travel', 'rolling', DEFAULT_INTERVALS.GLOBAL_ENTRY),
    ]
  },
  {
    id: 'atmos-summit',
    name: 'Atmos Rewards Summit (Alaska Airlines)',
    issuer: 'Bank of America',
    annualFeeDate: '',
    isAnnualFeeDateSet: false,
    annualFeeAmount: 395,
    benefits: [
      createBenefit('lounge-passes', BENEFIT_NAMES.ALASKA_LOUNGE_PASSES, 2, 'quarterly', 'Air Travel', 'calendar', undefined, 'passes'),
      createBenefit('wifi-passes', BENEFIT_NAMES.ALASKA_WIFI_PASSES, 2, 'quarterly', 'Air Travel', 'calendar', undefined, 'passes'),
      { ...createBenefit('companion-award-25k', BENEFIT_NAMES.COMPANION_AWARD, 1, 'anniversary', 'Air Travel', 'rolling', DEFAULT_INTERVALS.COMPANION_AWARD, 'passes'), annualCardBenefit: true, startsAfterFirstAnniversary: true, certificateType: 'companion_award', certificatePointLimit: 25000, terms: 'The annual 25K renewal starts at the first account anniversary; allow up to 2 billing cycles for deposit. A first-year 25K welcome award is separate and follows your qualifying welcome-offer terms. Add any actual received award now with its expiration; it does not need to wait for the annual renewal.' },
      { ...createBenefit('companion-award-100k', BENEFIT_NAMES.COMPANION_AWARD_100K, 1, 'anniversary', 'Air Travel', 'rolling', DEFAULT_INTERVALS.COMPANION_AWARD, 'passes'), certificateType: 'companion_award', certificatePointLimit: 100000, requiresIssuance: true, manualOnly: true },
      createBenefit('application-credit', BENEFIT_NAMES.GLOBAL_ENTRY, 120, 'interval', 'Air Travel', 'rolling', DEFAULT_INTERVALS.GLOBAL_ENTRY),
    ]
  },
  {
    id: 'atmos-ascent',
    name: 'Atmos Rewards Ascent (Alaska Airlines)',
    issuer: 'Bank of America',
    annualFeeDate: '',
    isAnnualFeeDateSet: false,
    annualFeeAmount: 95,
    benefits: [
      { ...createBenefit('companion-fare', BENEFIT_NAMES.COMPANION_FARE, 1, 'anniversary', 'Air Travel', 'rolling', DEFAULT_INTERVALS.COMPANION_AWARD, 'passes'), certificateType: 'companion_fare', certificateCashPrice: 99, annualCardBenefit: false, requiresIssuance: true, manualOnly: true, terms: 'Annual companion fare: current public terms require $6,000 in purchases in the prior account anniversary year; legacy account terms can differ. Record the actual fare and expiration once issued. Closing the card stops future annual awards; an existing fare retains its actual expiration.' },
    ]
  },
  {
    id: 'chase-sapphire-preferred',
    name: 'Chase Sapphire Preferred',
    issuer: 'Chase',
    annualFeeDate: '',
    isAnnualFeeDateSet: false,
    annualFeeAmount: 95,
    benefits: [
      createBenefit('hotel-credit', BENEFIT_NAMES.HOTEL_CREDIT, 100, 'anniversary', 'Lodging', 'rolling', 12),
      { ...createBenefit('doordash-credit', BENEFIT_NAMES.DOORDASH_CREDIT, 10, 'monthly', 'Shopping', 'calendar'), redemptionMode: 'single_use', terms: 'Requires eligible activated DashPass. One monthly $10 discount on qualifying non-restaurant orders; unused value is forfeited. Activate membership by December 31, 2029.' },
      { ...createBenefit('application-credit', 'Global Entry / TSA PreCheck / NEXUS', 120, 'interval', 'Air Travel', 'rolling', 48), terms: 'Up to $120 reimbursement for an eligible application fee once every four years.' },
    ]
  },
  {
    id: 'chase-bonvoy-boundless',
    name: 'Marriott Bonvoy Boundless',
    issuer: 'Chase',
    annualFeeDate: '',
    annualFeeAmount: 95,
    benefits: [
      { ...createBenefit('free-night-35k', 'Free Night Award (up to 35,000 points)', 1, 'anniversary', 'Lodging', 'rolling', 12, 'nights'), certificateType: 'free_night', certificatePointLimit: 35000, startsAfterFirstAnniversary: true, annualCardBenefit: true, terms: 'Eligible after the first account anniversary; allow up to 8 weeks for deposit. Record the actual certificate and expiration after it arrives. May be topped up with up to 25,000 Marriott points.' },
    ]
  },
  {
    id: 'bilt-palladium',
    name: 'Bilt Palladium',
    issuer: 'Cardless',
    annualFeeDate: '',
    isAnnualFeeDateSet: false,
    annualFeeAmount: 495,
    benefits: [
      { ...createBenefit('hotel-credit', BENEFIT_NAMES.HOTEL_CREDIT, 200, 'semi_annually', 'Lodging', 'calendar'), accountRule: { selectionField: 'biltBenefitPlan', selectedValue: 'refreshed', effectiveDateField: 'biltEffectiveOn' }, terms: 'Legacy benefit: up to $200 January–June and July–December for qualifying Bilt Travel hotel bookings of at least 2 nights. Ends at the effective date if you move to refreshed benefits.' },
    ]
  }
];
