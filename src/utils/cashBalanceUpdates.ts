import { endOfMonth, format, parseISO } from 'date-fns';
import type { CreditCard } from '../types/index';
import { feeDateToISO } from './annualFeeDate';
import { applyBenefitUpdates, type BenefitUpdate } from './benefitUpdates';
import { cashForExpiryMonth, cashRemaining, cashSummary, isBiltCash } from './cashBalances';
import { createWelcomeCertificates } from './certificates';
import { normalizeCard } from './migrationUtils';

export type SetCashBalance = (cardId: string, month: string, amount: number) => void;

export function setCashBalanceForMonth(raw: CreditCard, month: string, amount: number, today = new Date()): CreditCard {
  const firstDay = `${month}-01`;
  if (!/^\d{4}-\d{2}$/.test(month) || !feeDateToISO(firstDay) || month < format(today, 'yyyy-MM')) {
    throw new Error('Choose the current month or a future expiration month.');
  }
  const target = Math.round(amount * 100);
  if (!Number.isSafeInteger(target) || amount < 0 || Math.abs(amount * 100 - target) > 1e-7) {
    throw new Error('Enter a balance of zero or more to the nearest cent.');
  }

  const card = normalizeCard(raw);
  const monthly = cashForExpiryMonth(card.benefits.filter(isBiltCash), month, today)
    .sort((a, b) => b.expirationDate!.localeCompare(a.expirationDate!) || a.id.localeCompare(b.id));
  const difference = target - Math.round(cashSummary(monthly, today).remaining * 100);
  if (difference === 0) return raw;
  if (difference > 0) {
    const prefix = `${card.id}:bilt-cash:${month}`;
    const savedBalance = monthly.find(grant => grant.id === prefix || grant.id.startsWith(`${prefix}:`));
    if (savedBalance) return applyBenefitUpdates(card, [{ benefitId: savedBalance.id, updates: {
      totalAmount: (Math.round(savedBalance.totalAmount * 100) + difference) / 100,
    } }]);

    const expirationDate = format(endOfMonth(parseISO(firstDay)), 'yyyy-MM-dd');
    const [balance] = createWelcomeCertificates({ type: 'bilt_cash', quantity: 1, amount: difference / 100, expirationDate });
    // Concurrent first entries for the same account and month refer to the same balance.
    let id = prefix;
    for (let suffix = 1; card.benefits.some(benefit => benefit.id === id); suffix++) id = `${prefix}:${suffix}`;
    return { ...raw, benefits: [...raw.benefits, { ...balance, id }] };
  }

  let reduction = -difference;
  const changes: BenefitUpdate[] = [];
  for (const grant of monthly) {
    const cut = Math.min(reduction, Math.round(cashRemaining(grant) * 100));
    if (cut === 0) continue;
    changes.push({ benefitId: grant.id, updates: { totalAmount: (Math.round(grant.totalAmount * 100) - cut) / 100 } });
    reduction -= cut;
    if (reduction === 0) break;
  }
  return applyBenefitUpdates(card, changes);
}
