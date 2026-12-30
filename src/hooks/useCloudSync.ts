import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { auth, db, googleProvider, signInWithPopup, signOut, onAuthStateChanged, doc, onSnapshot, runTransaction } from '../firebase';
import type { CreditCard, UserData, UserSettings } from '../types/index';
import { assertWalletShape, canonicalJson, cleanData } from '../utils/structuralData';
import { mergeSyncState, SyncConflictError } from '../utils/syncMerge';
import type { SyncState } from '../utils/syncMerge';

const DEFAULT_SETTINGS: UserSettings = { showGlobalExpiryDate: false };
interface Conflict { paths: string[]; local: SyncState; remote: SyncState; }
const cacheKey = (uid: string) => `cc-benefit-tracker:sync-base:${uid}`;
function readBase(uid: string): SyncState | null {
  try { const value = localStorage.getItem(cacheKey(uid)); if (!value) return null; const state = JSON.parse(value); assertWalletShape(state.cards); return state; } catch { return null; }
}
function backup(uid: string, state: unknown): void {
  const key = `cc-benefit-tracker:recovery:${uid}`;
  let previous: unknown[] = [];
  try { previous = JSON.parse(localStorage.getItem(key) || '[]'); } catch { /* Preserve the new copy even if a previous recovery entry was malformed. */ }
  const value = JSON.stringify([...(Array.isArray(previous) ? previous : []).slice(-4), { savedAt: new Date().toISOString(), state }]);
  localStorage.setItem(key, value);
  if (localStorage.getItem(key) !== value) throw new Error('Could not save the recovery copy. Download this device’s copy before closing.');
}
function cloudState(data?: Partial<UserData>): SyncState {
  assertWalletShape(data?.cards ?? []);
  if (data?.settings !== undefined && (!data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings))) throw new Error('The saved cloud settings are malformed. No local data was replaced.');
  return { cards: data?.cards ?? [], settings: { ...DEFAULT_SETTINGS, ...data?.settings } };
}

export const useCloudSync = (localCards: CreditCard[], setLocalCards: (cards: CreditCard[]) => void, storageError = '') => {
  const [user, setUser] = useState<User | null>(null);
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
  useLayoutEffect(() => { latest.current = { cards: localCards, settings }; }, [localCards, settings]);

  useEffect(() => onAuthStateChanged(auth, current => {
    activeUser.current = current?.uid ?? null;
    readyUser.current = null;
    setServerConfirmed(false);
    base.current = null;
    blocked.current = false;
    setConflict(null); setSyncError(''); setUser(current);
    setSyncStatus(current ? 'loading' : 'idle');
  }), []);

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    let disposed = false;
    const reference = doc(db, 'users', uid);
    const fail = (error: unknown) => { if (!disposed) { setSyncError((error as Error).message); setSyncStatus('error'); } };
    const unsubscribe = onSnapshot(reference, { includeMetadataChanges: true }, snapshot => {
      if (disposed || activeUser.current !== uid || snapshot.metadata.hasPendingWrites) return;
      if (snapshot.metadata.fromCache) { setServerConfirmed(false); setSyncStatus('offline'); return; }
      setServerConfirmed(true);
      try {
        const remote = cloudState(snapshot.exists() ? snapshot.data() as UserData : undefined);
        const first = readyUser.current !== uid;
        const previous = first ? (!storageError && localStorage.getItem('cc-benefit-tracker:owner') === uid ? readBase(uid) : null) : base.current;
        let merged: SyncState;
        if (blocked.current) {
          setConflict(current => current ? { ...current, remote } : current);
          return;
        }
        try {
          if (previous) merged = mergeSyncState(previous, latest.current, remote);
          else {
            if (latest.current.cards.length && canonicalJson(latest.current) !== canonicalJson(remote)) backup(uid, { unscopedDeviceCopy: latest.current });
            merged = remote;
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
        base.current = remote;
        snapshotVersion.current++;
        readyUser.current = uid;
        localStorage.setItem('cc-benefit-tracker:owner', uid);
        localStorage.setItem(cacheKey(uid), JSON.stringify(remote));
        latest.current = merged;
        setLocalCards(merged.cards); setSettings(merged.settings);
        setSyncError('');
        setSyncStatus(canonicalJson(merged) === canonicalJson(remote) ? 'synced' : 'loading');
      } catch (error) { fail(error); }
    }, fail);
    return () => { disposed = true; unsubscribe(); };
  }, [user, setLocalCards, reconnect, storageError]);

  useEffect(() => {
    if (!user || !serverConfirmed || readyUser.current !== user.uid || !base.current || blocked.current) return;
    const local = { cards: localCards, settings };
    if (canonicalJson(local) === canonicalJson(base.current)) { setSyncStatus('synced'); return; }
    const uid = user.uid;
    setSyncStatus('loading');
    const timer = setTimeout(async () => {
      if (saving.current === uid || activeUser.current !== uid || blocked.current) return;
      saving.current = uid;
      setSyncStatus('loading');
      const original = base.current!;
      const draft = latest.current;
      const version = snapshotVersion.current;
      let succeeded = false;
      let remoteSeen = original;
      try {
        const reference = doc(db, 'users', uid);
        const committed = await runTransaction(db, async transaction => {
          if (activeUser.current !== uid) throw new Error('Account changed before saving.');
          const snapshot = await transaction.get(reference);
          remoteSeen = cloudState(snapshot.exists() ? snapshot.data() as UserData : undefined);
          const merged = mergeSyncState(original, draft, remoteSeen);
          if (canonicalJson(merged) !== canonicalJson(remoteSeen)) transaction.set(reference, cleanData({ ...merged, lastUpdated: new Date().toISOString() }) as UserData, { merge: true });
          return merged;
        });
        if (activeUser.current !== uid) return;
        if (snapshotVersion.current === version) base.current = committed;
        localStorage.setItem(cacheKey(uid), JSON.stringify(base.current));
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
  }, [localCards, settings, user, retry, serverConfirmed]);

  const loginWithGoogle = async () => { try { setSyncStatus('loading'); await signInWithPopup(auth, googleProvider); } catch (error) { setSyncError((error as Error).message); setSyncStatus('error'); } };
  const logout = async () => {
    try {
      if (user && canonicalJson(latest.current) !== canonicalJson(base.current)) backup(user.uid, { unsyncedBeforeLogout: latest.current });
      await signOut(auth);
      // Clearing the signed-out view is not an offline deletion of every card.
      localStorage.removeItem('cc-benefit-tracker:owner');
      setLocalCards([]); setSettings(DEFAULT_SETTINGS); } catch (error) { setSyncError((error as Error).message); setSyncStatus('error'); }
  };
  const useCloudCopy = () => {
    if (!user || !conflict) return;
    try {
      backup(user.uid, { deviceCopyBeforeResolution: latest.current, cloud: conflict.remote });
      base.current = conflict.remote; latest.current = conflict.remote;
      localStorage.setItem(cacheKey(user.uid), JSON.stringify(conflict.remote));
      blocked.current = false; setConflict(null); setSyncError('');
      setLocalCards(conflict.remote.cards); setSettings(conflict.remote.settings); setSyncStatus(serverConfirmed ? 'synced' : 'offline');
    } catch (error) { setSyncError((error as Error).message); }
  };
  const downloadDeviceCopy = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(latest.current, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'benefit-tracker-device-copy.json'; link.click(); URL.revokeObjectURL(url);
  };
  const updateSettings = useCallback((updates: Partial<UserSettings>) => setSettings(current => ({ ...current, ...updates })), []);
  return { user, settings, syncStatus, syncError, conflict, loginWithGoogle, logout, updateSettings, useCloudCopy, downloadDeviceCopy, retrySync: () => { setSyncError(''); setRetry(value => value + 1); setReconnect(value => value + 1); } };
};
