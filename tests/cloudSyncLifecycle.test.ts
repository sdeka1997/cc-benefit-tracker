import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { Window } from 'happy-dom';
import { createElement, act, useCallback, useLayoutEffect } from 'react';
import type { User } from 'firebase/auth';
import type { CreditCard } from '../src/types/index.ts';
import type { CloudSyncSnapshot, CloudSyncTransport } from '../src/utils/cloudSyncTransport.ts';
import type { SyncState } from '../src/utils/syncMerge.ts';
import { SYNC_OWNER_KEY, syncBaseKey, syncSettingsKey } from '../src/utils/syncPersistence.ts';

const browser = new Window({ url: 'http://localhost:5173/' });
let failingStorageKey = '';
const storage = {
  getItem: (key: string) => browser.localStorage.getItem(key),
  removeItem: (key: string) => browser.localStorage.removeItem(key),
  setItem: (key: string, value: string) => {
    if (key === failingStorageKey) throw new Error('Storage quota exceeded');
    browser.localStorage.setItem(key, value);
  },
};
Object.assign(globalThis, { window: browser, document: browser.document, HTMLElement: browser.HTMLElement, localStorage: storage, IS_REACT_ACT_ENVIRONMENT: true });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: browser.navigator });
const { createRoot } = await import('react-dom/client');
const { useCreditCards } = await import('../src/hooks/useCreditCards.ts');
const { useCloudSync } = await import('../src/hooks/useCloudSync.ts');
const uid = 'test-user';
const cardsKey = 'cc-benefit-tracker:cards';
const clone = <T,>(value: T): T => structuredClone(value);
const card = (id = 'account'): CreditCard => ({ id, name: id, issuer: 'Other', annualFeeDate: '', annualFeeAmount: 0, benefits: [] });
const state = (showGlobalExpiryDate = true): SyncState => ({ cards: [card()], settings: { showGlobalExpiryDate } });
function seed(base: SyncState, settings?: SyncState['settings']) {
  browser.localStorage.clear(); failingStorageKey = '';
  storage.setItem(cardsKey, JSON.stringify(base.cards));
  storage.setItem(SYNC_OWNER_KEY, uid);
  storage.setItem(syncBaseKey(uid), JSON.stringify(base));
  if (settings) storage.setItem(syncSettingsKey(uid), JSON.stringify(settings));
}

function fakeCloud(initial: SyncState, acknowledgments = false) {
  let remote = clone(initial);
  let listener: ((snapshot: CloudSyncSnapshot) => void) | undefined;
  let transactions = 0;
  let release: (() => void) | undefined;
  let waiting: Promise<void> | undefined;
  const emit = (fromCache = false) => listener?.({ data: clone(remote), fromCache, hasPendingWrites: false });
  const transport: CloudSyncTransport = {
    observeAuth: observe => { observe({ uid } as User); return () => {}; },
    observeWallet: (_uid, observe) => { listener = observe; queueMicrotask(() => { if (listener === observe) emit(); }); return () => { if (listener === observe) listener = undefined; }; },
    transact: async (_uid, update) => {
      transactions++;
      if (waiting) await waiting;
      remote = clone(update(clone(remote)));
      if (acknowledgments) emit();
      return clone(remote);
    },
    login: async () => {}, logout: async () => {},
  };
  return {
    transport, emit,
    get remote() { return remote; },
    get transactions() { return transactions; },
    setRemote: (value: SyncState) => { remote = clone(value); },
    hold: () => { waiting = new Promise<void>(resolve => { release = resolve; }); },
    release: () => { waiting = undefined; release?.(); },
  };
}
let api: { wallet: ReturnType<typeof useCreditCards>; sync: ReturnType<typeof useCloudSync> };
let failCards = false;
function Harness({ transport }: { transport: CloudSyncTransport }) {
  const wallet = useCreditCards();
  const saveCards = wallet.setStoredCards;
  const persist = useCallback((cards: CreditCard[]) => {
    if (failCards) throw new Error('Device wallet could not be saved');
    saveCards(cards);
  }, [saveCards]);
  const sync = useCloudSync(wallet.storedCards, persist, wallet.storageError, transport);
  useLayoutEffect(() => { api = { wallet, sync }; });
  return null;
}
async function mount(transport: CloudSyncTransport) {
  const node = browser.document.createElement('div'); browser.document.body.append(node);
  const root = createRoot(node as unknown as HTMLDivElement);
  await act(async () => root.render(createElement(Harness, { transport })));
  return async () => { await act(async () => root.unmount()); node.remove(); failCards = false; failingStorageKey = ''; };
}
// Advance the debounce deterministically. Network responses are still controlled
// separately by the transport, including responses arriving after unmount.
test.beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
test.afterEach(() => mock.timers.reset());
const settle = () => act(async () => { mock.timers.tick(700); });

test('reload restores a true cloud preference from the old baseline instead of writing the default false', async () => {
  const base = state(true); seed(base);
  const cloud = fakeCloud(base), unmount = await mount(cloud.transport);
  try {
    assert.equal(api.sync.settings.showGlobalExpiryDate, true);
    await settle();
    assert.equal(cloud.transactions, 0);
    assert.equal(cloud.remote.settings.showGlobalExpiryDate, true);
    assert.equal(api.sync.syncStatus, 'synced');
  } finally { await unmount(); }
});

test('an intentional false preference survives an offline reload and later reaches the cloud', async () => {
  const base = state(true); seed(base);
  const cloud = fakeCloud(base);
  let unmount = await mount(cloud.transport);
  try {
    await act(async () => api.sync.updateSettings({ showGlobalExpiryDate: false }));
    assert.equal(JSON.parse(storage.getItem(syncSettingsKey(uid))!).showGlobalExpiryDate, false);
  } finally { await unmount(); }
  unmount = await mount(cloud.transport);
  try {
    assert.equal(api.sync.settings.showGlobalExpiryDate, false);
    await settle();
    assert.equal(cloud.remote.settings.showGlobalExpiryDate, false);
    assert.equal(api.sync.syncStatus, 'synced');
  } finally { await unmount(); }
});

test('failed local card persistence leaves the old baseline intact and reload cannot delete a remote addition', async () => {
  const base = state(); seed(base);
  const cloud = fakeCloud(base);
  let unmount = await mount(cloud.transport);
  const newer = { ...clone(base), cards: [...base.cards, card('remote-addition')] };
  try {
    failCards = true;
    await act(async () => { cloud.setRemote(newer); cloud.emit(); });
    assert.equal(api.sync.syncStatus, 'error');
    assert.match(api.sync.syncError, /could not be saved/);
    assert.deepEqual(JSON.parse(storage.getItem(syncBaseKey(uid))!), base);
    assert.deepEqual(JSON.parse(storage.getItem(cardsKey)!), base.cards);
    await act(async () => api.wallet.setStoredCards(cards => cards.map(item => ({ ...item, name: 'Local edit after failure' }))));
    await settle(); assert.equal(cloud.transactions, 0);
  } finally { await unmount(); }
  unmount = await mount(cloud.transport);
  try {
    assert.equal(api.wallet.storedCards.some(item => item.id === 'remote-addition'), true);
    await settle();
    assert.equal(cloud.remote.cards.some(item => item.id === 'remote-addition'), true);
  } finally { await unmount(); }
});

test('a baseline-cache failure keeps the adopted device copy and pauses uploads until a successful retry', async () => {
  const base = state(); seed(base);
  const cloud = fakeCloud(base), unmount = await mount(cloud.transport);
  const newer = { ...state(false), cards: [...base.cards, card('remote-addition')] };
  try {
    failingStorageKey = syncBaseKey(uid);
    await act(async () => { cloud.setRemote(newer); cloud.emit(); });
    assert.deepEqual(JSON.parse(storage.getItem(cardsKey)!), newer.cards);
    assert.deepEqual(JSON.parse(storage.getItem(syncBaseKey(uid))!), base);
    assert.equal(api.sync.syncStatus, 'error');
    await settle(); assert.equal(cloud.transactions, 0);
    failingStorageKey = '';
    await act(async () => api.sync.retrySync());
    assert.deepEqual(JSON.parse(storage.getItem(syncBaseKey(uid))!), newer);
    assert.equal(api.sync.syncStatus, 'synced');
    assert.equal(api.sync.settings.showGlobalExpiryDate, false);
  } finally { await unmount(); }
});

test('transaction acknowledgment persists concurrent remote records before advancing the baseline', async () => {
  const base = state(); seed(base);
  const cloud = fakeCloud(base), unmount = await mount(cloud.transport);
  try {
    cloud.setRemote({ ...clone(base), cards: [...base.cards, card('concurrent-remote')] });
    await act(async () => api.wallet.updateCardDetails('account', { nickname: 'Local nickname', rewardProgram: '', earningRates: [], notes: '' }));
    await settle();
    const saved = JSON.parse(storage.getItem(cardsKey)!) as CreditCard[];
    assert.equal(saved.some(item => item.id === 'concurrent-remote'), true);
    assert.equal(saved[0].details?.nickname, 'Local nickname');
    assert.deepEqual(JSON.parse(storage.getItem(syncBaseKey(uid))!), cloud.remote);
    assert.equal(api.sync.syncStatus, 'synced');
  } finally { await unmount(); }
});

test('edits made during an in-flight save remain pending after a transaction acknowledgment', async () => {
  const base = state(); seed(base);
  const cloud = fakeCloud(base), unmount = await mount(cloud.transport);
  try {
    cloud.hold();
    await act(async () => api.wallet.updateCardDetails('account', { nickname: 'First', rewardProgram: '', earningRates: [], notes: '' }));
    await settle(); assert.equal(cloud.transactions, 1);
    await act(async () => api.wallet.updateCardDetails('account', { nickname: 'Second', rewardProgram: '', earningRates: [], notes: '' }));
    await act(async () => cloud.release());
    assert.equal(api.wallet.storedCards[0].details?.nickname, 'Second');
    await settle();
    assert.equal(cloud.remote.cards[0].details?.nickname, 'Second');
    assert.equal(api.sync.syncStatus, 'synced');
  } finally { cloud.release(); await unmount(); }
});

test('a server snapshot acknowledging the transaction does not erase subsequent local edits', async () => {
  const base = state(); seed(base);
  const cloud = fakeCloud(base, true), unmount = await mount(cloud.transport);
  try {
    await act(async () => api.sync.updateSettings({ showGlobalExpiryDate: false }));
    await settle();
    assert.equal(api.sync.settings.showGlobalExpiryDate, false);
    assert.equal(cloud.remote.settings.showGlobalExpiryDate, false);
    assert.equal(api.sync.syncStatus, 'synced');
  } finally { await unmount(); }
});

test('resolving a conflict cannot advance the baseline when saving the selected cloud copy fails', async () => {
  const base = state(); seed(base);
  const cloud = fakeCloud(base), unmount = await mount(cloud.transport);
  try {
    await act(async () => api.wallet.updateCardDetails('account', { nickname: 'Mine', rewardProgram: '', earningRates: [], notes: '' }));
    const theirs = clone(api.wallet.storedCards[0]); theirs.details!.nickname = 'Theirs';
    await act(async () => { cloud.setRemote({ ...base, cards: [theirs] }); cloud.emit(); });
    assert(api.sync.conflict);
    failCards = true;
    await act(async () => api.sync.useCloudCopy());
    assert.equal(api.sync.syncStatus, 'error');
    assert(api.sync.conflict);
    assert.deepEqual(JSON.parse(storage.getItem(syncBaseKey(uid))!), base);
    assert.equal(api.wallet.storedCards[0].details?.nickname, 'Mine');
  } finally { await unmount(); }
});

test('failed transaction acknowledgment preserves the old baseline and retries without deleting remote records', async () => {
  const base = state(); seed(base);
  const cloud = fakeCloud(base), unmount = await mount(cloud.transport);
  try {
    cloud.setRemote({ ...clone(base), cards: [...base.cards, card('remote-addition')] });
    failCards = true;
    await act(async () => api.wallet.updateCardDetails('account', { nickname: 'Local', rewardProgram: '', earningRates: [], notes: '' }));
    await settle();
    assert.equal(cloud.transactions, 1);
    assert.equal(api.sync.syncStatus, 'error');
    assert.deepEqual(JSON.parse(storage.getItem(syncBaseKey(uid))!), base);
    assert.equal(api.wallet.storedCards.some(item => item.id === 'remote-addition'), false);
    assert.equal(cloud.remote.cards.some(item => item.id === 'remote-addition'), true);
    failCards = false;
    await act(async () => api.sync.retrySync());
    assert.equal(api.wallet.storedCards.some(item => item.id === 'remote-addition'), true);
    assert.equal(api.wallet.storedCards[0].details?.nickname, 'Local');
    assert.equal(api.sync.syncStatus, 'synced');
  } finally { await unmount(); }
});

test('a failed account switch does not relabel another account’s wallet as belonging to the incoming user', async () => {
  const base = state(); seed(base);
  storage.setItem(SYNC_OWNER_KEY, 'other-user');
  const cloud = fakeCloud({ ...state(false), cards: [card('incoming-account')] });
  failCards = true;
  const unmount = await mount(cloud.transport);
  try {
    assert.equal(api.sync.syncStatus, 'error');
    assert.equal(storage.getItem(SYNC_OWNER_KEY), null);
    assert.deepEqual(JSON.parse(storage.getItem(cardsKey)!), base.cards);
    await settle(); assert.equal(cloud.transactions, 0);
  } finally { await unmount(); }
});

test('a preference-storage failure reports an error without changing the visible or cloud setting', async () => {
  const base = state(true); seed(base);
  const cloud = fakeCloud(base), unmount = await mount(cloud.transport);
  try {
    failingStorageKey = syncSettingsKey(uid);
    await act(async () => api.sync.updateSettings({ showGlobalExpiryDate: false }));
    assert.equal(api.sync.settings.showGlobalExpiryDate, true);
    assert.equal(api.sync.syncStatus, 'error');
    assert.match(api.sync.syncError, /quota/);
    await settle(); assert.equal(cloud.transactions, 0);
    assert.equal(cloud.remote.settings.showGlobalExpiryDate, true);
  } finally { await unmount(); }
});

test('a missing device wallet cannot be interpreted as deleting all cloud accounts', async () => {
  const base = state(); seed(base);
  storage.removeItem(cardsKey);
  const cloud = fakeCloud(base), unmount = await mount(cloud.transport);
  try {
    await settle();
    assert.deepEqual(cloud.remote.cards, base.cards);
    assert.deepEqual(api.wallet.storedCards, base.cards);
    assert.equal(cloud.transactions, 0);
  } finally { await unmount(); }
});

test('an explicitly saved empty wallet still syncs an intentional last-card deletion', async () => {
  const base = state(); seed(base);
  storage.setItem(cardsKey, '[]');
  const cloud = fakeCloud(base), unmount = await mount(cloud.transport);
  try {
    await settle();
    assert.deepEqual(cloud.remote.cards, []);
    assert.equal(cloud.transactions, 1);
  } finally { await unmount(); }
});

test('a listener echo of the first save cannot conflict with the next nickname edit', async () => {
  const base = state(); seed(base);
  const cloud = fakeCloud(base, true), unmount = await mount(cloud.transport);
  const edit = (nickname: string) => api.wallet.updateCardDetails('account', { nickname, rewardProgram: '', earningRates: [], notes: '' });
  try {
    cloud.hold();
    await act(async () => edit('First'));
    await settle();
    await act(async () => edit('Second'));
    await act(async () => cloud.release());
    assert.equal(api.sync.conflict, null);
    await settle();
    assert.equal(cloud.remote.cards[0].details?.nickname, 'Second');
    assert.equal(api.sync.syncStatus, 'synced');
  } finally { cloud.release(); await unmount(); }
});

test('a different tab switching owners cannot associate this tab’s old wallet with the new owner', async () => {
  const base = state(); seed(base);
  const cloud = fakeCloud(base);
  let auth!: (user: User) => void;
  cloud.transport.observeAuth = observe => { auth = observe; observe({ uid } as User); return () => {}; };
  const unmount = await mount(cloud.transport);
  try {
    const incoming = { ...state(false), cards: [card('new-owner-card')] };
    storage.setItem(cardsKey, JSON.stringify(incoming.cards));
    storage.setItem(syncBaseKey('incoming'), JSON.stringify(incoming));
    storage.setItem(SYNC_OWNER_KEY, 'incoming');
    cloud.setRemote(incoming);
    await act(async () => auth({ uid: 'incoming' } as User));
    await settle();
    assert.deepEqual(api.wallet.storedCards, incoming.cards);
    assert.deepEqual(cloud.remote, incoming);
    assert.equal(cloud.transactions, 0);
  } finally { await unmount(); }
});

test('a missing or malformed server wallet cannot clear an established device wallet', async () => {
  const base = state(); seed(base);
  const cloud = fakeCloud(base);
  let send!: (snapshot: CloudSyncSnapshot) => void;
  cloud.transport.observeWallet = (_uid, observe) => { send = observe; return () => {}; };
  const unmount = await mount(cloud.transport);
  try {
    for (const data of [undefined, {}, { cards: null }]) {
      await act(async () => send({ data: data as CloudSyncSnapshot['data'], fromCache: false, hasPendingWrites: false }));
      assert.equal(api.sync.syncStatus, 'error');
      assert.deepEqual(api.wallet.storedCards, base.cards);
      assert.deepEqual(JSON.parse(storage.getItem(syncBaseKey(uid))!), base);
    }
    await act(async () => send({ data: { ...base, cards: [] }, fromCache: false, hasPendingWrites: false }));
    assert.deepEqual(api.wallet.storedCards, []);
    assert.equal(api.sync.syncStatus, 'synced');
  } finally { await unmount(); }
});

test('signing out before the first snapshot leaves a different owner’s cache alone', async () => {
  const base = state(); seed(base);
  storage.setItem(SYNC_OWNER_KEY, 'previous-owner');
  const cloud = fakeCloud(base);
  cloud.transport.observeWallet = () => () => {};
  const unmount = await mount(cloud.transport);
  try {
    assert.equal(api.sync.walletReady, false);
    await act(async () => api.sync.logout());
    assert.equal(storage.getItem(SYNC_OWNER_KEY), 'previous-owner');
    assert.deepEqual(JSON.parse(storage.getItem(cardsKey)!), base.cards);
    assert.equal(storage.getItem(`cc-benefit-tracker:recovery:${uid}`), null);
  } finally { await unmount(); }
});

test('another tab reconnecting cannot erase a locally saved offline redemption', async () => {
  const base = state();
  base.cards[0].benefits = [{ id: 'monthly', name: 'Credit', frequency: 'monthly', periodType: 'calendar',
    unit: '$', category: 'Other', totalAmount: 100, usedAmount: 0, usages: [] }];
  seed(base);
  const stale = fakeCloud(base), editing = fakeCloud(base);
  const closeStale = await mount(stale.transport);
  const closeEditing = await mount(editing.transport);
  try {
    await act(async () => editing.emit(true));
    await act(async () => api.wallet.addUsage('account', 'monthly', 20, 'Offline redemption', '2025-12-01'));
    assert.equal(JSON.parse(storage.getItem(cardsKey)!)[0].benefits[0].usages[0].amount, 20);
    await act(async () => stale.emit(true));
    await act(async () => stale.emit());
  } finally { await closeEditing(); await closeStale(); }
  const cloud = fakeCloud(base), close = await mount(cloud.transport);
  try {
    assert.equal(api.wallet.storedCards[0].benefits[0].usages[0]?.amount, 20);
    await settle();
    assert.equal(cloud.remote.cards[0].benefits[0].usages[0]?.amount, 20);
  } finally { await close(); }
});

test('signing out before upload restores changes only to the same account and merges newer remote edits', async () => {
  const base = state(); seed(base);
  const cloud = fakeCloud(base);
  let auth!: (user: User | null) => void;
  cloud.transport.observeAuth = observe => { auth = observe; observe({ uid } as User); return () => {}; };
  cloud.transport.logout = async () => auth(null);
  let close = await mount(cloud.transport);
  try {
    await act(async () => api.wallet.updateCardDetails('account', { nickname: 'Pending', rewardProgram: '', earningRates: [], notes: '' }));
    await act(async () => api.sync.updateSettings({ showGlobalExpiryDate: false }));
    await act(async () => api.sync.logout());
    assert.equal(storage.getItem(SYNC_OWNER_KEY), null);
    assert.deepEqual(JSON.parse(storage.getItem(cardsKey)!), []);
  } finally { await close(); }

  const other = fakeCloud({ ...state(), cards: [card('other')] });
  other.transport.observeAuth = observe => { observe({ uid: 'other' } as User); return () => {}; };
  close = await mount(other.transport);
  try { assert.deepEqual(api.wallet.storedCards, [card('other')]); } finally { await close(); }

  cloud.setRemote({ ...base, cards: [{ ...card(), annualFeeAmount: 95 }] });
  close = await mount(cloud.transport);
  try {
    assert.equal(api.wallet.storedCards[0].details?.nickname, 'Pending');
    assert.equal(api.wallet.storedCards[0].annualFeeAmount, 95);
    await settle();
    assert.equal(cloud.remote.settings.showGlobalExpiryDate, false);
    assert.equal(cloud.remote.cards[0].details?.nickname, 'Pending');
  } finally { await close(); }
});

test('a stale transaction cannot replace another tab’s edits while the save is in flight', async () => {
  const base = state(); seed(base);
  const cloud = fakeCloud(base), close = await mount(cloud.transport);
  try {
    cloud.hold();
    await act(async () => api.wallet.updateCardDetails('account', { nickname: 'First', rewardProgram: '', earningRates: [], notes: '' }));
    await settle();
    assert.equal(cloud.transactions, 1);
    const newer = clone(api.wallet.storedCards);
    newer[0].details!.nickname = 'Second';
    storage.setItem(cardsKey, JSON.stringify(newer));
    await act(async () => cloud.release());
    assert.match(api.sync.syncError, /another tab/);
    assert.deepEqual(JSON.parse(storage.getItem(cardsKey)!), newer);
    await act(async () => api.sync.retrySync());
    await settle();
    assert.equal(cloud.remote.cards[0].details?.nickname, 'Second');
  } finally { cloud.release(); await close(); }
});

test('an offline sign-out that cannot preserve pending changes keeps the active wallet', async () => {
  const base = state(); seed(base);
  const cloud = fakeCloud(base);
  let signedOut = false;
  cloud.transport.logout = async () => { signedOut = true; };
  const close = await mount(cloud.transport);
  try {
    await act(async () => cloud.emit(true));
    await act(async () => api.wallet.updateCardDetails('account', { nickname: 'Offline', rewardProgram: '', earningRates: [], notes: '' }));
    failingStorageKey = 'cc-benefit-tracker:pending:' + uid;
    await act(async () => api.sync.logout());
    assert.equal(signedOut, false);
    assert.match(api.sync.syncError, /quota/);
    assert.equal(storage.getItem(SYNC_OWNER_KEY), uid);
    assert.equal(JSON.parse(storage.getItem(cardsKey)!)[0].details.nickname, 'Offline');
  } finally { await close(); }
});

test('unrenderable cloud records cannot replace a working device wallet', async () => {
  const base = state(); seed(base);
  const cloud = fakeCloud(base), close = await mount(cloud.transport);
  try {
    for (const fields of [
      { issuer: null }, { annualFeeAmount: null }, { details: { nickname: 123 } },
      { details: { earningRates: {} } }, { details: { earningRates: [null] } },
      { benefits: [{ id: 'bad', name: 'Bad', frequency: null }] },
    ]) {
      cloud.setRemote({ ...base, cards: [{ ...card(), ...fields } as CreditCard] });
      await act(async () => cloud.emit());
      assert.equal(api.sync.syncStatus, 'error');
      assert.deepEqual(JSON.parse(storage.getItem(cardsKey)!), base.cards);
      assert.deepEqual(JSON.parse(storage.getItem(syncBaseKey(uid))!), base);
    }
  } finally { await close(); }
});

test('offline edits survive a direct account switch without leaking into the incoming wallet', async () => {
  const original = state(); seed(original);
  const cloud = fakeCloud(original);
  let switchTo!: (user: User) => void;
  cloud.transport.observeAuth = observe => { switchTo = observe; observe({ uid } as User); return () => {}; };
  const close = await mount(cloud.transport);
  try {
    await act(async () => cloud.emit(true));
    await act(async () => api.wallet.updateCardDetails('account', { nickname: 'Private', rewardProgram: '', earningRates: [], notes: '' }));
    const incoming = { ...state(false), cards: [card('other')] };
    cloud.setRemote(incoming);
    await act(async () => switchTo({ uid: 'other' } as User));
    assert.deepEqual(api.wallet.storedCards, incoming.cards);
    assert.equal(cloud.transactions, 0);
    cloud.setRemote(original);
    await act(async () => switchTo({ uid } as User));
    assert.equal(api.wallet.storedCards[0].details?.nickname, 'Private');
    await settle();
    assert.equal(cloud.remote.cards[0].details?.nickname, 'Private');
  } finally { await close(); }
});

function auditWallet(spent=false) {
  const initial = state();
  initial.cards[0].id = 'a73330e1-51be-49c6-865b-e47f9df6e654';
  initial.cards[0].benefits = [{id:'monthly',name:'Example credit',frequency:'monthly',periodType:'calendar',
    unit:'$',category:'Other',totalAmount:75,usedAmount:spent ? 20 : 0,
    usages:spent ? [{id:'one',description:'Lunch',date:'2026-01-01',amount:20}] : []}];
  return initial;
}

test('audit - interrupted checkpoint must not resurrect a redemption after another device undoes it', async () => {
  const original = auditWallet();
  seed(original);
  const cloud = fakeCloud(original);
  let close = await mount(cloud.transport);
  try {
    failingStorageKey = syncBaseKey(uid);
    await act(async()=>{ cloud.setRemote(auditWallet(true)); cloud.emit(); });
    assert.equal(api.sync.syncStatus,'error');
    assert.equal(JSON.parse(storage.getItem(cardsKey)!)[0].benefits[0].usages.length,1);
  } finally { await close(); }
  cloud.setRemote(original);
  close = await mount(cloud.transport);
  try {
    await settle();
    assert.equal(api.sync.syncStatus,'synced');
    assert.equal(cloud.transactions,0);
    assert.equal(cloud.remote.cards[0].benefits[0].usages.length,0);
  } finally { await close(); }
});

test('audit - first upgrade should surface an unassigned local redemption for recovery', async () => {
  seed(auditWallet(true));
  storage.removeItem(SYNC_OWNER_KEY);
  storage.removeItem(syncBaseKey(uid));
  const cloud = fakeCloud(auditWallet());
  const close = await mount(cloud.transport);
  try {
    assert.equal(cloud.transactions,0);
    assert.equal(api.sync.recovery?.cards[0].benefits[0].usages[0].amount,20);
    assert.equal(api.wallet.storedCards[0].benefits[0].usages.length,0);
    await act(async () => api.sync.reviewRecovery(false));
    await act(async () => api.sync.retrySync());
    assert.equal(api.sync.recovery,null);
  } finally { await close(); }
});

test('an interrupted merge preserves real local edits while accepting a later cloud undo', async () => {
  const original = auditWallet();
  seed(original);
  const cloud = fakeCloud(original);
  let close = await mount(cloud.transport);
  try {
    await act(async () => api.wallet.updateCardDetails(original.cards[0].id, { nickname: 'Pending', rewardProgram: '', earningRates: [], notes: '' }));
    failingStorageKey = syncBaseKey(uid);
    await act(async () => { cloud.setRemote(auditWallet(true)); cloud.emit(); });
    assert.equal(api.sync.syncStatus, 'error');
    assert.throws(() => api.wallet.addCards({'bilt-palladium': 1}), /interrupted/);
  } finally { await close(); }
  cloud.setRemote(original);
  close = await mount(cloud.transport);
  try {
    await settle();
    assert.equal(cloud.remote.cards[0].details?.nickname, 'Pending');
    assert.deepEqual(cloud.remote.cards[0].benefits[0].usages, []);
    assert.equal(api.sync.syncStatus, 'synced');
  } finally { await close(); }
});

test('recovery exports only matching account IDs and never a different wallet on the same browser', async () => {
  const local = auditWallet(true);
  local.cards.push(card('unrelated'));
  seed(local);
  storage.removeItem(SYNC_OWNER_KEY);
  storage.removeItem(syncBaseKey(uid));
  const cloud = fakeCloud(auditWallet());
  const close = await mount(cloud.transport);
  try {
    assert.deepEqual(api.sync.recovery?.cards.map(c => c.id), [local.cards[0].id]);
    await act(async () => { cloud.setRemote(state()); cloud.emit(); });
    assert.equal(api.sync.recovery, null);
  } finally { await close(); }
});

test('unassigned legacy records without a unique match give a notice without exposing any cards', async () => {
  seed(state());
  storage.removeItem(SYNC_OWNER_KEY);
  storage.removeItem(syncBaseKey(uid));
  const cloud = fakeCloud(auditWallet());
  const close = await mount(cloud.transport);
  try {
    assert.deepEqual(api.sync.recovery?.cards, []);
    assert.equal(cloud.transactions, 0);
    assert.deepEqual(api.wallet.storedCards, cloud.remote.cards);
    assert.ok(storage.getItem('cc-benefit-tracker:recovery:unscoped-device'));
  } finally { await close(); }
});

for (const scenario of ['reload', 'sign out', 'another device edits the wallet', 'another device edits the same card']) {
  test(`an undo survives a delayed server acknowledgment and ${scenario}`, async () => {
    const original = auditWallet();
    // Start from a wallet which has already been normalized and synced.
    const { normalizeCard } = await import('../src/utils/migrationUtils.ts');
    original.cards = JSON.parse(JSON.stringify(original.cards.map(normalizeCard)));
    seed(original);
    const cloud = fakeCloud(original);
    const transact = cloud.transport.transact;
    let release!: () => void;
    const acknowledgment = new Promise<void>(resolve => { release = resolve; });
    cloud.transport.transact = async (...args) => {
      const committed = await transact(...args);
      await acknowledgment;
      return committed;
    };
    const account = original.cards[0].id;
    const close = await mount(cloud.transport);
    try {
      await act(async () => api.wallet.addUsage(account, 'monthly', 20, 'Lunch', '2026-04-02'));
      await settle();
      const [usage] = cloud.remote.cards[0].benefits[0].usages;
      assert.equal(usage.amount, 20);
      await act(async () => api.wallet.deleteUsage(account, 'monthly', usage.id));
      assert.equal(JSON.parse(storage.getItem(cardsKey)!)[0].benefits[0].usages.length, 0);
      assert.notEqual(api.sync.syncStatus, 'synced');
      if (scenario === 'sign out') await act(async () => api.sync.logout());
      if (scenario === 'another device edits the wallet') cloud.remote.cards.push(card('remote-addition'));
      if (scenario === 'another device edits the same card') cloud.remote.cards[0].annualFeeAmount = 95;
    } finally {
      await close();
      cloud.transport.transact = transact;
    }
    const finish = await mount(cloud.transport);
    try {
      assert.equal(api.wallet.storedCards[0].benefits[0].usages.length, 0);
      await settle();
      assert.equal(cloud.remote.cards[0].benefits[0].usages.length, 0);
      assert.equal(api.sync.syncStatus, 'synced');
      if (scenario === 'another device edits the wallet') assert.equal(cloud.remote.cards[1].id, 'remote-addition');
      if (scenario === 'another device edits the same card') assert.equal(cloud.remote.cards[0].annualFeeAmount, 95);
    } finally {
      await finish();
      release();
    }
  });
}

test('an upload storage failure stops the transaction before it can commit', async () => {
  const initial = state();
  seed(initial);
  const cloud = fakeCloud(initial), close = await mount(cloud.transport);
  try {
    failingStorageKey = 'cc-benefit-tracker:upload:' + uid;
    await act(async () => api.sync.updateSettings({ showGlobalExpiryDate: false }));
    await settle();
    assert.equal(api.sync.syncStatus, 'error');
    assert.deepEqual(cloud.remote, initial);
    failingStorageKey = '';
    await act(async () => api.sync.retrySync());
    await settle();
    assert.equal(cloud.remote.settings.showGlobalExpiryDate, false);
    assert.equal(api.sync.syncStatus, 'synced');
  } finally { await close(); }
});

test('a listener refresh before the transaction reads the wallet cannot conceal a pending undo', async () => {
  const initial = state();
  seed(initial);
  const cloud = fakeCloud(initial), close = await mount(cloud.transport);
  try {
    cloud.hold();
    await act(async () => api.sync.updateSettings({ showGlobalExpiryDate: false }));
    await settle();
    assert.equal(cloud.transactions, 1);
    await act(async () => cloud.emit());
    await act(async () => api.sync.updateSettings({ showGlobalExpiryDate: true }));
    await act(async () => cloud.release());
    assert.equal(cloud.remote.settings.showGlobalExpiryDate, false);
    assert.notEqual(api.sync.syncStatus, 'synced');
    await settle();
    assert.equal(cloud.remote.settings.showGlobalExpiryDate, true);
    assert.equal(api.sync.syncStatus, 'synced');
  } finally { cloud.release(); await close(); }
});

test('a failed commit after staging retains the local edit for retry', async () => {
  const initial = state();
  seed(initial);
  const cloud = fakeCloud(initial), close = await mount(cloud.transport);
  const transact = cloud.transport.transact;
  try {
    cloud.transport.transact = async (_uid, update) => {
      update(clone(cloud.remote));
      throw new Error('Commit failed');
    };
    await act(async () => api.sync.updateSettings({ showGlobalExpiryDate: false }));
    await settle();
    assert.equal(api.sync.syncStatus, 'error');
    assert.deepEqual(cloud.remote, initial);
    cloud.transport.transact = transact;
    await act(async () => api.sync.retrySync());
    await settle();
    assert.equal(cloud.remote.settings.showGlobalExpiryDate, false);
    assert.equal(api.sync.syncStatus, 'synced');
  } finally { await close(); }
});

test('a newer server undo after the listener echo wins over a delayed transaction result', async () => {
  const initial = state();
  seed(initial);
  const cloud = fakeCloud(initial, true), close = await mount(cloud.transport);
  const transact = cloud.transport.transact;
  try {
    cloud.transport.transact = async (...args) => {
      const result = await transact(...args);
      cloud.setRemote(initial);
      cloud.emit();
      return result;
    };
    await act(async () => api.sync.updateSettings({ showGlobalExpiryDate: false }));
    await settle();
    assert.equal(cloud.transactions, 1);
    assert.equal(api.sync.settings.showGlobalExpiryDate, true);
    assert.deepEqual(JSON.parse(storage.getItem(syncBaseKey(uid))!), initial);
    assert.equal(api.sync.syncStatus, 'synced');
  } finally { await close(); }
});

for (const outcome of ['listener', 'transaction', 'aborted'] as const) {
  test(`reload before a pending commit preserves an undo when resolved by ${outcome}`, async () => {
    const { normalizeCard } = await import('../src/utils/migrationUtils.ts');
    const initial = auditWallet();
    initial.cards = JSON.parse(JSON.stringify(initial.cards.map(normalizeCard)));
    seed(initial);
    const cloud = fakeCloud(initial);
    const transact = cloud.transport.transact;
    let sent!: SyncState;
    let release!: () => void;
    const delayed = new Promise<void>(resolve => { release = resolve; });
    cloud.transport.transact = async (_, update) => {
      sent = clone(update(clone(initial)));
      await delayed;
      return sent;
    };
    const close = await mount(cloud.transport);
    const account = initial.cards[0].id;
    try {
      await act(async () => api.wallet.addUsage(account, 'monthly', 20, 'Lunch', '2026-04-02'));
      await settle();
      const [usage] = sent.cards[0].benefits[0].usages;
      await act(async () => api.wallet.deleteUsage(account, 'monthly', usage.id));
    } finally {
      await close();
      cloud.transport.transact = transact;
    }
    const finish = await mount(cloud.transport);
    try {
      assert.equal(api.wallet.storedCards[0].benefits[0].usages.length, 0);
      assert.notEqual(api.sync.syncStatus, 'synced');
      if (outcome !== 'aborted') cloud.setRemote(sent);
      if (outcome === 'listener') await act(async () => cloud.emit());
      await settle();
      assert.equal(api.wallet.storedCards[0].benefits[0].usages.length, 0);
      assert.equal(cloud.remote.cards[0].benefits[0].usages.length, 0);
      assert.equal(storage.getItem('cc-benefit-tracker:upload:' + uid), null);
      assert.equal(api.sync.syncStatus, 'synced');
      if (outcome === 'aborted') assert.equal(cloud.transactions, 1);
    } finally { release(); await finish(); }
  });
}

test('an edit made during recovery survives alongside a late commit and an unrelated server change', async () => {
  const { stageUpload } = await import('../src/utils/syncPersistence.ts');
  const initial = auditWallet();
  seed(initial);
  const proposed = auditWallet(true);
  stageUpload(storage, uid, proposed, proposed);
  const cloud = fakeCloud(initial, true);
  cloud.hold();
  const close = await mount(cloud.transport);
  try {
    await settle();
    assert.equal(cloud.transactions, 1);
    await act(async () => api.sync.updateSettings({ showGlobalExpiryDate: false }));
    cloud.setRemote({ ...proposed, cards: [...proposed.cards, card('second')] });
    await act(async () => cloud.release());
    await settle();
    assert.equal(api.sync.syncStatus, 'synced');
    assert.equal(cloud.remote.settings.showGlobalExpiryDate, false);
    assert.equal(cloud.remote.cards[0].benefits[0].usages.length, 0);
    assert.equal(cloud.remote.cards[1].id, 'second');
    assert.deepEqual(api.wallet.storedCards, cloud.remote.cards);
  } finally { cloud.release(); await close(); }
});

for (const failure of ['missing', 'malformed']) {
  test(`a ${failure} baseline must not silently replace an owned offline redemption`, async () => {
    const base = state();
    base.cards[0].benefits = [{
      id: 'hotel', name: 'Hotel Credit', frequency: 'annually', periodType: 'calendar',
      category: 'Lodging', unit: '$', totalAmount: 200, usedAmount: 0, usages: [],
    }];
    seed(base);
    const cloud = fakeCloud(base);
    const close = await mount(cloud.transport);
    try {
      await act(async () => cloud.emit(true));
      await act(async () => api.wallet.addUsage('account', 'hotel', 45, 'Hotel', '2026-12-29'));
      assert.equal(api.wallet.cards[0].benefits[0].usages.length, 1);
    } finally { await close(); }

    if (failure === 'missing') storage.removeItem(syncBaseKey(uid));
    else storage.setItem(syncBaseKey(uid), 'bad json');
    const closeReload = await mount(cloud.transport);
    try {
      await settle();
      assert.equal(cloud.transactions, 0);
      assert.equal(api.wallet.cards[0].benefits[0].usages[0]?.amount, 45);
      assert.equal(JSON.parse(storage.getItem(cardsKey)!)[0].benefits[0].usages[0].amount, 45);
      assert.equal(api.sync.syncStatus, 'error');
      assert.match(api.sync.syncError, /last synced version is unavailable/);
      assert.ok(api.sync.conflict);
      await act(async () => cloud.emit());
      assert.equal(api.wallet.cards[0].benefits[0].usages[0]?.amount, 45);
      await act(async () => api.sync.useCloudCopy());
      assert.equal(api.sync.syncStatus, 'synced');
      assert.equal(api.sync.conflict, null);
      assert.deepEqual(api.wallet.storedCards, base.cards);
      assert.equal(cloud.transactions, 0);
    } finally { await closeReload(); }
  });
}

test('a missing baseline cannot silently replace a saved offline preference', async () => {
  const base = state(true);
  seed(base);
  const cloud = fakeCloud(base);
  const close = await mount(cloud.transport);
  try {
    await act(async () => cloud.emit(true));
    await act(async () => api.sync.updateSettings({ showGlobalExpiryDate: false }));
  } finally { await close(); }
  storage.removeItem(syncBaseKey(uid));
  const closeReload = await mount(cloud.transport);
  try {
    await settle();
    assert.equal(api.sync.settings.showGlobalExpiryDate, false);
    assert.deepEqual(api.sync.conflict?.paths, ['wallet.settings']);
    assert.equal(api.sync.syncStatus, 'error');
    assert.equal(cloud.remote.settings.showGlobalExpiryDate, true);
    await act(async () => api.sync.useCloudCopy());
    assert.equal(api.sync.settings.showGlobalExpiryDate, true);
    assert.equal(api.sync.syncStatus, 'synced');
    assert.equal(cloud.transactions, 0);
  } finally { await closeReload(); }
});

test('without a saved preference or baseline, the default cannot override the cloud preference', async () => {
  const base = state(true);
  seed(base);
  storage.removeItem(syncBaseKey(uid));
  const cloud = fakeCloud(base);
  const close = await mount(cloud.transport);
  try {
    await settle();
    assert.equal(api.sync.settings.showGlobalExpiryDate, true);
    assert.equal(api.sync.syncStatus, 'synced');
    assert.equal(cloud.transactions, 0);
  } finally { await close(); }
});

test('matching owned cards reestablish a missing baseline without an upload', async () => {
  const base = auditWallet(true);
  seed(base);
  storage.removeItem(syncBaseKey(uid));
  const cloud = fakeCloud(base);
  const close = await mount(cloud.transport);
  try {
    await settle();
    assert.equal(api.sync.syncStatus, 'synced');
    assert.equal(api.sync.conflict, null);
    assert.deepEqual(JSON.parse(storage.getItem(syncBaseKey(uid))!), base);
    assert.equal(cloud.transactions, 0);
  } finally { await close(); }
});

test('a wallet without a merge base survives sign-out and stays private across accounts', async () => {
  const local = auditWallet(true);
  seed(local);
  storage.removeItem(syncBaseKey(uid));
  const cloud = fakeCloud(auditWallet());
  let auth!: (user: User | null) => void;
  cloud.transport.observeAuth = observe => { auth = observe; observe({ uid } as User); return () => {}; };
  cloud.transport.logout = async () => auth(null);
  const close = await mount(cloud.transport);
  try {
    assert.ok(api.sync.conflict);
    await act(async () => api.sync.logout());
    assert.deepEqual(JSON.parse(storage.getItem(cardsKey)!), []);
    const other = { ...state(), cards: [card('other')] };
    cloud.setRemote(other);
    await act(async () => auth({ uid: 'other' } as User));
    assert.deepEqual(api.wallet.storedCards, other.cards);
    assert.equal(api.sync.recovery, null);
    assert.equal(api.sync.conflict, null);
    cloud.setRemote(auditWallet());
    await act(async () => auth({ uid } as User));
    await settle();
    assert.deepEqual(api.wallet.storedCards, local.cards);
    assert.ok(api.sync.conflict);
    assert.equal(storage.getItem(syncBaseKey(uid)), null);
    assert.equal(cloud.transactions, 0);
  } finally { await close(); }
});
