import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { createElement, act, useLayoutEffect } from 'react';
import type { CreditCard } from '../src/types/index.ts';
const browser=new Window({url:'http://localhost:5173/'});
Object.assign(globalThis,{window:browser,document:browser.document,HTMLElement:browser.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
Object.defineProperty(globalThis,'navigator',{configurable:true,value:browser.navigator});
const {createRoot}=await import('react-dom/client');
const {useCreditCards}=await import('../src/hooks/useCreditCards.ts');
const key='cc-benefit-tracker:cards';
let api:ReturnType<typeof useCreditCards>;
function Harness(){ const state=useCreditCards();useLayoutEffect(()=>{api=state;});return null; }
async function mount(){const node=browser.document.createElement('div');browser.document.body.append(node);const root=createRoot(node as unknown as HTMLDivElement);await act(async()=>root.render(createElement(Harness)));return async()=>{await act(async()=>root.unmount());node.remove();};}
const wallet=():CreditCard[]=>[{id:'account',name:'Account',issuer:'Other',annualFeeAmount:0,annualFeeDate:'',benefits:['first','second'].map(id=>({id,name:'Cash grant',cashCreditType:'bilt_cash',totalAmount:10,usedAmount:0,usages:[],frequency:'anniversary',periodType:'rolling',category:'Other',unit:'$',requiresIssuance:true,isExpirationSet:true,issueDate:'2020-01-01',expirationDate:'2099-01-01',lastResetDate:''}))}];

test('mounting never rewrites an unreadable device wallet; recovery preserves original bytes',async()=>{
  browser.localStorage.clear();const original='{ broken wallet';browser.localStorage.setItem(key,original);
  const unmount=await mount();try{
    assert(api.storageError);assert.equal(browser.localStorage.getItem(key),original);
    await act(async()=>api.setStoredCards(wallet()));
    assert.equal(browser.localStorage.getItem(`${key}:unreadable-recovery`),original);
    assert.equal(api.storageError,'');assert.equal(api.storedCards.length,1);
  }finally{await unmount();}
});

test('a multi-grant redemption and undo persist atomically; a rejected grant changes nothing',async()=>{
  browser.localStorage.clear();browser.localStorage.setItem(key,JSON.stringify(wallet()));
  const unmount=await mount();try{
    const valid={id:'redeem-1',amount:5,date:'2026-01-01',description:'Hotel',redemptionId:'together'};
    const invalid={...valid,id:'redeem-2',amount:11};
    const before=browser.localStorage.getItem(key);
    assert.throws(()=>api.updateBenefit('account','first',{usages:[valid]},[{benefitId:'second',updates:{usages:[invalid]}}]));
    assert.equal(browser.localStorage.getItem(key),before);assert.equal(api.storedCards[0].benefits[0].usages.length,0);
    await act(async()=>api.updateBenefit('account','first',{usages:[valid]},[{benefitId:'second',updates:{usages:[{...valid,id:'redeem-2'}]}}]));
    const stored=JSON.parse(browser.localStorage.getItem(key)!) as CreditCard[];
    assert.deepEqual(stored[0].benefits.map(b=>b.usedAmount),[5,5]);
    await act(async()=>api.updateBenefit('account','first',{usages:[]},[{benefitId:'second',updates:{usages:[]}}]));
    assert.deepEqual(api.storedCards[0].benefits.map(b=>b.usedAmount),[0,0]);
  }finally{await unmount();}
});

test('sequential mutations in one React batch retain all history and reject a duplicate redemption',async()=>{
  browser.localStorage.clear();browser.localStorage.setItem(key,JSON.stringify(wallet()));
  const unmount=await mount();try{
    await act(async()=>{api.addUsage('account','first',5,'one','2026-01-01');api.addUsage('account','first',5,'two','2026-01-02');});
    assert.equal(api.storedCards[0].benefits[0].usages.length,2);
    assert.throws(()=>api.addUsage('account','first',.01,'overspend','2026-01-03'));
    assert.equal(JSON.parse(browser.localStorage.getItem(key)!)[0].benefits[0].usages.length,2);
  }finally{await unmount();}
});

test('adding catalog selections uses the latest wallet rather than the picker’s earlier render', async () => {
  browser.localStorage.clear(); browser.localStorage.setItem(key, JSON.stringify(wallet()));
  const unmount = await mount();
  try {
    const addFromEarlierRender = api.addCards;
    const concurrent = { ...wallet()[0], id: 'remote-added', name: 'Remote account' };
    await act(async () => api.setStoredCards([...api.storedCards, concurrent]));
    await act(async () => addFromEarlierRender({ 'chase-ink-unlimited': 1 }));
    assert.equal(api.storedCards.length, 3);
    assert(api.storedCards.some(card => card.id === 'remote-added'));
    assert.equal(api.storedCards.filter(card => card.templateId === 'chase-ink-unlimited').length, 1);
    const before = browser.localStorage.getItem(key);
    assert.throws(() => api.addCards({ 'unknown-product': 1 }));
    assert.equal(browser.localStorage.getItem(key), before);
  } finally { await unmount(); }
});

test('invalid account dates and account identifiers fail before changing saved data', async () => {
  browser.localStorage.clear(); browser.localStorage.setItem(key, JSON.stringify(wallet()));
  const unmount = await mount();
  const details = { rewardProgram: '', earningRates: [], notes: '' };
  try {
    const before = browser.localStorage.getItem(key);
    assert.throws(() => api.updateCardDetails('account', { ...details, openedOn: '2026-02-30' }));
    assert.throws(() => api.updateCardDetails('account', details, 'invalid'));
    assert.throws(() => api.updateCardDetails('account', { ...details, lastFour: '12345' }));
    assert.throws(() => api.updateCardDetails('missing', details));
    assert.equal(browser.localStorage.getItem(key), before);
  } finally { await unmount(); }
});

test('deleting an ambiguous usage cannot erase multiple history entries', async () => {
  const saved = wallet();
  saved[0].benefits[0].usages = [1, 2].map(amount => ({ id: 'duplicate', amount, date: '2020-01-01', description: 'Keep' }));
  browser.localStorage.clear();
  browser.localStorage.setItem(key, JSON.stringify(saved));
  const unmount = await mount();
  try {
    assert.throws(() => api.deleteUsage('account', 'first', 'duplicate'), /duplicate/);
    assert.deepEqual(JSON.parse(browser.localStorage.getItem(key)!), saved);
  } finally { await unmount(); }
});

test('stale edits cannot overwrite the wallet another tab has loaded', async () => {
  browser.localStorage.clear();
  browser.localStorage.setItem(key, JSON.stringify(wallet()));
  const unmount = await mount();
  try {
    const incoming = [{ ...wallet()[0], id: 'other' }];
    browser.localStorage.setItem(key, JSON.stringify(incoming));
    assert.throws(() => api.closeCard('account', '2026-01-01'), /another tab/);
    assert.deepEqual(JSON.parse(browser.localStorage.getItem(key)!), incoming);
  } finally { await unmount(); }
});

test('an identical wallet belonging to another account cannot receive edits from a stale tab', async () => {
  browser.localStorage.clear();
  browser.localStorage.setItem(key, '[]');
  browser.localStorage.setItem('cc-benefit-tracker:owner', 'first');
  const unmount = await mount();
  try {
    browser.localStorage.setItem('cc-benefit-tracker:owner', 'second');
    assert.throws(() => api.addCards({ 'chase-ink-unlimited': 1 }), /another tab/);
    assert.equal(browser.localStorage.getItem(key), '[]');
  } finally { await unmount(); }
});

test('changing account dates cannot strand recurring entries outside the account lifetime', async () => {
  const cards = wallet();
  cards[0].benefits = [{ id: 'credit', name: 'Credit', frequency: 'monthly', periodType: 'calendar',
    category: 'Other', totalAmount: 20, usedAmount: 5, usages: [{ id: 'entry', date: '2026-01-01', amount: 5, description: 'Lunch' }] }];
  browser.localStorage.clear();
  browser.localStorage.setItem(key, JSON.stringify(cards));
  const unmount = await mount();
  try {
    assert.throws(() => api.closeCard('account', '2026-01-01'), /recorded use/);
    assert.throws(() => api.updateCardDetails('account', { openedOn: '2026-01-02', notes: '', rewardProgram: '', earningRates: [] }), /recorded use/);
    assert.deepEqual(JSON.parse(browser.localStorage.getItem(key)!), cards);
    await act(async () => api.closeCard('account', '2026-01-02'));
    assert.equal(api.storedCards[0].closedDate, '2026-01-02');
  } finally { await unmount(); }
});

test('a plan transition cannot strand a hotel redemption, and a later cutoff keeps the entry', async () => {
  const { createCardAccounts } = await import('../src/utils/cardCatalog.ts');
  const { PREPOPULATED_CARDS } = await import('../src/data/prepopulatedCards.ts');
  const [card] = createCardAccounts(PREPOPULATED_CARDS.find(item => item.id === 'bilt-palladium')!, 1);
  const credit = card.benefits.find(item => item.accountRule)!;
  credit.usages = [{ id: 'stay', date: '2026-04-01', amount: 125, description: 'Hotel' }];
  browser.localStorage.clear();
  browser.localStorage.setItem(key, JSON.stringify([card]));
  const unmount = await mount();
  const change = (biltEffectiveOn: string) => api.updateCardDetails(card.id, {
    biltBenefitPlan: 'refreshed', biltEffectiveOn, rewardProgram: '', notes: '', earningRates: [],
  });
  try {
    assert.throws(() => change('2026-04-01'), /Hotel Credit.*2026-04-01/);
    assert.equal(browser.localStorage.getItem(key), JSON.stringify([card]));
    await act(async () => change('2026-04-02'));
    assert.equal(api.cards[0].details?.biltEffectiveOn, '2026-04-02');
    assert.deepEqual(api.cards[0].benefits.find(item => item.id === credit.id)?.usages, credit.usages);
  } finally { await unmount(); }
});
