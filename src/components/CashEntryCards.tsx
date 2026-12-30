import { isCardClosed, isBeforeOpening } from '../utils/accountDates';
import type { BenefitUpdateHandler } from '../utils/benefitUpdates';
import { getCardReference } from '../data/cardDetails';
import type { CreditCard } from '../types/index';
import type { WelcomeCertificateInput } from '../utils/certificates';
import { isBiltCash } from '../utils/cashBalances';
import { isBenefitAvailable } from '../utils/cardStatus';
import { getCardTitle } from '../utils/stringUtils';
import { CashBalanceCard } from './CashBalanceCard';

/** Keep cash entry available before the first grant and after the last grant expires. */
export function CashEntryCards({ cards, onAddCertificates, onUpdateBenefit }: {
  cards: CreditCard[];
  onAddCertificates: (id: string, input: WelcomeCertificateInput) => void;
  onUpdateBenefit: BenefitUpdateHandler;
}) {
  const unlisted = cards.filter(card => {
    if (isBeforeOpening(card) || !getCardReference(card)?.supportsCashBalance) return false;
    const cash = card.benefits.filter(isBiltCash);
    if (isCardClosed(card) && !cash.some(grant => !grant.isHidden)) return false;
    return !cash.some(grant => !grant.isHidden && isBenefitAvailable(card, grant));
  });
  if (!unlisted.length) return null;
  return <div className="card-grid cash-entry-cards">{unlisted.map(card => {
    const cashHistory = card.benefits.filter(isBiltCash);
    const grants = cashHistory.filter(grant => !grant.isHidden).map(grant => ({...grant, cardId: card.id, cashHistory}));
    return <CashBalanceCard key={card.id} account={{name: getCardTitle(card), lastFour: card.details?.lastFour}}
      grants={grants} onUpdateBenefit={onUpdateBenefit} onAddCash={isCardClosed(card) ? undefined : input => onAddCertificates(card.id, input)} />;
  })}</div>;
}
