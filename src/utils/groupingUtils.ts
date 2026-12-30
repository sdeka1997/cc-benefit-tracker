import type { CreditCard, Benefit } from '../types/index';
import { certificateGroupKey } from './certificateGrouping';
import { parseAnnualFeeDate } from './annualFeeDate';
import { calculateBenefitMetrics } from './benefitMetrics';
import { getCardLabel, getCardTitle } from './stringUtils';
import { isBenefitAvailable } from './cardStatus';
import { EXPIRY_GROUPS, EXPIRY_ORDER } from '../constants';

export interface AnnualFeeEntry {
  cardId: string;
  cardName: string;
  cardLastFour?: string;
  amount: number;
  dueDate: Date;
  daysLeft: number;
}

export interface GroupedBenefits {
  [key: string]: (Benefit & { cardName: string; cardLastFour?: string; cardId: string; annualFeeDate: string })[];
}

/**
 * Common sort function for benefits by name.
 */
const sortBenefitsByName = (a: Benefit, b: Benefit) => {
  return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
};

export const groupBenefitsByExpiry = (cards: CreditCard[]): GroupedBenefits => {
  const allBenefits = cards.flatMap(card => card.benefits
    .filter(b => !b.isHidden && isBenefitAvailable(card, b))
    .map(b => ({ 
      ...b, 
      cardName: getCardTitle(card),
      cardLastFour: card.details?.lastFour ?? '',
      cardId: card.id, 
      annualFeeDate: card.annualFeeDate
    })));
  
  const certificateBuckets = new Map<string, { daysLeft: number; isFullyUsed: boolean }>();
  for (const benefit of allBenefits) {
    const key = certificateGroupKey(benefit);
    if (!key) continue;
    const metrics = calculateBenefitMetrics(benefit, benefit.annualFeeDate);
    const current = certificateBuckets.get(key);
    if (!current || (current.isFullyUsed && !metrics.isFullyUsed) || (current.isFullyUsed === metrics.isFullyUsed && metrics.daysLeft < current.daysLeft)) certificateBuckets.set(key, metrics);
  }

  const groups = allBenefits.reduce((acc, b) => {
    const certificateKey = certificateGroupKey(b);
    const { daysLeft, isFullyUsed } = (certificateKey ? certificateBuckets.get(certificateKey) : undefined) ?? calculateBenefitMetrics(b, b.annualFeeDate);
    
    let group: string = EXPIRY_GROUPS.LATER;
    if (isFullyUsed) group = EXPIRY_GROUPS.FULLY_USED;
    else if (daysLeft <= 7) group = EXPIRY_GROUPS.SOON;
    else if (daysLeft <= 30) group = EXPIRY_GROUPS.MONTH;
    else if (daysLeft <= 90) group = EXPIRY_GROUPS.QUARTER;
    
    if (!acc[group]) acc[group] = [];
    acc[group].push(b);
    return acc;
  }, {} as GroupedBenefits);

  // Ensure consistent group order and sort benefits within each group
  const orderedGroups: GroupedBenefits = {};
  EXPIRY_ORDER.forEach(key => {
    if (groups[key]) {
      orderedGroups[key] = groups[key].sort((a, b) => {
        const metricsA = calculateBenefitMetrics(a, a.annualFeeDate);
        const metricsB = calculateBenefitMetrics(b, b.annualFeeDate);
        
        // Primary sort: Days Remaining
        const daysDiff = metricsA.daysLeft - metricsB.daysLeft;
        if (daysDiff !== 0) return daysDiff;
        
        // Secondary sort: Alphabetical by benefit name
        return sortBenefitsByName(a, b);
      });
    }
  });
  
  return orderedGroups;
};

export const groupBenefitsByCategory = (cards: CreditCard[]): GroupedBenefits => {
  const allBenefits = cards.flatMap(card => card.benefits
    .filter(b => !b.isHidden && isBenefitAvailable(card, b))
    .map(b => ({ 
      ...b, 
      cardName: getCardTitle(card),
      cardLastFour: card.details?.lastFour ?? '',
      cardId: card.id, 
      annualFeeDate: card.annualFeeDate
    })));

  const groups = allBenefits.reduce((acc, b) => {
    let cat = b.category || 'Other';
    // Collapse specific travel categories into 'Travel' for main grouping
    if (['Air Travel', 'Lodging', 'Travel Credit'].includes(cat)) {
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

export const groupAnnualFeesByExpiry = (cards: CreditCard[]): Record<string, AnnualFeeEntry[]> => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const entries: AnnualFeeEntry[] = cards
    .filter(card => !card.closedDate && card.annualFeeAmount > 0 && card.isAnnualFeeDateSet && card.annualFeeDate)
    .map(card => {
      const baseDate = parseAnnualFeeDate(card.annualFeeDate);
      // Find the next annual occurrence on or after today
      const nextDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
      while (nextDate < today) {
        nextDate.setFullYear(nextDate.getFullYear() + 1);
      }
      const daysLeft = Math.ceil((nextDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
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

    let group: string = EXPIRY_GROUPS.SOON;
    if (entry.daysLeft > 30) group = EXPIRY_GROUPS.QUARTER;
    else if (entry.daysLeft > 7) group = EXPIRY_GROUPS.MONTH;

    if (!groups[group]) groups[group] = [];
    groups[group].push(entry);
  });

  Object.values(groups).forEach(arr => arr.sort((a, b) => a.daysLeft - b.daysLeft));
  return groups;
};

export const groupBenefitsByCard = (cards: CreditCard[]): GroupedBenefits => {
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
    const activeBenefits = card.benefits
      .filter(b => !b.isHidden && isBenefitAvailable(card, b))
      .map(b => ({ 
        ...b, 
        cardName: getCardTitle(card),
        cardLastFour: card.details?.lastFour ?? '',
        cardId: card.id, 
        annualFeeDate: card.annualFeeDate
      })).sort(sortBenefitsByName);
      
    if (activeBenefits.length > 0) {
      acc[groupKey] = activeBenefits;
    }
    
    return acc;
  }, {} as GroupedBenefits);
};
