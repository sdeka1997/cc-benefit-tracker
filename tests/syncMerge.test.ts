import assert from 'node:assert/strict';
import test from 'node:test';
import type { CreditCard } from '../src/types/index.ts';
import { mergeSyncState, SyncConflictError } from '../src/utils/syncMerge.ts';
import type { SyncState } from '../src/utils/syncMerge.ts';
const state=():SyncState=>({settings:{showGlobalExpiryDate:false},cards:[{id:'account',name:'Account',issuer:'Other',annualFeeDate:'',annualFeeAmount:0,benefits:[{id:'award',name:'Award',frequency:'anniversary',periodType:'rolling',category:'Other',unit:'passes',totalAmount:1,usedAmount:0,requiresIssuance:true,isExpirationSet:true,expirationDate:'2099-12-31',usages:[],lastResetDate:''}]}]});
const clone=<T,>(value:T):T=>structuredClone(value);
const usage=(id:string)=>({id,amount:1,date:'2026-01-01',description:''});

test('independent device edits merge without losing either field or account',()=>{
  const base=state(),local=clone(base),remote=clone(base);
  local.cards[0].name='Device title'; remote.cards[0].annualFeeAmount=95;
  const extra:CreditCard={...clone(remote.cards[0]),id:'second'};remote.cards.push(extra);
  const result=mergeSyncState(base,local,remote);
  assert.equal(result.cards.length,2);assert.equal(result.cards[0].name,'Device title');assert.equal(result.cards[0].annualFeeAmount,95);
  assert.equal(base.cards[0].name,'Account');
});

test('a deletion is preserved and a concurrent edit to that record requires review',()=>{
  const base=state(),local=clone(base),remote=clone(base);local.cards=[];
  assert.deepEqual(mergeSyncState(base,local,remote).cards,[]);
  remote.cards[0].name='Edited elsewhere';
  assert.throws(()=>mergeSyncState(base,local,remote),SyncConflictError);
});

test('conflicting edits never silently choose a device',()=>{
  const base=state(),local=clone(base),remote=clone(base);
  local.cards[0].annualFeeAmount=95;remote.cards[0].annualFeeAmount=100;
  assert.throws(()=>mergeSyncState(base,local,remote),SyncConflictError);
});

test('two concurrent redemptions cannot spend one certificate twice',()=>{
  const base=state(),local=clone(base),remote=clone(base);
  local.cards[0].benefits[0].usages=[usage('local')];remote.cards[0].benefits[0].usages=[usage('remote')];
  assert.throws(()=>mergeSyncState(base,local,remote),SyncConflictError);
  assert.equal(local.cards[0].benefits[0].usages.length,1);assert.equal(remote.cards[0].benefits[0].usages.length,1);
});

test('independent partial redemptions merge but single-use coupons cannot be spent twice',()=>{
  const base=state();Object.assign(base.cards[0].benefits[0],{unit:'$',totalAmount:100});
  const local=clone(base),remote=clone(base);
  local.cards[0].benefits[0].usages=[{...usage('local'),amount:20}];remote.cards[0].benefits[0].usages=[{...usage('remote'),amount:30}];
  const result=mergeSyncState(base,local,remote);
  assert.equal(result.cards[0].benefits[0].usedAmount,50);
  for(const value of [base,local,remote])value.cards[0].benefits[0].redemptionMode='single_use';
  assert.throws(()=>mergeSyncState(base,local,remote),SyncConflictError);
});

test('unchanged historical records are preserved; duplicate IDs cannot bypass merge validation',()=>{
  const base=state();base.cards[0].benefits[0].usages=[{...usage('old'),date:'unknown'}];
  const local=clone(base);local.cards[0].name='Rename';
  assert.deepEqual(mergeSyncState(base,local,clone(base)).cards[0].benefits[0].usages,base.cards[0].benefits[0].usages);
  const duplicate=state();duplicate.cards.push(clone(duplicate.cards[0]));
  assert.throws(()=>mergeSyncState(state(),duplicate,state()),SyncConflictError);
});

test('a concurrent expiry edit cannot invalidate a redemption recorded by another device', () => {
  const base = state(), local = clone(base), remote = clone(base);
  local.cards[0].benefits[0].expirationDate = '2025-12-31';
  remote.cards[0].benefits[0].usages.push(usage('other-device'));
  assert.throws(() => mergeSyncState(base, local, remote), SyncConflictError);
  assert.throws(() => mergeSyncState(base, remote, local), SyncConflictError);
});

test('account closure and opening corrections conflict with incompatible concurrent usage in either order', () => {
  const base = state();
  const credit = base.cards[0].benefits[0];
  Object.assign(credit, { requiresIssuance: false, frequency: 'monthly', isExpirationSet: false });
  const spent = clone(base);
  spent.cards[0].benefits[0].usages = [usage('purchase')];
  for (const change of [{ closedDate: '2026-01-01' }, { details: { openedOn: '2026-01-02' } }]) {
    const dated = clone(base);
    Object.assign(dated.cards[0], change);
    assert.throws(() => mergeSyncState(base, dated, spent), SyncConflictError);
    assert.throws(() => mergeSyncState(base, spent, dated), SyncConflictError);
  }
  const closedLater = clone(base);
  closedLater.cards[0].closedDate = '2026-01-02';
  for (const [mine, theirs] of [[spent, closedLater], [closedLater, spent]]) {
    assert.deepEqual(mergeSyncState(base, mine, theirs).cards[0].benefits[0].usages, [usage('purchase')]);
  }
});

test('closure does not prevent the use of a separately issued certificate', () => {
  const base = state(), closed = clone(base), spent = clone(base);
  closed.cards[0].closedDate = '2025-12-31';
  spent.cards[0].benefits[0].usages = [usage('certificate')];
  for (const [mine, theirs] of [[spent, closed], [closed, spent]]) {
    assert.equal(mergeSyncState(base, mine, theirs).cards[0].benefits[0].usages.length, 1);
  }
});

function assertConflictBothWays(base: SyncState, one: SyncState, two: SyncState) {
  for (const [local, remote] of [[one, two], [two, one]]) {
    assert.throws(() => mergeSyncState(base, local, remote), SyncConflictError);
  }
}

test('individually valid opening and closure edits must still form a valid account lifetime', () => {
  const base = state();
  base.cards[0].details = { openedOn: '2024-01-01', rewardProgram: '', notes: '', earningRates: [] };
  const opened = clone(base), closed = clone(base);
  opened.cards[0].details!.openedOn = '2026-05-01';
  closed.cards[0].closedDate = '2026-03-01';
  assertConflictBothWays(base, opened, closed);
  opened.cards[0].details!.openedOn = '2026-03-01';
  const result = mergeSyncState(base, opened, closed);
  assert.equal(result.cards[0].closedDate, result.cards[0].details?.openedOn);
});

test('concurrent plan or anniversary changes cannot invalidate existing or incoming redemptions', async () => {
  const { PREPOPULATED_CARDS } = await import('../src/data/prepopulatedCards.ts');
  const { createCardAccounts } = await import('../src/utils/cardCatalog.ts');
  for (const product of ['cap1-venture-x', 'bilt-palladium']) {
    const base = state();
    base.cards = createCardAccounts(PREPOPULATED_CARDS.find(card => card.id === product)!, 1);
    const card = base.cards[0], credit = card.benefits[0];
    card.details = { openedOn: '2024-11-01', rewardProgram: '', notes: '', earningRates: [] };
    if (product === 'cap1-venture-x') {
      credit.usages.push({ ...usage('old'), date: '2025-10-30', amount: 300 });
    }
    const dated = clone(base), spent = clone(base);
    const details = dated.cards[0].details!;
    if (product === 'cap1-venture-x') details.anniversaryOn = '2024-10-30';
    else Object.assign(details, { biltBenefitPlan: 'refreshed', biltEffectiveOn: '2025-11-02' });
    spent.cards[0].benefits[0].usages.push({ ...usage('new'), date: '2025-11-02', amount: credit.totalAmount });
    assertConflictBothWays(base, dated, spent);
    // Moving the cutoff one day later still allows both entries.
    if (product === 'cap1-venture-x') details.anniversaryOn = '2024-10-31';
    else details.biltEffectiveOn = '2025-11-03';
    for (const [one, two] of [[dated, spent], [spent, dated]]) {
      assert.deepEqual(mergeSyncState(base, one, two).cards[0].benefits[0].usages, spent.cards[0].benefits[0].usages);
    }
  }
});
