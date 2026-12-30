import { format } from 'date-fns';
import { savedDate } from './dateUtils';
import type { Benefit } from '../types/index';

export function getBenefitScheduleLabel(benefit: Benefit): string {
  if (!benefit.requiresIssuance) return getFrequencyLabel(benefit.frequency);
  if (benefit.awardSource === 'annual') return 'Anniversary';
  return !benefit.unit || benefit.unit === '$' ? 'Issued balance' : 'Issued certificate';
}

/**
 * Formats a number as USD currency.
 */
export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
};

/**
 * Formats a benefit value based on its unit.
 */
export const formatBenefitValue = (amount: number, unit?: string): string => {
  if (!unit || unit === '$') {
    return formatCurrency(amount);
  }
  const singular: Record<string, string> = { awards: 'award', nights: 'night', passes: 'pass', miles: 'mile', points: 'point' };
  return `${amount} ${amount === 1 ? singular[unit] ?? unit : unit}`;
};

/**
 * Returns a user-friendly label for a reset frequency.
 */
export const getFrequencyLabel = (frequency: string): string => {
  const labels: Record<string, string> = {
    'monthly': 'Monthly',
    'quarterly': 'Quarterly',
    'semi_annually': 'Semi-Annual',
    'annually': 'Annual',
    'anniversary': 'Anniversary',
    'interval': 'Interval'
  };
  
  // Handle some alternate names that might exist in data
  const normalizedFreq = frequency.toLowerCase().replace(' ', '_');
  return labels[normalizedFreq] || frequency.replace('_', ' ');
};

/** Date-only values stay local; malformed saved dates remain reviewable rather than crashing a view. */
export function formatSavedDate(value: string | undefined, pattern = 'MMM d, yyyy', fallback = 'Date needed'): string {
  const date = savedDate(value);
  return date ? format(date, pattern) : fallback;
}
