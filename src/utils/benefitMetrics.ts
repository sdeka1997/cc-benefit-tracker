import type { Benefit } from '../types/index';
import { calculateCurrentUsedAmount, getDaysRemaining, getPeriodEndDate } from './dateUtils';
import { benefitDateNeeded } from './benefitRules';
import { benefitHistory } from './benefitHistory';
import { endOfDay, parseISO } from 'date-fns';

export interface BenefitMetrics {
  currentUsedAmount: number;
  remaining: number;
  remainingPercent: number;
  percent: number;
  daysLeft: number;
  isFullyUsed: boolean;
  expiryDate: Date | null;
  needsDate: boolean;
}

export const needsAnniversaryDate = (benefit: Benefit): boolean => {
  return benefit.frequency === 'anniversary';
};

export const calculateBenefitMetrics = (benefit: Benefit, cardAnnualFeeDateStr?: string): BenefitMetrics => {
  const currentUsedAmount = calculateCurrentUsedAmount(benefit, cardAnnualFeeDateStr);
  const redeemed = benefit.redemptionMode === 'single_use' && benefitHistory(benefit, cardAnnualFeeDateStr, 'period').some(u => u.amount > 0 && parseISO(u.date) <= endOfDay(new Date()));
  const needsDate = benefitDateNeeded(benefit);
  const remaining = needsDate || redeemed ? 0 : Math.max(0, benefit.totalAmount - currentUsedAmount);
  const remainingPercent = (benefit.totalAmount > 0 ? remaining / benefit.totalAmount : 0) * 100;
  const percent = redeemed ? 100 : Math.min(100, (benefit.totalAmount > 0 ? currentUsedAmount / benefit.totalAmount : 0) * 100);
  const daysLeft = needsDate || (benefit.frequency === 'interval' && remaining > 0) ? Infinity : getDaysRemaining(benefit, cardAnnualFeeDateStr);
  const isFullyUsed = !needsDate && remaining <= 0;
  const expiryDate = getPeriodEndDate(benefit, cardAnnualFeeDateStr);

  return {
    currentUsedAmount,
    remaining,
    remainingPercent,
    percent,
    daysLeft,
    isFullyUsed,
    expiryDate,
    needsDate
  };
};
