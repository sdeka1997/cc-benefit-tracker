import { anniversaryInYear } from './annualAward';
import { isCardClosed, isBeforeOpening } from './accountDates';
import { differenceInCalendarDays, startOfDay } from 'date-fns';
import type { CreditCard, Benefit } from '../types/index';
import { certificateGroupKey } from './certificateGrouping';
import { isBiltCash } from './cashBalances';
import { parseAnnualFeeDate } from './annualFeeDate';
import { calculateBenefitMetrics } from './benefitMetrics';
import { getCardLabel, getCardTitle } from './stringUtils';
import { getTrackedBenefits } from './cardStatus';
import { EXPIRY_GROUPS, EXPIRY_ORDER, TRAVEL_CATEGORIES } from '../constants';

export interface AnnualFeeEntry {
  cardId: string;
  cardName: string;
  cardLastFour?: string;
  amount: number;
  dueDate: Date;
  daysLeft: number;
}

export interface GroupedBenefits {
  [key: string]: (Benefit & { cardName: string; cardLastFour?: string; cardId: string; annualFeeDate: string; cashHistory?: Benefit[] })[];
}

/**
 * Common sort function for benefits by name.
 */
const sortBenefitsByName = (a: Benefit, b: Benefit) => {
  return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
};

function trackerBenefits(cards: CreditCard[], now: Date, scope: 'expiry' | 'all' = 'all'): GroupedBenefits[string] {
  return cards.flatMap(card => {
    // A single redemption can span active and expired grants. Its history
    // needs the whole account, but only active grants contribute to totals.
    const cashHistory = scope === 'all' ? card.benefits.filter(isBiltCash) : undefined;
    return getTrackedBenefits(card, now).map(benefit => ({
      ...benefit, cardName: getCardTitle(card), cardLastFour: card.details?.lastFour ?? '',
      cardId: card.id, annualFeeDate: card.annualFeeDate,
      ...(cashHistory && isBiltCash(benefit) ? { cashHistory } : {}),
    }));
  });
}

function expiryGroup(daysLeft: number, isFullyUsed = false): string {
  if (isFullyUsed) return EXPIRY_GROUPS.FULLY_USED;
  if (daysLeft <= 7) return EXPIRY_GROUPS.SOON;
  if (daysLeft <= 30) return EXPIRY_GROUPS.MONTH;
  if (daysLeft <= 90) return EXPIRY_GROUPS.QUARTER;
  return EXPIRY_GROUPS.LATER;
}

export const groupBenefitsByExpiry = (cards: CreditCard[], now = new Date()): GroupedBenefits => {
  const allBenefits = trackerBenefits(cards, now, 'expiry');
  
  const certificateBuckets = new Map<string, { daysLeft: number; isFullyUsed: boolean }>();
  for (const benefit of allBenefits) {
    const key = certificateGroupKey(benefit);
    if (!key) continue;
    const metrics = calculateBenefitMetrics(benefit, benefit.annualFeeDate, now);
    const current = certificateBuckets.get(key);
    if (!current || (current.isFullyUsed && !metrics.isFullyUsed) || (current.isFullyUsed === metrics.isFullyUsed && metrics.daysLeft < current.daysLeft)) certificateBuckets.set(key, metrics);
  }

  const groups = allBenefits.reduce((acc, b) => {
    const certificateKey = certificateGroupKey(b);
    const { daysLeft, isFullyUsed } = (certificateKey ? certificateBuckets.get(certificateKey) : undefined) ?? calculateBenefitMetrics(b, b.annualFeeDate, now);
    
    const group = expiryGroup(daysLeft, isFullyUsed);
    
    if (!acc[group]) acc[group] = [];
    acc[group].push(b);
    return acc;
  }, {} as GroupedBenefits);

  // Ensure consistent group order and sort benefits within each group
  const orderedGroups: GroupedBenefits = {};
  EXPIRY_ORDER.forEach(key => {
    if (groups[key]) {
      orderedGroups[key] = groups[key].sort((a, b) => {
        const metricsA = calculateBenefitMetrics(a, a.annualFeeDate, now);
        const metricsB = calculateBenefitMetrics(b, b.annualFeeDate, now);
        
        // Primary sort: Days Remaining
        if (metricsA.daysLeft !== metricsB.daysLeft) return metricsA.daysLeft < metricsB.daysLeft ? -1 : 1;
        
        // Secondary sort: Alphabetical by benefit name
        return sortBenefitsByName(a, b);
      });
    }
  });
  
  return orderedGroups;
};

export const groupBenefitsByCategory = (cards: CreditCard[], now = new Date()): GroupedBenefits => {
  const allBenefits = trackerBenefits(cards, now);

  const groups = allBenefits.reduce((acc, b) => {
    let cat = b.category || 'Other';
    // Collapse specific travel categories into 'Travel' for main grouping
    if (TRAVEL_CATEGORIES.some(category => category === cat)) {
      cat = 'Travel';
    }
    
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(b);
    return acc;
  }, {} as GroupedBenefits);

  // Alphabetize categories and sort benefits within each by name
  const sortedKeys = Object.keys(groups).sort();
  const sortedGroups: GroupedBenefits = {};
  sortedKeys.forEach(key => {
    sortedGroups[key] = groups[key].sort(sortBenefitsByName);
  });

  return sortedGroups;
};

export const groupAnnualFeesByExpiry = (cards: CreditCard[], now = new Date()): Record<string, AnnualFeeEntry[]> => {
  const today = startOfDay(now);

  const entries: AnnualFeeEntry[] = cards
    .filter(card => !isCardClosed(card, now) && !isBeforeOpening(card, now) && card.annualFeeAmount > 0 && card.isAnnualFeeDateSet && card.annualFeeDate)
    .flatMap(card => {
      const baseDate = parseAnnualFeeDate(card.annualFeeDate);
      if (!Number.isFinite(baseDate.getTime())) return [];
      // Find the next annual occurrence on or after today
      const year = Math.max(today.getFullYear(), baseDate.getFullYear());
      let nextDate = anniversaryInYear(baseDate, year);
      if (nextDate < today) nextDate = anniversaryInYear(baseDate, year + 1);
      if (isCardClosed(card, nextDate)) return [];
      const daysLeft = differenceInCalendarDays(nextDate, today);
      return {
        cardId: card.id,
        cardName: getCardTitle(card),
        cardLastFour: card.details?.lastFour ?? '',
        amount: card.annualFeeAmount,
        dueDate: nextDate,
        daysLeft,
      };
    });

  const groups: Record<string, AnnualFeeEntry[]> = {};
  entries.forEach(entry => {
    // Only surface annual fees within 90 days — beyond that it's too far out to act on
    if (entry.daysLeft > 90) return;

    const group = expiryGroup(entry.daysLeft);

    if (!groups[group]) groups[group] = [];
    groups[group].push(entry);
  });

  Object.values(groups).forEach(arr => arr.sort((a, b) => a.daysLeft - b.daysLeft));
  return groups;
};

export const groupBenefitsByCard = (cards: CreditCard[], now = new Date()): GroupedBenefits => {
  // Alphabetize cards by display name
  const sortedCards = [...cards].sort((a, b) => {
    const nameA = getCardLabel(a).toLowerCase();
    const nameB = getCardLabel(b).toLowerCase();
    return nameA.localeCompare(nameB);
  });

  return sortedCards.reduce((acc, card) => {
    const displayName = getCardLabel(card);
    const groupKey = `${card.id}|${displayName}`;
    
    // Sort benefits within this card alphabetically by name
    const activeBenefits = trackerBenefits([card], now).sort(sortBenefitsByName);
      
    if (activeBenefits.length > 0) {
      acc[groupKey] = activeBenefits;
    }
    
    return acc;
  }, {} as GroupedBenefits);
};
