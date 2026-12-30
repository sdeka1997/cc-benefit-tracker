import { calculateCurrentUsedAmount } from '../src/utils/usageLedger.ts';
import { calculateBenefitMetrics } from '../src/utils/benefitMetrics.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { PREPOPULATED_CARDS } from '../src/data/prepopulatedCards.ts';
import { createCardAccounts } from '../src/utils/cardCatalog.ts';
import { createWelcomeCertificates } from '../src/utils/certificates.ts';
import { annualAwardPeriod } from '../src/utils/annualAward.ts';
import { normalizeCard } from '../src/utils/migrationUtils.ts';
import { isBenefitAvailable } from '../src/utils/cardStatus.ts';
import { getPeriodStartDate, getPeriodEndDate } from '../src/utils/dateUtils.ts';
import { groupBenefitsByExpiry, groupBenefitsByCategory, groupBenefitsByCard } from '../src/utils/groupingUtils.ts';

const boundless = () => normalizeCard(createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'chase-bonvoy-boundless')!, 1)[0]);

test('annual award skips year one and becomes eligible at every subsequent anniversary', () => {
  assert.equal(annualAwardPeriod('2026-12-01', new Date(2027, 10, 30))?.eligible, false);
  const first = annualAwardPeriod('2026-12-01', new Date(2027, 11, 1))!;
  assert.equal(first.eligible, true);
  assert.equal(first.start.getFullYear(), 2027);
  const later = annualAwardPeriod('2026-12-01', new Date(2030, 11, 1))!;
  assert.equal(later.eligible, true);
  assert.equal(later.start.getFullYear(), 2030);
  assert.equal(later.end.getFullYear(), 2031);
  assert.equal(annualAwardPeriod(undefined), null);
});

test('a fee date alone cannot establish card age or create a first-year award', () => {
  const card = boundless();
  card.annualFeeDate = '2020-01-01';
  card.isAnnualFeeDateSet = true;
  assert.equal(card.benefits[0].startsAfterFirstAnniversary, true);
  assert.equal(isBenefitAvailable(card, card.benefits[0]), false);
  for (const group of [groupBenefitsByExpiry, groupBenefitsByCategory, groupBenefitsByCard]) assert.deepEqual(group([card]), {});
});

test('annual benefit appears after eligibility without manufacturing a deposited certificate', () => {
  const card = boundless();
  const year = new Date().getFullYear();
  card.details = { openedOn: `${year - 2}-01-01`, lastFour: '1111', rewardProgram: 'Marriott', earningRates: [], notes: '' };
  const normalized = normalizeCard(card);
  const benefit = normalized.benefits[0];
  assert.equal(isBenefitAvailable(normalized, benefit), true);
  assert.equal(benefit.annualCardBenefit, true);
  assert.equal(benefit.requiresIssuance, undefined);
  assert.equal(getPeriodStartDate(benefit).getFullYear(), year);
  assert.equal(getPeriodEndDate(benefit), null);
  benefit.usages = [{ id: 'old', amount: 1, date: `${year - 1}-02-01`, description: '' }];
  assert.equal(calculateCurrentUsedAmount(benefit), 0);
  assert.equal(normalized.details?.lastFour, '1111');
});

test('five welcome awards are separate, one-time certificates with a fixed actual expiry', () => {
  const card = boundless();
  const future = new Date().getFullYear() + 1;
  const awards = createWelcomeCertificates({ quantity: 5, pointLimit: 50000, expirationDate: `${future}-12-31` });
  assert.equal(awards.length, 5);
  assert.equal(new Set(awards.map(a => a.id)).size, 5);
  assert(awards.every(a => a.requiresIssuance && !a.startsAfterFirstAnniversary));
  awards[0].usages.push({ id: 'redeemed', amount: 1, date: new Date().toISOString(), description: '' });
  assert.equal(awards[1].usages.length, 0);
  assert.equal(awards.reduce((sum, award) => sum + award.totalAmount - calculateCurrentUsedAmount(award), 0), 4);
  for (const award of awards) {
    assert.equal(isBenefitAvailable(card, award), true);
    assert.equal(getPeriodEndDate(award).getFullYear(), future);
    const expired = { ...award, expirationDate: '2020-01-01' };
    assert.equal(isBenefitAvailable(card, expired), false);
    assert.equal(getPeriodEndDate(expired).getFullYear(), 2020);
  }
  card.benefits.push(...awards);
  const synced = normalizeCard(card);
  assert.equal(synced.benefits.filter(b => b.isCustom).length, 5);
});


test('issuer anniversary override controls the first eligibility boundary', () => {
  assert.equal(annualAwardPeriod('2025-06-01', new Date(2026,5,14), '2026-06-15')?.eligible, false);
  assert.equal(annualAwardPeriod('2025-06-01', new Date(2026,5,15), '2026-06-15')?.eligible, true);
});


test('eligible annual certificates need an actual expiration and confirmation keeps IDs stable', () => {
  const base = boundless();
  base.details = {openedOn:'2020-01-01', rewardProgram:'',earningRates:[],notes:''};
  // Exercise an automatically added template benefit, whose ID is deterministic.
  base.benefits = [];
  const card = normalizeCard(base), annual = card.benefits[0];
  assert.equal(isBenefitAvailable(card,annual),true);
  const pending = calculateBenefitMetrics(annual);
  assert.equal(pending.needsDate,true);
  assert.equal(pending.remaining,0);
  assert.equal(pending.daysLeft,Infinity);
  const expiry = `${new Date().getFullYear()+1}-06-01`;
  annual.expirationDate=expiry;annual.isExpirationSet=true;
  const once = normalizeCard(card), twice = normalizeCard(once), thrice = normalizeCard(twice);
  const confirmed = thrice.benefits.find(b=>b.id===annual.id)!;
  assert.equal(confirmed.expirationDate,expiry);
  assert.equal(confirmed.requiresIssuance,true);
  assert.equal(calculateBenefitMetrics(confirmed).needsDate,false);
  assert.equal(calculateBenefitMetrics(confirmed).remaining,1);
  assert.equal(thrice.benefits.length,2);
  assert.equal(new Set(thrice.benefits.map(b=>b.id)).size,2);
  assert.deepEqual(thrice.benefits.map(b=>b.id),twice.benefits.map(b=>b.id));
});

test('one reload of the saved confirmation keeps the next renewal independent even if the prior award was never used', async t => {
  const { applyBenefitUpdates } = await import('../src/utils/benefitUpdates.ts');
  const { getManagedBenefits, getTrackedBenefits } = await import('../src/utils/cardStatus.ts');
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 3, 10, 12) });
  for (const product of ['atmos-summit', 'chase-bonvoy-boundless']) {
    const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === product)!, 1)[0];
    card.details = { openedOn: '2025-04-10', rewardProgram: '', earningRates: [], notes: '' };
    const annual = card.benefits.find(b => b.startsAfterFirstAnniversary)!;
    const saved = applyBenefitUpdates(card, [{ benefitId: annual.id, updates: { expirationDate: '2027-04-11', isExpirationSet: true } }]);
    const loaded = normalizeCard(JSON.parse(JSON.stringify(saved)));
    const matches = (b: typeof annual) => b.certificateType === annual.certificateType && b.certificatePointLimit === annual.certificatePointLimit;
    assert.deepEqual(getManagedBenefits(loaded).filter(matches).map(b => b.id), [annual.id]);
    const next = getTrackedBenefits(loaded, new Date(2027, 3, 10)).filter(matches);
    assert.equal(next.length, 2);
    assert.equal(next.find(b => b.requiresIssuance)?.annualAwardPeriodStart, '2026-04-10');
    const pending = next.find(b => !b.requiresIssuance)!;
    assert.equal(calculateBenefitMetrics(pending).needsDate, true);
    assert.notEqual(pending.id, annual.id);
    assert.deepEqual(getTrackedBenefits(loaded, new Date(2027, 3, 12)).filter(matches).map(b => b.id), [pending.id]);
  }
});
