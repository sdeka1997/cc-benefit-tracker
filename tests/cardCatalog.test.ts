import assert from 'node:assert/strict';
import test from 'node:test';
import { createCardAccounts } from '../src/utils/cardCatalog.ts';
import type { CreditCard } from '../src/types/index.ts';

const template: CreditCard = {
  id: 'ink-unlimited', name: 'Ink Business Unlimited', issuer: 'Chase',
  annualFeeDate: '2026-01-01', annualFeeAmount: 0,
  benefits: [{ id: 'credit', name: 'Instacart', totalAmount: 20, usedAmount: 0, frequency: 'monthly', periodType: 'calendar', category: 'Dining', usages: [], lastResetDate: '2026-01-01' }],
};

test('two copies have independent account IDs, benefits and usage histories after a storage round trip', () => {
  const copies = JSON.parse(JSON.stringify(createCardAccounts(template, 2))) as CreditCard[];
  assert.equal(new Set(copies.map(c => c.id)).size, 2);
  assert.notEqual(copies[0].benefits[0].id, copies[1].benefits[0].id);
  assert.equal(copies[0].templateId, template.id);
  copies[0].benefits[0].usages.push({ id: 'usage', amount: 10, date: '2026-12-01', description: 'First account' });
  copies[0].benefits[0].usedAmount = 10;
  assert.equal(copies[1].benefits[0].usages.length, 0);
  assert.equal(copies[1].benefits[0].usedAmount, 0);
  assert.equal(template.benefits[0].usages.length, 0);
});

test('adding copies leaves existing accounts and their nicknames intact', () => {
  const existing = { ...template, id: 'existing-account', details: { nickname: 'Consulting', rewardProgram: 'Chase', earningRates: [], notes: 'Keep this' } };
  const wallet = [existing, ...createCardAccounts(template, 1)];
  assert.strictEqual(wallet[0], existing);
  assert.equal(wallet[0].details?.nickname, 'Consulting');
  assert.equal(wallet[1].annualFeeDate, '');
  assert.equal(wallet[1].isAnnualFeeDateSet, false);
});

test('invalid copy counts cannot create malformed accounts', () => {
  assert.deepEqual(createCardAccounts(template, 0), []);
  for (const count of [-1, 1.5, 21, NaN]) assert.throws(() => createCardAccounts(template, count), RangeError);
});
