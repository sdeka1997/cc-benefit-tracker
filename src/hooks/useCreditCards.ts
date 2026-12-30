import { applyBenefitUpdates } from '../utils/benefitUpdates';
import type { BenefitUpdateHandler } from '../utils/benefitUpdates';
import { useMemo, useRef, useLayoutEffect, useCallback } from 'react';
import type { SetStateAction } from 'react';
import { validateBenefitUsage } from '../utils/usageValidation';
import { savedDate } from '../utils/dateUtils';
import { assertWalletShape, canonicalJson } from '../utils/structuralData';
import { useLocalStorage } from './useLocalStorage';
import type { CreditCard, Benefit, BenefitUsage, ResetFrequency, PeriodType } from '../types/index';
import { createWelcomeCertificates } from '../utils/certificates';
import type { WelcomeCertificateInput } from '../utils/certificates';
import { withAnnualFeeDate } from '../utils/annualFeeDate';
import { normalizeCard } from '../utils/migrationUtils';

const STORAGE_KEY = 'cc-benefit-tracker:cards';

export const useCreditCards = () => {
  // Persisted locally so a refresh doesn't wipe unsynced work; signing in
  // reconciles this with Firestore (see useCloudSync).
  const [storedCards, setRawStoredCards, storageError] = useLocalStorage<CreditCard[]>(STORAGE_KEY, [], assertWalletShape);
  const currentCards = useRef(storedCards);
  useLayoutEffect(() => { currentCards.current = storedCards; }, [storedCards]);
  // Resolve sequential mutations against the latest pending value, before React
  // runs an updater. Validation errors can then be caught by the invoking form.
  const setStoredCards = useCallback((action: SetStateAction<CreditCard[]>) => {
    const before = currentCards.current;
    const next = typeof action === 'function' ? action(before) : action;
    if (typeof action === 'function') {
      const duplicateIds = before.map(card => card.id).filter((id, index, ids) => ids.indexOf(id) !== index);
      for (const id of new Set(duplicateIds)) if (canonicalJson(before.filter(card => card.id === id)) !== canonicalJson(next.filter(card => card.id === id))) throw new Error('This account cannot be identified uniquely. Review duplicate account records before editing.');
    }
    if (before.length && !window.localStorage.getItem(`${STORAGE_KEY}:before-schema-v3`)) window.localStorage.setItem(`${STORAGE_KEY}:before-schema-v3`, JSON.stringify(before));
    setRawStoredCards(next);
    currentCards.current = next;
  }, [setRawStoredCards]);
  
  // Normalize data only when storedCards changes to prevent infinite loops
  const cards = useMemo(() => storedCards.map(normalizeCard), [storedCards]);

  const setCards = (newCards: CreditCard[]) => {
    setStoredCards(newCards);
  };

  const deleteCard = (cardId: string) => {
    if (confirm('Are you sure you want to delete this card and all its benefits?')) {
      setStoredCards(prev => prev.filter(c => c.id !== cardId));
    }
  };

  const updateAnnualFeeDate = (cardId: string, newDate: string) => {
    setStoredCards(prev => withAnnualFeeDate(prev, cardId, newDate));
  };

  const handleDeleteAnniversary = (cardId: string) => {
    setStoredCards(prev => prev.map(card => {
      if (card.id === cardId) {
        return { ...card, annualFeeDate: '', isAnnualFeeDateSet: false };
      }
      return card;
    }));
  };

  const closeCard = (cardId: string, closedDate: string) => {
    if (!savedDate(closedDate)) throw new Error('Enter a valid closing date.');
    setStoredCards(prev => prev.map(card =>
      card.id === cardId ? { ...card, closedDate } : card
    ));
  };

  const reopenCard = (cardId: string) => {
    setStoredCards(prev => prev.map(card => {
      if (card.id !== cardId) return card;
      const reopened = { ...card };
      delete reopened.closedDate;
      return reopened;
    }));
  };

  const syncCards = (updatedCards: CreditCard[]) => {
    setStoredCards(updatedCards);
  };

  const addUsage = (cardId: string, benefitId: string, amount: number, description: string, date: string) => {
    setStoredCards(prev => {
      if (prev.filter(card=>card.id===cardId).length!==1) throw new Error('This account cannot be identified uniquely. Review duplicate account records before editing.');
      return prev.map(card => {
      if (card.id === cardId) {
        const current = normalizeCard(card);
        if (current.benefits.filter(benefit=>benefit.id===benefitId).length!==1) throw new Error('This benefit cannot be identified uniquely. Review duplicate benefits before editing.');
        return {
          ...current,
          benefits: current.benefits.map(benefit => {
            if (benefit.id === benefitId) {
              validateBenefitUsage(current, benefit, amount, date);
              const newUsage: BenefitUsage = {
                id: crypto.randomUUID(),
                amount,
                date,
                description,
              };
              return {
                ...benefit,
                usedAmount: benefit.usages.reduce((sum, usage) => sum + usage.amount, amount),
                usages: [...benefit.usages, newUsage]
              };
            }
            return benefit;
          })
        };
      }
      return card;
    }); });
  };

  const updateBenefit: BenefitUpdateHandler = (cardId, benefitId, updates, additional = []) => {
    setStoredCards(prev => {
      if (prev.filter(card=>card.id===cardId).length!==1) throw new Error('This account cannot be identified uniquely. Review duplicate account records before editing.');
      return prev.map(card => card.id === cardId ? applyBenefitUpdates(card, [{benefitId,updates},...additional]) : card);
    });
  };

  const deleteUsage = (cardId: string, benefitId: string, usageId: string) => {
    setStoredCards(prev => {
      if (prev.filter(card=>card.id===cardId).length!==1) throw new Error('This account cannot be identified uniquely. Review duplicate account records before editing.');
      return prev.map(card => {
      if (card.id === cardId) {
        const current = normalizeCard(card);
        if (current.benefits.filter(benefit=>benefit.id===benefitId).length!==1) throw new Error('This benefit cannot be identified uniquely. Review duplicate benefits before editing.');
        return {
          ...current,
          benefits: current.benefits.map(benefit => {
            if (benefit.id === benefitId) {
              const usages = benefit.usages.filter(u => u.id !== usageId);
              return {
                ...benefit,
                usedAmount: usages.reduce((sum, usage) => sum + usage.amount, 0),
                usages
              };
            }
            return benefit;
          })
        };
      }
      return card;
    }); });
  };

  const addBenefit = (
    cardId: string, 
    name: string, 
    amount: number, 
    frequency: ResetFrequency = 'annually', 
    periodType: PeriodType = 'calendar', 
    resetIntervalMonths?: number, 
    issueDate?: string
  ) => {
    if (!name.trim() || !Number.isFinite(amount) || amount <= 0) throw new Error('Enter a benefit name and positive amount.');
    if (issueDate && !savedDate(issueDate)) throw new Error('Enter a valid issue date.');
    setStoredCards(prev => prev.map(card => {
      if (card.id === cardId) {
        const newBenefit: Benefit = {
          id: crypto.randomUUID(),
          name: name.trim(),
          totalAmount: amount,
          usedAmount: 0,
          frequency,
          periodType,
          category: 'Other',
          usages: [],
          lastResetDate: new Date().toISOString(),
          resetIntervalMonths,
          issueDate: issueDate || undefined,
          unit: '$',
          isCustom: true
        };
        return { ...card, benefits: [...card.benefits, newBenefit] };
      }
      return card;
    }));
  };

  return {
    cards,
    storedCards,
    storageError,
    setCards,
    setStoredCards,
    updateCardDetails: (id: string, details: NonNullable<CreditCard["details"]>, feeDate?: string) => {
      setStoredCards(prev => {
        const dated = feeDate === undefined ? prev : feeDate === ''
          ? prev.map(card => card.id === id ? { ...card, annualFeeDate: '', isAnnualFeeDateSet: false } : card)
          : withAnnualFeeDate(prev, id, feeDate);
        return dated.map(card => card.id === id ? { ...card, details: { ...card.details, ...details } } : card);
      });
    },
    deleteCard,
    closeCard,
    reopenCard,
    updateAnnualFeeDate,
    deleteAnniversary: handleDeleteAnniversary,
    syncCards,
    addUsage,
    updateBenefit,
    deleteUsage,
    addCertificates: (cardId: string, input: WelcomeCertificateInput) => {
      const certificates = createWelcomeCertificates(input);
      setStoredCards(prev => prev.map(card => card.id === cardId ? { ...card, benefits: [...card.benefits, ...certificates] } : card));
    },
    addBenefit
  };
};
