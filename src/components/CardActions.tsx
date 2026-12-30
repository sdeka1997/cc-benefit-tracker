import { useState } from 'react';
import type { CreditCard } from '../types/index';

export function CardActions({ card, onClose, onReopen, onDelete }: { card: CreditCard; onClose: (id: string, date: string) => void; onReopen: (id: string) => void; onDelete: (id: string) => void }) {
  const [closing, setClosing] = useState(false);
  const today = new Date();
  const [closedOn, setClosedOn] = useState(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`);
  return <div className="wallet-account-actions">
    {card.closedDate ? <button type="button" className="wallet-text-button" onClick={() => onReopen(card.id)}>Reopen card</button> : closing ? <div className="wallet-close-controls"><label>Closed on<input type="date" value={closedOn} onChange={event => setClosedOn(event.target.value)} /></label><button type="button" className="btn btn-outline" onClick={() => { if (closedOn) onClose(card.id, closedOn); }}>Confirm close</button><button type="button" className="wallet-text-button" onClick={() => setClosing(false)}>Cancel close</button></div> : <button type="button" className="wallet-text-button" onClick={() => setClosing(true)}>Close card</button>}
    <button type="button" className="wallet-text-button wallet-delete-card" onClick={() => onDelete(card.id)}>Delete card</button>
  </div>;
}
