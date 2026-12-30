import type { CardDetails, CertificateEntryType } from './index.ts';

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
  planVariants?: {
    selectionField: keyof CardDetails;
    effectiveDateField: keyof CardDetails;
    description: string;
    variants: Record<string, { label: string; note: string; earningRates: CardDetails['earningRates']; highlights: string[]; requiresEffectiveDate?: boolean }>;
  };
}
