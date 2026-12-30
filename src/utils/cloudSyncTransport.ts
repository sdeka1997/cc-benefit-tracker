import type { User } from 'firebase/auth';
import { auth, db, googleProvider, signInWithPopup, signOut, onAuthStateChanged, doc, onSnapshot, runTransaction } from '../firebase';
import type { UserData } from '../types/index';
import type { SyncState } from './syncMerge';
import { canonicalJson, cleanData } from './structuralData';
import { parseCloudState } from './syncPersistence';

export interface CloudSyncSnapshot {
  data?: Partial<UserData>;
  fromCache: boolean;
  hasPendingWrites: boolean;
}
export interface CloudSyncTransport {
  observeAuth: (listener: (user: User | null) => void) => () => void;
  observeWallet: (uid: string, listener: (snapshot: CloudSyncSnapshot) => void, onError: (error: unknown) => void) => () => void;
  transact: (uid: string, update: (remote: SyncState) => SyncState, previous: SyncState) => Promise<SyncState>;
  login: () => Promise<unknown>;
  logout: () => Promise<void>;
}

/** Firebase I/O is separate so lifecycle tests can control acknowledgments and failures. */
export const firebaseSyncTransport: CloudSyncTransport = {
  observeAuth: listener => onAuthStateChanged(auth, listener),
  observeWallet: (uid, listener, onError) => onSnapshot(doc(db, 'users', uid), { includeMetadataChanges: true }, snapshot => listener({
    data: snapshot.exists() ? snapshot.data() as UserData : undefined,
    fromCache: snapshot.metadata.fromCache,
    hasPendingWrites: snapshot.metadata.hasPendingWrites,
  }), onError),
  transact: (uid, update, previous) => runTransaction(db, async transaction => {
    const reference = doc(db, 'users', uid);
    const snapshot = await transaction.get(reference);
    const remote = parseCloudState(snapshot.exists() ? snapshot.data() as UserData : undefined, previous);
    const merged = update(remote);
    if (canonicalJson(merged) !== canonicalJson(remote)) transaction.set(reference, cleanData({ ...merged, lastUpdated: new Date().toISOString() }) as UserData, { merge: true });
    return merged;
  }),
  login: () => signInWithPopup(auth, googleProvider),
  logout: () => signOut(auth),
};
