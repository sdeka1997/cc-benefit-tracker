import type { CreditCard, UserData, UserSettings } from '../types/index';
import type { SyncState } from './syncMerge';
import { assertWalletShape, canonicalJson } from './structuralData';

export const DEFAULT_SYNC_SETTINGS: UserSettings = { showGlobalExpiryDate: false };
export const SYNC_OWNER_KEY = 'cc-benefit-tracker:owner';
export const WALLET_STORAGE_KEY = 'cc-benefit-tracker:cards';
export const syncBaseKey = (uid: string) => `cc-benefit-tracker:sync-base:${uid}`;
export const syncSettingsKey = (uid: string) => `cc-benefit-tracker:settings:${uid}`;
type DeviceStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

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
  const base = readSyncBase(storage, uid);
  if (!raw || !base) return null;
  const cards: unknown = JSON.parse(raw);
  assertWalletShape(cards);
  return { cards, base };
}

/** A fresh hook's default is not an edit to the last acknowledged preference. */
export function readSyncSettings(storage: DeviceStorage, uid: string): UserSettings {
  try {
    const saved = JSON.parse(storage.getItem(syncSettingsKey(uid)) || 'null');
    if (typeof saved?.showGlobalExpiryDate === 'boolean') return saved;
  } catch { /* Recover a known setting from the previous baseline, if available. */ }
  return readSyncBase(storage, uid)?.settings ?? DEFAULT_SYNC_SETTINGS;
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
  return (editedCards?: CreditCard[]) => {
    const current = storage.getItem(WALLET_STORAGE_KEY);
    const sameWallet = editedCards
      ? current !== null && canonicalJson(JSON.parse(current)) === canonicalJson(editedCards)
      : current === cards;
    if (!sameWallet || storage.getItem(SYNC_OWNER_KEY) !== owner ||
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
  if (canonicalJson(local) === canonicalJson(checkpoint.base)) {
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
  for (const state of [pending?.local, pending?.base]) {
    assertWalletShape(state?.cards);
    if (typeof state.settings?.showGlobalExpiryDate !== 'boolean') throw new Error('Pending wallet settings are unreadable.');
  }
  return pending as { local: SyncState; base: SyncState };
}

/** Never acknowledge a remote baseline until its merged device copy is durable. */
export function persistSyncCheckpoint({ storage, uid, local, remote, saveCards, publishLocal }: {
  storage: DeviceStorage;
  uid: string;
  local: SyncState;
  remote: SyncState;
  saveCards: (cards: CreditCard[]) => void;
  publishLocal: (state: SyncState) => void;
}): void {
  // A failed account switch must not attribute the new wallet to the old owner.
  const owner = storage.getItem(SYNC_OWNER_KEY);
  if (owner !== uid) {
    if (owner) preservePendingWallet(storage, owner);
    storage.removeItem(SYNC_OWNER_KEY);
  }
  storage.setItem(syncSettingsKey(uid), JSON.stringify(local.settings));
  saveCards(local.cards); // Synchronous persistence; a failure leaves the old baseline intact.
  publishLocal(local);
  storage.setItem(syncBaseKey(uid), JSON.stringify(remote));
  storage.setItem(SYNC_OWNER_KEY, uid);
  storage.removeItem(pendingKey(uid));
}
