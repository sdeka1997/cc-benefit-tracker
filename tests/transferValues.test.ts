import assert from 'node:assert/strict';
import test from 'node:test';
import { assessTransferValue, estimateTransferValue } from '../src/utils/transferValueUtils.ts';
import { PARTNER_VALUE_EVIDENCE, VALUE_SOURCES } from '../src/data/transferValues.ts';
import { TRANSFER_VALUE_GUIDANCE } from '../src/data/transferGuidance.ts';
import { TRANSFER_PARTNERS } from '../src/data/transferPartners.ts';
import { effectiveRatio } from '../src/utils/transferUtils.ts';

test('practical guidance changes with conversion economics and preserves its reason', () => {
  assert.equal(assessTransferValue('american', { from: 1, to: 1 }).tone, 'high');
  assert.equal(assessTransferValue('american', { from: 1, to: 0.7 }).tone, 'mixed');
  assert.equal(assessTransferValue('hyatt', { from: 1, to: 1 }).tone, 'high');
  const reduced = assessTransferValue('hyatt', { from: 4, to: 3 });
  assert.equal(reduced.tone, 'mixed');
  assert.match(reduced.reason, /one-third more/);
  assert.equal(assessTransferValue('choice', { from: 1, to: 2 }).tone, 'high');
  assert.equal(assessTransferValue('choice', { from: 1, to: 1.5 }).tone, 'mixed');
  assert.equal(assessTransferValue('jetblue', { from: 5, to: 3 }).tone, 'low');
  assert.equal(assessTransferValue('jetblue', { from: 1, to: 1 }).tone, 'mixed');
});

test('weak general hotel transfers retain top-up exceptions', () => {
  assert.equal(assessTransferValue('marriott', { from: 1, to: 1 }).tone, 'low');
  assert.equal(assessTransferValue('hilton', { from: 1, to: 1 }).tone, 'low');
  assert.equal(assessTransferValue('hilton', { from: 1, to: 2 }).tone, 'mixed');
  assert.match(assessTransferValue('marriott', { from: 1, to: 1 }).guidance!.watch, /top-up/);
});

test('a high upper estimate does not erase conflicting evidence', () => {
  const virgin = estimateTransferValue('virgin-atlantic', { from: 1, to: 1 });
  assert.equal(assessTransferValue('virgin-atlantic', { from: 1, to: 1 }).tone, 'mixed');
  assert.equal(virgin.low, 0.8);
  assert.equal(virgin.high, 3.38);
});

test('unavailable transfers and insufficient independent coverage remain unrated', () => {
  assert.equal(assessTransferValue('leaders', { from: 4, to: 1 }).tone, 'unrated');
  assert.equal(assessTransferValue('hyatt', null).tone, 'unrated');
  assert.equal(estimateTransferValue('test', { from: 1, to: 1 }, { observations: [{ source: 'awardwallet', cents: 2 }] }).low, null);
  assert.equal(estimateTransferValue('test', { from: 1, to: 1 }, { observations: [{ source: 'awardwallet', cents: 2 }, { source: 'awardwallet', cents: 3 }] }).low, null);
});

test('all value observations identify their independent source, snapshot date and method', () => {
  for (const evidence of Object.values(PARTNER_VALUE_EVIDENCE)) {
    assert.ok(new Set(evidence.observations.map(item => item.source)).size >= 2);
    for (const observation of evidence.observations) {
      assert.ok(Number.isFinite(observation.cents) && observation.cents > 0);
      const source = VALUE_SOURCES[observation.source];
      assert.ok(source.url.startsWith('https://'));
      assert.match(source.date, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(source.method.length > 20);
    }
  }
});


test('practical assessment is independent of monetary benchmark coverage', () => {
  assert.equal(estimateTransferValue('ana', { from: 1, to: 1 }).low, null);
  assert.equal(assessTransferValue('ana', { from: 1, to: 1 }).tone, 'mixed');
  assert.notEqual(estimateTransferValue('lufthansa', { from: 1, to: 1 }).low, null);
  assert.equal(assessTransferValue('lufthansa', { from: 1, to: 1 }).tone, 'unrated');
  assert.equal(assessTransferValue('aeroplan', { from: 1, to: 1 }).tone, 'mixed');
});

test('dated Bilt and Chase tiers feed the recommendation through the actual ratio', () => {
  const hyatt = TRANSFER_PARTNERS.find(partner => partner.id === 'hyatt')!;
  const preferences = { chase: 'preferred', citi: 'premium', bilt: 'blue' } as const;
  const bilt = hyatt.routes.find(route => route.program === 'bilt')!;
  assert.equal(assessTransferValue('hyatt', effectiveRatio(bilt, '2026-12-31', preferences)).tone, 'high');
  assert.equal(assessTransferValue('hyatt', effectiveRatio(bilt, '2027-01-01', preferences)).tone, 'mixed');
  const chase = hyatt.routes.find(route => route.program === 'chase')!;
  assert.equal(assessTransferValue('hyatt', effectiveRatio(chase, '2026-12-24', preferences)).tone, 'mixed');
  assert.equal(assessTransferValue('hyatt', effectiveRatio(chase, '2026-12-24', { ...preferences, chase: 'reserve' })).tone, 'high');
});

test('each practical assessment has a catalog partner, use case, constraints and multiple sources', () => {
  for (const [id, guidance] of Object.entries(TRANSFER_VALUE_GUIDANCE)) {
    assert.ok(TRANSFER_PARTNERS.some(partner => partner.id === id));
    assert.ok(guidance.reason.length > 30 && guidance.watch.length > 30 && guidance.reducedReason.length > 30);
    assert.ok(guidance.minimumRatio > 0);
    if (guidance.tone === 'high') assert.ok(guidance.strongValueCase && guidance.strongValueCase.length > 80);
    assert.ok(new Set(guidance.sources.map(source => new URL(source.url).hostname)).size >= 2);
  }
});


test('green requires an economic case, while useful searches can remain situational', () => {
  assert.equal(assessTransferValue('american', { from: 1, to: 1 }).label, 'Strong value');
  assert.equal(assessTransferValue('aeroplan', { from: 1, to: 1 }).label, 'Situational value');
  assert.equal(assessTransferValue('marriott', { from: 1, to: 1 }).label, 'Usually poor value');
});
