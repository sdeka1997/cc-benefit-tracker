import assert from 'node:assert/strict';
import test from 'node:test';
import { getDisplayCardName, getCardLabel, getAwardTitle } from '../src/utils/stringUtils.ts';
import { PREPOPULATED_CARDS } from '../src/data/prepopulatedCards.ts';

test('issuer names and known abbreviations are consistently omitted from product titles', () => {
  for (const [name, issuer, expected] of [
    ['American Express Blue Business Plus', 'American Express', 'Blue Business Plus'],
    ['Amex Blue Business Plus', 'American Express', 'Blue Business Plus'],
    ['Bank of America Customized Cash Rewards', 'Bank of America', 'Customized Cash Rewards'],
    ['BofA Customized Cash Rewards', 'Bank of America', 'Customized Cash Rewards'],
    ['Capital One Venture X', 'Capital One', 'Venture X'],
    ['Cap1 Savor', 'Capital One', 'Savor'],
    ['Chase Ink Business Unlimited', 'Chase', 'Ink Business Unlimited'],
    ['Citi Strata Elite', 'Citi', 'Strata Elite'],
    ['Wells Fargo Autograph', 'Wells Fargo', 'Autograph'],
    ['Discover it Cash Back', 'Discover', 'Discover it Cash Back'],
    ['Marriott Bonvoy Boundless', 'Chase', 'Marriott Bonvoy Boundless'],
    ['Bilt Palladium', 'Cardless', 'Bilt Palladium'],
  ]) assert.equal(getDisplayCardName(name, issuer), expected);
});

test('every catalog product retains a title; personal nicknames remain untouched', () => {
  for (const card of PREPOPULATED_CARDS) assert.ok(getDisplayCardName(card.name, card.issuer));
  const card = PREPOPULATED_CARDS.find(c => c.id === 'amex-blue-business-plus')!;
  assert.equal(getCardLabel({ ...card, details: { nickname: 'Amex · My business', rewardProgram: '', earningRates: [], notes: '' } }), 'Amex · My business');
});

test('optional last-four digits distinguish otherwise identical accounts across benefit labels', () => {
  const template = PREPOPULATED_CARDS.find(c => c.id === 'chase-ink-unlimited')!;
  const first = { ...template, details: { nickname: 'Consulting', lastFour: '1234', rewardProgram: '', earningRates: [], notes: '' } };
  const second = { ...template, details: { lastFour: '5678', rewardProgram: '', earningRates: [], notes: '' } };
  assert.equal(getCardLabel(first), 'Consulting (...1234)');
  assert.equal(getCardLabel(second), 'Ink Business Unlimited (...5678)');
  assert.equal(getCardLabel({ ...second, details: { ...second.details, lastFour: '12345' } }), 'Ink Business Unlimited');
});


test('award titles consistently put type before value across grouped and individual tiles', () => {
  const base = PREPOPULATED_CARDS.find(c=>c.id==='atmos-summit')!.benefits[0];
  const awards = [
    { ...base, certificateType: 'companion_award' as const, certificatePointLimit: 25000 },
    { ...base, certificateType: 'companion_award' as const, certificatePointLimit: 100000 },
    { ...base, certificateType: 'companion_fare' as const, certificateCashPrice: 99 },
    { ...base, certificateType: 'free_night' as const, certificatePointLimit: 50000 },
  ];
  const titles = ['Companion Award · 25K points', 'Companion Award · 100K points', 'Companion Fare · $99', 'Free Night Award · 50K points'];
  awards.forEach((award, index) => assert.equal(getAwardTitle({ ...award, name: 'Personal label' }), titles[index]));
  assert.equal(getAwardTitle({ ...base, name: '100K Companion Award' }), '100K Companion Award');
});


test('grouping pluralizes the award noun without changing its terminology or value', () => {
  const card = PREPOPULATED_CARDS.find(c=>c.id==='chase-bonvoy-boundless')!;
  const award = {...card.benefits[0],certificatePointLimit:50000};
  assert.equal(getAwardTitle(award,1),'Free Night Award · 50K points');
  assert.equal(getAwardTitle(award,5),'Free Night Awards · 50K points');
});
