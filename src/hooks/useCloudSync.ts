import { backup, findRecovery, dismissRecovery, downloadWallet, type RecoveryOffer } from '../utils/walletRecovery';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { firebaseSyncTransport } from '../utils/cloudSyncTransport';
import type { CloudSyncTransport } from '../utils/cloudSyncTransport';
import {
  DEFAULT_SYNC_SETTINGS, SYNC_OWNER_KEY, syncSettingsKey, readDeviceCheckpoint, readSavedSettings, readSyncSettings,
  recoverCheckpoint, parseCloudState, persistSyncCheckpoint, watchCheckpoint, preservePendingWallet, readPendingWallet,
  stageUpload, readUpload,
} from '../utils/syncPersistence';
import type { CreditCard, UserSettings } from '../types/index';
import { canonicalJson } from '../utils/structuralData';
import { includesUpload, mergeSyncState, SyncConflictError } from '../utils/syncMerge';
import type { SyncState } from '../utils/syncMerge';

const DEFAULT_SETTINGS = DEFAULT_SYNC_SETTINGS;
interface Conflict { paths: string[]; local: SyncState; remote: SyncState; }
export const useCloudSync = (localCards: CreditCard[], setLocalCards: (cards: CreditCard[]) => void, storageError = '', transport: CloudSyncTransport = firebaseSyncTransport) => {
  const [user, setUser] = useState<User | null>(null);
  const [walletReady, setWalletReady] = useState(false);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [syncStatus, setSyncStatus] = useState<'loading' | 'synced' | 'error' | 'offline' | 'idle'>('idle');
  const [syncError, setSyncError] = useState('');
  const [recovery, setRecovery] = useState<RecoveryOffer | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [retry, setRetry] = useState(0);
  const [reconnect, setReconnect] = useState(0);
  const [serverConfirmed, setServerConfirmed] = useState(false);
  const latest = useRef<SyncState>({ cards: localCards, settings });
  const base = useRef<SyncState | null>(null);
  const readyUser = useRef<string | null>(null);
  const activeUser = useRef<string | null>(null);
  const saving = useRef<symbol | null>(null);
  const unresolvedUpload = useRef(false);
  const deviceOwner = useRef<string | null>(null);
  const blocked = useRef(false);
  const snapshotVersion = useRef(0);
  const persistenceFailed = useRef(false);
  const settingsEdited = useRef(false);
  const checkStorage = useRef<ReturnType<typeof watchCheckpoint> | null>(null);
  const checkCurrent = useCallback(() => {
    if (!checkStorage.current) throw new Error('Wallet storage is unavailable. Retry syncing.');
    checkStorage.current(readyUser.current ? latest.current.cards : undefined);
  }, []);
  const acceptSnapshot = useCallback((uid: string, local: SyncState, remote: SyncState | null, clearUpload = true) => {
    checkCurrent();
    try {
      persistSyncCheckpoint({ storage: localStorage, uid, local, remote, clearUpload, saveCards: setLocalCards, publishLocal: state => {
        deviceOwner.current = uid;
        latest.current = state;
        setSettings(state.settings);
      } });
    } finally {
      // A partial storage failure can leave the settings or wallet written.
      // Allow a retry against those values, never against a different tab's edits.
      checkStorage.current = watchCheckpoint(localStorage, uid);
    }
    base.current = remote;
    unresolvedUpload.current = !clearUpload;
    snapshotVersion.current++;
    readyUser.current = uid;
    setWalletReady(true);
    persistenceFailed.current = false;
  }, [setLocalCards, checkCurrent]);
  useLayoutEffect(() => { latest.current = { cards: localCards, settings }; }, [localCards, settings]);

  const restoreSession = useCallback((current: User | null) => {
    activeUser.current = current?.uid ?? null;
    readyUser.current = null;
    saving.current = null;
    unresolvedUpload.current = false;
    setServerConfirmed(false);
    base.current = null;
    checkStorage.current = null;
    let loadError = '';
    // Another tab can change both owner and cards between mount and auth.
    // Never pair its baseline with the previous owner's in-memory cards.
    try {
      if (current) recoverCheckpoint(localStorage);
      deviceOwner.current = localStorage.getItem(SYNC_OWNER_KEY);
      if (current) checkStorage.current = watchCheckpoint(localStorage, current.uid);
      const cached = current && !storageError && readDeviceCheckpoint(localStorage, current.uid);
      if (cached) {
        if (canonicalJson(latest.current.cards) !== canonicalJson(cached.cards)) setLocalCards(cached.cards);
        latest.current = { ...latest.current, cards: cached.cards };
        deviceOwner.current = current.uid;
        base.current = cached.base;
        readyUser.current = current.uid;
      } else if (current) {
        const pending = readPendingWallet(localStorage, current.uid);
        if (pending) acceptSnapshot(current.uid, pending.local, pending.base, false);
      }
    } catch (error) {
      checkStorage.current = null;
      loadError = (error as Error).message;
    }
    setWalletReady(!!readyUser.current);
    blocked.current = false;
    persistenceFailed.current = false;
    settingsEdited.current = false;
    const restoredSettings = current && !storageError ? readSyncSettings(localStorage, current.uid) : DEFAULT_SETTINGS;
    latest.current = { ...latest.current, settings: restoredSettings };
    setSettings(restoredSettings);
    setRecovery(null); setConflict(null); setSyncError(loadError); setUser(current);
    setSyncStatus(loadError ? 'error' : current ? 'loading' : 'idle');
  }, [storageError, setLocalCards, acceptSnapshot]);
  useEffect(() => {
    const unsubscribe = transport.observeAuth(restoreSession);
    return () => {
      activeUser.current = null;
      saving.current = null;
      unsubscribe();
    };
  }, [transport, restoreSession]);

  const retrySync = () => {
    if (!user || activeUser.current !== user.uid) return;
    restoreSession(user);
    setReconnect(value => value + 1);
  };

  useEffect(() => {
    if (!user || !checkStorage.current) return;
    const uid = user.uid;
    let disposed = false;
    const fail = (error: unknown) => { if (!disposed) { persistenceFailed.current = true; setSyncError((error as Error).message); setSyncStatus('error'); } };
    const unsubscribe = transport.observeWallet(uid, snapshot => {
      if (disposed || activeUser.current !== uid || snapshot.hasPendingWrites) return;
      if (snapshot.fromCache) { setServerConfirmed(false); setSyncStatus('offline'); return; }
      setServerConfirmed(true);
      try {
        checkCurrent();
        const ownedWithoutBase = readyUser.current === uid && !base.current;
        const remote = parseCloudState(snapshot.data, ownedWithoutBase ? latest.current : base.current);
        // An acknowledgment can arrive here before the transaction resolves,
        // or on a fresh page after a reload or account switch.
        const upload = readyUser.current === uid && readUpload(localStorage, uid);
        const acknowledged = !!(base.current && upload && includesUpload(base.current, remote, upload.expected));
        const previous = acknowledged && upload ? upload.draft : base.current;
        let merged: SyncState;
        let unmatched: RecoveryOffer | null = null;
        if (blocked.current) {
          setConflict(current => current ? { ...current, remote } : current);
          return;
        }
        try {
          if (previous) merged = mergeSyncState(previous, latest.current, remote);
          else {
            // Without the shared version, an absent item could be an offline
            // addition or a remote deletion. Neither side can win implicitly.
            const cardsDiffer = canonicalJson(latest.current.cards) !== canonicalJson(remote.cards);
            if (ownedWithoutBase && cardsDiffer) {
              throw new SyncConflictError(['wallet.cards'],
                'Sync paused. The device and cloud copies differ, and the last synced version is unavailable. Download this device’s copy before using the cloud copy, which will replace the records shown here.');
            }
            const savedSettings = ownedWithoutBase && !settingsEdited.current && readSavedSettings(localStorage, uid);
            if (savedSettings && canonicalJson(savedSettings) !== canonicalJson(remote.settings)) {
              throw new SyncConflictError(['wallet.settings'],
                'Sync paused. This device and the cloud have different display settings and the last synced version is unavailable. Using the cloud copy will replace the settings on this device.');
            }
            if (latest.current.cards.length && cardsDiffer) {
              const savedAt = backup(deviceOwner.current, { unscopedDeviceCopy: latest.current });
              if (!deviceOwner.current) unmatched = { uid, savedAt, cards: [] };
            }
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
        // The first server snapshot after a reload can predate a pending
        // commit. Keep the proposal until an echo or a transaction settles it.
        acceptSnapshot(uid, merged, remote, !upload || acknowledged);
        const offer = findRecovery(uid, remote.cards);
        setRecovery(current => offer ?? unmatched ?? (current?.uid === uid && !current.cards.length ? current : null));
        setSyncError('');
        setSyncStatus(!saving.current && !unresolvedUpload.current && canonicalJson(merged) === canonicalJson(remote) ? 'synced' : 'loading');
      } catch (error) { fail(error); }
    }, fail);
    return () => { disposed = true; unsubscribe(); };
  }, [user, acceptSnapshot, checkCurrent, reconnect, storageError, transport]);

  useEffect(() => {
    if (!user || !serverConfirmed || readyUser.current !== user.uid || !base.current || blocked.current || persistenceFailed.current) return;
    const local = { cards: localCards, settings };
    if (saving.current) return;
    if (!unresolvedUpload.current && canonicalJson(local) === canonicalJson(base.current)) { setSyncStatus('synced'); return; }
    const uid = user.uid;
    setSyncStatus('loading');
    const timer = setTimeout(async () => {
      if (saving.current || activeUser.current !== uid || blocked.current || persistenceFailed.current || !base.current) return;
      const pending = Symbol();
      saving.current = pending;
      setSyncStatus('loading');
      let original = base.current;
      let version = snapshotVersion.current;
      let succeeded = false;
      let remoteSeen = original;
      const stillActive = () => saving.current === pending && activeUser.current === uid && !blocked.current && !persistenceFailed.current;
      const guardAttempt = () => {
        if (!stillActive()) throw new Error('Session changed before saving.');
        checkCurrent();
      };
      try {
        checkCurrent();
        const interrupted = readUpload(localStorage, uid);
        if (interrupted) {
          // Establish the outcome before staging another edit. A transaction
          // writing only metadata serializes with any request from the old page.
          const settled = await transport.transact(uid, remote => {
            guardAttempt();
            version = snapshotVersion.current;
            return remote;
          }, original);
          if (!stillActive()) return;
          if (!unresolvedUpload.current || (version !== snapshotVersion.current && canonicalJson(base.current) !== canonicalJson(settled))) {
            // A listener has already advanced the checkpoint. Re-evaluate it.
            succeeded = true;
            return;
          }
          remoteSeen = settled;
          const previous = includesUpload(original, settled, interrupted.expected) ? interrupted.draft : original;
          const reconciled = mergeSyncState(previous, latest.current, settled);
          acceptSnapshot(uid, reconciled, settled);
          original = settled;
          if (canonicalJson(reconciled) === canonicalJson(settled)) {
            succeeded = true;
            return;
          }
        }
        const draft = latest.current;
        const committed = await transport.transact(uid, remote => {
          guardAttempt();
          // A refresh while waiting for the transaction read predates this
          // attempt. Only later listener changes can supersede its result.
          version = snapshotVersion.current;
          remoteSeen = remote;
          const expected = mergeSyncState(original, draft, remote);
          stageUpload(localStorage, uid, draft, expected);
          unresolvedUpload.current = true;
          checkStorage.current = watchCheckpoint(localStorage, uid);
          return expected;
        }, original);
        if (!stillActive()) return;
        if (snapshotVersion.current === version ||
            (readUpload(localStorage, uid) && canonicalJson(base.current) === canonicalJson(remoteSeen))) {
          remoteSeen = committed;
          // Preserve edits made while the transaction was in flight, and adopt
          // any concurrent remote records before acknowledging this baseline.
          const merged = mergeSyncState(draft, latest.current, committed);
          try { acceptSnapshot(uid, merged, committed); }
          catch (error) { persistenceFailed.current = true; throw error; }
        }
        setSyncError(''); succeeded = true;
      } catch (error) {
        if (saving.current !== pending || activeUser.current !== uid) return;
        if (error instanceof SyncConflictError) {
          try { backup(uid, { base: original, local: latest.current, remote: remoteSeen }); } catch (recoveryError) { setSyncError((recoveryError as Error).message); }
          blocked.current = true;
          setConflict({ paths: error.paths, local: latest.current, remote: remoteSeen });
        }
        setSyncError(previous => previous || (error as Error).message); setSyncStatus('error');
      } finally {
        if (saving.current === pending) saving.current = null;
        if (succeeded && activeUser.current === uid) setRetry(value => value + 1);
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [localCards, settings, user, retry, serverConfirmed, transport, acceptSnapshot, checkCurrent]);

  const loginWithGoogle = async () => { try { setSyncStatus('loading'); await transport.login(); } catch (error) { setSyncError((error as Error).message); setSyncStatus('error'); } };
  const logout = async () => {
    try {
      // Verify the active wallet before clearing any local data.
      if (user && walletReady) {
        checkCurrent();
        preservePendingWallet(localStorage, user.uid);
      }
      await transport.logout();
      if (user && walletReady && localStorage.getItem(SYNC_OWNER_KEY) === user.uid) {
        // A write may have landed while sign-out was in flight.
        preservePendingWallet(localStorage, user.uid);
        localStorage.removeItem(SYNC_OWNER_KEY);
        setLocalCards([]);
        deviceOwner.current = null;
      }
    } catch (error) { setSyncError((error as Error).message); setSyncStatus('error'); }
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
  const downloadDeviceCopy = () => downloadWallet(latest.current, 'benefit-tracker-device-copy.json');
  const reviewRecovery = (download: boolean) => {
    if (!recovery || recovery.uid !== activeUser.current || !walletReady) return;
    try {
      checkCurrent();
      if (download && recovery.cards.length) downloadWallet({ cards: recovery.cards }, 'benefit-tracker-before-upgrade.json');
      else { dismissRecovery(recovery); setRecovery(null); }
    } catch (error) { setSyncError((error as Error).message); }
  };
  const updateSettings = useCallback((updates: Partial<UserSettings>) => {
    const uid = activeUser.current;
    if (!uid) return;
    try {
      checkCurrent();
      const next = { ...latest.current.settings, ...updates };
      localStorage.setItem(syncSettingsKey(uid), JSON.stringify(next));
      checkStorage.current = watchCheckpoint(localStorage, uid);
      settingsEdited.current = true;
      latest.current = { ...latest.current, settings: next };
      setSettings(next);
    } catch (error) { setSyncError((error as Error).message); setSyncStatus('error'); }
  }, [checkCurrent]);
  return { user, walletReady, recovery, reviewRecovery, settings, syncStatus, syncError, conflict, loginWithGoogle, logout, updateSettings, useCloudCopy, downloadDeviceCopy, retrySync };
};
