import assert from 'node:assert/strict';
import test from 'node:test';
import { PREPOPULATED_CARDS } from '../src/data/prepopulatedCards.ts';
import { normalizeBenefit, normalizeCard } from '../src/utils/migrationUtils.ts';
import { createCardAccounts } from '../src/utils/cardCatalog.ts';
import { catalogConfiguration, reconcileConfiguration } from '../src/utils/catalogConfiguration.ts';
import { legacyCatalogMetadata } from '../src/utils/legacyCatalogMetadata.ts';
import { getPeriodEndDate, getPeriodStartDate } from '../src/utils/dateUtils.ts';
import { isBenefitAvailable } from '../src/utils/cardStatus.ts';
import { applyBenefitUpdates } from '../src/utils/benefitUpdates.ts';
import { assertWalletShape, canonicalJson } from '../src/utils/structuralData.ts';
import type { Benefit, CreditCard } from '../src/types/index.ts';

const benefit = (): Benefit => ({ id:'benefit',name:'Personal benefit',totalAmount:100,usedAmount:0,frequency:'annually',periodType:'calendar',category:'Other',unit:'$',usages:[],lastResetDate:'' });
const account = (): CreditCard => ({id:'custom-account',name:'Personal card',issuer:'Other',annualFeeAmount:0,annualFeeDate:'',benefits:[benefit()]});

test('financial behavior is independent of arbitrary display names', () => {
  for (const name of ['Global Entry / TSA PreCheck', '100K Companion Award', 'Bilt Cash']) {
    const saved = {...benefit(),name};
    const normalized=normalizeBenefit(saved,'Chase');
    assert.equal(normalized.frequency,'annually');
    assert.equal(normalized.resetIntervalMonths,undefined);
    assert.equal(normalized.certificateType,undefined);
    assert.equal(normalized.cashCreditType,undefined);
    assert.equal(normalized.totalAmount,100);
  }
});

test('stable catalog identity survives renaming and preserves personal overrides and history', () => {
  const card=createCardAccounts(PREPOPULATED_CARDS.find(c=>c.id==='cap1-venture-x')!,1)[0];
  const saved=card.benefits[0];
  saved.name='My travel allowance'; saved.totalAmount=123;
  saved.usages=[{id:'old',amount:12,date:'2026-01-01',description:'Saved trip'}];
  const next=normalizeCard(card);
  assert.equal(next.benefits.length,card.benefits.length);
  const retained=next.benefits.find(b=>b.id===saved.id)!;
  assert.equal(retained.name,'My travel allowance'); assert.equal(retained.totalAmount,123);
  assert.deepEqual(retained.usages,saved.usages);
  assert.equal(retained.catalogUpdate?.totalAmount,300);
  assert(next.reviewIssues?.some(issue=>issue.code==='catalog-difference'));
});

test('published updates follow a known baseline and never replace an override', () => {
  const old={...benefit(),catalogBenefitId:'stable'};
  const saved={...old,catalogBaseline:catalogConfiguration(old),totalAmount:75};
  const published={...old,totalAmount:200,terms:'Updated published rules'};
  const next=reconcileConfiguration(saved,published);
  assert.equal(next.totalAmount,75); assert.equal(next.terms,published.terms);
  assert.equal(next.catalogUpdate?.totalAmount,200);
  assert.equal(reconcileConfiguration({...old,catalogBaseline:catalogConfiguration(old)},published).totalAmount,200);
});

test('unknown and discontinued saved benefits remain available with review notices', () => {
  const card=createCardAccounts(PREPOPULATED_CARDS.find(c=>c.id==='cap1-venture-x')!,1)[0];
  const extra={...benefit(),id:'retired',catalogBenefitId:'retired-benefit'};
  card.benefits.push(extra);
  const next=normalizeCard(card), kept=next.benefits.find(b=>b.id==='retired')!;
  assert.equal(kept.totalAmount,extra.totalAmount);
  assert.equal(kept.catalogRetired,true);
  assert.equal(isBenefitAvailable(next,kept),true);
});

test('missing fee dates and unknown receipt/initial interval dates stay unknown', () => {
  assert.equal(normalizeCard(account()).annualFeeDate,'');
  const issued={...benefit(),requiresIssuance:true,isExpirationSet:true,expirationDate:'2028-08-21'};
  assert.equal(getPeriodStartDate(issued),null);
  assert.equal(getPeriodEndDate({...benefit(),frequency:'interval',resetIntervalMonths:48}),null);
  assert.equal(getPeriodStartDate({...benefit(),frequency:'anniversary'},'2020-08-20'),null);
  assert.equal(isBenefitAvailable({...account(),closedDate:'2026-01-01'},benefit()),false);
});

test('legacy metadata compatibility is bounded by known product and old emitted labels', () => {
  const cash={...benefit(),name:'Bilt Cash',requiresIssuance:true};
  assert.equal(legacyCatalogMetadata('bilt-palladium',cash).cashCreditType,'bilt_cash');
  assert.equal(legacyCatalogMetadata('unknown-card',cash).cashCreditType,undefined);
  const night={...benefit(),unit:'nights',name:'Welcome Free Night Award (up to 50,000 points)',requiresIssuance:true};
  const normalized=legacyCatalogMetadata('chase-bonvoy-boundless',night);
  assert.equal(normalized.certificatePointLimit,50000);
  assert.equal(normalized.awardSource,undefined); assert.equal(normalized.annualAwardPeriodStart,undefined);
  assert.equal(legacyCatalogMetadata('chase-bonvoy-boundless',{...night,name:'Custom 50K trip'}).certificateType,undefined);
});

test('invalid historical data is retained and flagged rather than silently repaired', () => {
  const card=account(); card.benefits[0].usages=[{id:'same',date:'not-a-date',amount:-1,description:''},{id:'same',date:'2020-01-01',amount:1,description:''}];
  const next=normalizeCard(card);
  assert.deepEqual(next.benefits[0].usages,card.benefits[0].usages);
  assert(next.reviewIssues?.some(i=>i.code==='duplicate-usage-id'));
  assert(next.reviewIssues?.some(i=>i.code==='historical-usage-review'));
  assert.throws(()=>assertWalletShape({cards:[]}));
  assert.throws(()=>assertWalletShape([{id:'bad',name:'Bad',benefits:[null]}]));
  assert.equal(canonicalJson({b:1,a:2}),canonicalJson({a:2,b:1}));
});


test('unconfirmed old placeholder expirations never flag valid calendar history', () => {
 const card=account();card.benefits[0]={...benefit(),expirationDate:'2026-01-01',isExpirationSet:false,usages:[{id:'later',amount:1,date:'2026-06-01',description:''}]};
 assert(!normalizeCard(card).reviewIssues?.some(i=>i.code==='historical-usage-review'));
});

test('the exact earlier welcome-night label recovers metadata without changing its expiration',()=>{
 const before={...benefit(),unit:'nights',requiresIssuance:true,name:'Welcome bonus free night (up to 50,000 points)',expirationDate:'2027-06-27'};
 const after=legacyCatalogMetadata('chase-bonvoy-boundless',before);
 assert.equal(after.certificateType,'free_night');assert.equal(after.certificatePointLimit,50000);assert.equal(after.expirationDate,before.expirationDate);
});


test('confirming an annual award cannot assign an older expiration to the current anniversary year',()=>{
 const card=createCardAccounts(PREPOPULATED_CARDS.find(c=>c.id==='chase-bonvoy-boundless')!,1)[0];
 card.details={openedOn:'2020-03-30',rewardProgram:'',earningRates:[],notes:''};
 assert.throws(()=>applyBenefitUpdates(card,[{benefitId:card.benefits[0].id,updates:{expirationDate:'2021-03-31',isExpirationSet:true}}]));
});


test('matching a catalog benefit never drops a different saved record with the same malformed ID', () => {
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'cap1-venture-x')!, 1)[0];
  const original = card.benefits[0];
  const duplicate = { ...benefit(), id: original.id, name: 'Separate saved history', isCustom: true, usages: [{ id: 'retain-me', amount: 7, date: '2026-01-01', description: 'Keep this' }] };
  card.benefits.push(duplicate);
  const normalized = normalizeCard(card);
  assert.equal(normalized.benefits.filter(b => b.id === original.id).length, 2);
  assert.deepEqual(normalized.benefits.find(b => b.name === duplicate.name)?.usages, duplicate.usages);
  assert(normalized.reviewIssues?.some(issue => issue.code === 'duplicate-benefit-id'));
});
