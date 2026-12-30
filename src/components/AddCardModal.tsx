import { ENTRY_LIMITS } from '../constants';
import { useEffect, useRef, useState } from 'react';
import { X, Plus, Minus } from 'lucide-react';
import type { CreditCard } from '../types/index';
import { PREPOPULATED_CARDS } from '../data/prepopulatedCards';
import { getDisplayCardName } from '../utils/stringUtils';
import { CardArtwork } from './CardOverview';
import { getCardReference } from '../data/cardDetails';

interface AddCardModalProps {
  onClose: () => void;
  currentCards: CreditCard[];
  onAdd: (quantities: Record<string, number>) => void;
}

export const AddCardModal = ({ onClose, currentCards, onAdd }: AddCardModalProps) => {
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const dialog = useRef<HTMLDivElement>(null);
  const total = Object.values(quantities).reduce((sum, n) => sum + n, 0);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.querySelector<HTMLInputElement>('input')?.focus();
    return () => { document.body.style.overflow = overflow; previous?.focus(); };
  }, []);
  const filtered = PREPOPULATED_CARDS.filter(c => `${c.name} ${c.issuer}`.toLowerCase().includes(searchTerm.toLowerCase()));
  return <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="modal wallet-add-modal" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="add-cards-title" onKeyDown={e => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab') {
        const items = dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input');
        if (!items?.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }}>
      <div className="wallet-section-heading"><div><h2 id="add-cards-title">Add to your wallet</h2><p className="wallet-muted">Have two of the same card? Add a copy for each account.</p></div><button className="btn btn-outline" aria-label="Close card picker" onClick={onClose}><X size={20} /></button></div>
      <label><span className="sr-only">Search card catalog</span><input className="wallet-catalog-search" type="search" placeholder="Search cards or issuers…" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} /></label>
      {error && <p className="wallet-form-error" role="alert">{error}</p>}
      <div className="wallet-catalog-list">
        {filtered.length === 0 && <p className="wallet-muted">No matching cards. Try the issuer or a shorter name.</p>}
        {filtered.map(card => {
          const owned = currentCards.filter(c => (c.templateId || c.id) === card.id).length;
          const quantity = quantities[card.id] ?? 0;
          const name = getDisplayCardName(card.name, card.issuer);
          return <div key={card.id} className={`wallet-catalog-row ${quantity ? 'selected' : ''}`}>
            <CardArtwork card={card} />
            <div className="wallet-catalog-info"><strong>{name}</strong><p>{card.issuer} · ${card.annualFeeAmount}/year</p><p>{getCardReference(card)?.rewardProgram}{card.benefits.length === 0 ? ' · Reference only' : ''}</p>{owned > 0 && <span>{owned} in your wallet</span>}</div>
            <div className="wallet-quantity"><button className="btn btn-outline" disabled={!quantity} aria-label={`Add one fewer ${name}`} onClick={() => setQuantities({ ...quantities, [card.id]: quantity - 1 })}><Minus size={16} /></button><output aria-label={`${name} copies to add`}>{quantity}</output><button className="btn btn-outline" disabled={quantity >= ENTRY_LIMITS.cardCopies} aria-label={`Add another ${name}`} onClick={() => setQuantities({ ...quantities, [card.id]: quantity + 1 })}><Plus size={16} /></button></div>
          </div>;
        })}
      </div>
      <div className="wallet-add-footer"><span aria-live="polite">{total} {total === 1 ? 'card' : 'cards'} to add</span><button className="btn btn-outline" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!total} onClick={() => {
        try { onAdd(quantities); onClose(); } catch (failure) { setError((failure as Error).message); }
      }}>Add {total || ''} {total === 1 ? 'card' : 'cards'}</button></div>
    </div>
  </div>;
};
