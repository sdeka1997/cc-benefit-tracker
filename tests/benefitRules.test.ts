import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, addYears, format } from 'date-fns';
import { PREPOPULATED_CARDS } from '../src/data/prepopulatedCards.ts';
import { createCardAccounts } from '../src/utils/cardCatalog.ts';
import { normalizeCard } from '../src/utils/migrationUtils.ts';
import { calculateBenefitMetrics } from '../src/utils/benefitMetrics.ts';
import { getPeriodStartDate, getPeriodEndDate } from '../src/utils/dateUtils.ts';
import { getManagedBenefits, isBenefitAvailable } from '../src/utils/cardStatus.ts';
import { createWelcomeCertificates } from '../src/utils/certificates.ts';
import { calculateDashboardStats } from '../src/utils/statsUtils.ts';

const today = format(new Date(), 'yyyy-MM-dd');
const future = format(addYears(new Date(), 1), 'yyyy-MM-dd');
const account = (id: string) => createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === id)!, 1)[0];
const usage = (amount: number, date = new Date().toISOString()) => ({ id: crypto.randomUUID(), amount, date, description: 'Actual savings' });

test('Strata detailed terms preserve the remaining hotel balance after a partial booking', () => {
  const card = normalizeCard(account('citi-strata-elite'));
  const hotel = card.benefits.find(b => b.name === 'Hotel Credit')!;
  hotel.usages.push(usage(250));
  const metrics = calculateBenefitMetrics(hotel);
  assert.equal(metrics.remaining, 50);
  assert.equal(metrics.currentUsedAmount, 250);
  assert.equal(metrics.isFullyUsed, false);
  assert.equal(Math.round(metrics.percent), 83);
  hotel.usages = [];
  assert.equal(calculateBenefitMetrics(hotel).remaining, 300);
});

test('Bilt hotel remains a divisible balance, while delivery coupons are single use', () => {
  const bilt = normalizeCard(account('bilt-palladium')).benefits[0];
  bilt.usages.push(usage(150));
  assert.equal(calculateBenefitMetrics(bilt).remaining, 50);
  for (const id of ['chase-ink-unlimited', 'chase-ink-preferred', 'chase-freedom-flex']) {
    const coupon = normalizeCard(account(id)).benefits[0];
    coupon.usages.push(usage(8));
    assert.equal(calculateBenefitMetrics(coupon).remaining, 0);
    coupon.usages[0].date = addYears(new Date(), -1).toISOString();
    assert.equal(calculateBenefitMetrics(coupon).remaining, coupon.totalAmount);
  }
});

test('account years are independent of annual fee posting and missing dates cannot inflate availability', () => {
  const raw = account('cap1-venture-x');
  raw.annualFeeDate = '2020-07-19'; raw.isAnnualFeeDateSet = true;
  const missing = normalizeCard(raw);
  assert.equal(calculateBenefitMetrics(missing.benefits[0], raw.annualFeeDate).needsDate, true);
  assert.equal(calculateDashboardStats([missing]).availableToday, 120);
  raw.details = { openedOn: '2020-01-01', rewardProgram: '', earningRates: [], notes: '' };
  const credit = normalizeCard(raw).benefits[0];
  assert.equal(getPeriodStartDate(credit, raw.annualFeeDate).getMonth(), 0);
  assert.equal(format(getPeriodEndDate(credit), 'MM-dd'), '12-31');
  raw.annualFeeDate = '2020-09-25';
  assert.equal(getPeriodStartDate(normalizeCard(raw).benefits[0]).getTime(), getPeriodStartDate(credit).getTime());
  raw.details.anniversaryOn = '2020-01-15';
  assert.equal(getPeriodStartDate(normalizeCard(raw).benefits[0]).getDate(), 15);
});

test('explicit benefit dates and personal allowances are preserved, with a published update offered', () => {
  const raw = account('chase-sapphire-preferred');
  const hotel = raw.benefits[0];
  hotel.totalAmount = 50; hotel.expirationDate = future; hotel.isExpirationSet = true;
  hotel.usages.push(usage(10));
  raw.details = { nickname: 'Travel', lastFour: '1234', openedOn: '2020-01-01', notes: 'Keep', rewardProgram: 'Points', earningRates: [] };
  const result = normalizeCard(normalizeCard(raw));
  assert.equal(result.benefits[0].id, hotel.id);
  assert.equal(result.benefits[0].totalAmount, 50);
  assert.equal(result.benefits[0].catalogUpdate?.totalAmount, 100);
  assert.equal(result.benefits[0].expirationDate, future);
  assert.deepEqual(result.benefits[0].usages, hotel.usages);
  assert.deepEqual(result.details, raw.details);
  assert.equal(new Set(result.benefits.map(b => b.id)).size, result.benefits.length);
});

test('Bilt plan selection ends hotel allowances only at the confirmed effective date', () => {
  const raw = account('bilt-palladium');
  raw.details = { biltBenefitPlan: 'refreshed', biltEffectiveOn: today, rewardProgram: 'Bilt', earningRates: [], notes: '' };
  const ended = normalizeCard(raw);
  assert.equal(isBenefitAvailable(ended, ended.benefits[0]), false);
  assert.equal(format(getPeriodEndDate(ended.benefits[0]), 'yyyy-MM-dd'), format(addDays(new Date(), -1), 'yyyy-MM-dd'));
  raw.details.biltEffectiveOn = future;
  const upcoming = normalizeCard(raw);
  assert.equal(isBenefitAvailable(upcoming, upcoming.benefits[0]), true);
  raw.details.biltBenefitPlan = 'legacy';
  const legacy = normalizeCard(raw);
  assert.equal(legacy.benefits[0].scheduledEndsOn, undefined);
  assert.equal(isBenefitAvailable(legacy, legacy.benefits[0]), true);
});

test('issued Bilt Cash has an independent balance and fixed expiry, unaffected by benefit elections', () => {
  const raw = account('bilt-palladium');
  const grant = createWelcomeCertificates({ type: 'bilt_cash', quantity: 1, amount: 600, issueDate: today, expirationDate: future })[0];
  grant.usages.push(usage(100)); raw.benefits.push(grant);
  raw.details = { biltBenefitPlan: 'legacy', rewardProgram: '', earningRates: [], notes: '' };
  const normalized = normalizeCard(normalizeCard(raw));
  const stored = normalized.benefits.find(b => b.id === grant.id)!;
  assert.equal(calculateBenefitMetrics(stored).remaining, 500);
  assert.equal(stored.expirationDate, future);
  assert.equal(isBenefitAvailable(normalized, stored), true);
  assert.throws(() => createWelcomeCertificates({ type: 'bilt_cash', quantity: 1, amount: -1, issueDate: today, expirationDate: future }));
});

test('spend-qualified Ascent stays manual while unconditional annual benefits become available', () => {
  for (const id of ['atmos-ascent', 'atmos-summit', 'chase-bonvoy-boundless']) {
    const raw = account(id);
    raw.details = { openedOn: '2020-01-01', rewardProgram: '', earningRates: [], notes: '' };
    const card = normalizeCard(raw);
    const award = card.benefits.find(b => b.name === (id === 'atmos-ascent' ? 'Companion Fare' : id === 'atmos-summit' ? '25K Companion Award' : 'Free Night Award (up to 35,000 points)'))!;
    assert.equal(isBenefitAvailable(card, award), id !== 'atmos-ascent');
    if (id !== 'atmos-ascent') assert.ok(getManagedBenefits(card).includes(award));
  }
  const fare = createWelcomeCertificates({ type: 'companion_fare', quantity: 1, expirationDate: future })[0];
  assert.equal(fare.unit, 'passes');
  assert.equal(isBenefitAvailable(account('atmos-ascent'), fare), true);
});

test('previously confirmed annual certificates retain actual expiry and never renew themselves', () => {
  const raw = account('chase-bonvoy-boundless');
  raw.benefits[0].expirationDate = '2020-12-31'; raw.benefits[0].isExpirationSet = true;
  raw.benefits[0].usages.push(usage(1, '2020-06-01'));
  const oldId = raw.benefits[0].id;
  const card = normalizeCard(normalizeCard(raw));
  const recorded = card.benefits.find(b => b.id === oldId)!;
  assert.equal(recorded.requiresIssuance, true);
  assert.equal(recorded.expirationDate, '2020-12-31');
  assert.equal(isBenefitAvailable(card, recorded), false);
  assert.equal(recorded.usages.length, 1);
});

test('promotional credits stop at the published deadline without deleting usage', () => {
  const raw = account('chase-ink-unlimited');
  const credit = normalizeCard(raw).benefits[0];
  assert.equal(credit.offerEndsOn, '2027-12-31');
  credit.offerEndsOn = '2020-12-31'; credit.usages.push(usage(20, '2020-10-01'));
  assert.equal(isBenefitAvailable(raw, credit), false);
  assert.equal(credit.usages.length, 1);
});

test('application reimbursement becomes available after four years without resetting history', () => {
  const card = normalizeCard(account('cap1-venture-x'));
  const credit = card.benefits.find(b => b.frequency === 'interval')!;
  credit.usages.push(usage(120, addYears(new Date(), -5).toISOString()));
  assert.equal(calculateBenefitMetrics(credit).remaining, 120);
  assert.equal(credit.usages.length, 1);
  credit.usages.push(usage(120));
  assert.equal(calculateBenefitMetrics(credit).remaining, 0);
});

test('a saved recurring credit expiration stays inclusive without an account anniversary', () => {
  const card = account('cap1-venture-x');
  const travel = card.benefits[0];
  travel.expirationDate = new Date(2026, 11, 30, 12).toISOString();
  travel.isExpirationSet = true;
  travel.usages = [usage(300, '2026-11-12')];
  const benefit = normalizeCard(card).benefits[0];
  const lastDay = new Date(2026, 11, 30, 23, 59);
  const resetDay = new Date(2026, 11, 31);
  assert.equal(calculateBenefitMetrics(benefit, undefined, lastDay).remaining, 0);
  assert.equal(format(getPeriodEndDate(benefit, undefined, lastDay)!, 'yyyy-MM-dd'), '2026-12-30');
  assert.equal(calculateBenefitMetrics(benefit, undefined, resetDay).remaining, 300);
  assert.equal(format(getPeriodStartDate(benefit, undefined, resetDay)!, 'yyyy-MM-dd'), '2026-12-31');
  card.details = { openedOn: '2025-12-30', notes: '', earningRates: [], rewardProgram: '' };
  assert.equal(calculateBenefitMetrics(normalizeCard(card).benefits[0], undefined, lastDay).remaining, 300);
});

test('legacy leap-day deadlines return to February 29 without skipping a day', () => {
  const credit = account('cap1-venture-x').benefits[0];
  credit.expirationDate = '2024-02-29';
  credit.isExpirationSet = true;
  const day = new Date(2028, 1, 29);
  assert.equal(format(getPeriodStartDate(credit, undefined, day)!, 'yyyy-MM-dd'), '2027-03-01');
  assert.equal(format(getPeriodEndDate(credit, undefined, day)!, 'yyyy-MM-dd'), '2028-02-29');
  assert.equal(format(getPeriodStartDate(credit, undefined, addDays(day, 1))!, 'yyyy-MM-dd'), '2028-03-01');
});
