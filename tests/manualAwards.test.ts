import { calculateCurrentUsedAmount } from '../src/utils/usageLedger.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { PREPOPULATED_CARDS } from '../src/data/prepopulatedCards.ts';
import { createCardAccounts } from '../src/utils/cardCatalog.ts';
import { createWelcomeCertificates } from '../src/utils/certificates.ts';
import { normalizeCard } from '../src/utils/migrationUtils.ts';
import { getManagedBenefits, isBenefitAvailable } from '../src/utils/cardStatus.ts';
import { certificateDisplayItems } from '../src/utils/certificateGrouping.ts';
import { getPeriodEndDate } from '../src/utils/dateUtils.ts';
import { getBenefitScheduleLabel } from '../src/utils/formatUtils.ts';

const summit = () => normalizeCard(createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'atmos-summit')!, 1)[0]);
const future = `${new Date().getFullYear() + 1}-12-31`;

test('Summit 100K is a manual catalog option and never an automatically available yearly benefit', () => {
  const card = summit();
  const option = card.benefits.find(b => b.name === '100K Companion Award')!;
  assert.equal(option.manualOnly, true);
  assert.equal(isBenefitAvailable(card, option), false);
  assert.ok(!getManagedBenefits(card).includes(option));
  card.annualFeeDate = '2020-01-01';
  card.details = { openedOn: '2020-01-01', rewardProgram: '', earningRates: [], notes: '' };
  assert.equal(isBenefitAvailable(card, normalizeCard(card).benefits.find(b => b.name === option.name)!), false);
});

test('already recorded Summit awards retain their IDs, expiry, usage and account data across normalization', () => {
  const card = summit();
  const option = card.benefits.find(b => b.name === '100K Companion Award')!;
  option.isExpirationSet = true;
  option.expirationDate = future;
  option.usages = [{ id: 'used', date: new Date().toISOString(), amount: 1, description: 'Keep history' }];
  card.details = { lastFour: '3333', nickname: 'Travel', rewardProgram: '', earningRates: [], notes: 'Keep notes' };
  const normalized = normalizeCard(normalizeCard(card));
  const recorded = normalized.benefits.find(b => b.id === option.id)!;
  assert.equal(recorded.manualOnly, false);
  assert.equal(recorded.isCustom, true);
  assert.equal(recorded.requiresIssuance, true);
  assert.equal(recorded.expirationDate, future);
  assert.deepEqual(recorded.usages, option.usages);
  assert.equal(calculateCurrentUsedAmount(recorded), 1);
  assert.equal(normalized.details?.lastFour, '3333');
  assert.equal(new Set(normalized.benefits.map(b => b.id)).size, normalized.benefits.length);
});

test('manually added 100K awards preserve prior certificates and never roll expired dates forward', () => {
  const card = summit();
  const awards = createWelcomeCertificates({ type: 'companion_award', quantity: 2, expirationDate: future });
  card.benefits.push(...awards);
  const normalized = normalizeCard(card);
  const actual = normalized.benefits.filter(b => b.isCustom && b.certificateType === 'companion_award');
  assert.equal(actual.length, 2);
  assert(actual.every(b => isBenefitAvailable(normalized, b)));
  assert(actual.every(b => b.certificatePointLimit === 100000));
  const expired = { ...actual[0], expirationDate: '2020-01-01' };
  assert.equal(isBenefitAvailable(normalized, expired), false);
  assert.equal(getPeriodEndDate(expired).getFullYear(), 2020);
  assert.equal(certificateDisplayItems(actual.map(b => ({ ...b, cardId: card.id }))).length, 1);
});

test('Nightly Upgrade Awards need no points value and group separately from free nights', () => {
  const upgrades = createWelcomeCertificates({ type: 'nightly_upgrade', quantity: 5, expirationDate: future });
  const freeNight = createWelcomeCertificates({ type: 'free_night', quantity: 1, pointLimit: 50000, expirationDate: future });
  assert(upgrades.every(b => b.certificateType === 'nightly_upgrade' && b.certificatePointLimit === undefined));
  const groups = certificateDisplayItems([...upgrades, ...freeNight].map(b => ({ ...b, cardId: 'marriott' })));
  assert.equal(groups.length, 2);
  assert.equal(groups[0].kind, 'certificates');
  if (groups[0].kind === 'certificates') assert.equal(groups[0].certificates.length, 5);
});

test('Ascent uses manual issuance like Summit 100K while a closed card keeps its issued fare', () => {
  const card = normalizeCard(createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'atmos-ascent')!, 1)[0]);
  assert.equal(card.benefits[0].manualOnly, true);
  assert.equal(card.benefits[0].frequency, 'anniversary');
  card.benefits[0].expirationDate = future;
  card.benefits[0].isExpirationSet = true;
  const id = card.benefits[0].id;
  card.closedDate = new Date().toISOString();
  const normalized = normalizeCard(normalizeCard(card));
  const fare = normalized.benefits.find(benefit => benefit.id === id)!;
  assert.equal(fare.requiresIssuance, true);
  assert.equal(isBenefitAvailable(normalized, fare), true);
  assert.equal(getBenefitScheduleLabel(fare), 'Issued certificate');
  assert.equal(getManagedBenefits(normalized).length, 1);
  assert.equal(normalized.benefits.filter(benefit => benefit.scheduleOnly && isBenefitAvailable(normalized, benefit)).length, 0);
  const expired = {...fare, expirationDate: '2020-01-01'};
  assert.equal(isBenefitAvailable(normalized, expired), false);
  assert.equal(getPeriodEndDate(expired).getFullYear(), 2020);
});

test('Summit first-year welcome award is usable independently of its first annual renewal', () => {
  const card = summit();
  card.details = {openedOn: new Date().toISOString().slice(0, 10), rewardProgram: '', earningRates: [], notes: ''};
  const normalized = normalizeCard(card);
  const annual = normalized.benefits.find(benefit => benefit.annualCardBenefit && benefit.certificatePointLimit === 25000)!;
  assert.equal(isBenefitAvailable(normalized, annual), false);
  const welcome = createWelcomeCertificates({type: 'companion_award_25k', quantity: 1, expirationDate: future})[0];
  assert.equal(isBenefitAvailable(normalized, welcome), true);
  assert.equal(getBenefitScheduleLabel(welcome), 'Issued certificate');
  assert.equal(welcome.startsAfterFirstAnniversary, undefined);
});


test('unconditional annual awards appear after the first anniversary, follow overrides, and never duplicate an issued award', () => {
  for (const templateId of ['atmos-summit', 'chase-bonvoy-boundless']) {
    const base = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === templateId)!, 1)[0];
    base.details = { openedOn: '2020-01-01', rewardProgram: '', earningRates: [], notes: '' };
    let card = normalizeCard(base);
    const annual = card.benefits.find(b => b.annualCardBenefit && b.startsAfterFirstAnniversary)!;
    assert.equal(isBenefitAvailable(card, annual), true);
    assert.notEqual(annual.requiresIssuance, true);
    const actual = createWelcomeCertificates({ type: templateId === 'atmos-summit' ? 'companion_award_25k' : 'free_night', quantity: 1, pointLimit: 35000, expirationDate: future })[0];
    actual.awardSource = 'annual'; actual.annualCardBenefit = true; actual.annualAwardPeriodStart = `${new Date().getFullYear()}-01-01`;
    card = normalizeCard({...card, benefits: [...card.benefits, actual]});
    assert.equal(isBenefitAvailable(card, card.benefits.find(b => b.id === annual.id)!), false);
    assert.equal(isBenefitAvailable(card, card.benefits.find(b => b.id === actual.id)!), true);
    assert.equal(card.benefits.find(b => b.id === actual.id)?.expirationDate, future);
    card.closedDate = new Date().toISOString();
    assert.equal(isBenefitAvailable(card, card.benefits.find(b => b.id === annual.id)!), false);
    assert.equal(isBenefitAvailable(card, card.benefits.find(b => b.id === actual.id)!), true);
    const firstYear = normalizeCard({...base, details:{...base.details!, openedOn: formatToday()}});
    assert.equal(isBenefitAvailable(firstYear, firstYear.benefits.find(b => b.startsAfterFirstAnniversary)!), false);
  }
});
function formatToday() { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`; }


test('last year’s still-valid certificate does not hide the next anniversary benefit', () => {
  const card = summit();
  const today = new Date();
  const opening = `${today.getFullYear() - 2}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  card.details = { openedOn: opening, rewardProgram: '', earningRates: [], notes: '' };
  const prior = createWelcomeCertificates({type:'companion_award_25k',quantity:1,issueDate:`${today.getFullYear()-1}-12-31`,expirationDate:`${today.getFullYear()}-12-31`})[0];
  // Keep this deterministic around the year boundary by using dates relative to the opening anniversary.
  const issued = new Date(today); issued.setFullYear(today.getFullYear()-1); issued.setDate(issued.getDate()+1);
  const expires = new Date(today); expires.setDate(expires.getDate()+1);
  const localDay = (d:Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  prior.issueDate = localDay(issued); prior.expirationDate = localDay(expires); prior.awardSource='annual'; prior.annualAwardPeriodStart=localDay(new Date(today.getFullYear()-1,today.getMonth(),today.getDate()));
  const normalized = normalizeCard({...card,benefits:[...card.benefits,prior]});
  const annual = normalized.benefits.find(b=>b.annualCardBenefit && b.startsAfterFirstAnniversary)!;
  assert.equal(isBenefitAvailable(normalized,annual),true);
  assert.equal(isBenefitAvailable(normalized,normalized.benefits.find(b=>b.id===prior.id)!),true);
});


test('using a current annual certificate cannot suppress next year; welcome certificates never suppress renewals', t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(2026,7,20,12)});
  try {
    for (const id of ['atmos-summit','chase-bonvoy-boundless']) {
      const card = createCardAccounts(PREPOPULATED_CARDS.find(c=>c.id===id)!,1)[0];
      card.details={openedOn:'2025-08-20',rewardProgram:'',earningRates:[],notes:''};
      const normalized=normalizeCard(card), pending=normalized.benefits.find(b=>b.annualCardBenefit && b.startsAfterFirstAnniversary)!;
      const issued=createWelcomeCertificates({type:id==='atmos-summit'?'companion_award_25k':'free_night',quantity:1,pointLimit:35000,expirationDate:'2027-08-21'})[0];
      issued.awardSource='annual';issued.annualCardBenefit=true;issued.annualAwardPeriodStart='2026-08-20';
      issued.usages=[{id:'used-2026',amount:1,date:'2026-08-20',description:'Used this year'}];
      const withIssued=normalizeCard({...normalized,benefits:[...normalized.benefits,issued]});
      assert.equal(isBenefitAvailable(withIssued,pending),false);
      t.mock.timers.setTime(new Date(2027,7,20,12).getTime());
      const renewed=normalizeCard(withIssued), next=renewed.benefits.find(b=>b.id===pending.id)!;
      assert.equal(isBenefitAvailable(renewed,next),true);
      assert.notEqual(next.isExpirationSet,true);
      assert.equal(renewed.benefits.find(b=>b.id===issued.id)?.usages.length,1);
      assert.equal(renewed.benefits.find(b=>b.id===issued.id)?.expirationDate,'2027-08-21');
      t.mock.timers.setTime(new Date(2026,7,20,12).getTime());
      issued.awardSource='welcome';delete issued.annualAwardPeriodStart;
      const withWelcome=normalizeCard({...normalized,benefits:[...normalized.benefits,issued]});
      assert.equal(isBenefitAvailable(withWelcome,pending),true);
    }
  } finally {t.mock.timers.reset();}
});


test('loading a historical certificate cannot assign it to the current anniversary year', () => {
  const card=summit();
  card.details={openedOn:'2020-01-01',rewardProgram:'',earningRates:[],notes:''};
  const annual=card.benefits.find(b=>b.annualCardBenefit && b.startsAfterFirstAnniversary)!;
  annual.expirationDate='2021-08-21';annual.isExpirationSet=true;
  const normalized=normalizeCard(normalizeCard(card));
  const historical=normalized.benefits.find(b=>b.id===annual.id)!;
  assert.equal(historical.annualAwardPeriodStart,undefined);
  assert.equal(historical.awardSource,undefined);
  const pending=normalized.benefits.find(b=>b.annualCardBenefit && !b.requiresIssuance)!;
  assert.ok(pending);
  assert.equal(isBenefitAvailable(normalized,pending),true);
});
