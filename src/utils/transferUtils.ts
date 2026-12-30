import { isCardClosed, isBeforeOpening } from './accountDates';
import { REWARD_PROFILES, TRANSFER_MINIMUMS, TRANSFER_TIERS, PROGRAM_MINIMUM_ONLY } from '../data/rewardPrograms';
import type { CreditCard } from '../types/index.ts';
import type { ProgramId, TransferPreferences, TransferRatio, TransferRoute } from '../types/transfers.ts';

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

export function transferTiers(route: TransferRoute, preferences: TransferPreferences) {
  const program = route.program;
  if (!route.alternateRatio || (program !== 'chase' && program !== 'citi')) return [];
  return TRANSFER_TIERS[program].map(group => ({
    ...group, preference: { [program]: group.tier }, selected: preferences[program] === group.tier,
  }));
}

export function sendConstraint(amount: number, program: ProgramId, rules: ReturnType<typeof transferRules>) {
  const minimum = rules?.minimum ?? PROGRAM_MINIMUM_ONLY[program];
  if (minimum && amount < minimum) return `Min. ${minimum.toLocaleString('en-US')}`;
  if (rules && amount % rules.increment !== 0) return `Multiples of ${rules.increment.toLocaleString('en-US')}`;
  return null;
}

export function transferRateOptions(route: TransferRoute, date: string, preferences: TransferPreferences, onlyMine = false) {
  const selected = { ratio: effectiveRatio(route, date, preferences), preferences, label: '', cards: '' };
  const program = route.program;
  if (!route.alternateRatio || (program !== 'chase' && program !== 'citi')) return [selected];
  const options = transferTiers(route, preferences).map(group => {
    const prefs = { ...preferences, ...group.preference };
    return { label: group.label, cards: [group.title, group.more].filter(Boolean).join('. '),
      preferences: prefs, ratio: effectiveRatio(route, date, prefs) };
  });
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
  if (isCardClosed(card) || isBeforeOpening(card)) return null;
  if (card.details?.transferProgram) return {program: card.details.transferProgram, tier: card.details.transferTier};
  return REWARD_PROFILES[card.templateId || card.id || ''] ?? null;
}
export function recognizedProgram(card: ProgramAccount): ProgramId | null { return rewardProfile(card)?.program ?? null; }
export function walletPreferences(cards: ProgramAccount[]): Pick<TransferPreferences, 'chase' | 'citi'> {
  const profiles = cards.map(rewardProfile).filter(profile => profile !== null);
  return { chase: profiles.some(profile => profile.program === 'chase' && profile.tier === 'reserve') ? 'reserve' : 'preferred', citi: profiles.some(profile => profile.program === 'citi' && profile.tier === 'premium') ? 'premium' : 'standard' };
}
