import assert from 'node:assert/strict';
import test from 'node:test';
import type { Benefit, CreditCard } from '../src/types/index.ts';
import { calculateDashboardStats } from '../src/utils/statsUtils.ts';
import { calculateLifetimeUsedAmount } from '../src/utils/usageLedger.ts';
import { getPeriodStartDate } from '../src/utils/dateUtils.ts';
import { cashRemaining } from '../src/utils/cashBalances.ts';
import { groupAnnualFeesByExpiry, groupBenefitsByExpiry } from '../src/utils/groupingUtils.ts';
import { formatSavedDate } from '../src/utils/formatUtils.ts';
import { certificateGroupKey } from '../src/utils/certificateGrouping.ts';
const now = new Date(2026, 11, 30, 12);
const usage = (amount: number, date = '2026-12-20') => ({ id: crypto.randomUUID(), amount, date, description: '' });
const benefit = (updates: Partial<Benefit> = {}): Benefit => ({ id: crypto.randomUUID(), name: 'Credit', unit: '$', totalAmount: 100, usedAmount: 0, frequency: 'monthly', periodType: 'calendar', category: 'Other', usages: [], ...updates });
const wallet = (benefits: Benefit[]): CreditCard[] => [{ id: 'account', name: 'Account', issuer: 'Other', annualFeeAmount: 95, annualFeeDate: '', benefits }];

test('lifetime savings counts actual monetary use, not certificates or pass quantities', () => {
  const cards = wallet([
    benefit({ usages: [usage(12.34), usage(.1), usage(.2)] }),
    benefit({ unit: 'passes', usages: [usage(2)] }),
    benefit({ unit: 'nights', usages: [usage(5)] }),
    benefit({ isHidden: true, usages: [usage(7)] }),
  ]);
  assert.equal(calculateDashboardStats(cards, now).lifetimeSavings, 19.64);
  assert.equal(calculateDashboardStats(cards, now).availableToday, 87.36);
});

test('negative, invalid and future history cannot inflate savings or cash balances', () => {
  const grant = benefit({ requiresIssuance: true, usages: [usage(20), usage(-30), usage(NaN), usage(50, '2027-01-01'), usage(10, 'invalid')] });
  const original = grant.usages.map(item => ({ ...item }));
  assert.equal(calculateLifetimeUsedAmount(grant, now), 20);
  assert.equal(calculateDashboardStats(wallet([grant]), now).lifetimeSavings, 20);
  const currentGrant = { ...grant, usages: [usage(20, '2020-01-01'), usage(-30), usage(10, 'invalid')] };
  assert.equal(cashRemaining(currentGrant), 80);
  assert.deepEqual(grant.usages, original);
});

test('no known expiration produces a null next deadline instead of Infinity days', () => {
  const unknown = benefit({ frequency: 'anniversary', accountAnniversary: '2025-01-01', annualCardBenefit: true, certificateType: 'free_night' });
  assert.equal(calculateDashboardStats(wallet([unknown]), now).nextExpiryDays, null);
});

test('hidden benefits do not contribute dashboard availability or the next deadline', () => {
  const cards = wallet([benefit({ isHidden: true, requiresIssuance: true, isExpirationSet: true, expirationDate: '2026-12-31' })]);
  assert.equal(calculateDashboardStats(cards, now).availableToday, 0);
  assert.equal(calculateDashboardStats(cards, now).nextExpiryDays, null);
});

test('two benefits with no deadline retain their alphabetical sort', () => {
  const cards = wallet(['Zulu', 'Alpha'].map(name => benefit({ name, frequency: 'interval', resetIntervalMonths: 48 })));
  assert.deepEqual(groupBenefitsByExpiry(cards, now).Later.map(item => item.name), ['Alpha', 'Zulu']);
});

test('an invalid annual-fee date is excluded from reminders and DST uses calendar days', () => {
  const invalid = { ...wallet([])[0], annualFeeDate: 'invalid', isAnnualFeeDateSet: true };
  assert.deepEqual(groupAnnualFeesByExpiry([invalid], now), {});
  const valid = { ...invalid, annualFeeDate: '2026-11-02' };
  const groups = groupAnnualFeesByExpiry([valid], new Date(2026, 9, 31));
  assert.equal(groups['Expiring within 7 days'][0].daysLeft, 2);
});

test('a calendar credit becomes available again on the first day of the new period without rewriting history', () => {
  const cards = wallet([benefit({ usages: [usage(100)] })]);
  assert.equal(calculateDashboardStats(cards, now).availableToday, 0);
  assert.equal(calculateDashboardStats(cards, new Date(2027, 0, 1)).availableToday, 100);
  assert.equal(cards[0].benefits[0].usages.length, 1);
});

test('an invalid reimbursement entry does not move the interval anchor', () => {
  const entry = benefit({ frequency: 'interval', resetIntervalMonths: 48, usages: [usage(100, '2022-01-01'), usage(-1, '2026-01-01')] });
  assert.equal(getPeriodStartDate(entry, undefined, now)?.getFullYear(), 2022);
});

test('malformed saved dates render a reviewable fallback instead of throwing', () => {
  assert.equal(formatSavedDate('invalid'), 'Date needed');
  assert.equal(formatSavedDate('2026-02-30'), 'Date needed');
  assert.equal(formatSavedDate('2026-12-30'), 'Dec 30, 2026');
});

test('certificate grouping requires explicit type and value rather than guessing from units', () => {
  const night = { ...benefit({ unit: 'nights', requiresIssuance: true, certificatePointLimit: 50000 }), cardId: 'account' };
  assert.equal(certificateGroupKey(night), null);
  assert.equal(certificateGroupKey({ ...night, certificateType: 'companion_award', certificatePointLimit: undefined }), null);
  assert.notEqual(certificateGroupKey({ ...night, certificateType: 'free_night' }), null);
});

test('a partial application reimbursement consumes the entire interval, while savings use the actual amount', () => {
  const credit = benefit({ frequency: 'interval', resetIntervalMonths: 48, totalAmount: 120, usages: [usage(85, '2022-12-31')] });
  const cards = wallet([credit]);
  assert.equal(calculateDashboardStats(cards, now).lifetimeSavings, 85);
  assert.equal(calculateDashboardStats(cards, now).availableToday, 0);
  assert.equal(groupBenefitsByExpiry(cards, now)['Fully Used'][0].id, credit.id);
  assert.equal(calculateDashboardStats(cards, new Date(2026, 11, 31)).availableToday, 120);
});

test('future closures stay active until the closing day and exclude later fee reminders', () => {
  const cards = wallet([benefit()]);
  Object.assign(cards[0], { closedDate:'2026-12-31', annualFeeDate:'2027-01-01', isAnnualFeeDateSet:true });
  assert.equal(calculateDashboardStats(cards, now).availableToday, 100);
  assert.equal(calculateDashboardStats(cards, new Date(2026,11,31)).availableToday, 0);
  assert.deepEqual(groupAnnualFeesByExpiry(cards, now), {});
});

test('recurring credits and fee reminders return to the original leap day', async () => {
  const {getPeriodEndDate} = await import('../src/utils/dateUtils.ts');
  const b = benefit({frequency:'anniversary', accountAnniversary:'2024-02-29'});
  const before = new Date(2028,1,28);
  assert.equal(getPeriodEndDate(b, undefined, before)?.getDate(),28);
  assert.equal(getPeriodStartDate(b, undefined, new Date(2028,1,29))?.getDate(),29);
  const cards = wallet([b]);
  Object.assign(cards[0], {annualFeeDate:'2024-02-29',isAnnualFeeDateSet:true});
  assert.equal(Object.values(groupAnnualFeesByExpiry(cards,before)).flat()[0].daysLeft,1);
});
