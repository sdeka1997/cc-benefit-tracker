import assert from 'node:assert/strict';
import test from 'node:test';
import { TRANSFER_PARTNERS, TRANSFER_PROGRAMS, TRANSFERS_VERIFIED_ON } from '../src/data/transferPartners.ts';
import { effectiveRatio, ratioLabel, receivedPoints, recognizedProgram, requiredPoints, transferRules, walletPreferences, transferRateOptions } from '../src/utils/transferUtils.ts';
import type { ProgramId, TransferPreferences } from '../src/types/transfers.ts';

const preferences: TransferPreferences = { chase: 'preferred', citi: 'premium', bilt: 'blue' };
const connection = (id: string, program: ProgramId) => {
  const result = TRANSFER_PARTNERS.find(partner => partner.id === id)?.routes.find(route => route.program === program);
  assert.ok(result, `${id} must have a ${program} connection`);
  return result;
};

test('Bilt–Hyatt switches on January 1 without changing other Bilt rates', () => {
  const hyatt = connection('hyatt', 'bilt');
  assert.equal(receivedPoints(10000, effectiveRatio(hyatt, '2026-12-31', preferences)!), 10000);
  assert.equal(receivedPoints(10000, effectiveRatio(hyatt, '2027-01-01', preferences)!), 7500);
  assert.equal(receivedPoints(10000, effectiveRatio(hyatt, '2027-03-01', { ...preferences, bilt: 'silver-plus' })!), 7500);
  assert.equal(receivedPoints(10000, effectiveRatio(connection('aeroplan', 'bilt'), '2027-01-01', preferences)!), 10000);
});

test('Chase Hyatt tiers remain distinct on both sides of the Bilt change', () => {
  const hyatt = connection('hyatt', 'chase');
  for (const date of ['2026-12-24', '2027-01-01']) {
    assert.equal(receivedPoints(10000, effectiveRatio(hyatt, date, preferences)!), 7500);
    assert.equal(receivedPoints(10000, effectiveRatio(hyatt, date, { ...preferences, chase: 'reserve' })!), 10000);
  }
});

test('Citi hotel tiers use partner-published rates rather than a blanket airline ratio', () => {
  for (const [id, premium, standard] of [['choice', 1500, 1050], ['iprefer', 2000, 1400], ['leaders', 200, 140], ['accor', 500, 350], ['wyndham', 1000, 700]] as const) {
    assert.equal(receivedPoints(1000, effectiveRatio(connection(id, 'citi'), TRANSFERS_VERIFIED_ON, preferences)!), premium);
    assert.equal(receivedPoints(1000, effectiveRatio(connection(id, 'citi'), TRANSFERS_VERIFIED_ON, { ...preferences, citi: 'standard' })!), standard);
  }
  assert.equal(receivedPoints(1000, effectiveRatio(connection('emirates', 'citi'), TRANSFERS_VERIFIED_ON, { ...preferences, citi: 'standard' })!), 560);
});

test('Citi JAL and Copa use base rates without expired launch bonuses', () => {
  for (const id of ['jal', 'copa']) {
    assert.equal(receivedPoints(10000, effectiveRatio(connection(id, 'citi'), TRANSFERS_VERIFIED_ON, preferences)!), 10000);
    assert.equal(receivedPoints(10000, effectiveRatio(connection(id, 'citi'), TRANSFERS_VERIFIED_ON, { ...preferences, citi: 'standard' })!), 7000);
  }
  assert.equal(effectiveRatio(connection('copa', 'citi'), '2026-10-24', preferences), null);
});

test('ended Amex–Etihad stays unavailable; other Etihad routes remain usable', () => {
  assert.equal(effectiveRatio(connection('etihad', 'amex'), TRANSFERS_VERIFIED_ON, preferences), null);
  assert.equal(effectiveRatio(connection('etihad', 'amex'), '2027-01-01', preferences), null);
  for (const program of ['bilt', 'capital-one', 'citi'] as const) {
    assert.deepEqual(effectiveRatio(connection('etihad', program), TRANSFERS_VERIFIED_ON, preferences), { from: 1, to: 1 });
  }
});

test('corrected and recently added routes match the evidence', () => {
  for (const [id, program, expected] of [
    ['cathay', 'amex', 800], ['iberia', 'amex', 1000], ['leaders', 'amex', 250],
    ['copa', 'capital-one', 750], ['emirates', 'capital-one', 750], ['jetblue', 'capital-one', 600],
    ['jetblue', 'bilt', 1000], ['lufthansa', 'bilt', 1000], ['amtrak', 'bilt', 500],
    ['wyndham', 'chase', 1000], ['wyndham', 'wells-fargo', 2000],
  ] as const) {
    assert.equal(receivedPoints(1000, effectiveRatio(connection(id, program), TRANSFERS_VERIFIED_ON, preferences)!), expected);
  }
});

test('calculator rounds source points up to increments, including Bilt minimums', () => {
  const hyatt = effectiveRatio(connection('hyatt', 'bilt'), '2027-01-01', preferences)!;
  assert.equal(requiredPoints(10000, hyatt, transferRules('bilt', preferences)!), 14000);
  assert.equal(receivedPoints(14000, hyatt), 10500);
  assert.equal(requiredPoints(1, { from: 1, to: 1 }, transferRules('bilt', preferences)!), 2000);
  assert.equal(requiredPoints(1, { from: 1, to: 1 }, transferRules('bilt', { ...preferences, bilt: 'silver-plus' })!), 1000);
  assert.equal(requiredPoints(0, hyatt, transferRules('bilt', preferences)!), 0);
  assert.equal(requiredPoints(200, { from: 250, to: 200 }, transferRules('amex', preferences, 'jetblue')!), 250);
});

test('fractional conversion floors output, while unknown increments stay unknown', () => {
  assert.equal(receivedPoints(1000, { from: 3, to: 2 }), 666);
  assert.equal(transferRules('amex', preferences, 'aeroplan'), null);
  assert.equal(transferRules('capital-one', preferences, 'copa'), null);
  assert.deepEqual(transferRules('wells-fargo', preferences), { minimum: 1, increment: 1 });
  assert.equal(ratioLabel({ from: 250, to: 200 }), '1:0.8');
  assert.equal(ratioLabel({ from: 4, to: 3 }), '4:3');
  assert.equal(ratioLabel({ from: 50, to: 7 }), '1:0.14');
  assert.equal(ratioLabel({ from: 50, to: 28 }), '1:0.56');
  assert.equal(ratioLabel({ from: 20, to: 7 }), '1:0.35');
});

test('wallet matching excludes co-branded, cash-back, closed, and companion-only cards', () => {
  for (const name of ['Chase Freedom Flex', 'Chase Ink Business Unlimited', 'Citi AAdvantage Platinum Select', 'Delta SkyMiles Gold American Express', 'Amex Blue Cash Everyday', 'Capital One Savor', 'Atmos Rewards Summit', 'Wells Fargo Active Cash']) {
    assert.equal(recognizedProgram({ name }), null, name);
  }
  assert.equal(recognizedProgram({ name: 'Chase Sapphire Reserve' }), null);
  assert.equal(recognizedProgram({ id: 'chase-sapphire-reserve', name: 'Reserve', closedDate: '2026-12-01' }), null);
  for (const [name, expected] of [['bilt-palladium', 'bilt'], ['chase-ink-preferred', 'chase'], ['citi-strata-elite', 'citi'], ['cap1-venture-x', 'capital-one'], ['amex-platinum', 'amex'], ['wells-fargo-autograph-journey', 'wells-fargo']] as const) {
    assert.equal(recognizedProgram({ id: name, name: 'Renamed product' }), expected);
  }
});

test('wallet chooses the strongest recognized active Chase and Citi tiers', () => {
  assert.deepEqual(walletPreferences([{ id: 'chase-sapphire-preferred', name: 'Preferred' }, { name: 'My Citi account', details: { transferProgram: 'citi', transferTier: 'standard' } }]), { chase: 'preferred', citi: 'standard' });
  assert.deepEqual(walletPreferences([{ id: 'chase-sapphire-preferred', name: 'Preferred' }, { id: 'chase-sapphire-reserve', name: 'Reserve' }, { id: 'citi-strata-premier', name: 'Premier' }]), { chase: 'reserve', citi: 'premium' });
  assert.equal(walletPreferences([{ name: 'Citi Strata Elite', closedDate: '2026-12-01' }, { name: 'My Citi account', details: { transferProgram: 'citi', transferTier: 'standard' } }]).citi, 'standard');
});

test('catalog has unique connections, positive ratios, and supporting links', () => {
  assert.equal(new Set(TRANSFER_PARTNERS.map(partner => partner.id)).size, TRANSFER_PARTNERS.length);
  for (const partner of TRANSFER_PARTNERS) {
    assert.equal(new Set(partner.routes.map(route => route.program)).size, partner.routes.length, partner.id);
    for (const route of partner.routes) {
      const program = TRANSFER_PROGRAMS.find(program => program.id === route.program);
      assert.ok(program);
      const sources = route.sources ?? program.sources;
      assert.ok(sources.length >= 2, `${partner.id} / ${route.program}`);
      for (const source of sources) assert.ok(source.url.startsWith('https://'));
      const value = effectiveRatio(route, TRANSFERS_VERIFIED_ON, preferences);
      if (value) assert.ok(value.from > 0 && value.to > 0);
    }
  }
});



test('inline comparisons retain actual card-specific rates and merge identical rates', () => {
  const american = transferRateOptions(connection('american', 'citi'), '2026-12-24', preferences);
  assert.deepEqual(american.map(option => ratioLabel(option.ratio!)), ['1:1', '1:0.7']);
  assert.equal(american[0].preferences.citi, 'premium');
  assert.equal(american[1].preferences.citi, 'standard');
  const choice = transferRateOptions(connection('choice', 'citi'), '2026-12-24', preferences);
  assert.deepEqual(choice.map(option => receivedPoints(10000, option.ratio!)), [15000, 10500]);
  const hyatt = connection('hyatt', 'chase');
  assert.deepEqual(transferRateOptions(hyatt, '2026-12-24', preferences).map(option => ratioLabel(option.ratio!)), ['4:3', '1:1']);
  assert.equal(transferRateOptions(hyatt, '2026-05-01', preferences).length, 1);
  assert.equal(transferRateOptions(connection('aeroplan', 'chase'), '2026-12-24', preferences).length, 1);
});

test('My cards displays only the saved tier rather than another card group’s rate', () => {
  const american = transferRateOptions(connection('american', 'citi'), '2026-12-24', { ...preferences, citi: 'standard' }, true);
  assert.equal(american.length, 1);
  assert.equal(ratioLabel(american[0].ratio!), '1:0.7');
  assert.equal(american[0].label, 'Other cards');
  const hyatt = transferRateOptions(connection('hyatt', 'chase'), '2026-12-24', { ...preferences, chase: 'reserve' }, true);
  assert.equal(hyatt.length, 1);
  assert.equal(ratioLabel(hyatt[0].ratio!), '1:1');
});

test('send calculator surfaces known minimums and increments before displaying an estimate', async () => {
  const {sendConstraint} = await import('../src/utils/transferUtils.ts');
  const rules = transferRules('chase', preferences);
  assert.equal(sendConstraint(900,'chase',rules),'Min. 1,000');
  assert.equal(sendConstraint(1500,'chase',rules),'Multiples of 1,000');
  assert.equal(sendConstraint(2000,'chase',rules),null);
  assert.equal(sendConstraint(500,'capital-one',null),'Min. 1,000');
});
