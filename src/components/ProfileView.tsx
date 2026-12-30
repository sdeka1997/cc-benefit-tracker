import type { BenefitUpdateHandler } from '../utils/benefitUpdates';
import { getCardReference } from '../data/cardDetails';
import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { CreditCard, ResetFrequency, PeriodType } from '../types/index';
import { FLAGS } from '../config';
import { RESET_TYPES } from '../constants';
import { CardActions } from './CardActions';
import { formatBenefitValue, getBenefitScheduleLabel } from '../utils/formatUtils';
import { CardOverview } from './CardOverview';
import { AddWelcomeCertificates } from './AddWelcomeCertificates';
import type { WelcomeCertificateInput } from '../utils/certificates';
import { getCardTitle, getAwardTitle } from '../utils/stringUtils';
import { IndependentCardGrid } from './IndependentCardGrid';
import { annualAwardPeriod } from '../utils/annualAward';
import { getCardDetails } from '../data/cardDetails';
import { isBenefitAvailable, getManagedBenefits } from '../utils/cardStatus';
import { benefitDateNeeded, annualCertificateExpirationNeeded } from '../utils/benefitRules';
import { isBiltCash, trackedPerkCount } from '../utils/cashBalances';
import { format, parseISO } from 'date-fns';

interface CardManagementItemProps {
  card: CreditCard;
  onUpdateCardDetails: (id: string, details: NonNullable<CreditCard["details"]>, feeDate?: string) => void;
  onAddCertificates?: (id: string, input: WelcomeCertificateInput) => void;
  onDeleteCard: (id: string) => void;
  onCloseCard: (id: string, date: string) => void;
  onReopenCard: (id: string) => void;
  onAddBenefit: (cardId: string, name: string, amount: number, freq: ResetFrequency, period: PeriodType, interval?: number, issueDate?: string) => void;
  onUpdateBenefit: BenefitUpdateHandler;
  addingBenefitTo: string | null;
  setAddingBenefitTo: (id: string | null) => void;
}

const CardManagementItem: React.FC<CardManagementItemProps> = ({
  card,
  onUpdateCardDetails,
  onAddCertificates,
  onDeleteCard,
  onCloseCard,
  onReopenCard,
  onAddBenefit,
  onUpdateBenefit,
  addingBenefitTo,
  setAddingBenefitTo
}) => {
  const [newBName, setNewBName] = useState('');
  const [newBAmount, setNewBAmount] = useState('');
  const [newBResetTypeId, setNewBResetTypeId] = useState<string>(RESET_TYPES[3].id);
  const [newBIntervalMonths, setNewBIntervalMonths] = useState<string>('48');
  const [newBIssueDate, setNewBIssueDate] = useState<string>('');

  const selectedResetType = RESET_TYPES.find(t => t.id === newBResetTypeId) || RESET_TYPES[3];
  const isClosed = !!card.closedDate;
  const listedBenefits = getManagedBenefits(card).filter(benefit => !isBiltCash(benefit));
  const awardPeriod = annualAwardPeriod(card.details?.openedOn, new Date(), card.details?.anniversaryOn);
  const certificates = card.benefits.filter(b => b.startsAfterFirstAnniversary);
  const certificateTypes = getCardReference(card)?.manualAwardTypes ?? [];

  return (
    <div className="card wallet-card" style={{ opacity: isClosed ? 0.75 : 1 }}>
      <CardOverview card={card} onSave={onUpdateCardDetails} accountActions={<CardActions card={card} onClose={onCloseCard} onReopen={onReopenCard} onDelete={onDeleteCard} />}>
      {(listedBenefits.length > 0 || certificates.length === 0) && <div className="wallet-tracked-perks">
        <h4 style={{ fontSize: '0.9rem', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>
          {isClosed ? 'Still active' : 'Tracked perks'} ({trackedPerkCount(listedBenefits)})
        </h4>
        {!isClosed && listedBenefits.length === 0 && certificates.length === 0 && <p className="wallet-muted">No recurring credits, passes, or certificates to track.</p>}
        {isClosed && listedBenefits.length === 0 && (
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0 }}>
            Nothing left on this card. You can delete it.
          </p>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {listedBenefits.map(b => (
            <button 
              key={b.id} 
              className="badge" 
              onClick={() => onUpdateBenefit(card.id, b.id, { isHidden: !b.isHidden })}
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
              <span>{getAwardTitle(b)}<small className="wallet-benefit-value">{formatBenefitValue(b.totalAmount, b.unit)} · {getBenefitScheduleLabel(b)}{b.isHidden ? ' · Hidden' : ''}</small>{b.requiresIssuance && b.expirationDate && <small className="wallet-benefit-value">Expires {format(parseISO(b.expirationDate), 'MMM d, yyyy')}</small>}{b.startsAfterFirstAnniversary && !awardPeriod && <small className="wallet-benefit-value">Set opening date in Edit card</small>}{b.startsAfterFirstAnniversary && b.certificateType === 'free_night' && awardPeriod && !awardPeriod.eligible && <small className="wallet-benefit-value">Starts {awardPeriod.firstAward.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</small>}{b.startsAfterFirstAnniversary && awardPeriod?.eligible && annualCertificateExpirationNeeded(b) && <small className="wallet-benefit-value">Add expiration in the tracker when issued</small>}{!b.startsAfterFirstAnniversary && benefitDateNeeded(b) && <small className="wallet-benefit-value">Set opening date or anniversary in Edit card</small>}</span>
              {b.isHidden && <X size={12} />}
            </button>
          ))}

        </div>
        {card.benefits.some(b => b.catalogUpdate) && <div className="wallet-catalog-updates">{card.benefits.filter(b => b.catalogUpdate?.totalAmount !== undefined).map(b => <p key={b.id} className="wallet-muted">Published {b.name}: {formatBenefitValue(b.catalogUpdate!.totalAmount!, b.unit)}; your saved allowance: {formatBenefitValue(b.totalAmount, b.unit)}. <button type="button" className="wallet-text-button" onClick={() => onUpdateBenefit(card.id, b.id, { totalAmount: b.catalogUpdate!.totalAmount })}>Use published allowance</button></p>)}</div>}
        {!isClosed && certificateTypes.length > 0 && onAddCertificates && <AddWelcomeCertificates types={certificateTypes as NonNullable<WelcomeCertificateInput['type']>[]} onAdd={input => onAddCertificates(card.id, input)} />}
      </div>}

      {FLAGS.SHOW_ADD_BENEFIT && (
        <div style={{ marginTop: '1rem' }}>
          {addingBenefitTo === card.id ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: 'var(--bg-color)', padding: '12px', borderRadius: '4px', border: '1px solid var(--border-color)' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input 
                  placeholder="Benefit Name" 
                  value={newBName} 
                  onChange={e => setNewBName(e.target.value)}
                  style={{ flex: 2, padding: '4px 8px', fontSize: '0.85rem', borderRadius: '4px', border: '1px solid var(--border-color)' }}
                  autoFocus
                />
                <input 
                  type="number" 
                  placeholder="Amount" 
                  value={newBAmount} 
                  onChange={e => setNewBAmount(e.target.value)} 
                  style={{ flex: 1, padding: '4px 8px', fontSize: '0.85rem', borderRadius: '4px', border: '1px solid var(--border-color)' }}
                />
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <select 
                  value={newBResetTypeId} 
                  onChange={e => setNewBResetTypeId(e.target.value)}
                  style={{ flex: 2, padding: '4px', fontSize: '0.8rem', borderRadius: '4px', border: '1px solid var(--border-color)' }}
                >
                  {RESET_TYPES.map(type => (
                    <option key={type.id} value={type.id}>{type.label}</option>
                  ))}
                </select>
                
                {(selectedResetType.hasInterval) && (
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input 
                      type="number"
                      placeholder="Months"
                      value={newBIntervalMonths}
                      onChange={e => setNewBIntervalMonths(e.target.value)}
                      style={{ width: '60px', padding: '4px 8px', fontSize: '0.85rem', borderRadius: '4px', border: '1px solid var(--border-color)' }}
                      title="Reset interval in months"
                    />
                    {selectedResetType.frequency === 'anniversary' && (
                      <input 
                        type="date"
                        value={newBIssueDate}
                        onChange={e => setNewBIssueDate(e.target.value)}
                        style={{ padding: '4px 8px', fontSize: '0.85rem', borderRadius: '4px', border: '1px solid var(--border-color)' }}
                        title="Issue Date"
                      />
                    )}
                  </div>
                )}

                <button 
                  className="btn-primary" 
                  style={{ padding: '4px 12px', fontSize: '0.85rem' }}
                  onClick={() => {
                    if (newBName && newBAmount) {
                      onAddBenefit(
                        card.id, 
                        newBName, 
                        parseFloat(newBAmount), 
                        selectedResetType.frequency, 
                        selectedResetType.periodType, 
                        selectedResetType.hasInterval ? parseInt(newBIntervalMonths) : undefined, 
                        newBIssueDate
                      );
                      setAddingBenefitTo(null);
                      setNewBName('');
                      setNewBAmount('');
                      setNewBResetTypeId(RESET_TYPES[3].id);
                      setNewBIssueDate('');
                    }
                  }}
                >Add</button>
                <button 
                  className="btn-outline" 
                  style={{ padding: '4px 8px', fontSize: '0.85rem', border: 'none' }} 
                  onClick={() => setAddingBenefitTo(null)}
                >✕</button>
              </div>
            </div>
          ) : (
            <button 
              style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', padding: '4px 0', fontSize: '0.85rem', fontWeight: '500' }}
              onClick={() => setAddingBenefitTo(card.id)}
            >
              <Plus size={14} /> Add Benefit
            </button>
          )}
        </div>
      )}
      </CardOverview>
    </div>
  );
};

interface ProfileViewProps {
  cards: CreditCard[];
  onUpdateCardDetails: (id: string, details: NonNullable<CreditCard["details"]>, feeDate?: string) => void;
  onAddCertificates?: (id: string, input: WelcomeCertificateInput) => void;
  onDeleteCard: (id: string) => void;
  onCloseCard: (id: string, date: string) => void;
  onReopenCard: (id: string) => void;
  onAddBenefit: (cardId: string, name: string, amount: number, freq: ResetFrequency, period: PeriodType, interval?: number, issueDate?: string) => void;
  onUpdateBenefit: BenefitUpdateHandler;
  setIsModalOpen: (open: boolean) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  cards,
  onUpdateCardDetails,
  onAddCertificates,
  onDeleteCard,
  onCloseCard,
  onReopenCard,
  onAddBenefit,
  onUpdateBenefit,
  setIsModalOpen
}) => {
  const [addingBenefitTo, setAddingBenefitTo] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const activeCards = cards.filter(c => !c.closedDate);
  const filteredCards = cards.filter(c => {
    const details = getCardDetails(c);
    const text = [c.name, c.issuer, details.nickname, details.lastFour, details.rewardProgram, ...details.earningRates.map(r => r.category)].join(' ').toLowerCase();
    return text.includes(search.toLowerCase()) && (status === 'all' || (status === 'closed' ? !!c.closedDate : !c.closedDate));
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
        <div><strong>{activeCards.reduce((sum, c) => sum + trackedPerkCount(c.benefits.filter(b => !b.isHidden && isBenefitAvailable(c, b))), 0)}</strong><span>Visible benefits</span></div>
      </div>
      <div className="wallet-toolbar"><label><span className="sr-only">Search your cards</span><input type="search" placeholder="Search cards, issuers, or earning categories…" value={search} onChange={e => setSearch(e.target.value)} /></label><label><span className="sr-only">Card status</span><select value={status} onChange={e => setStatus(e.target.value)}><option value="active">Active cards</option><option value="closed">Closed cards</option><option value="all">All cards</option></select></label></div>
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
              onAddBenefit={onAddBenefit}
              onUpdateBenefit={onUpdateBenefit}
              addingBenefitTo={addingBenefitTo}
              setAddingBenefitTo={setAddingBenefitTo}
            />
          ))}
        </IndependentCardGrid>
      )}
    </div>
  );
};
