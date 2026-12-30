import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, format } from 'date-fns';
import type { Benefit } from '../src/types/index.ts';
import { allocateCashRedemption, cashSummary, trackedPerkCount } from '../src/utils/cashBalances.ts';
import { certificateDisplayItems } from '../src/utils/certificateGrouping.ts';
import { groupBenefitsByExpiry } from '../src/utils/groupingUtils.ts';

const grant = (id: string, amount: number, days: number): Benefit => ({ id, name: 'Bilt Cash', cashCreditType: 'bilt_cash', totalAmount: amount, usedAmount: 0, frequency: 'anniversary', periodType: 'rolling', category: 'Travel Credit', unit: '$', requiresIssuance: true, isExpirationSet: true, expirationDate: format(addDays(new Date(), days), 'yyyy-MM-dd'), usages: [], lastResetDate: '', isCustom: true });

test('monthly Bilt grants count as one perk and never merge across accounts', () => {
  const grants = Array.from({length: 11}, (_, i) => ({ ...grant(`lot-${i}`, i + 1, i + 10), cardId: 'first' }));
  assert.equal(trackedPerkCount(grants), 1);
  assert.equal(cashSummary(grants).remaining, 66);
  const display = certificateDisplayItems([...grants, {...grants[0], id: 'other', cardId: 'second'}]);
  assert.equal(display.length, 2);
  assert.equal(display[0].kind, 'cash');
  if (display[0].kind === 'cash') assert.equal(display[0].grants.length, 11);
});

test('redemptions consume earliest expiry first and retain exact cents across multiple grants', () => {
  const grants = [grant('later', 20.01, 90), grant('first', 10.02, 10)];
  const allocations = allocateCashRedemption(grants, 15.03, format(new Date(), 'yyyy-MM-dd'), 'Hotel');
  assert.deepEqual(allocations.map(a => [a.benefitId, a.usage.amount]), [['first', 10.02], ['later', 5.01]]);
  assert.equal(allocations[0].usage.redemptionId, allocations[1].usage.redemptionId);
  assert(grants.every(g => g.usages.length === 0));
  for (const {benefitId, usage} of allocations) grants.find(g => g.id === benefitId)!.usages.push(usage);
  assert.equal(cashSummary(grants).remaining, 15);
  assert.equal(cashSummary(grants).next?.id, 'later');
  assert.throws(() => allocateCashRedemption(grants, 15.01, format(new Date(), 'yyyy-MM-dd'), ''));
});

test('expired, unconfirmed and future grants cannot inflate availability or fund a redemption', () => {
  const grants = [
    grant('expired', 100, -1),
    { ...grant('unconfirmed', 120, 5), isExpirationSet: false },
    { ...grant('future', 200, 100), issueDate: format(addDays(new Date(), 10), 'yyyy-MM-dd') },
    grant('current', 3.05, 40),
  ];
  assert.equal(cashSummary(grants).remaining, 3.05);
  assert.deepEqual(allocateCashRedemption(grants, 3.05, format(new Date(), 'yyyy-MM-dd'), '').map(a => a.benefitId), ['current']);
  assert.throws(() => allocateCashRedemption(grants, -1, format(new Date(), 'yyyy-MM-dd'), ''));
});

test('expiry view splits cash into disjoint windows and each subtotal excludes later grants', () => {
  const benefits=[grant('week',1.01,3),grant('month',2.02,20),grant('quarter',3.03,60),grant('later',4.04,180)];
  const groups=groupBenefitsByExpiry([{id:'account',name:'Palladium',issuer:'Cardless',annualFeeDate:'',annualFeeAmount:495,benefits}]);
  assert.equal(Object.keys(groups).length,4);
  assert.equal(cashSummary(groups['Expiring within 7 days']).remaining,1.01);
  assert.equal(cashSummary(groups['Expiring within 30 days']).remaining,2.02);
  assert.equal(cashSummary(groups['Expiring within 90 days']).remaining,3.03);
  assert.equal(cashSummary(groups['Later']).remaining,4.04);
  assert.equal(cashSummary(Object.values(groups).flat()).remaining,10.1);
  assert.equal(new Set(Object.values(groups).flat().map(b=>b.id)).size,4);
});
