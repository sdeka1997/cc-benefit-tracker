import { CERTIFICATE_TYPES } from '../data/certificateTypes';
import type { CertificateEntryType } from '../types/index';
import type { Benefit } from '../types/index.ts';
import { feeDateToISO } from './annualFeeDate.ts';

export interface WelcomeCertificateInput { quantity: number; pointLimit?: number; amount?: number; issueDate?: string; type?: CertificateEntryType; expirationDate: string; }

export function createWelcomeCertificates(input: WelcomeCertificateInput): Benefit[] {
  const type = input.type ?? 'free_night';
  if (!['free_night', 'nightly_upgrade', 'companion_award', 'companion_award_25k', 'companion_fare', 'bilt_cash'].includes(type)) throw new Error('Choose a supported certificate type.');
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 20 || (type === 'free_night' && (!Number.isInteger(input.pointLimit) || !input.pointLimit || input.pointLimit < 1)) || !feeDateToISO(input.expirationDate)) throw new Error('Enter a valid quantity, point limit and expiration date.');
  if (type === 'bilt_cash' && (!input.amount || !Number.isFinite(input.amount) || input.amount <= 0 || input.quantity !== 1 || !input.issueDate || !feeDateToISO(input.issueDate))) throw new Error('Enter the amount and issue date of the Bilt Cash received.');
  if (input.issueDate && (!feeDateToISO(input.issueDate) || input.issueDate > input.expirationDate)) throw new Error('Issuance must be on or before expiration.');
  const definition = CERTIFICATE_TYPES[type];
  return Array.from({ length: input.quantity }, () => ({
    id: crypto.randomUUID(), name: definition.name,
    certificateType: definition.type,
    certificatePointLimit: type === 'free_night' ? input.pointLimit : definition.points,
    certificateCashPrice: definition.price,
    totalAmount: type === 'bilt_cash' ? input.amount! : 1, usedAmount: 0, unit: definition.unit, category: definition.category,
    frequency: 'anniversary', periodType: 'rolling', resetIntervalMonths: 12,
    expirationDate: input.expirationDate, issueDate: input.issueDate, isExpirationSet: true, requiresIssuance: true,
    ...(type === 'bilt_cash' ? { cashCreditType: 'bilt_cash' as const } : {}),
    awardSource: definition.source,
    isCustom: true, usages: [], lastResetDate: new Date().toISOString(),
  }));
}
