import { useState } from 'react';
import type { Benefit } from '../types/index';
import { feeDateToISO } from '../utils/annualFeeDate';

type Target = Pick<Benefit, 'id' | 'expirationDate' | 'isExpirationSet'>;
type Draft = { target: Target; date: string };

export function useExpirationEditor() {
  const [draft, setDraft] = useState<Draft | null>(null);
  function begin({ id, expirationDate, isExpirationSet }: Target) {
    setDraft({ target: { id, expirationDate, isExpirationSet }, date: isExpirationSet ? expirationDate?.slice(0, 10) ?? '' : '' });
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
    update({ expirationDate: clear ? '' : draft.date, isExpirationSet: !clear });
    setDraft(null);
  }
  return { id: draft?.target.id, date: draft?.date ?? '', begin, change, save, cancel: () => setDraft(null) };
}
