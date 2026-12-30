import type { CardDetails, CertificateEntryType } from './index.ts';

export type SpendCategory = 'all' | 'dining' | 'groceries' | 'gas' | 'ev_charging' | 'travel' | 'hotels' | 'car_rentals' | 'vacation_rentals' | 'transit' | 'streaming' | 'phone' | 'drugstores' | 'home_improvement' | 'fitness' | 'entertainment' | 'wholesale_clubs' | 'online_shopping';

/** Published earning conditions, not tracked benefits or transaction recommendations. */
export interface PublishedEarningRule {
  id: string;
  rate: number;
  unit: 'points_per_dollar' | 'cash_back_percent';
  categories: SpendCategory[];
  channel?: 'amex_travel' | 'capital_one_travel' | 'capital_one_entertainment';
  selection?: 'chosen_category' | 'highest_spend_category' | 'quarterly_categories';
  requiresActivation?: boolean;
  cap?: {
    spending: number;
    period: 'calendar_year' | 'calendar_quarter' | 'billing_cycle';
    sharedGroup: string;
    rateAfterCap: number;
  };
  // Human terms must be resolved before these rules can be used by a recommender.
  conditions?: string[];
}

export interface CardReference extends CardDetails {
  color: string;
  source: string;
  highlights: string[];
  verifiedOn?: string;
  additionalSources?: { label: string; url: string }[];
  variantNote?: string;
  manualAwardTypes?: CertificateEntryType[];
  supportsCashBalance?: boolean;
  anniversaryInfo?: { explanation: string; flag?: string; source?: string };
  earningRules?: PublishedEarningRule[];
  planVariants?: {
    selectionField: keyof CardDetails;
    effectiveDateField: keyof CardDetails;
    description: string;
    variants: Record<string, { label: string; note: string; earningRates: CardDetails['earningRates']; highlights: string[]; requiresEffectiveDate?: boolean }>;
  };
}
