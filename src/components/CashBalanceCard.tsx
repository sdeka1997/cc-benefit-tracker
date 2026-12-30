import { formatSavedDate } from '../utils/formatUtils';
import type { BenefitUpdateHandler } from '../utils/benefitUpdates';
import { TABS } from '../constants';
import { Disclosure } from './Disclosure';
import { useState } from 'react';
import { useDraftDate } from '../hooks/useCurrentDay';
import type { Benefit } from '../types/index';
import { allocateCashRedemption, cashAvailableOn, cashRemaining, cashSummary } from '../utils/cashBalances';
import { BenefitTile } from './BenefitTile';
import { useExpirationEditor } from '../hooks/useExpirationEditor';
import { AddWelcomeCertificates } from './AddWelcomeCertificates';
import type { WelcomeCertificateInput } from '../utils/certificates';

type Grant = Benefit & { cardId: string; cardName?: string; cardLastFour?: string; cashHistory?: Benefit[] };
interface Props {
  grants: Grant[];
  scope?: 'all' | 'expiry';
  account?: { name: string; lastFour?: string };
  onAddCash?: (input: WelcomeCertificateInput) => void;
  onUpdateBenefit: BenefitUpdateHandler;
}
const money = (value: number) => `$${value.toFixed(2)}`;

export function CashBalanceCard({ grants, scope = 'all', account, onAddCash, onUpdateBenefit }: Props) {
  const [redeeming, setRedeeming] = useState(false);
  const [amount, setAmount] = useState('');
  const { today, date, setDate, resetDate } = useDraftDate();
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const editor = useExpirationEditor();
  const summary = cashSummary(grants);
  const first = grants[0];
  const historyGrants = first?.cashHistory ?? grants;
  // Management keeps inactive grants editable. Expiry tiles stay scoped to
  // their own window, and only the active grants contribute to the headline.
  const rows = scope === 'expiry' ? grants : historyGrants.filter(grant => !grant.isHidden);
  // The tile is filtered for today. Backdated purchases can use grants that have since expired.
  const redeemable = historyGrants.filter(grant => !grant.isHidden && grant.isExpirationSet && cashRemaining(grant) > 0);
  const history = new Map<string, { amount: number; date: string; description: string }>();
  for (const grant of historyGrants) for (const usage of grant.usages) {
    const key = usage.redemptionId || usage.id;
    const existing = history.get(key);
    history.set(key, { amount: Math.round(((existing?.amount ?? 0) + usage.amount) * 100) / 100, date: usage.date, description: usage.description });
  }
  return <BenefitTile className="cash-balance-card" accountName={first?.cardName || account?.name} lastFour={first?.cardLastFour || account?.lastFour}
    emphasizeBalance balance={<>{money(summary.remaining)} <small>{scope === 'expiry' ? 'expiring' : 'available'}</small></>} title="Bilt Cash"
    caption={summary.next ? `${money(summary.nextExpiringAmount)} expires ${formatSavedDate(summary.next.expirationDate)}` : 'No unexpired balance'}>
    {error && !redeeming && <p role="alert" className="wallet-form-error">{error}</p>}
    <div className="cash-balance-tools">
    <Disclosure className="cash-monthly-balances" label={scope === 'expiry' ? 'Expiring balances' : 'Monthly balances'} count={rows.length}>
      <div className="cash-table-scroll"><table>
        <thead><tr><th>Earned</th><th>Remaining</th><th>Expires</th></tr></thead>
        <tbody>{[...rows].sort((a, b) => (a.expirationDate ?? '').localeCompare(b.expirationDate ?? '')).map(grant => {
          const available = cashAvailableOn(grant);
          const earned = grant.earnedMonth ? formatSavedDate(`${grant.earnedMonth}-01`, 'MMM yyyy', 'Recorded balance')
            : formatSavedDate(grant.issueDate, 'MMM d, yyyy', 'Recorded balance');
          return <tr key={grant.id}>
            <td>{earned}</td>
            <td>{money(cashRemaining(grant))}{!available && <small>Expired / unavailable</small>}</td>
            <td>{editor.id === grant.id ? <form className="cash-expiry-form" onSubmit={event => {
              event.preventDefault();
              try {
                editor.save(grant, updates => onUpdateBenefit(first.cardId, grant.id, updates));
                setError('');
              } catch (failure) { setError((failure as Error).message); }
            }}>
              <input type="date" required aria-label="Cash expiration" value={editor.date} onChange={e => editor.change(e.target.value)} />
              <button type="submit" className="wallet-text-button">Save</button>
              <button type="button" className="wallet-text-button" onClick={editor.cancel}>Cancel</button>
            </form> : <button type="button" className="cash-expiry-button"
              aria-label={`Edit cash expiration for ${grant.earnedMonth || grant.issueDate || grant.id}`}
              onClick={() => { editor.begin(grant); setError(''); }}>
              {grant.isExpirationSet ? formatSavedDate(grant.expirationDate) : 'Date needed'}
            </button>}</td>
          </tr>;
        })}</tbody>
      </table></div>
    </Disclosure>
    <div className="cash-balance-actions">
      {scope === 'expiry' && <a className="wallet-text-button" href={`#${TABS.CARDS}`}>Manage Bilt Cash</a>}
      {scope === 'all' && redeemable.length > 0 && <button type="button" className="wallet-text-button cash-redeem-button" aria-expanded={redeeming} onClick={() => { setRedeeming(!redeeming); setError(''); }}>Redeem cash</button>}
      {scope === 'all' && onAddCash && <AddWelcomeCertificates types={['bilt_cash']} onAdd={onAddCash} />}
    </div>
    </div>
    {scope === 'all' && history.size > 0 && <Disclosure className="cash-redemption-history" label="Redemptions" count={history.size}>{[...history.entries()].sort(([, a], [, b]) => b.date.localeCompare(a.date)).map(([id, redemption]) => <div className="cash-history-row" key={id}><span>{money(redemption.amount)} · {redemption.description}<small>{formatSavedDate(redemption.date, 'MMM d, yyyy', 'Invalid date — review')}</small></span><button type="button" className="wallet-text-button" onClick={() => { try {
      const changes = historyGrants.flatMap(grant => {
        const usages = grant.usages.filter(usage => (usage.redemptionId || usage.id) !== id);
        return usages.length === grant.usages.length ? [] : [{ benefitId: grant.id, updates: { usages } }];
      });
      if(changes.length)onUpdateBenefit(first.cardId,changes[0].benefitId,changes[0].updates,changes.slice(1));
      setError('');
    } catch(failure){setError((failure as Error).message);} }}>Undo</button></div>)}</Disclosure>}
    {redeeming && <form className="cash-redemption-form" onSubmit={event => {
      event.preventDefault(); setError('');
      try {
        const allocations = allocateCashRedemption(redeemable, Number(amount), date, description);
        const changes = allocations.map(allocation => {
          const grant = redeemable.find(item => item.id === allocation.benefitId)!;
          return { benefitId: grant.id, updates: { usages: [...grant.usages, allocation.usage] } };
        });
        if (!changes.length) throw new Error('Enter a positive amount to the nearest cent.');
        onUpdateBenefit(first.cardId, changes[0].benefitId, changes[0].updates, changes.slice(1));
        setAmount(''); setDescription(''); resetDate(); setRedeeming(false);
      } catch (failure) { setError((failure as Error).message); }
    }}><div className="cash-redemption-fields"><label>Amount<input type="number" min="0.01" step="0.01" required value={amount} onChange={e => setAmount(e.target.value)} /></label><label>Redeemed on<input type="date" required max={today} value={date} onChange={e => setDate(e.target.value)} /></label><label>Note<input value={description} onChange={e => setDescription(e.target.value)} placeholder="e.g. Hotel booking" /></label></div><p>Uses the balance expiring soonest first.</p>{error && <p role="alert">{error}</p>}<div className="wallet-editor-actions"><button type="submit" className="btn btn-primary">Save redemption</button><button type="button" className="wallet-text-button" onClick={() => { setRedeeming(false); resetDate(); setAmount(''); setDescription(''); }}>Cancel</button></div></form>}
  </BenefitTile>;
}
