import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { firebaseSyncTransport } from '../utils/cloudSyncTransport';
import type { CloudSyncTransport } from '../utils/cloudSyncTransport';
import { DEFAULT_SYNC_SETTINGS, SYNC_OWNER_KEY, syncSettingsKey, readSyncBase, readSyncSettings, parseCloudState, persistSyncCheckpoint } from '../utils/syncPersistence';
import type { CreditCard, UserSettings } from '../types/index';
import { canonicalJson } from '../utils/structuralData';
import { mergeSyncState, SyncConflictError } from '../utils/syncMerge';
import type { SyncState } from '../utils/syncMerge';

const DEFAULT_SETTINGS = DEFAULT_SYNC_SETTINGS;
interface Conflict { paths: string[]; local: SyncState; remote: SyncState; }
function backup(uid: string, state: unknown): void {
  const key = `cc-benefit-tracker:recovery:${uid}`;
  let previous: unknown[] = [];
  try { previous = JSON.parse(localStorage.getItem(key) || '[]'); } catch { /* Preserve the new copy even if a previous recovery entry was malformed. */ }
  const value = JSON.stringify([...(Array.isArray(previous) ? previous : []).slice(-4), { savedAt: new Date().toISOString(), state }]);
  localStorage.setItem(key, value);
  if (localStorage.getItem(key) !== value) throw new Error('Could not save the recovery copy. Download this device’s copy before closing.');
}
export const useCloudSync = (localCards: CreditCard[], setLocalCards: (cards: CreditCard[]) => void, storageError = '', transport: CloudSyncTransport = firebaseSyncTransport) => {
  const [user, setUser] = useState<User | null>(null);
  const [walletReady, setWalletReady] = useState(false);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [syncStatus, setSyncStatus] = useState<'loading' | 'synced' | 'error' | 'offline' | 'idle'>('idle');
  const [syncError, setSyncError] = useState('');
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [retry, setRetry] = useState(0);
  const [reconnect, setReconnect] = useState(0);
  const [serverConfirmed, setServerConfirmed] = useState(false);
  const latest = useRef<SyncState>({ cards: localCards, settings });
  const base = useRef<SyncState | null>(null);
  const readyUser = useRef<string | null>(null);
  const activeUser = useRef<string | null>(null);
  const saving = useRef<string | null>(null);
  const blocked = useRef(false);
  const snapshotVersion = useRef(0);
  const persistenceFailed = useRef(false);
  const settingsEdited = useRef(false);
  const acceptSnapshot = useCallback((uid: string, local: SyncState, remote: SyncState) => {
    persistSyncCheckpoint({ storage: localStorage, uid, local, remote, saveCards: setLocalCards, publishLocal: state => { latest.current = state; setSettings(state.settings); } });
    base.current = remote;
    snapshotVersion.current++;
    readyUser.current = uid;
    setWalletReady(true);
    persistenceFailed.current = false;
  }, [setLocalCards]);
  useLayoutEffect(() => { latest.current = { cards: localCards, settings }; }, [localCards, settings]);

  useEffect(() => transport.observeAuth(current => {
    activeUser.current = current?.uid ?? null;
    readyUser.current = null;
    setWalletReady(!!current && !storageError && localStorage.getItem(SYNC_OWNER_KEY) === current.uid && !!readSyncBase(localStorage, current.uid));
    setServerConfirmed(false);
    base.current = null;
    blocked.current = false;
    persistenceFailed.current = false;
    settingsEdited.current = false;
    const restoredSettings = current ? readSyncSettings(localStorage, current.uid) : DEFAULT_SETTINGS;
    latest.current = { ...latest.current, settings: restoredSettings };
    setSettings(restoredSettings);
    setConflict(null); setSyncError(''); setUser(current);
    setSyncStatus(current ? 'loading' : 'idle');
  }), [transport, storageError]);

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    let disposed = false;
    const fail = (error: unknown) => { if (!disposed) { persistenceFailed.current = true; setSyncError((error as Error).message); setSyncStatus('error'); } };
    const unsubscribe = transport.observeWallet(uid, snapshot => {
      if (disposed || activeUser.current !== uid || snapshot.hasPendingWrites) return;
      if (snapshot.fromCache) { setServerConfirmed(false); setSyncStatus('offline'); return; }
      setServerConfirmed(true);
      try {
        const remote = parseCloudState(snapshot.data);
        const first = readyUser.current !== uid;
        const previous = first ? (!storageError && localStorage.getItem(SYNC_OWNER_KEY) === uid ? readSyncBase(localStorage, uid) : null) : base.current;
        let merged: SyncState;
        if (blocked.current) {
          setConflict(current => current ? { ...current, remote } : current);
          return;
        }
        try {
          if (previous) merged = mergeSyncState(previous, latest.current, remote);
          else {
            if (latest.current.cards.length && canonicalJson(latest.current) !== canonicalJson(remote)) backup(localStorage.getItem(SYNC_OWNER_KEY) || 'unscoped-device', { unscopedDeviceCopy: latest.current });
            merged = settingsEdited.current ? { ...remote, settings: latest.current.settings } : remote;
          }
        } catch (error) {
          if (!(error instanceof SyncConflictError)) throw error;
          backup(uid, { base: previous, local: latest.current, remote });
          blocked.current = true;
          readyUser.current = uid;
          setConflict({ paths: error.paths, local: latest.current, remote });
          fail(error);
          return;
        }
        acceptSnapshot(uid, merged, remote);
        setSyncError('');
        setSyncStatus(canonicalJson(merged) === canonicalJson(remote) ? 'synced' : 'loading');
      } catch (error) { fail(error); }
    }, fail);
    return () => { disposed = true; unsubscribe(); };
  }, [user, acceptSnapshot, reconnect, storageError, transport]);

  useEffect(() => {
    if (!user || !serverConfirmed || readyUser.current !== user.uid || !base.current || blocked.current || persistenceFailed.current) return;
    const local = { cards: localCards, settings };
    if (canonicalJson(local) === canonicalJson(base.current)) { setSyncStatus('synced'); return; }
    const uid = user.uid;
    setSyncStatus('loading');
    const timer = setTimeout(async () => {
      if (saving.current === uid || activeUser.current !== uid || blocked.current || persistenceFailed.current) return;
      saving.current = uid;
      setSyncStatus('loading');
      const original = base.current!;
      const draft = latest.current;
      const version = snapshotVersion.current;
      let succeeded = false;
      let remoteSeen = original;
      try {
        const committed = await transport.transact(uid, remote => {
          if (activeUser.current !== uid) throw new Error('Account changed before saving.');
          remoteSeen = remote;
          return mergeSyncState(original, draft, remote);
        });
        if (activeUser.current !== uid) return;
        if (snapshotVersion.current === version) {
          remoteSeen = committed;
          // Preserve edits made while the transaction was in flight, and adopt
          // any concurrent remote records before acknowledging this baseline.
          const merged = mergeSyncState(draft, latest.current, committed);
          try { acceptSnapshot(uid, merged, committed); }
          catch (error) { persistenceFailed.current = true; throw error; }
        }
        setSyncError(''); succeeded = true;
      } catch (error) {
        if (activeUser.current !== uid) return;
        if (error instanceof SyncConflictError) {
          try { backup(uid, { base: original, local: latest.current, remote: remoteSeen }); } catch (recoveryError) { setSyncError((recoveryError as Error).message); }
          blocked.current = true;
          setConflict({ paths: error.paths, local: latest.current, remote: remoteSeen });
        }
        setSyncError(previous => previous || (error as Error).message); setSyncStatus('error');
      } finally {
        if (saving.current === uid) saving.current = null;
        if (succeeded && activeUser.current === uid) setRetry(value => value + 1);
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [localCards, settings, user, retry, serverConfirmed, transport, acceptSnapshot]);

  const loginWithGoogle = async () => { try { setSyncStatus('loading'); await transport.login(); } catch (error) { setSyncError((error as Error).message); setSyncStatus('error'); } };
  const logout = async () => {
    try {
      if (user && canonicalJson(latest.current) !== canonicalJson(base.current)) backup(user.uid, { unsyncedBeforeLogout: latest.current });
      await transport.logout();
      // Clearing the signed-out view is not an offline deletion of every card.
      localStorage.removeItem(SYNC_OWNER_KEY);
      setLocalCards([]); setSettings(DEFAULT_SETTINGS); } catch (error) { setSyncError((error as Error).message); setSyncStatus('error'); }
  };
  const useCloudCopy = () => {
    if (!user || !conflict) return;
    try {
      backup(user.uid, { deviceCopyBeforeResolution: latest.current, cloud: conflict.remote });
      acceptSnapshot(user.uid, conflict.remote, conflict.remote);
      blocked.current = false; setConflict(null); setSyncError('');
      setSyncStatus(serverConfirmed ? 'synced' : 'offline');
    } catch (error) { persistenceFailed.current = true; setSyncError((error as Error).message); setSyncStatus('error'); }
  };
  const downloadDeviceCopy = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(latest.current, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'benefit-tracker-device-copy.json'; link.click(); URL.revokeObjectURL(url);
  };
  const updateSettings = useCallback((updates: Partial<UserSettings>) => {
    const uid = activeUser.current;
    if (!uid) return;
    try {
      const next = { ...latest.current.settings, ...updates };
      localStorage.setItem(syncSettingsKey(uid), JSON.stringify(next));
      settingsEdited.current = true;
      latest.current = { ...latest.current, settings: next };
      setSettings(next);
    } catch (error) { setSyncError((error as Error).message); setSyncStatus('error'); }
  }, []);
  return { user, walletReady, settings, syncStatus, syncError, conflict, loginWithGoogle, logout, updateSettings, useCloudCopy, downloadDeviceCopy, retrySync: () => { setSyncError(''); setRetry(value => value + 1); setReconnect(value => value + 1); } };
};
