export type ProgramId = 'amex' | 'bilt' | 'capital-one' | 'chase' | 'citi' | 'wells-fargo';
export type PartnerCategory = 'Airline' | 'Hotel' | 'Rail';
export interface TransferRatio { from: number; to: number }
export interface TransferSource { title: string; url: string }
export interface TransferChange {
  date: string;
  before: TransferRatio | null;
  after: TransferRatio | null;
  description: string;
}
export interface TransferRoute {
  program: ProgramId;
  ratio: TransferRatio | null;
  alternateRatio?: TransferRatio;
  changes?: TransferChange[];
  notes?: string;
  sources?: TransferSource[];
  addedOn?: string;
}
export interface TransferPartner {
  id: string;
  name: string;
  category: PartnerCategory;
  currency: string;
  family?: string;
  routes: TransferRoute[];
}
export interface TransferPreferences {
  chase: 'preferred' | 'reserve';
  citi: 'premium' | 'standard';
  bilt: 'blue' | 'silver-plus';
}
