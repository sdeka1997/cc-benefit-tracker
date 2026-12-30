import assert from 'node:assert/strict';
import test from 'node:test';
import { benefitHistory } from '../src/utils/benefitHistory.ts';
import type { Benefit } from '../src/types/index.ts';

const now = new Date();
const entry = (id: string, date: Date) => ({ id, date: date.toISOString(), amount: 1, description: id });
const benefit: Benefit = { id: 'credit', name: 'Monthly credit', totalAmount: 10, usedAmount: 0, frequency: 'monthly', periodType: 'calendar', category: 'Dining', lastResetDate: '', usages: [entry('old', new Date(now.getFullYear() - 1, now.getMonth(), 2, 12)), entry('current', now), entry('future', new Date(now.getFullYear(), now.getMonth() + 1, 2, 12))] };

test('current period excludes earlier periods and future periods without deleting history', () => {
  const before = JSON.stringify(benefit);
  assert.deepEqual(benefitHistory(benefit, undefined, 'period').map(e => e.id), ['current']);
  assert.deepEqual(benefitHistory(benefit, undefined, 'all').map(e => e.id), ['future', 'current', 'old']);
  assert.equal(JSON.stringify(benefit), before);
});

test('anniversary benefits follow their own account year rather than a calendar-year cutoff', () => {
  const annual = { ...benefit, frequency: 'anniversary' as const, startsAfterFirstAnniversary: true, scheduleOpenedOn: `${now.getFullYear() - 3}-01-01` };
  assert.equal(benefitHistory(annual, undefined, 'period').some(e => e.id === 'old'), false);
  assert.equal(benefitHistory(annual, undefined, 'period').some(e => e.id === 'current'), true);
});

test('one-time certificates retain their full redemption history', () => {
  const certificate = { ...benefit, requiresIssuance: true };
  assert.equal(benefitHistory(certificate, undefined, 'period').length, 3);
});
