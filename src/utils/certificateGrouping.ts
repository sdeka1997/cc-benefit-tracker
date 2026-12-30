import type { Benefit } from '../types/index.ts';
import { isBiltCash } from './cashBalances';

function cashGroupKey(benefit: Benefit & { cardId: string }): string | null {
  return isBiltCash(benefit) ? JSON.stringify([benefit.cardId, 'bilt_cash']) : null;
}

/** Only explicit numeric metadata determines a certificate value. */
export function getCertificatePointLimit(benefit: Benefit): number | null {
  if (benefit.certificatePointLimit !== undefined) return Number.isInteger(benefit.certificatePointLimit) && benefit.certificatePointLimit > 0 ? benefit.certificatePointLimit : null;
  return null;
}

export function certificateGroupKey(benefit: Benefit & { cardId: string }): string | null {
  if (benefit.certificateType === 'companion_fare' && benefit.requiresIssuance) return JSON.stringify([benefit.cardId, 'companion_fare', benefit.certificateCashPrice ?? null]);
  if (benefit.certificateType === 'companion_award' && benefit.requiresIssuance) {
    const points = getCertificatePointLimit(benefit);
    return points ? JSON.stringify([benefit.cardId, 'companion_award', points]) : null;
  }
  if (benefit.certificateType === 'nightly_upgrade' && benefit.requiresIssuance) return JSON.stringify([benefit.cardId, 'nightly_upgrade']);
  if (benefit.certificateType !== 'free_night' || !benefit.requiresIssuance) return null;
  const points = getCertificatePointLimit(benefit);
  return points ? JSON.stringify([benefit.cardId, points]) : null;
}

type DisplayItem<T> = { kind: 'benefit'; benefit: T } | { kind: 'certificates'; key: string; certificates: T[] } | { kind: 'cash'; key: string; grants: T[] };
/** Presentation only: never merge, replace, or renumber stored certificate records. */
export function certificateDisplayItems<T extends Benefit & { cardId: string }>(benefits: T[]): DisplayItem<T>[] {
  const result: DisplayItem<T>[] = [];
  const groups = new Map<string, T[]>();
  for (const benefit of benefits) {
    const cashKey = cashGroupKey(benefit);
    const key = cashKey || certificateGroupKey(benefit);
    if (!key) { result.push({ kind: 'benefit', benefit }); continue; }
    const existing = groups.get(key);
    if (existing) existing.push(benefit);
    else {
      const certificates = [benefit];
      groups.set(key, certificates);
      result.push(cashKey ? { kind: 'cash', key, grants: certificates } : { kind: 'certificates', key, certificates });
    }
  }
  return result;
}
