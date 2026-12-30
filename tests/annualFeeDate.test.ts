import assert from 'node:assert/strict';
import test from 'node:test';
import { annualFeeDateInput, feeDateToISO, withAnnualFeeDate, parseAnnualFeeDate } from '../src/utils/annualFeeDate.ts';
import type { CreditCard } from '../src/types/index.ts';

const card = (id: string, date: string, set = true): CreditCard => ({ id, name: id, issuer: 'Issuer', benefits: [], annualFeeAmount: 495, annualFeeDate: date, isAnnualFeeDateSet: set });

test('saving Strata then Palladium keeps both account dates independent and order unchanged', () => {
  const original = [card('palladium', '2026-03-24', false), card('strata', '2026-03-24', false)];
  const strataSaved = withAnnualFeeDate(original, 'strata', '2026-11-15');
  assert.deepEqual(strataSaved.map(c => c.id), ['palladium', 'strata']);
  assert.strictEqual(strataSaved[0], original[0]);
  assert.equal(annualFeeDateInput(strataSaved[1]), '2026-11-15');
  assert.equal(annualFeeDateInput(strataSaved[0]), '');
  const bothSaved = withAnnualFeeDate(strataSaved, 'palladium', '2026-07-22');
  assert.strictEqual(bothSaved[1], strataSaved[1]);
  assert.equal(annualFeeDateInput(bothSaved[0]), '2026-07-22');
  assert.equal(annualFeeDateInput(bothSaved[1]), '2026-11-15');
  assert.deepEqual(bothSaved.map(c => c.id), original.map(c => c.id));
});

test('unconfirmed placeholder dates never prefill a new edit', () => {
  assert.equal(annualFeeDateInput(card('strata', '2026-03-24', false)), '');
  assert.equal(annualFeeDateInput(card('strata', '')), '');
  assert.equal(annualFeeDateInput(card('strata', 'invalid')), '');
});

test('invalid or impossible dates cannot overwrite saved data', () => {
  const cards = [card('strata', '2026-11-15')];
  for (const value of ['', '2026-02-30', '2026-13-01', '2026-01-32', '2026-1-1', 'bad']) {
    assert.strictEqual(withAnnualFeeDate(cards, 'strata', value), cards);
    assert.equal(feeDateToISO(value), null);
  }
  assert.ok(feeDateToISO('2028-02-29'));
});

test('local date round trips work east and west of UTC, including date-only legacy values', () => {
  const previous = process.env.TZ;
  try {
    for (const tz of ['America/Chicago', 'Pacific/Honolulu', 'Pacific/Kiritimati']) {
      process.env.TZ = tz;
      const value = '2026-11-15';
      assert.equal(annualFeeDateInput(card('strata', feeDateToISO(value)!)), value, tz);
      assert.equal(annualFeeDateInput(card('strata', value)), value, tz);
    }
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});


test('calendar-date saves keep the same day in every timezone and all display helpers', () => {
  const initial = [card('strata', '2026-03-24T00:00:00.000Z')];
  const saved = withAnnualFeeDate(initial, 'strata', '2026-11-15');
  assert.equal(saved[0].annualFeeDate, '2026-11-15');
  const previous = process.env.TZ;
  try {
    for (const tz of ['America/Chicago', 'Pacific/Honolulu', 'Pacific/Kiritimati', 'UTC']) {
      process.env.TZ = tz;
      assert.equal(annualFeeDateInput(saved[0]), '2026-11-15', tz);
      assert.equal(parseAnnualFeeDate(saved[0].annualFeeDate).getDate(), 15, tz);
      assert.equal(parseAnnualFeeDate(saved[0].annualFeeDate).toLocaleDateString(undefined, { day: 'numeric' }), '15', tz);
    }
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
  assert.equal(initial[0].annualFeeDate, '2026-03-24T00:00:00.000Z');
});

test('the legacy UTC-midnight encoding reproduces the reported previous-day display', () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = 'America/Chicago';
    const legacy = new Date('2026-03-24').toISOString();
    assert.equal(legacy, '2026-03-24T00:00:00.000Z');
    assert.equal(new Date(legacy).getDate(), 23);
    assert.equal(parseAnnualFeeDate('2026-03-24').getDate(), 24);
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});
