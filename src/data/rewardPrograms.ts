import type { ProgramId, TransferPreferences } from '../types/transfers';

export interface RewardProfile { program: ProgramId; tier?: TransferPreferences['chase'] | TransferPreferences['citi']; }
/** Product identity, never display-name matching. Unknown products stay unknown. */
export const REWARD_PROFILES: Record<string, RewardProfile> = {
  'amex-blue-business-plus': { program: 'amex' },
  'amex-platinum': { program: 'amex' },
  'bilt-palladium': { program: 'bilt' },
  'cap1-venture-x': { program: 'capital-one' },
  'chase-ink-preferred': { program: 'chase', tier: 'preferred' },
  'chase-sapphire-preferred': { program: 'chase', tier: 'preferred' },
  'chase-sapphire-reserve': { program: 'chase', tier: 'reserve' },
  'citi-strata-elite': { program: 'citi', tier: 'premium' },
  'citi-strata-premier': { program: 'citi', tier: 'premium' },
  'citi-custom-cash': { program: 'citi', tier: 'standard' },
  'wells-fargo-autograph': { program: 'wells-fargo' },
  'wells-fargo-autograph-journey': { program: 'wells-fargo' },
};
type Minimum = { minimum: number; increment: number };
export const TRANSFER_MINIMUMS: Partial<Record<ProgramId, { default?: Minimum; tiers?: Record<string, Minimum>; partners?: Record<string, Minimum> }>> = {
  'wells-fargo': { default: { minimum: 1, increment: 1 } },
  bilt: { tiers: { blue: { minimum: 2000, increment: 1000 }, 'silver-plus': { minimum: 1000, increment: 1000 } } },
  chase: { default: { minimum: 1000, increment: 1000 } },
  citi: { default: { minimum: 1000, increment: 1000 } },
  amex: { partners: { jetblue: { minimum: 250, increment: 250 }, qantas: { minimum: 500, increment: 500 } } },
};

export const TRANSFER_TIERS = {
  citi: [
    { tier: 'premium', label: 'Elite / Premier +', title: 'Citi Strata Elite · Strata Premier', more: 'Also Prestige and AT&T Access More' },
    { tier: 'standard', label: 'Other cards', title: 'Citi Strata · Double Cash · Custom Cash', more: 'Also ThankYou Preferred and other eligible ThankYou cards' },
  ],
  chase: [
    { tier: 'preferred', label: 'Preferred / Ink', title: 'Chase Sapphire Preferred · Ink Business Preferred', more: 'Also legacy Ink Plus' },
    { tier: 'reserve', label: 'Reserve', title: 'Chase Sapphire Reserve · Sapphire Reserve for Business', more: '' },
  ],
} as const;

// This program publishes a minimum without a known partner-specific increment.
export const PROGRAM_MINIMUM_ONLY: Partial<Record<ProgramId, number>> = { 'capital-one': 1000 };
