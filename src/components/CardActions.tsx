import { useDraftDate } from '../hooks/useCurrentDay';
import { isCardClosed } from '../utils/accountDates';
import { useState } from 'react';
import type { CreditCard } from '../types/index';

export function CardActions({ card, onClose, onReopen, onDelete }: { card: CreditCard; onClose: (id: string, date: string) => void; onReopen: (id: string) => void; onDelete: (id: string) => void }) {
  const [error, setError] = useState('');
  const { today, date: closedOn, setDate, resetDate } = useDraftDate();
  const run = (action: () => void) => { try { action(); setError(''); setClosing(false); resetDate(); } catch (failure) { setError((failure as Error).message); } };
  const [closing, setClosing] = useState(false);
  return <div className="wallet-account-actions">
    {isCardClosed(card) ? <button type="button" className="wallet-text-button" onClick={() => run(() => onReopen(card.id))}>Reopen card</button> : closing ? <div className="wallet-close-controls"><label>Closed on<input type="date" min={card.details?.openedOn} max={today} value={closedOn} onChange={event => setDate(event.target.value)} /></label><button type="button" className="btn btn-outline" onClick={() => { if (closedOn) run(() => onClose(card.id, closedOn)); }}>Confirm close</button><button type="button" className="wallet-text-button" onClick={() => { setClosing(false); resetDate(); }}>Cancel close</button></div> : <button type="button" className="wallet-text-button" onClick={() => setClosing(true)}>Close card</button>}
    <button type="button" className="wallet-text-button wallet-delete-card" onClick={() => run(() => onDelete(card.id))}>Delete card</button>
    {error && <p className="wallet-form-error" role="alert">{error}</p>}
  </div>;
}
