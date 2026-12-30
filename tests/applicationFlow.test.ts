import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { createElement, act } from 'react';
import type { User } from 'firebase/auth';
import type { CreditCard } from '../src/types/index.ts';
import type { CloudSyncTransport, CloudSyncSnapshot } from '../src/utils/cloudSyncTransport.ts';
import { SYNC_OWNER_KEY, syncBaseKey } from '../src/utils/syncPersistence.ts';
const browser = new Window({ url: 'http://localhost:5173/#profile' });
const backing = browser.localStorage;
let failCards = false;
const storage = {
  getItem: (key: string) => backing.getItem(key), removeItem: (key: string) => backing.removeItem(key),
  setItem: (key: string, value: string) => { if (failCards && key === 'cc-benefit-tracker:cards') throw new Error('Device storage is full'); backing.setItem(key, value); },
};
Object.defineProperty(browser, 'localStorage', { get: () => storage });
Object.assign(globalThis, { window: browser, document: browser.document, HTMLElement: browser.HTMLElement, localStorage: storage, IS_REACT_ACT_ENVIRONMENT: true });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: browser.navigator });
const { createRoot } = await import('react-dom/client');
const { default: App } = await import('../src/App.tsx');
const card = (name: string): CreditCard => ({ id: name, name, issuer: 'Other', annualFeeAmount: 0, annualFeeDate: '', benefits: [] });
function cloud(signedIn = true) {
  let listener: ((value: CloudSyncSnapshot) => void) | undefined;
  const transport: CloudSyncTransport = {
    observeAuth: observe => { observe(signedIn ? { uid: 'current-user', email: 'test@example.test' } as User : null); return () => {}; },
    observeWallet: (_uid, observe) => { listener = observe; return () => { listener = undefined; }; },
    transact: async () => { throw new Error('No write should be needed'); },
    login: async () => { throw new Error('Sign-in was blocked'); }, logout: async () => {},
  };
  return { transport, emit: () => listener?.({ data: { cards: [card('Current wallet')], settings: { showGlobalExpiryDate: false } }, fromCache: false, hasPendingWrites: false }) };
}
function seedOtherOwner() {
  backing.clear(); failCards = false; browser.location.hash = '#profile';
  backing.setItem('cc-benefit-tracker:cards', JSON.stringify([card('Previous owner private card')]));
  backing.setItem(SYNC_OWNER_KEY, 'previous-user');
  backing.setItem(syncBaseKey('previous-user'), JSON.stringify({ cards: [card('Previous owner private card')], settings: { showGlobalExpiryDate: false } }));
}
async function mount(transport: CloudSyncTransport) {
  const container = browser.document.createElement('div'); browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  await act(async () => root.render(createElement(App, { transport })));
  return { container, unmount: async () => { await act(async () => root.unmount()); container.remove(); failCards = false; } };
}

test('account switches hide a previous owner’s cached wallet until the current wallet is loaded', async () => {
  seedOtherOwner(); const fake = cloud(); const { container, unmount } = await mount(fake.transport);
  try {
    assert(container.textContent?.includes('Loading your wallet'));
    assert(!container.textContent?.includes('Previous owner private card'));
    await act(async () => fake.emit());
    assert(container.textContent?.includes('Current wallet'));
    assert(!container.textContent?.includes('Previous owner private card'));
    assert.equal(storage.getItem(SYNC_OWNER_KEY), 'current-user');
    assert(storage.getItem('cc-benefit-tracker:recovery:previous-user'));
  } finally { await unmount(); }
});

test('a failed first wallet save shows a retry without exposing another owner’s records', async () => {
  seedOtherOwner(); const fake = cloud(); const { container, unmount } = await mount(fake.transport);
  try {
    failCards = true;
    await act(async () => fake.emit());
    assert(container.textContent?.includes('Device storage is full'));
    assert(!container.textContent?.includes('Previous owner private card'));
    assert(!container.textContent?.includes('Download this device'));
    failCards = false;
    const retry = [...container.querySelectorAll('button')].find(button => button.textContent === 'Retry sync')!;
    await act(async () => retry.click());
    await act(async () => fake.emit());
    assert(container.textContent?.includes('Current wallet'));
  } finally { await unmount(); }
});

test('Google sign-in failures are visible on the sign-in screen', async () => {
  backing.clear(); browser.location.hash = '#profile'; const fake = cloud(false);
  const { container, unmount } = await mount(fake.transport);
  try {
    const signIn = [...container.querySelectorAll('button')].find(button => button.textContent?.includes('Sign in with Google'))!;
    await act(async () => signIn.click());
    assert(container.querySelector('[role="alert"]')?.textContent?.includes('Sign-in was blocked'));
  } finally { await unmount(); }
});

for (const conflict of [false, true]) {
  test(conflict ? 'editor flags concurrent nickname changes' : 'nickname edit preserves newer remote notes and dates', async () => {
    backing.clear(); failCards = false; browser.location.hash = '#profile';
    const fake = cloud();
    let observer!: (s: CloudSyncSnapshot) => void;
    let remote = {
      cards: [{ ...card('Account'), annualFeeAmount: 95, annualFeeDate: '2025-06-10', isAnnualFeeDateSet: true,
        details: { nickname: '', rewardProgram: 'Test', notes: 'original', openedOn: '2024-03-10', earningRates: [] } }],
      settings: { showGlobalExpiryDate: false },
    };
    fake.transport.observeWallet = (_, fn) => { observer = fn; return () => {}; };
    fake.transport.transact = async (_, update) => {
      remote = structuredClone(update(structuredClone(remote))) as typeof remote;
      return structuredClone(remote);
    };
    const emit = () => observer({ data: structuredClone(remote), fromCache: false, hasPendingWrites: false });
    const { container, unmount } = await mount(fake.transport);
    const click = async (name: string) => {
      const btn = [...container.querySelectorAll('button')].find(b => b.textContent.trim() === name);
      assert(btn);
      await act(async () => btn.click());
    };
    try {
      await act(async () => emit());
      await click('View details');
      await click('Edit card');
      const form = container.querySelector('form.wallet-card-editor')!;
      const input = form.querySelector('input')!;
      await act(async () => {
        Object.getOwnPropertyDescriptor(browser.HTMLInputElement.prototype, 'value')!.set!.call(input, 'Local nickname');
        input.dispatchEvent(new browser.Event('input', { bubbles: true }));
      });
      remote.cards[0].details.openedOn = '2024-04-11';
      remote.cards[0].details.notes = 'Saved remotely';
      remote.cards[0].annualFeeDate = '2025-07-11';
      if (conflict) remote.cards[0].details.nickname = 'Remote nickname';
      await act(async () => emit());
      assert.equal(JSON.parse(storage.getItem('cc-benefit-tracker:cards')!)[0].details.notes, 'Saved remotely');
      await act(async () => { form.dispatchEvent(new browser.Event('submit', { bubbles: true, cancelable: true })); });
      if (conflict) {
        assert(container.querySelector('dialog [role="alert"]'));
        assert.equal(input.value, 'Local nickname');
      }
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 750)); });
      assert.equal(remote.cards[0].details.nickname, conflict ? 'Remote nickname' : 'Local nickname');
      assert.equal(remote.cards[0].details.notes, 'Saved remotely');
      assert.equal(remote.cards[0].details.openedOn, '2024-04-11');
      assert.equal(remote.cards[0].annualFeeDate, '2025-07-11');
    } finally { await unmount(); }
  });
}

test('opening a new redemption after midnight defaults to the refreshed tracker day', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-31T23:58:00') });
  backing.clear();
  browser.location.hash = '#cards';
  const account = card('Business');
  account.benefits = [{ id: 'coupon', name: 'Coupon', frequency: 'monthly', unit: '$',
    totalAmount: 20, periodType: 'calendar', usedAmount: 0, category: 'Shopping', usages: [],
    redemptionMode: 'single_use' }];
  const fake = cloud();
  fake.transport.observeWallet = (_, observe) => {
    observe({ data: { cards: [account], settings: { showGlobalExpiryDate: false } },
      fromCache: false, hasPendingWrites: false });
    return () => {};
  };
  const { container, unmount } = await mount(fake.transport);
  try {
    t.mock.timers.tick(240000);
    await act(async () => { browser.dispatchEvent(new browser.Event('focus')); });
    const redeem = [...container.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Redeem');
    assert.ok(redeem);
    await act(async () => redeem.click());
    const day = container.querySelector('input[type=date]')!;
    assert.equal(day.value, '2027-01-01');
    await act(async () => {
      Object.getOwnPropertyDescriptor(browser.HTMLInputElement.prototype, 'value')!.set!.call(day, '2026-12-28');
      day.dispatchEvent(new browser.Event('input', { bubbles: true }));
    });
    t.mock.timers.tick(86400000);
    await act(async () => { browser.dispatchEvent(new browser.Event('focus')); });
    assert.equal(day.max, '2027-01-02');
    assert.equal(day.value, '2026-12-28');
  } finally { await unmount(); }
});
