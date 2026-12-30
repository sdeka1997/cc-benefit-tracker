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
    if (card.closedDate || !getCardReference(card)?.supportsCashBalance) return false;
    const cash = card.benefits.filter(isBiltCash);
    return cash.length === 0 || (cash.some(grant => !grant.isHidden) && !cash.some(grant => !grant.isHidden && isBenefitAvailable(card, grant)));
  });
  if (!unlisted.length) return null;
  return <div className="card-grid cash-entry-cards">{unlisted.map(card => <CashBalanceCard key={card.id} account={{name: getCardTitle(card), lastFour: card.details?.lastFour}} grants={card.benefits.filter(grant => isBiltCash(grant) && !grant.isHidden).map(grant => ({...grant, cardId: card.id}))} onUpdateBenefit={onUpdateBenefit} onAddCash={input => onAddCertificates(card.id, input)} />)}</div>;
}
