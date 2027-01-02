import { formatSavedDate } from '../utils/formatUtils';
import type { BenefitUpdateHandler } from '../utils/benefitUpdates';
import { TABS } from '../constants';
import { Disclosure } from './Disclosure';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useDraftDate } from '../hooks/useCurrentDay';
import type { Benefit } from '../types/index';
import { allocateCashRedemption, cashAvailableOn, cashExpiryGroups, cashRemaining, cashSummary } from '../utils/cashBalances';
import { BenefitTile } from './BenefitTile';
import { useExpirationEditor } from '../hooks/useExpirationEditor';

type Grant = Benefit & { cardId: string; cardName?: string; cardLastFour?: string; cashHistory?: Benefit[] };
interface Props {
  grants: Grant[];
  scope?: 'all' | 'expiry';
  account?: { name: string; lastFour?: string };
  onSetCashBalance?: (month: string, amount: number) => void;
  onUpdateBenefit: BenefitUpdateHandler;
}
const money = (value: number) => `$${value.toFixed(2)}`;
const months = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1).padStart(2, '0'),
  label: new Intl.DateTimeFormat('en', { month: 'long' }).format(new Date(2027, index, 1)),
}));

export function CashBalanceCard({ grants, scope = 'all', account, onSetCashBalance, onUpdateBenefit }: Props) {
  const [redeeming, setRedeeming] = useState(false);
  const [amount, setAmount] = useState('');
  const { today, date, setDate, resetDate } = useDraftDate();
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [balanceDraft, setBalanceDraft] = useState<{ row?: string; month: string; year: string; amount: string } | null>(null);
  const [balanceError, setBalanceError] = useState('');
  const [savedBalance, setSavedBalance] = useState('');
  const editor = useExpirationEditor();
  const summary = cashSummary(grants);
  const first = grants[0];
  const historyGrants = first?.cashHistory ?? grants;
  // Management keeps inactive grants editable. Expiry tiles stay scoped to
  // their own window, and only the active grants contribute to the headline.
  const rows = cashExpiryGroups(scope === 'expiry' ? grants : historyGrants.filter(grant => !grant.isHidden), scope === 'all');
  const currentMonth = today.slice(0, 7);
  const currentYear = today.slice(0, 4);
  const openBalance = (month?: string, balance?: number) => {
    setBalanceDraft({
      row: month,
      month: month?.slice(5) ?? '',
      year: month?.slice(0, 4) ?? currentYear,
      amount: balance?.toFixed(2) ?? '',
    });
    setSavedBalance('');
    setBalanceError('');
    setError('');
    setRedeeming(false);
    editor.cancel();
  };
  const cancelBalance = () => {
    setBalanceDraft(null);
    setBalanceError('');
  };
  const saveBalance = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!balanceDraft || !onSetCashBalance) return;
    try {
      if (!balanceDraft.amount.trim()) throw new Error('Enter the balance shown in Bilt.');
      const month = `${balanceDraft.year}-${balanceDraft.month}`;
      const amount = Number(balanceDraft.amount);
      onSetCashBalance(month, amount);
      setSavedBalance(`${formatSavedDate(`${month}-01`, 'MMM yyyy')} balance saved.`);
      cancelBalance();
    } catch (failure) { setBalanceError((failure as Error).message); }
  };
  const balanceInput = balanceDraft && <input type="number" inputMode="decimal" min="0" step="0.01" required
    autoFocus={Boolean(balanceDraft.row)} aria-label="Balance shown in Bilt" value={balanceDraft.amount}
    onChange={event => setBalanceDraft({ ...balanceDraft, amount: event.target.value })} />;
  const balanceActions = <div className="wallet-editor-actions">
    <button type="submit" className="btn btn-primary">Save</button>
    <button type="button" className="wallet-text-button" onClick={cancelBalance}>Cancel</button>
  </div>;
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
        <thead><tr><th>Expires</th><th>Remaining</th></tr></thead>
        <tbody>{rows.map(members => {
          const firstGrant = members[0];
          const month = firstGrant.isExpirationSet ? firstGrant.expirationDate?.slice(0, 7) : undefined;
          const monthLabel = month ? formatSavedDate(`${month}-01`, 'MMM yyyy', 'Date needed') : 'Date needed';
          const available = members.filter(member => cashAvailableOn(member));
          const remaining = (available.length ? available : members).reduce((cents, member) => cents + Math.round(cashRemaining(member) * 100), 0) / 100;
          return <tr key={month && scope === 'all' ? month : firstGrant.id}>
            <td>{cashExpiryGroups(members).map(([grant, ...others]) => {
              const target = { ...grant, id: JSON.stringify([grant, ...others].map(member => member.id).sort()) };
              const expiration = grant.isExpirationSet ? formatSavedDate(grant.expirationDate) : 'Date needed';
              const expired = grant.isExpirationSet && grant.expirationDate && grant.expirationDate.slice(0, 10) < today;
              return <div key={target.id}>{editor.id === target.id ? <form className="cash-expiry-form" onSubmit={event => {
                event.preventDefault();
                try {
                  editor.save(target, updates => onUpdateBenefit(first.cardId, grant.id, updates,
                    others.map(member => ({ benefitId: member.id, updates }))));
                  setError('');
                } catch (failure) { setError((failure as Error).message); }
              }}>
                <input type="date" required aria-label="Cash expiration" value={editor.date} onChange={event => editor.change(event.target.value)} />
                <button type="submit" className="wallet-text-button">Save</button>
                <button type="button" className="wallet-text-button" onClick={editor.cancel}>Cancel</button>
              </form> : <>
                <button type="button" className="cash-expiry-button" aria-label={`Edit cash expiration for ${expiration}`}
                  onClick={() => { cancelBalance(); editor.begin(target); setError(''); }}>{expiration}</button>
                {expired && <small>Expired</small>}
              </>}</div>;
            })}</td>
            <td>{balanceDraft && month && balanceDraft.row === month
              ? <form className="cash-balance-form cash-inline-balance" onSubmit={saveBalance}>
                {balanceInput}
                {balanceActions}
                {balanceError && <small role="alert" className="wallet-form-error">{balanceError}</small>}
              </form>
              : <>
                {scope === 'all' && onSetCashBalance && month && month >= currentMonth && available.length > 0
                  ? <button type="button" className="cash-amount-button" aria-label={`Set balance for ${monthLabel}`} onClick={() => openBalance(month, remaining)}>{money(remaining)}</button>
                  : money(remaining)}
              </>}
            </td>
          </tr>;
        })}</tbody>
      </table></div>
    </Disclosure>
    <div className="cash-balance-actions">
      {scope === 'expiry' && <a className="wallet-text-button" href={`#${TABS.CARDS}`}>Manage Bilt Cash</a>}
      {scope === 'all' && onSetCashBalance && <button type="button" className="wallet-text-button cash-redeem-button"
        aria-expanded={Boolean(balanceDraft && !balanceDraft.row)}
        onClick={() => balanceDraft && !balanceDraft.row ? cancelBalance() : openBalance()}>+ Add month</button>}
      {scope === 'all' && redeemable.length > 0 && <button type="button" className="wallet-text-button cash-redeem-button" aria-expanded={redeeming}
        onClick={() => { setRedeeming(!redeeming); cancelBalance(); editor.cancel(); setSavedBalance(''); setError(''); }}>Redeem cash</button>}
      {savedBalance && <p role="status" className="certificate-save-status">{savedBalance}</p>}
    </div>
    </div>
    {balanceDraft && !balanceDraft.row && <form className="cash-redemption-form cash-balance-form" onSubmit={saveBalance}>
      <div className="cash-new-month-fields">
        <label>Expires in<select required value={balanceDraft.month} onChange={event => setBalanceDraft({ ...balanceDraft, month: event.target.value })}>
          <option value="">Pick a month</option>
          {months.map(month => <option key={month.value} value={month.value}
            disabled={`${balanceDraft.year}-${month.value}` < currentMonth && balanceDraft.year.length === 4}>{month.label}</option>)}
        </select></label>
        <label>Year<input type="number" inputMode="numeric" min={currentYear} max="9999" required value={balanceDraft.year}
          onChange={event => setBalanceDraft({ ...balanceDraft, year: event.target.value })} /></label>
        <label>Balance shown in Bilt{balanceInput}</label>
      </div>
      {balanceError && <p role="alert" className="wallet-form-error">{balanceError}</p>}
      {balanceActions}
    </form>}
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
    {scope === 'all' && history.size > 0 && <Disclosure className="cash-redemption-history" label="Redemptions" count={history.size}>{[...history.entries()].sort(([, a], [, b]) => b.date.localeCompare(a.date)).map(([id, redemption]) => <div className="cash-history-row" key={id}><span>{money(redemption.amount)} · {redemption.description}<small>{formatSavedDate(redemption.date, 'MMM d, yyyy', 'Invalid date — review')}</small></span><button type="button" className="wallet-text-button" onClick={() => { try {
      const changes = historyGrants.flatMap(grant => {
        const usages = grant.usages.filter(usage => (usage.redemptionId || usage.id) !== id);
        return usages.length === grant.usages.length ? [] : [{ benefitId: grant.id, updates: { usages } }];
      });
      if(changes.length)onUpdateBenefit(first.cardId,changes[0].benefitId,changes[0].updates,changes.slice(1));
      setError('');
    } catch(failure){setError((failure as Error).message);} }}>Undo</button></div>)}</Disclosure>}
  </BenefitTile>;
}
