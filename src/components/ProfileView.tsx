import { isCardClosed, isBeforeOpening } from '../utils/accountDates';
import type { BenefitUpdateHandler } from '../utils/benefitUpdates';
import { getCardReference } from '../data/cardDetails';
import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { CreditCard } from '../types/index';
import { CertificateRow } from './CertificateRow';
import { Disclosure } from './Disclosure';
import { CardActions } from './CardActions';
import { formatBenefitValue, getBenefitScheduleLabel, formatSavedDate } from '../utils/formatUtils';
import { CardOverview } from './CardOverview';
import { AddWelcomeCertificates } from './AddWelcomeCertificates';
import type { WelcomeCertificateInput } from '../utils/certificates';
import { getCardTitle, getAwardTitle } from '../utils/stringUtils';
import { IndependentCardGrid } from './IndependentCardGrid';
import { annualAwardPeriod } from '../utils/annualAward';
import { getCardDetails } from '../data/cardDetails';
import { getTrackedBenefits, getManagedBenefits, isExpiredCertificate } from '../utils/cardStatus';
import { benefitDateNeeded, annualCertificateExpirationNeeded } from '../utils/benefitRules';
import { cashSummary, isBiltCash, trackedPerkCount } from '../utils/cashBalances';

interface CardManagementItemProps {
  card: CreditCard;
  onUpdateCardDetails: (id: string, details: NonNullable<CreditCard["details"]>, feeDate?: string, feeAmount?: number) => void;
  onAddCertificates?: (id: string, input: WelcomeCertificateInput) => void;
  onDeleteCard: (id: string) => void;
  onCloseCard: (id: string, date: string) => void;
  onReopenCard: (id: string) => void;
  onUpdateBenefit: BenefitUpdateHandler;
}

const CardManagementItem: React.FC<CardManagementItemProps> = ({
  card,
  onUpdateCardDetails,
  onAddCertificates,
  onDeleteCard,
  onCloseCard,
  onReopenCard,
  onUpdateBenefit,
}) => {
  const [error, setError] = useState('');
  const updateBenefit: BenefitUpdateHandler = (...args) => { try { onUpdateBenefit(...args); setError(''); } catch (failure) { setError((failure as Error).message); } };
  const isClosed = isCardClosed(card);
  const now = new Date();
  const managed = getManagedBenefits(card, now);
  const expired = managed.filter(benefit => isExpiredCertificate(benefit, now));
  const listedBenefits = managed.filter(benefit => !isBiltCash(benefit) && !isExpiredCertificate(benefit, now));
  const hiddenCash = card.benefits.filter(b => isBiltCash(b) && b.isHidden);
  const remainingCash = isClosed ? cashSummary(managed.filter(isBiltCash)).remaining : 0;
  const awardPeriod = annualAwardPeriod(card.details?.openedOn, new Date(), card.details?.anniversaryOn);
  const certificateTypes = getCardReference(card)?.manualAwardTypes ?? [];

  return (
    <div className="card wallet-card" style={{ opacity: isClosed ? 0.75 : 1 }}>
      <CardOverview card={card} visibleBenefits={listedBenefits.length} onSave={onUpdateCardDetails} accountActions={<CardActions card={card} onClose={onCloseCard} onReopen={onReopenCard} onDelete={onDeleteCard} />}>
      {error && <p className="wallet-form-error" role="alert">{error}</p>}
      {hiddenCash.length > 0 && <button type="button" className="wallet-text-button" onClick={() => {
        const [first, ...rest] = hiddenCash;
        updateBenefit(card.id, first.id, { isHidden: false }, rest.map(b => ({ benefitId: b.id, updates: { isHidden: false } })));
      }}>Show hidden Bilt Cash in tracker ({hiddenCash.length})</button>}
      {remainingCash > 0 && <p className="wallet-muted">{formatBenefitValue(remainingCash)} in Bilt Cash remains on this closed card.</p>}
      {isClosed && !listedBenefits.length && !remainingCash && <p className="wallet-muted">No active perks. Your history is still saved.</p>}
      {(listedBenefits.length > 0 || !isClosed) && <div className="wallet-tracked-perks">
        <h4 style={{ fontSize: '0.9rem', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>
          {isClosed ? 'Still active' : 'Tracked perks'} ({listedBenefits.length})
        </h4>
        {!listedBenefits.length && <p className="wallet-muted">No recurring credits, passes, or certificates to track.</p>}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {listedBenefits.map(b => (
            <button 
              key={b.id} 
              className="badge" 
              onClick={() => updateBenefit(card.id, b.id, { isHidden: !b.isHidden })}
              style={{ 
                padding: '4px 10px', 
                fontSize: '0.8rem', 
                border: 'none', 
                cursor: 'pointer',
                textDecoration: b.isHidden ? 'line-through' : 'none',
                opacity: b.isHidden ? 0.5 : 1,
                backgroundColor: b.isHidden ? 'var(--border-color)' : 'var(--bg-color)',
                color: b.isHidden ? 'var(--text-muted)' : 'var(--text-main)',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
              aria-pressed={!b.isHidden}
              title={b.isHidden ? "Click to unhide benefit" : "Click to hide benefit from tabs"}
            >
              <span>{getAwardTitle(b)}<small className="wallet-benefit-value">{formatBenefitValue(b.totalAmount, b.unit)} · {getBenefitScheduleLabel(b)}{b.isHidden ? ' · Hidden' : ''}</small>{b.requiresIssuance && b.expirationDate && <small className="wallet-benefit-value">Expires {formatSavedDate(b.expirationDate)}</small>}{b.startsAfterFirstAnniversary && !awardPeriod && <small className="wallet-benefit-value">Set opening date in Edit card</small>}{b.startsAfterFirstAnniversary && b.certificateType === 'free_night' && awardPeriod && !awardPeriod.eligible && <small className="wallet-benefit-value">Starts {awardPeriod.firstAward.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</small>}{b.startsAfterFirstAnniversary && awardPeriod?.eligible && annualCertificateExpirationNeeded(b) && <small className="wallet-benefit-value">Add expiration in the tracker when issued</small>}{!b.startsAfterFirstAnniversary && benefitDateNeeded(b) && <small className="wallet-benefit-value">Set opening date or anniversary in Edit card</small>}</span>
              {b.isHidden && <X size={12} />}
            </button>
          ))}

        </div>
        {card.benefits.some(b => b.catalogUpdate) && <div className="wallet-catalog-updates">{card.benefits.filter(b => b.catalogUpdate?.totalAmount !== undefined).map(b => <p key={b.id} className="wallet-muted">Published {b.name}: {formatBenefitValue(b.catalogUpdate!.totalAmount!, b.unit)}; your saved allowance: {formatBenefitValue(b.totalAmount, b.unit)}. <button type="button" className="wallet-text-button" onClick={() => updateBenefit(card.id, b.id, { totalAmount: b.catalogUpdate!.totalAmount })}>Use published allowance</button></p>)}</div>}
        {card.benefits.map(b => {
          const category = b.catalogUpdate?.category;
          return category && <p key={b.id} className="wallet-muted">{b.name} is in {b.category}. <button type="button" className="wallet-text-button"
            onClick={() => updateBenefit(card.id, b.id, { category })}>Move to {category}</button></p>;
        })}
        {!isClosed && certificateTypes.length > 0 && onAddCertificates && <AddWelcomeCertificates types={certificateTypes as NonNullable<WelcomeCertificateInput['type']>[]} onAdd={input => onAddCertificates(card.id, input)} />}
      </div>}

      {expired.length > 0 && <Disclosure label="Expired certificates" count={expired.length}>
        {expired.map(benefit => <CertificateRow key={benefit.id} certificate={benefit} cardId={card.id}
          title={getAwardTitle(benefit)} onUpdateBenefit={onUpdateBenefit}
          caption={`${getBenefitScheduleLabel(benefit)} · Expired ${formatSavedDate(benefit.expirationDate)}`} />)}
      </Disclosure>}
      </CardOverview>
    </div>
  );
};

interface ProfileViewProps extends Omit<CardManagementItemProps, 'card'> {
  cards: CreditCard[];
  setIsModalOpen: (open: boolean) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  cards,
  onUpdateCardDetails,
  onAddCertificates,
  onDeleteCard,
  onCloseCard,
  onReopenCard,
  onUpdateBenefit,
  setIsModalOpen
}) => {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const upcoming = cards.some(c => !isCardClosed(c) && isBeforeOpening(c));
  const activeCards = cards.filter(c => !isCardClosed(c) && !isBeforeOpening(c));
  const filteredCards = cards.filter(c => {
    const details = getCardDetails(c);
    const text = [c.name, c.issuer, details.nickname, details.lastFour, details.rewardProgram, ...details.earningRates.map(r => r.category)].join(' ').toLowerCase();
    return text.includes(search.toLowerCase()) && (status === 'all' || (status === 'closed' ? isCardClosed(c) : !isCardClosed(c)));
  }).sort((a, b) => getCardTitle(a).localeCompare(getCardTitle(b), undefined, { sensitivity: 'base', numeric: true }));

  return (
    <div className="profile-container wallet-container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div><div className="wallet-eyebrow">YOUR WALLET</div><h2>Card Management</h2><p className="wallet-muted">Know what you carry. Make every card count.</p></div>
        <button className="btn btn-primary" onClick={() => setIsModalOpen(true)}>
          <Plus size={20} style={{ marginRight: '5px', verticalAlign: 'middle' }} />
          Add cards
        </button>
      </div>

      <div className="wallet-stats" aria-label="Wallet summary">
        <div><strong>{activeCards.length}</strong><span>Active cards</span></div>
        <div><strong>${activeCards.reduce((sum, c) => sum + c.annualFeeAmount, 0).toLocaleString()}</strong><span>Annual fees</span></div>
        <div><strong>{activeCards.reduce((sum, c) => sum + trackedPerkCount(getTrackedBenefits(c)), 0)}</strong><span>Visible benefits</span></div>
      </div>
      <div className="wallet-toolbar"><label><span className="sr-only">Search your cards</span><input type="search" placeholder="Search cards, issuers, or earning categories…" value={search} onChange={e => setSearch(e.target.value)} /></label><label><span className="sr-only">Card status</span><select value={status} onChange={e => setStatus(e.target.value)}><option value="active">{upcoming ? 'Active & upcoming' : 'Active cards'}</option><option value="closed">Closed cards</option><option value="all">All cards</option></select></label></div>
      {cards.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem', border: '1px dashed var(--border-color)', borderRadius: 'var(--radius)' }}>
          <p style={{ color: 'var(--text-muted)' }}>No cards found. Add your first card to start tracking benefits.</p>
        </div>
      ) : (
        <IndependentCardGrid>
          {filteredCards.length === 0 && <p className="wallet-muted" role="status">No cards match your search or filter.</p>}
          {filteredCards.map(card => (
            <CardManagementItem 
              key={card.id}
              card={card}
              onUpdateCardDetails={onUpdateCardDetails}
              onAddCertificates={onAddCertificates}
              onDeleteCard={onDeleteCard}
              onCloseCard={onCloseCard}
              onReopenCard={onReopenCard}
              onUpdateBenefit={onUpdateBenefit}
            />
          ))}
        </IndependentCardGrid>
      )}
    </div>
  );
};
