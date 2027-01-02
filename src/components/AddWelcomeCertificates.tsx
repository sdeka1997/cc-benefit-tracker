import { ENTRY_LIMITS } from '../constants';
import { CERTIFICATE_TYPES } from '../data/certificateTypes';
import { Disclosure } from './Disclosure';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { WelcomeCertificateInput } from '../utils/certificates';
import { feeDateToISO } from '../utils/annualFeeDate';

type AwardType = NonNullable<WelcomeCertificateInput['type']>;
export function AddWelcomeCertificates({ onAdd, types = ['free_night', 'nightly_upgrade'] }: { onAdd: (input: WelcomeCertificateInput) => void; types?: AwardType[] }) {
  const [adding, setAdding] = useState(false);
  const [type, setType] = useState<AwardType>(types[0]);
  const [quantity, setQuantity] = useState('1');
  const [pointLimit, setPointLimit] = useState('');
  const [expiry, setExpiry] = useState('');
  const [issuedOn, setIssuedOn] = useState('');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  return <div className="wallet-add-certificates">
    {!adding && <button type="button" className="wallet-text-button" onClick={() => { setAdding(true); setSaved(false); }}><Plus size={14} /> Add certificates</button>}
    {adding && <form className="wallet-certificate certificate-add-form" onSubmit={event => {
      event.preventDefault();
      if (!feeDateToISO(expiry)) return;
      try {
      onAdd({ quantity: Number(quantity), ...(type === 'free_night' ? { pointLimit: Number(pointLimit) } : {}), issueDate: issuedOn || undefined, type, expirationDate: expiry });
      setError(''); setSaved(true); setAdding(false);
      } catch (failure) { setError((failure as Error).message); }
    }}>
      {error && <p className="wallet-form-error" role="alert">{error}</p>}
      {types.length > 1 && <label className="certificate-type-field">Award type<select value={type} onChange={event => setType(event.target.value as AwardType)}>{types.map(type=><option key={type} value={type}>{CERTIFICATE_TYPES[type].label}</option>)}</select></label>}
      <div className={`certificate-fields ${type !== 'free_night' ? 'certificate-fields-no-points' : ''}`}>
        <label>Quantity<input type="number" min={1} max={ENTRY_LIMITS.certificates} step={1} required value={quantity} onChange={event => { setQuantity(event.target.value); setSaved(false); }} /></label>
        {type === 'free_night' && <label>Points per night<input type="number" min={1} step={1} required placeholder="e.g. 50,000" value={pointLimit} onChange={event => { setPointLimit(event.target.value); setSaved(false); }} /></label>}
        <label>Expires<input type="date" required value={expiry} onChange={event => { setExpiry(event.target.value); setSaved(false); }} /></label>
      </div>
      <Disclosure className="certificate-issue-date" label={<>Add issuance date (optional)</>}><label>Issued on<input type="date" max={expiry || undefined} value={issuedOn} onChange={e => setIssuedOn(e.target.value)} /></label></Disclosure>
      <div className="certificate-form-footer"><p>{type.startsWith('companion') ? 'Record only issued awards. Use the expiration shown in Atmos.' : 'Use the limit and expiration shown in Marriott.'}</p><div className="wallet-editor-actions"><button type="submit" className="btn btn-primary">{`Add ${quantity === '1' ? 'certificate' : 'certificates'}`}</button><button type="button" className="btn btn-outline" onClick={() => setAdding(false)}>Cancel</button></div></div>
    </form>}
    {saved && <p role="status" className="certificate-save-status">{`Added ${quantity} ${Number(quantity) === 1 ? 'certificate' : 'certificates'}.`}</p>}
  </div>;
}
