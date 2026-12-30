import assert from 'node:assert/strict';
import test from 'node:test';
import { WALLET_ONLY_CARDS, WALLET_ONLY_REFERENCES } from '../src/data/walletOnlyCards.ts';
import { PREPOPULATED_CARDS } from '../src/data/prepopulatedCards.ts';
import { getCardDetails, getCardReference } from '../src/data/cardDetails.ts';
import { createCardAccounts } from '../src/utils/cardCatalog.ts';

test('all 17 owned credit card accounts can be created without the debit or closed products', () => {
  const owned: Record<string, number> = {
    'amex-blue-business-plus': 1, 'bilt-palladium': 1, 'atmos-summit': 1,
    'bofa-customized-cash': 1, 'cap1-savor': 1, 'cap1-venture-x': 1,
    'chase-bonvoy-boundless': 1, 'chase-freedom-flex': 1, 'chase-ink-preferred': 1,
    'chase-ink-unlimited': 2, 'citi-custom-cash': 3, 'citi-strata-elite': 1,
    'discover-it': 1, 'wells-fargo-autograph': 1,
  };
  const wallet = Object.entries(owned).flatMap(([id, count]) => {
    const template = PREPOPULATED_CARDS.find(c => c.id === id);
    assert.ok(template, `Missing template ${id}`);
    return createCardAccounts(template, count);
  });
  assert.equal(wallet.length, 17);
  assert.equal(new Set(wallet.map(c => c.id)).size, 17);
  assert(wallet.every(c => getCardReference(c) && getCardDetails(c).earningRates.length > 0));
});

test('six reference-only products add no expiring benefits or usage tasks', () => {
  assert.equal(WALLET_ONLY_CARDS.length, 6);
  for (const card of WALLET_ONLY_CARDS) {
    assert.deepEqual(card.benefits, []);
    assert.deepEqual(createCardAccounts(card, 1)[0].benefits, []);
    assert.equal(card.annualFeeAmount, 0);
    const ref = getCardReference(card);
    assert.ok(ref?.verifiedOn);
    assert.ok(ref.highlights.length > 0);
    assert.ok(ref.source.startsWith('https://'));
    assert.ok(ref.earningRates.length);
  }
});

test('the displayed earning tables preserve caps and eligibility without a second unused rule schema', () => {
  const details = (id: string) => WALLET_ONLY_REFERENCES[id].earningRates.map(row => `${row.category} ${row.details}`).join(' ');
  assert.match(details('bofa-customized-cash'), /\$2,500 quarterly/);
  assert.match(details('citi-custom-cash'), /\$500.*billing cycle/);
  assert.match(details('discover-it'), /Activated.*\$1,500/);
  assert.match(details('amex-blue-business-plus'), /\$50,000 per calendar year/);
});

test('personal snapshots remain editable without changing the published reference', () => {
  const card = createCardAccounts(WALLET_ONLY_CARDS[0], 1)[0];
  const original = JSON.stringify(getCardReference(card));
  const custom = structuredClone(getCardDetails(card));
  custom.nickname = 'Business expenses';
  custom.earningRates[0].rate = 'Custom offer';
  custom.earningRatesSource = 'custom';
  card.details = custom;
  assert.equal(getCardDetails(card).nickname, 'Business expenses');
  assert.equal(getCardDetails(card).earningRates[0].rate, 'Custom offer');
  assert.equal(JSON.stringify(getCardReference(card)), original);
});
