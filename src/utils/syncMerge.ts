import type { CreditCard, UserSettings } from '../types/index';
import { canonicalJson, cleanData } from './structuralData';
import { normalizeCard } from './migrationUtils';
import { validateAccountWindowChange, validateUsageChanges } from './usageValidation';

export interface SyncState { cards: CreditCard[]; settings: UserSettings; }
export class SyncConflictError extends Error {
  paths: string[];
  constructor(paths: string[], message = 'Conflicting changes were preserved for review.') { super(message); this.paths = paths; }
}
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const equal = (left: unknown, right: unknown) => canonicalJson(left) === canonicalJson(right);
const DERIVED = new Set(['reviewIssues', 'catalogUpdate', 'catalogRetired', 'accountAnniversary', 'needsAccountAnniversary', 'scheduleOpenedOn', 'scheduledEndsOn']);

// A field-wise merge drops computed properties, while a full snapshot can
// still contain them. Compare only persisted facts when checking for an echo.
const persistedFields = (state: SyncState) =>
  JSON.stringify(cleanData(state), (key, value) => DERIVED.has(key) ? undefined : value);

/** The proposed commit may already be on the server along with other devices'
 * edits. Only rebase later local edits if the server includes our write. */
export function includesUpload(base: SyncState, remote: SyncState, expected: SyncState): boolean {
  if (equal(remote, expected)) return true;
  if (equal(remote, base)) return false;
  try {
    return persistedFields(mergeSyncState(base, expected, remote)) === persistedFields(remote);
  } catch (error) {
    if (error instanceof SyncConflictError) return false;
    throw error;
  }
}

/** Three-way merge: deletions are changes, and independent IDs/fields can merge. */
export function mergeSyncState(base: SyncState, local: SyncState, remote: SyncState): SyncState {
  const conflicts: string[] = [];
  // Validate even when one side is unchanged; fast paths must not bypass IDs.
  for (const state of [base, local, remote]) {
    if (new Set(state.cards.map(item => item.id)).size !== state.cards.length) conflicts.push('wallet.cards:duplicate-id');
    for (const card of state.cards) {
      if (new Set((card.benefits ?? []).map(item => item.id)).size !== (card.benefits ?? []).length) conflicts.push(`wallet.cards[${card.id}].benefits:duplicate-id`);
      for (const benefit of card.benefits ?? []) if (new Set((benefit.usages ?? []).map(item => item.id)).size !== (benefit.usages ?? []).length) conflicts.push(`wallet.cards[${card.id}].benefits[${benefit.id}].usages:duplicate-id`);
    }
  }
  if (conflicts.length) throw new SyncConflictError([...new Set(conflicts)]);
  const merge = (before: unknown, mine: unknown, theirs: unknown, path: string): unknown => {
    if (equal(mine, before)) return theirs;
    if (equal(theirs, before) || equal(mine, theirs)) return mine;
    if (Array.isArray(before) && Array.isArray(mine) && Array.isArray(theirs) && [...before, ...mine, ...theirs].every(item => record(item) && typeof item.id === 'string')) {
      const index = (items: unknown[]) => new Map(items.map(item => [(item as { id: string }).id, item]));
      const b = index(before), l = index(mine), r = index(theirs);
      if ([b.size, l.size, r.size].some((size, i) => size !== [before.length, mine.length, theirs.length][i])) { conflicts.push(`${path}:duplicate-id`); return mine; }
      return [...new Set([...r.keys(), ...l.keys(), ...b.keys()])].flatMap(id => {
        const value = merge(b.get(id), l.get(id), r.get(id), `${path}[${id}]`);
        return value === undefined ? [] : [value];
      });
    }
    if (record(before) && record(mine) && record(theirs)) {
      const result: Record<string, unknown> = {};
      for (const key of new Set([...Object.keys(before), ...Object.keys(mine), ...Object.keys(theirs)])) {
        if (DERIVED.has(key) || (key === 'usedAmount' && Array.isArray(mine.usages))) continue;
        const value = merge(before[key], mine[key], theirs[key], `${path}.${key}`);
        if (value !== undefined) result[key] = value;
      }
      if (Array.isArray(result.usages)) result.usedAmount = result.usages.reduce((sum, item) => sum + (record(item) && typeof item.amount === 'number' && Number.isFinite(item.amount) ? item.amount : 0), 0);
      return result;
    }
    // A record deleted on one device and edited on the other requires a choice.
    conflicts.push(path);
    return mine;
  };
  const merged = merge(base, local, remote, 'wallet') as SyncState;
  if (conflicts.length) throw new SyncConflictError(conflicts);
  assertNewUsages(remote.cards, merged.cards);
  return merged;
}

/** A concurrent merge must not spend one certificate or coupon twice. */
function assertNewUsages(before: CreditCard[], after: CreditCard[]): void {
  for (const raw of after) {
    const card = normalizeCard(raw);
    const previous = before.find(item => item.id === card.id);
    if (previous) {
      try {
        validateAccountWindowChange(previous, card);
      } catch {
        throw new SyncConflictError([`wallet.cards[${card.id}].dates`]);
      }
    }
    for (const benefit of card.benefits ?? []) {
      const old = previous?.benefits.find(item => item.id === benefit.id);
      try {
        validateUsageChanges(card, old, benefit);
      } catch {
        throw new SyncConflictError([`wallet.cards[${card.id}].benefits[${benefit.id}].usages`]);
      }
    }
  }
}
