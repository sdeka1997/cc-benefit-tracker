import { Disclosure } from './Disclosure';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { Info } from 'lucide-react';
import type { CreditCard } from '../types/index';
import { accountAnniversaryInfo } from '../utils/accountAnniversaryInfo';

export function OpeningDateField({ card, value, anniversary, onChange, onAnniversaryChange, feeField }: {
  card: CreditCard; value: string; anniversary: string;
  onChange: (value: string) => void; onAnniversaryChange: (value: string) => void;
  feeField?: ReactNode;
}) {
  const info = accountAnniversaryInfo(card);
  const [helpOpen, setHelpOpen] = useState(false);
  const helpId = useId();
  return <div className="wallet-opening-date">
    <div className="wallet-date-inputs"><div>
    <div className="wallet-opening-label"><label htmlFor={`${helpId}-opening`}>Card opening date</label><span className="wallet-anniversary-help" onMouseEnter={() => setHelpOpen(true)} onMouseLeave={event => { if (!event.currentTarget.contains(document.activeElement)) setHelpOpen(false); }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setHelpOpen(false); }}><button type="button" aria-label="Account anniversary timing" aria-expanded={helpOpen} aria-controls={helpId} onFocus={() => setHelpOpen(true)} onClick={() => setHelpOpen(true)} onKeyDown={event => { if (event.key === 'Escape') setHelpOpen(false); }}><Info size={14} /></button><span id={helpId} role="note" hidden={!helpOpen}>{info.explanation}{info.source && <a href={info.source} target="_blank" rel="noreferrer">Issuer timing details ↗</a>}</span></span></div>
    <input id={`${helpId}-opening`} type="date" value={value} onChange={event => onChange(event.target.value)} />
    {info.flag && <small className="wallet-anniversary-flag">{info.flag}</small>}
    </div>{feeField}</div>
    <Disclosure className="wallet-date-override" open={anniversary ? true : undefined} label={<>Different anniversary date?</>}><div className="wallet-date-override-fields"><label>Account anniversary override<input type="date" value={anniversary} onChange={event => onAnniversaryChange(event.target.value)} /></label><small>Use the issuer-confirmed date; fee reminders stay separate.</small></div></Disclosure>
  </div>;
}
