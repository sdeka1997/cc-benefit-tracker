import assert from 'node:assert/strict';
import test from 'node:test';
import { CARD_REFERENCES, getCardDetails, getCardReference } from '../src/data/cardDetails.ts';
import { PREPOPULATED_CARDS } from '../src/data/prepopulatedCards.ts';
import { createCardAccounts } from '../src/utils/cardCatalog.ts';

const bilt = () => createCardAccounts(PREPOPULATED_CARDS.find(card => card.id === 'bilt-palladium')!, 1)[0];

test('legacy selection changes the published earning table to Flexible Bilt Cash', () => {
  const card = bilt();
  card.details = { biltBenefitPlan: 'legacy', earningRatesSource: 'published', lastFour: '1234', openedOn: '2026-02-01', rewardProgram: 'Bilt', notes: 'Keep', earningRates: structuredClone(CARD_REFERENCES['bilt-palladium'].earningRates) };
  const before = JSON.stringify(card);
  const details = getCardDetails(card);
  assert.equal(details.earningRatesSource, 'published');
  assert.ok(details.earningRates.some(row => row.rate === '4% Bilt Cash'));
  assert.ok(details.earningRates.some(row => row.rate === '2x' && row.category === 'Everyday purchases'));
  const housing = details.earningRates.find(row => row.category === 'Rent & mortgage')!;
  assert.equal(housing.rate, 'Up to 1x');
  assert.ok(housing.details.includes('$3'));
  assert.ok(!details.earningRates.some(row => row.rate === 'Up to 1.25x'));
  assert.equal(JSON.stringify(card), before);
});

test('unproven saved snapshots preserve their unselected source rather than guessing ownership', () => {
  const card = bilt();
  const old = CARD_REFERENCES['bilt-palladium'].earningRates.map(row => ({ details: row.details, category: row.category, rate: row.rate }));
  card.details = { biltBenefitPlan: 'legacy', earningRates: old, notes: '', rewardProgram: 'Bilt' };
  assert.deepEqual(getCardDetails(card).earningRates, old);
  assert.equal(getCardDetails(card).earningRatesSource, undefined);
});

test('deliberately customized rules remain intact and resetting published rules uses the selected plan', () => {
  const card = bilt();
  card.details = { biltBenefitPlan: 'legacy', earningRatesSource: 'custom', earningRates: [{ rate: '3x', category: 'Custom offer', details: 'My promotion' }], notes: '', rewardProgram: 'Bilt' };
  assert.equal(getCardDetails(card).earningRates[0].rate, '3x');
  assert.ok(getCardReference(card)!.earningRates.some(row => row.rate === '4% Bilt Cash'));
  card.details.earningRatesSource = 'published';
  card.details.earningRates = structuredClone(getCardReference(card)!.earningRates);
  assert.ok(getCardDetails(card).earningRates.some(row => row.rate === '4% Bilt Cash'));
});

test('refreshed rules exclude 4% Bilt Cash and flag a future effective date', () => {
  const card = bilt();
  card.details = { biltBenefitPlan: 'refreshed', biltEffectiveOn: '2099-01-01', earningRatesSource: 'published', earningRates: [], rewardProgram: 'Bilt', notes: '' };
  const details = getCardDetails(card);
  assert.ok(!details.earningRates.some(row => row.rate === '4% Bilt Cash'));
  assert.deepEqual(details.earningRates, []);
  assert.ok(getCardReference(card)?.variantNote?.includes('2099-01-01'));
  assert.equal(details.biltEffectiveOn, '2099-01-01');
});

test('a stale refresh date on an existing legacy account cannot hide the published table', () => {
  const card = bilt();
  card.details = { biltBenefitPlan: 'legacy', biltEffectiveOn: '2099-06-01', earningRatesSource: 'published', earningRates: [], notes: '', rewardProgram: 'Bilt' };
  assert.ok(getCardDetails(card).earningRates.some(row => row.rate === '4% Bilt Cash'));
  assert.doesNotMatch(getCardReference(card)!.variantNote!, /2099/);
});
