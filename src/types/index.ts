import type { ProgramId } from './transfers';
export const WALLET_SCHEMA_VERSION = 3;
export type CertificateEntryType = 'free_night' | 'nightly_upgrade' | 'companion_award' | 'companion_award_25k' | 'companion_fare' | 'bilt_cash';
export const RESET_FREQUENCIES = ['monthly', 'quarterly', 'semi_annually', 'annually', 'anniversary', 'interval'] as const;
export type ResetFrequency = typeof RESET_FREQUENCIES[number];
export type PeriodType = 'calendar' | 'rolling';

export interface BenefitUsage {
  id: string;
  amount: number;
  date: string;
  description: string;
  redemptionId?: string;
}

export interface Benefit {
  id: string;
  catalogBenefitId?: string;
  catalogBaseline?: CatalogBenefitConfiguration;
  catalogRetired?: boolean;
  accountRule?: { selectionField: keyof CardDetails; selectedValue: string; effectiveDateField: keyof CardDetails };
  name: string;
  totalAmount: number;
  usedAmount: number;
  frequency: ResetFrequency;
  periodType: PeriodType;
  category: string;
  usages: BenefitUsage[];
  lastResetDate?: string; // Preserved legacy metadata; period resets are derived, never stored.
  resetIntervalMonths?: number;
  issueDate?: string; // For anniversary benefits
  expirationDate?: string; // Specific expiration date for anniversary benefits
  isExpirationSet?: boolean; // Track if user has explicitly set expiration
  unit?: string; // '$' (default), 'passes', 'miles', etc.
  isHidden?: boolean; // Whether the benefit is hidden from the UI tabs
  certificateType?: 'free_night' | 'nightly_upgrade' | 'companion_award' | 'companion_fare';
  certificatePointLimit?: number;
  certificateCashPrice?: number;
  annualCardBenefit?: boolean;
  awardSource?: 'annual' | 'welcome' | 'earned' | 'manual';
  annualAwardPeriodStart?: string; // Explicit anniversary year this issued certificate belongs to (YYYY-MM-DD)
  manualOnly?: boolean; // Catalog option; an actual certificate must be added separately
  startsAfterFirstAnniversary?: boolean;
  scheduleOpenedOn?: string; // Derived from the card opening date during normalization
  requiresIssuance?: boolean; // Certificate is usable only after receipt and an explicit expiry
  isCustom?: boolean; // Whether the benefit was manually added by the user
  redemptionMode?: 'balance' | 'single_use';
  terms?: string;
  offerEndsOn?: string;
  scheduledEndsOn?: string; // Account-specific benefit transition
  accountAnniversary?: string; // Derived account date, never the fee posting date
  needsAccountAnniversary?: boolean;
  scheduleOnly?: boolean; // Eligibility forecast; not a deposited certificate
  catalogUpdate?: Partial<CatalogBenefitConfiguration>; // Explicit review for saved personal allowances
  earnedMonth?: string; // YYYY-MM when only monthly earnings are known
  cashCreditType?: 'bilt_cash';
}

export type CatalogBenefitConfiguration = Pick<Benefit, 'name' | 'totalAmount' | 'frequency' | 'periodType' | 'category' | 'unit' | 'resetIntervalMonths' | 'redemptionMode' | 'terms' | 'offerEndsOn' | 'certificateType' | 'certificatePointLimit' | 'certificateCashPrice' | 'annualCardBenefit' | 'manualOnly' | 'scheduleOnly' | 'requiresIssuance' | 'startsAfterFirstAnniversary' | 'cashCreditType' | 'accountRule'>;
export interface DataReviewIssue { code: string; message: string; benefitId?: string; }

export interface EarningRate {
  category: string;
  rate: string;
  details: string;
}

export interface CardDetails {
  transferProgram?: ProgramId;
  transferTier?: 'preferred' | 'reserve' | 'standard' | 'premium';
  nickname?: string;
  lastFour?: string;
  openedOn?: string;
  anniversaryOn?: string; // Optional issuer-defined anniversary override
  biltBenefitPlan?: 'legacy' | 'refreshed';
  biltEffectiveOn?: string;
  rewardProgram: string;
  earningRates: EarningRate[];
  earningRatesSource?: 'published' | 'custom';
  notes: string;
}

export interface CreditCard {
  id: string;
  reviewIssues?: DataReviewIssue[];
  dataSchemaVersion?: number;
  templateId?: string; // Links back to prepopulated template
  name: string;
  issuer: string;
  benefits: Benefit[];
  annualFeeDate: string; // YYYY-MM-DD for new saves; legacy ISO timestamps remain readable
  annualFeeAmount: number;
  isAnnualFeeDateSet?: boolean; // Track if user has explicitly set this
  details?: CardDetails; // Personal overrides; preserved during template sync
  closedDate?: string; // Set when the card is canceled; stops fees and recurring perks
}

export interface UserSettings {
  showGlobalExpiryDate: boolean;
}

export interface UserData {
  cards: CreditCard[];
  settings: UserSettings;
  lastUpdated: string;
}
