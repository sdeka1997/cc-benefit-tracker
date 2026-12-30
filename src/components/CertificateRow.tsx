import { useState, type ReactNode } from 'react';
import { useExpirationEditor } from '../hooks/useExpirationEditor';
import type { Benefit } from '../types/index';
import type { BenefitUpdateHandler } from '../utils/benefitUpdates';

interface Props {
  certificate: Benefit;
  cardId: string;
  title: string;
  caption: string;
  used?: boolean;
  children?: ReactNode;
  onUpdateBenefit: BenefitUpdateHandler;
}

/** Tracker and wallet edit the same certificate record, including after expiry. */
export function CertificateRow({ certificate, cardId, title, caption, used, children, onUpdateBenefit }: Props) {
  const editor = useExpirationEditor();
  const [error, setError] = useState('');
  return <div className={`certificate-individual ${used ? 'used' : ''}`} data-certificate-id={certificate.id}>
    <div className="certificate-individual-info"><strong>{title}</strong><span>{caption}</span></div>
    <div className="certificate-individual-actions">
      {children}
      <button type="button" className="wallet-text-button" aria-label={`Edit expiration for ${title}`}
        onClick={() => { editor.begin(certificate); setError(''); }}>Edit date</button>
    </div>
    {editor.id === certificate.id && <form className="certificate-expiry-form" onSubmit={event => {
      event.preventDefault();
      try {
        editor.save(certificate, updates => onUpdateBenefit(cardId, certificate.id, updates));
        setError('');
      } catch (failure) { setError((failure as Error).message); }
    }}>
      <label>Expiration<input type="date" required value={editor.date} onChange={event => editor.change(event.target.value)} /></label>
      <button type="submit" className="btn btn-primary">Save</button>
      <button type="button" className="wallet-text-button" onClick={() => { editor.cancel(); setError(''); }}>Cancel</button>
    </form>}
    {error && <p role="alert" className="wallet-form-error">{error}</p>}
  </div>;
}
