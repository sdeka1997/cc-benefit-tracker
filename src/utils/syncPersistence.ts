import type { CreditCard, UserData, UserSettings } from '../types/index';
import type { SyncState } from './syncMerge';
import { assertWalletShape, canonicalJson } from './structuralData';

const JOURNAL_KEY = 'cc-benefit-tracker:checkpoint-in-progress';

export function requireCompleteCheckpoint(storage: DeviceStorage) {
  if (storage.getItem(JOURNAL_KEY) !== null) throw new Error('An interrupted wallet save needs recovery. Retry sync before editing.');
}

interface Journal {
  uid: string;
  // Null preserves a known owner's device copy without inventing a merge base.
  remote: SyncState | null;
  settings: UserSettings;
  cards?: CreditCard[];
  clearUpload?: boolean;
}

function finishCheckpoint(storage: DeviceStorage, { uid, settings, remote, clearUpload }: Journal) {
  storage.setItem(syncSettingsKey(uid), JSON.stringify(settings));
  if (remote) storage.setItem(syncBaseKey(uid), JSON.stringify(remote));
  else storage.removeItem(syncBaseKey(uid));
  storage.setItem(SYNC_OWNER_KEY, uid);
  storage.removeItem(pendingKey(uid));
  if (clearUpload) storage.removeItem(uploadKey(uid));
  storage.removeItem(JOURNAL_KEY);
}

/** Finish a partial save before interpreting any differences as user edits. */
export function recoverCheckpoint(storage: DeviceStorage) {
  const raw = storage.getItem(JOURNAL_KEY);
  if (raw === null) return;
  const journal: Journal = JSON.parse(raw);
  const owner = storage.getItem(SYNC_OWNER_KEY);
  if (!journal.uid || (owner && owner !== journal.uid) || typeof journal.settings?.showGlobalExpiryDate !== 'boolean'
      || (journal.remote !== null && typeof journal.remote?.settings?.showGlobalExpiryDate !== 'boolean')) throw new Error('Cannot verify the interrupted wallet save.');
  if (journal.remote) assertWalletShape(journal.remote.cards);
  const intended = journal.cards ?? journal.remote?.cards;
  assertWalletShape(intended);
  // Cards are the first write. If interrupted before it, the old pair is still intact.
  const current = storage.getItem(WALLET_STORAGE_KEY);
  if (current === JSON.stringify(intended)) finishCheckpoint(storage, journal);
  else storage.removeItem(JOURNAL_KEY);
}

export const DEFAULT_SYNC_SETTINGS: UserSettings = { showGlobalExpiryDate: false };
export const SYNC_OWNER_KEY = 'cc-benefit-tracker:owner';
export const WALLET_STORAGE_KEY = 'cc-benefit-tracker:cards';
export const syncBaseKey = (uid: string) => `cc-benefit-tracker:sync-base:${uid}`;
export const syncSettingsKey = (uid: string) => `cc-benefit-tracker:settings:${uid}`;
const uploadKey = (uid: string) => `cc-benefit-tracker:upload:${uid}`;
type DeviceStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Save the proposed write before allowing the transaction to commit. A later
 * local edit may undo the entire draft while the server response is in flight. */
export function stageUpload(storage: DeviceStorage, uid: string, draft: SyncState, expected: SyncState) {
  const same = canonicalJson(draft) === canonicalJson(expected);
  storage.setItem(uploadKey(uid), JSON.stringify({ draft, expected: same ? undefined : expected }));
}

export function readUpload(storage: DeviceStorage, uid: string) {
  const raw = storage.getItem(uploadKey(uid));
  if (raw === null) return null;
  const { draft, expected = draft } = JSON.parse(raw) as { draft: SyncState; expected?: SyncState };
  for (const state of [draft, expected]) {
    assertWalletShape(state?.cards);
    if (typeof state.settings?.showGlobalExpiryDate !== 'boolean') throw new Error('The interrupted upload needs review.');
  }
  return { draft, expected };
}

export function readSyncBase(storage: DeviceStorage, uid: string): SyncState | null {
  try {
    const value = storage.getItem(syncBaseKey(uid));
    if (!value) return null;
    const state = JSON.parse(value) as SyncState;
    assertWalletShape(state.cards);
    if (typeof state.settings?.showGlobalExpiryDate !== 'boolean') return null;
    return state;
  } catch { return null; }
}

/** Read the wallet and its baseline together. Only an explicit [] means all cards were removed. */
export function readDeviceCheckpoint(storage: DeviceStorage, uid: string) {
  if (storage.getItem(SYNC_OWNER_KEY) !== uid) return null;
  const raw = storage.getItem(WALLET_STORAGE_KEY);
  if (raw === null) return null;
  const cards: unknown = JSON.parse(raw);
  assertWalletShape(cards);
  return { cards, base: readSyncBase(storage, uid) };
}

export function readSavedSettings(storage: DeviceStorage, uid: string): UserSettings | undefined {
  try {
    const saved = JSON.parse(storage.getItem(syncSettingsKey(uid)) || 'null');
    if (typeof saved?.showGlobalExpiryDate === 'boolean') return saved;
  } catch { /* Recover a known setting from the previous baseline, if available. */ }
}

/** A fresh hook's default is not an edit to the last acknowledged preference. */
export function readSyncSettings(storage: DeviceStorage, uid: string): UserSettings {
  return readSavedSettings(storage, uid) ?? readSyncBase(storage, uid)?.settings ?? DEFAULT_SYNC_SETTINGS;
}

export function parseCloudState(data?: Partial<UserData>, previous?: SyncState | null): SyncState {
  if (data === undefined && previous?.cards.length) {
    throw new Error('The cloud wallet is missing. The device copy has been kept.');
  }
  const cards = data === undefined ? [] : data?.cards;
  assertWalletShape(cards);
  if (data?.settings !== undefined && (!data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings) || (data.settings.showGlobalExpiryDate !== undefined && typeof data.settings.showGlobalExpiryDate !== 'boolean'))) throw new Error('The saved cloud settings are malformed. No local data was replaced.');
  return { cards, settings: { ...DEFAULT_SYNC_SETTINGS, ...data?.settings } };
}

// Capture the storage values this tab has acknowledged. Local card edits are
// synchronous, so compare those against the latest wallet instead of the copy
// at subscription time. The first snapshot also guards an unclaimed cache.
export function watchCheckpoint(storage: DeviceStorage, uid: string) {
  const owner = storage.getItem(SYNC_OWNER_KEY);
  const cards = storage.getItem(WALLET_STORAGE_KEY);
  const settings = storage.getItem(syncSettingsKey(uid));
  const base = storage.getItem(syncBaseKey(uid));
  const upload = storage.getItem(uploadKey(uid));
  return (editedCards?: CreditCard[]) => {
    requireCompleteCheckpoint(storage);
    const current = storage.getItem(WALLET_STORAGE_KEY);
    const sameWallet = editedCards
      ? current !== null && canonicalJson(JSON.parse(current)) === canonicalJson(editedCards)
      : current === cards;
    if (!sameWallet || storage.getItem(SYNC_OWNER_KEY) !== owner || storage.getItem(uploadKey(uid)) !== upload ||
        storage.getItem(syncSettingsKey(uid)) !== settings || storage.getItem(syncBaseKey(uid)) !== base) {
      throw new Error('The wallet changed in another tab. Reload before syncing.');
    }
  };
}

const pendingKey = (uid: string) => `cc-benefit-tracker:pending:${uid}`;

/** Keep unsent edits paired with their original merge base across sign-out and account switches. */
export function preservePendingWallet(storage: DeviceStorage, uid: string) {
  const checkpoint = readDeviceCheckpoint(storage, uid);
  if (!checkpoint) return;
  const local = { cards: checkpoint.cards, settings: readSyncSettings(storage, uid) };
  if (storage.getItem(uploadKey(uid)) === null && canonicalJson(local) === canonicalJson(checkpoint.base)) {
    storage.removeItem(pendingKey(uid));
    return;
  }
  const value = JSON.stringify({ local, base: checkpoint.base });
  storage.setItem(pendingKey(uid), value);
  if (storage.getItem(pendingKey(uid)) !== value) throw new Error('Could not preserve pending wallet changes.');
}

export function readPendingWallet(storage: DeviceStorage, uid: string) {
  const raw = storage.getItem(pendingKey(uid));
  if (raw === null) return null;
  const pending = JSON.parse(raw);
  for (const state of pending?.base === null ? [pending.local] : [pending?.local, pending?.base]) {
    assertWalletShape(state?.cards);
    if (typeof state.settings?.showGlobalExpiryDate !== 'boolean') throw new Error('Pending wallet settings are unreadable.');
  }
  return pending as { local: SyncState; base: SyncState | null };
}

/** Never acknowledge a remote baseline until its merged device copy is durable. */
export function persistSyncCheckpoint({ storage, uid, local, remote, saveCards, publishLocal, clearUpload }: {
  storage: DeviceStorage;
  uid: string;
  local: SyncState;
  remote: SyncState | null;
  clearUpload: boolean;
  saveCards: (cards: CreditCard[]) => void;
  publishLocal: (state: SyncState) => void;
}): void {
  requireCompleteCheckpoint(storage);
  // A failed account switch must not attribute the new wallet to the old owner.
  const owner = storage.getItem(SYNC_OWNER_KEY);
  if (owner !== uid) {
    if (owner) preservePendingWallet(storage, owner);
    storage.removeItem(SYNC_OWNER_KEY);
  }
  const journal: Journal = { uid, remote, settings: local.settings, clearUpload };
  if (!remote || JSON.stringify(local.cards) !== JSON.stringify(remote.cards)) journal.cards = local.cards;
  storage.setItem(JOURNAL_KEY, JSON.stringify(journal));
  try {
    saveCards(local.cards);
  } catch (error) {
    storage.removeItem(JOURNAL_KEY);
    throw error;
  }
  publishLocal(local);
  finishCheckpoint(storage, journal);
}
