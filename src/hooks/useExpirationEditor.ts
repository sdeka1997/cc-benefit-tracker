import { useState } from 'react';
import { format } from 'date-fns';
import type { Benefit } from '../types/index';
import { feeDateToISO } from '../utils/annualFeeDate';
import { annualCertificateExpirationNeeded } from '../utils/benefitRules';
import { getPeriodStartDate } from '../utils/dateUtils';

type Target = Pick<Benefit, 'id' | 'expirationDate' | 'isExpirationSet'>;
type Draft = { target: Target; date: string; renewalStart?: string };

export function useExpirationEditor() {
  const [draft, setDraft] = useState<Draft | null>(null);
  function begin(benefit: Benefit) {
    const { id, expirationDate, isExpirationSet } = benefit;
    // The pending schedule keeps its ID across anniversaries.
    const start = annualCertificateExpirationNeeded(benefit) ? getPeriodStartDate(benefit) : null;
    setDraft({
      target: { id, expirationDate, isExpirationSet },
      date: isExpirationSet ? expirationDate?.slice(0, 10) ?? '' : '',
      renewalStart: start ? format(start, 'yyyy-MM-dd') : undefined,
    });
  }
  function change(date: string) {
    setDraft(previous => previous && { ...previous, date });
  }
  function save(current: Target, update: (updates: Partial<Benefit>) => void, clear = false) {
    if (!draft || draft.target.id !== current.id) return;
    if (draft.target.expirationDate !== current.expirationDate || draft.target.isExpirationSet !== current.isExpirationSet) {
      setDraft(null);
      throw new Error('The expiration changed on another device. Review the new date before editing again.');
    }
    if (!clear && !feeDateToISO(draft.date)) throw new Error('Enter a valid expiration date.');
    update({
      expirationDate: clear ? '' : draft.date,
      isExpirationSet: !clear,
      ...(!clear && draft.renewalStart && { annualAwardPeriodStart: draft.renewalStart }),
    });
    setDraft(null);
  }
  return { id: draft?.target.id, date: draft?.date ?? '', begin, change, save, cancel: () => setDraft(null) };
}
