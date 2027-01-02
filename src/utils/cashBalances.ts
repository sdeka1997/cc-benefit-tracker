import { calculateLifetimeUsedAmount } from './usageLedger';
import { endOfDay, parseISO, startOfDay } from 'date-fns';
import type { Benefit, BenefitUsage } from '../types/index';

export function isBiltCash(benefit: Benefit): boolean {
  return !!benefit.requiresIssuance && (!benefit.unit || benefit.unit === '$') && benefit.cashCreditType === 'bilt_cash';
}

export function cashRemaining(grant: Benefit): number {
  if (!Number.isFinite(grant.totalAmount) || grant.totalAmount <= 0) return 0;
  return Math.max(0, Math.round((grant.totalAmount - calculateLifetimeUsedAmount(grant)) * 100) / 100);
}

export function cashAvailableOn(grant: Benefit, date = new Date()): boolean {
  return !!grant.isExpirationSet && !!grant.expirationDate && endOfDay(parseISO(grant.expirationDate)) >= startOfDay(date) && (!grant.issueDate || startOfDay(parseISO(grant.issueDate)) <= endOfDay(date)) && (!grant.earnedMonth || grant.earnedMonth <= `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`);
}

export function cashSummary(grants: Benefit[], date = new Date()) {
  const available = grants.filter(grant => cashAvailableOn(grant, date) && cashRemaining(grant) > 0).sort((a, b) => a.expirationDate!.localeCompare(b.expirationDate!));
  return {
    remaining: available.reduce((cents, grant) => cents + Math.round(cashRemaining(grant) * 100), 0) / 100,
    next: available[0],
    nextExpiringAmount: available.filter(grant => grant.expirationDate === available[0]?.expirationDate).reduce((cents, grant) => cents + Math.round(cashRemaining(grant) * 100), 0) / 100,
  };
}

export function cashExpiryGroups(grants: Benefit[], byMonth = false) {
  const groups = new Map<string, Benefit[]>();
  for (const grant of grants) {
    const expiry = grant.isExpirationSet ? grant.expirationDate?.slice(0, byMonth ? 7 : 10) ?? '' : '';
    const key = expiry || grant.id;
    const group = groups.get(key);
    if (group) group.push(grant);
    else groups.set(key, [grant]);
  }
  return [...groups.values()].sort(([a], [b]) => (a.expirationDate ?? '').localeCompare(b.expirationDate ?? ''));
}

export function cashForExpiryMonth(grants: Benefit[], month: string, today: Date) {
  return grants.filter(grant => !grant.isHidden && grant.expirationDate?.slice(0, 7) === month && cashAvailableOn(grant, today));
}

export function trackedPerkCount(benefits: Benefit[]): number {
  return benefits.filter(benefit => !isBiltCash(benefit)).length + Number(benefits.some(isBiltCash));
}

/** Allocate cash to the earliest expiration first, retaining each original grant. */
export function allocateCashRedemption(grants: Benefit[], amount: number, date: string, description: string): { benefitId: string; usage: BenefitUsage }[] {
  const day = parseISO(date);
  if (!Number.isFinite(day.getTime()) || !Number.isFinite(amount) || amount <= 0 || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7) throw new Error('Enter a valid amount and date.');
  let cents = Math.round(amount * 100);
  const summary = cashSummary(grants, day);
  if (cents > Math.round(summary.remaining * 100)) throw new Error('Amount exceeds available Bilt Cash on this date.');
  const redemptionId = crypto.randomUUID();
  const allocations = [];
  for (const grant of [...grants].filter(grant => cashAvailableOn(grant, day)).sort((a, b) => a.expirationDate!.localeCompare(b.expirationDate!))) {
    const used = Math.min(cents, Math.round(cashRemaining(grant) * 100));
    if (used <= 0) continue;
    allocations.push({ benefitId: grant.id, usage: { id: crypto.randomUUID(), redemptionId, amount: used / 100, date, description: description.trim() || 'Bilt Cash redeemed' } });
    cents -= used;
    if (cents === 0) break;
  }
  return allocations;
}
