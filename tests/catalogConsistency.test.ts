import assert from 'node:assert/strict';
import test from 'node:test';
import { getCardReference } from '../src/data/cardDetails.ts';
import { PREPOPULATED_CARDS } from '../src/data/prepopulatedCards.ts';
import { TRANSFER_PARTNERS } from '../src/data/transferPartners.ts';
import { calculateBenefitMetrics } from '../src/utils/benefitMetrics.ts';
import { createCardAccounts } from '../src/utils/cardCatalog.ts';
import { getTrackedBenefits } from '../src/utils/cardStatus.ts';
import { createWelcomeCertificates } from '../src/utils/certificates.ts';
import { groupBenefitsByCard, groupBenefitsByCategory, groupBenefitsByExpiry } from '../src/utils/groupingUtils.ts';
import { normalizeCard } from '../src/utils/migrationUtils.ts';
import { calculateDashboardStats } from '../src/utils/statsUtils.ts';
import { assertWalletShape, canonicalJson } from '../src/utils/structuralData.ts';
import { effectiveRatio, receivedPoints, requiredPoints, transferRules } from '../src/utils/transferUtils.ts';

const dates = [
  '2024-02-28', '2024-02-29', '2024-03-01', '2026-12-30', '2026-12-31', '2027-01-01',
  '2027-02-28', '2027-03-01', '2027-06-30', '2027-07-01', '2028-02-28', '2028-02-29', '2028-03-01',
];

test('every catalog account reconciles across all tracker views at calendar boundaries', () => {
  const cards = PREPOPULATED_CARDS.flatMap(product => createCardAccounts(product, 2)).map(card => {
    card.details = { openedOn: '2020-02-29', nickname: 'Travel', notes: '', earningRates: [], rewardProgram: '' };
    const reference = getCardReference(card);
    for (const type of reference?.manualAwardTypes ?? []) {
      card.benefits.push(...createWelcomeCertificates({
        quantity: 1, type, pointLimit: 50000, expirationDate: '2027-04-01', issueDate: '2026-01-01',
      }));
    }
    if (reference?.supportsCashBalance) {
      card.benefits.push(...createWelcomeCertificates({
        quantity: 1, type: 'bilt_cash', amount: 42.25, expirationDate: '2027-03-31', issueDate: '2026-03-01',
      }));
    }
    const normalized = normalizeCard(card);
    assert.equal(canonicalJson(normalizeCard(normalized)), canonicalJson(normalized), card.name);
    return normalized;
  });
  assertWalletShape(cards);
  for (const date of dates) {
    const now = new Date(date + 'T12:00:00');
    const stats = calculateDashboardStats(cards, now);
    const tracked = cards.flatMap(card => getTrackedBenefits(card, now)).map(b => b.id).sort();
    for (const group of [groupBenefitsByCard, groupBenefitsByCategory, groupBenefitsByExpiry]) {
      const items = Object.values(group(cards, now)).flat();
      assert.deepEqual(items.map(b => b.id).sort(), tracked, group.name + ' ' + date);
      const dollars = items.filter(b => b.unit === '$').reduce((sum, b) =>
        sum + calculateBenefitMetrics(b, b.annualFeeDate, now).remaining, 0);
      assert.equal(Math.round(dollars * 100) / 100, stats.availableToday, group.name + ' ' + date);
    }
  }
});

test('reverse transfers use the smallest valid amount for every route with known increments', () => {
  const tiers = [
    { citi: 'premium', chase: 'preferred', bilt: 'blue' },
    { citi: 'standard', chase: 'reserve', bilt: 'silver-plus' },
  ] as const;
  for (const partner of TRANSFER_PARTNERS) for (const route of partner.routes) {
    for (const tier of tiers) for (const date of dates) {
      const ratio = effectiveRatio(route, date, tier);
      const rules = transferRules(route.program, tier, partner.id);
      if (!ratio || !rules) continue;
      for (const target of [1, 250, 999, 1000, 1001, 4999, 10000, 10001, 1234567, 1000000000]) {
        const send = requiredPoints(target, ratio, rules);
        const context = [partner.id, route.program, date, target].join(' ');
        assert(send >= rules.minimum && send % rules.increment === 0, context);
        assert(receivedPoints(send, ratio) >= target, context);
        assert(send === rules.minimum || receivedPoints(send - rules.increment, ratio) < target, context);
      }
    }
  }
});
