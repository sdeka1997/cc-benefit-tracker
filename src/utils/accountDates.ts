import { isValid, parseISO, startOfDay } from 'date-fns';
import type { CreditCard } from '../types/index';

export function isCardClosed(card: Pick<CreditCard, 'closedDate'>, now = new Date()) {
  if (!card.closedDate) return false;
  const day = typeof card.closedDate === 'string' ? parseISO(card.closedDate) : new Date(NaN);
  return !isValid(day) || startOfDay(day) <= now;
}

export function isBeforeOpening(card: Pick<CreditCard, 'details'>, now = new Date()) {
  const opening = card.details?.openedOn;
  return !!opening && startOfDay(parseISO(opening)) > now;
}
