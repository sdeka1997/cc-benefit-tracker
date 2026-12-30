import { validLastFour } from '../utils/stringUtils';
import { applyBenefitUpdates } from '../utils/benefitUpdates';
import type { BenefitUpdateHandler } from '../utils/benefitUpdates';
import { useMemo, useRef, useLayoutEffect, useCallback } from 'react';
import type { SetStateAction } from 'react';
import { savedDate } from '../utils/dateUtils';
import { assertWalletShape, canonicalJson } from '../utils/structuralData';
import { useLocalStorage } from './useLocalStorage';
import type { CreditCard, BenefitUsage } from '../types/index';
import { createWelcomeCertificates } from '../utils/certificates';
import type { WelcomeCertificateInput } from '../utils/certificates';
import { feeDateToISO, withAnnualFeeDate } from '../utils/annualFeeDate';
import { normalizeCard } from '../utils/migrationUtils';
import { validateAccountWindowChange } from '../utils/usageValidation';
import { createSelectedCardAccounts } from '../utils/cardCatalog';
import { PREPOPULATED_CARDS } from '../data/prepopulatedCards';
import { requireCompleteCheckpoint, SYNC_OWNER_KEY, WALLET_STORAGE_KEY as STORAGE_KEY } from '../utils/syncPersistence';

function updateAccount(cards: CreditCard[], id: string, update: (card: CreditCard) => CreditCard): CreditCard[] {
  if (cards.filter(card => card.id === id).length !== 1) throw new Error('This account cannot be identified uniquely. Review duplicate account records before editing.');
  return cards.map(card => card.id === id ? update(card) : card);
}

export const useCreditCards = () => {
  // Persisted locally so a refresh doesn't wipe unsynced work; signing in
  // reconciles this with Firestore (see useCloudSync).
  const [storedCards, setRawStoredCards, storageError] = useLocalStorage<CreditCard[]>(STORAGE_KEY, [], assertWalletShape);
  const currentCards = useRef(storedCards);
  const owner = useRef<string | null>(null);
  useLayoutEffect(() => {
    currentCards.current = storedCards;
    try { owner.current = window.localStorage.getItem(SYNC_OWNER_KEY); }
    catch { owner.current = null; } // Storage failure is reported by useLocalStorage.
  }, [storedCards]);
  // Resolve sequential mutations against the latest pending value, before React
  // runs an updater. Validation errors can then be caught by the invoking form.
  const setStoredCards = useCallback((action: SetStateAction<CreditCard[]>) => {
    const before = currentCards.current;
    const next = typeof action === 'function' ? action(before) : action;
    if (typeof action === 'function') {
      requireCompleteCheckpoint(window.localStorage);
      const device = window.localStorage.getItem(STORAGE_KEY);
      if (window.localStorage.getItem(SYNC_OWNER_KEY) !== owner.current ||
          (device === null ? before.length > 0 : canonicalJson(JSON.parse(device)) !== canonicalJson(before))) {
        throw new Error('The wallet changed in another tab. Reload before editing.');
      }
      const duplicateIds = before.map(card => card.id).filter((id, index, ids) => ids.indexOf(id) !== index);
      for (const id of new Set(duplicateIds)) if (canonicalJson(before.filter(card => card.id === id)) !== canonicalJson(next.filter(card => card.id === id))) throw new Error('This account cannot be identified uniquely. Review duplicate account records before editing.');
    }
    if (before.length && !window.localStorage.getItem(`${STORAGE_KEY}:before-schema-v3`)) window.localStorage.setItem(`${STORAGE_KEY}:before-schema-v3`, JSON.stringify(before));
    setRawStoredCards(next);
    currentCards.current = next;
  }, [setRawStoredCards]);
  
  // Normalize data only when storedCards changes to prevent infinite loops
  const cards = useMemo(() => storedCards.map(normalizeCard), [storedCards]);

  const deleteCard = (cardId: string) => {
    if (confirm('Are you sure you want to delete this card and all its benefits?')) {
      setStoredCards(prev => prev.filter(c => c.id !== cardId));
    }
  };

  const closeCard = (cardId: string, closedDate: string) => {
    const day = savedDate(closedDate);
    if (!day || day > new Date()) throw new Error('Enter a closing date on or before today.');
    setStoredCards(previous => updateAccount(previous, cardId, card => {
      const opening = savedDate(card.details?.openedOn);
      if (opening && day < opening) throw new Error('The closing date cannot precede the opening date.');
      const next = { ...card, closedDate };
      validateAccountWindowChange(card, normalizeCard(next));
      return next;
    }));
  };

  const reopenCard = (cardId: string) => {
    setStoredCards(prev => updateAccount(prev, cardId, card => {
      const reopened = { ...card };
      delete reopened.closedDate;
      return reopened;
    }));
  };

  const addUsage = (cardId: string, benefitId: string, amount: number, description: string, date: string) => {
    setStoredCards(previous => updateAccount(previous, cardId, raw => {
      const card = normalizeCard(raw);
      const matches = card.benefits.filter(benefit => benefit.id === benefitId);
      if (matches.length !== 1) throw new Error('This benefit cannot be identified uniquely. Review duplicate benefits before editing.');
      const usage: BenefitUsage = { id: crypto.randomUUID(), amount, date, description };
      return applyBenefitUpdates(card, [{ benefitId, updates: { usages: [...matches[0].usages, usage] } }]);
    }));
  };

  const updateBenefit: BenefitUpdateHandler = (cardId, benefitId, updates, additional = []) => {
    setStoredCards(previous => updateAccount(previous, cardId, card => applyBenefitUpdates(card, [{ benefitId, updates }, ...additional])));
  };

  const deleteUsage = (cardId: string, benefitId: string, usageId: string) => {
    setStoredCards(previous => updateAccount(previous, cardId, raw => {
      const card = normalizeCard(raw);
      const matches = card.benefits.filter(benefit => benefit.id === benefitId);
      if (matches.length !== 1) throw new Error('This benefit cannot be identified uniquely. Review duplicate benefits before editing.');
      if (!matches[0].usages.some(usage => usage.id === usageId)) throw new Error('This history entry no longer exists.');
      return applyBenefitUpdates(card, [{ benefitId, updates: { usages: matches[0].usages.filter(usage => usage.id !== usageId) } }]);
    }));
  };

  return {
    cards,
    storedCards,
    storageError,
    setStoredCards,
    addCards: (quantities: Record<string, number>) => {
      const added = createSelectedCardAccounts(PREPOPULATED_CARDS, quantities);
      setStoredCards(previous => [...previous, ...added]);
    },
    updateCardDetails: (id: string, details: NonNullable<CreditCard["details"]>, feeDate?: string, feeAmount?: number) => {
      if (feeAmount !== undefined && (!Number.isSafeInteger(Math.round(feeAmount * 100)) || feeAmount < 0 || Math.abs(feeAmount * 100 - Math.round(feeAmount * 100)) > 1e-7)) throw new Error('Enter a nonnegative annual fee to the nearest cent.');
      for (const value of [details.openedOn, details.anniversaryOn, details.biltEffectiveOn, feeDate]) if (value && !feeDateToISO(value)) throw new Error('Enter valid calendar dates.');
      if (details.lastFour && !validLastFour(details.lastFour)) throw new Error('Enter exactly four digits or leave the account number blank.');
      setStoredCards(previous => updateAccount(previous, id, card => {
        const opening = savedDate(details.openedOn);
        const closing = savedDate(card.closedDate);
        if (opening && closing && opening > closing && details.openedOn !== card.details?.openedOn) throw new Error('The opening date cannot follow the closing date.');
        const dated = feeDate === undefined ? card : feeDate === ''
          ? { ...card, annualFeeDate: '', isAnnualFeeDateSet: false }
          : withAnnualFeeDate([card], id, feeDate)[0];
        const next = { ...dated, annualFeeAmount: feeAmount ?? dated.annualFeeAmount, details: { ...card.details, ...details } };
        validateAccountWindowChange(card, normalizeCard(next));
        return next;
      }));
    },
    deleteCard,
    closeCard,
    reopenCard,
    addUsage,
    updateBenefit,
    deleteUsage,
    addCertificates: (cardId: string, input: WelcomeCertificateInput) => {
      const certificates = createWelcomeCertificates(input);
      setStoredCards(previous => updateAccount(previous, cardId, card => ({ ...card, benefits: [...card.benefits, ...certificates] })));
    }
  };
};
