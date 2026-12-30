import type { CreditCard } from '../types/index';
import { calculateBenefitMetrics } from './benefitMetrics';
import { getTrackedBenefits } from './cardStatus';
import { calculateLifetimeUsedAmount } from './usageLedger';

export interface DashboardStats {
  lifetimeSavings: number;
  availableToday: number;
  nextExpiryDays: number | null;
}

export function calculateDashboardStats(cards: CreditCard[], now = new Date()): DashboardStats {
  const monetary = (unit?: string) => !unit || unit === '$';
  const lifetimeSavings = cards.reduce((sum, card) => sum + card.benefits.reduce((total, benefit) =>
    total + (monetary(benefit.unit) ? calculateLifetimeUsedAmount(benefit, now) : 0), 0), 0);
  let availableToday = 0;
  let nextExpiryDays = Infinity;
  for (const card of cards) for (const benefit of getTrackedBenefits(card, now)) {
    const metrics = calculateBenefitMetrics(benefit, card.annualFeeDate, now);
    if (monetary(benefit.unit)) availableToday += metrics.remaining;
    if (benefit.frequency !== 'interval' && metrics.remaining > 0) nextExpiryDays = Math.min(nextExpiryDays, metrics.daysLeft);
  }
  return {
    lifetimeSavings: Math.round(lifetimeSavings * 100) / 100,
    availableToday: Math.round(availableToday * 100) / 100,
    nextExpiryDays: Number.isFinite(nextExpiryDays) ? nextExpiryDays : null,
  };
}
