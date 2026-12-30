import type { CreditCard, UserData, UserSettings } from '../types/index';
import type { SyncState } from './syncMerge';
import { assertWalletShape } from './structuralData';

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
  if (storage.getItem(SYNC_OWNER_KEY) !== uid) storage.removeItem(SYNC_OWNER_KEY);
  storage.setItem(syncSettingsKey(uid), JSON.stringify(local.settings));
  saveCards(local.cards); // Synchronous persistence; a failure leaves the old baseline intact.
  publishLocal(local);
  storage.setItem(syncBaseKey(uid), JSON.stringify(remote));
  storage.setItem(SYNC_OWNER_KEY, uid);
}
