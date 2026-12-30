import { REWARD_PROFILES, TRANSFER_MINIMUMS } from '../data/rewardPrograms';
import type { CreditCard } from '../types/index.ts';
import type { ProgramId, TransferPreferences, TransferRatio, TransferRoute } from '../types/transfers.ts';

export function localDateString(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function effectiveRatio(route: TransferRoute, date: string, preferences: TransferPreferences): TransferRatio | null {
  if (route.addedOn && date < route.addedOn) return null;
  if (route.alternateRatio && ((route.program === 'chase' && preferences.chase === 'reserve') || (route.program === 'citi' && preferences.citi === 'standard'))) {
    return route.alternateRatio;
  }
  const upcoming = route.changes?.filter(change => change.date > date).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (upcoming) return upcoming.before;
  const latest = route.changes?.filter(change => change.date <= date).sort((a, b) => b.date.localeCompare(a.date))[0];
  return latest ? latest.after : route.ratio;
}

export function transferRateOptions(route: TransferRoute, date: string, preferences: TransferPreferences, onlyMine = false) {
  const selected = { ratio: effectiveRatio(route, date, preferences), preferences, label: '', cards: '' };
  const program = route.program;
  if (!route.alternateRatio || (program !== 'chase' && program !== 'citi')) return [selected];
  const groups: { label: string; cards: string; preferences: TransferPreferences }[] = route.program === 'citi' ? [
    { label: 'Elite / Premier +', cards: 'Citi Strata Elite, Strata Premier, Prestige and AT&T Access More', preferences: { ...preferences, citi: 'premium' } },
    { label: 'Other cards', cards: 'Citi Strata, Double Cash, Custom Cash, ThankYou Preferred and other eligible ThankYou cards', preferences: { ...preferences, citi: 'standard' } },
  ] : [
    { label: 'Preferred / Ink', cards: 'Chase Sapphire Preferred, Ink Business Preferred and legacy Ink Plus', preferences: { ...preferences, chase: 'preferred' } },
    { label: 'Reserve', cards: 'Chase Sapphire Reserve and Sapphire Reserve for Business', preferences: { ...preferences, chase: 'reserve' } },
  ];
  const options = groups.map(group => ({ ...group, ratio: effectiveRatio(route, date, group.preferences) }));
  const [first, second] = options;
  const equal = first.ratio === null || second.ratio === null
    ? first.ratio === second.ratio
    : Math.abs(first.ratio.to / first.ratio.from - second.ratio.to / second.ratio.from) < 1e-9;
  if (equal) return [selected];
  return onlyMine ? options.filter(option => option.preferences[program] === preferences[program]) : options;
}

export function ratioLabel(value: TransferRatio): string {
  if ([2, 3, 4, 5].includes(value.from)) return `${value.from}:${value.to}`;
  // Normalize catalog ratios (e.g. 250:200) to a readable per-point comparison.
  const multiple = value.to / value.from;
  return `1:${Number(multiple.toFixed(4))}`;
}

export function receivedPoints(amount: number, value: TransferRatio): number {
  return Math.floor((amount * value.to) / value.from + 1e-8);
}

export function transferRules(program: ProgramId, preferences: TransferPreferences, partnerId?: string): { minimum: number; increment: number } | null {
  const definition = TRANSFER_MINIMUMS[program];
  const tier = program in preferences ? preferences[program as keyof TransferPreferences] : undefined;
  return (partnerId ? definition?.partners?.[partnerId] : undefined) ?? (tier ? definition?.tiers?.[tier] : undefined) ?? definition?.default ?? null;
}

export function requiredPoints(target: number, value: TransferRatio, rules: { minimum: number; increment: number }): number {
  if (target <= 0) return 0;
  const raw = target * value.from / value.to;
  return Math.max(rules.minimum, Math.ceil((raw - 1e-8) / rules.increment) * rules.increment);
}

type ProgramAccount = Partial<Pick<CreditCard, 'id' | 'name' | 'templateId' | 'closedDate' | 'details'>>;
function rewardProfile(card: ProgramAccount) {
  if (card.closedDate) return null;
  if (card.details?.transferProgram) return {program: card.details.transferProgram, tier: card.details.transferTier};
  return REWARD_PROFILES[card.templateId || card.id || ''] ?? null;
}
export function recognizedProgram(card: ProgramAccount): ProgramId | null { return rewardProfile(card)?.program ?? null; }
export function walletPreferences(cards: ProgramAccount[]): Pick<TransferPreferences, 'chase' | 'citi'> {
  const profiles = cards.map(rewardProfile).filter(profile => profile !== null);
  return { chase: profiles.some(profile => profile.program === 'chase' && profile.tier === 'reserve') ? 'reserve' : 'preferred', citi: profiles.some(profile => profile.program === 'citi' && profile.tier === 'premium') ? 'premium' : 'standard' };
}
