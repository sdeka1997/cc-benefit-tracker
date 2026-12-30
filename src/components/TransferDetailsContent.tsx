import { Disclosure } from './Disclosure';
import { ArrowRight, Check, ExternalLink } from 'lucide-react';
import { TRANSFER_PROGRAMS, TRANSFERS_VERIFIED_ON } from '../data/transferPartners';
import { VALUE_SOURCES } from '../data/transferValues';
import { effectiveRatio, ratioLabel, receivedPoints, requiredPoints, transferRules } from '../utils/transferUtils';
import { assessTransferValue, estimateTransferValue, valueRangeLabel } from '../utils/transferValueUtils';
import type { TransferPartner, TransferPreferences, TransferRoute } from '../types/transfers';

interface Props {
  partner: TransferPartner;
  route: TransferRoute;
  preferences: TransferPreferences;
  date: string;
  amount: number;
  mode: 'send' | 'receive';
  readOnly: boolean;
  onChooseTier: (change: Partial<TransferPreferences>) => void;
}
const number = (value: number) => value.toLocaleString('en-US');
const dateLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function TransferDetailsContent({ partner, route, preferences, date, amount, mode, readOnly, onChooseTier }: Props) {
  const program = TRANSFER_PROGRAMS.find(item => item.id === route.program)!;
  const selectedRatio = effectiveRatio(route, date, preferences);
  const rules = transferRules(route.program, preferences, partner.id);
  const value = assessTransferValue(partner.id, selectedRatio);
  const estimate = estimateTransferValue(partner.id, selectedRatio);
  const sources = route.sources ?? program.sources;
  const tiers = route.alternateRatio ? route.program === 'citi' ? [
    { title: 'Strata Elite · Strata Premier', more: 'Also Prestige and AT&T Access More', preference: { citi: 'premium' } as Partial<TransferPreferences>, selected: preferences.citi === 'premium' },
    { title: 'Strata · Double Cash · Custom Cash', more: 'Also ThankYou Preferred and other eligible ThankYou cards', preference: { citi: 'standard' } as Partial<TransferPreferences>, selected: preferences.citi === 'standard' },
  ] : [
    { title: 'Sapphire Preferred · Ink Business Preferred', more: 'Also legacy Ink Plus', preference: { chase: 'preferred' } as Partial<TransferPreferences>, selected: preferences.chase === 'preferred' },
    { title: 'Sapphire Reserve · Reserve for Business', more: '1:1 Hyatt transfers retained', preference: { chase: 'reserve' } as Partial<TransferPreferences>, selected: preferences.chase === 'reserve' },
  ] : [];
  const example = selectedRatio ? mode === 'send'
    ? `${number(amount)} ${program.currency} → ${number(receivedPoints(amount, selectedRatio))} ${partner.currency}`
    : rules ? `Send ${number(requiredPoints(amount, selectedRatio, rules))} ${program.currency} for at least ${number(amount)} ${partner.currency}`
      : 'Confirm transfer increments with the issuer.' : 'This direct transfer is no longer available.';

  return <>
    <p className="transfer-detail-path">{program.name} · {program.currency} <ArrowRight size={14} aria-hidden="true" /></p>
    <h2 id="transfer-detail-title">{partner.name}</h2>
    <div className="transfer-detail-summary">
      <strong>{selectedRatio ? ratioLabel(selectedRatio) : 'Transfers ended'}</strong>
      <div><p>{example}</p><small>Rate on {dateLabel(date)}</small></div>
    </div>

    {tiers.length > 0 ? <div className="transfer-tier-section">
      <h3>Which card do you have?</h3>
      <p className="transfer-tier-explainer">Each row shows what 10,000 {program.currency} becomes.{readOnly ? ' Using the tier from your saved cards.' : ' Select your card group.'}</p>
      <div className="transfer-tier-list">{tiers.map(tier => {
        const tierRate = effectiveRatio(route, date, { ...preferences, ...tier.preference });
        return <button key={tier.title} className={`transfer-tier-row ${tier.selected ? 'selected' : ''}`} disabled={readOnly} aria-pressed={tier.selected} onClick={() => onChooseTier(tier.preference)}>
          <span className="transfer-tier-check">{tier.selected && <Check size={13} aria-hidden="true" />}</span>
          <span className="transfer-tier-cards"><strong>{tier.title}</strong><small>{tier.more}</small></span>
          <span className="transfer-tier-result"><strong>{tierRate ? ratioLabel(tierRate) : 'Unavailable'}</strong><small>{tierRate ? `${number(receivedPoints(10000, tierRate))} ${partner.currency}` : 'No direct transfer'}</small></span>
        </button>;
      })}</div>
    </div> : null}

    {selectedRatio && <div className={`transfer-value-summary value-${value.tone}`}>
      <span className="transfer-value-dot" aria-hidden="true" />
      <div><strong>{value.label}</strong><p>{value.reason}</p></div>
    </div>}

    {value.guidance && selectedRatio && <Disclosure className="transfer-disclosure" label={<>Why this value rating?</>}>
      <p>{value.guidance.watch}</p>
      {value.tone === 'high' && value.guidance.strongValueCase && <p>{value.guidance.strongValueCase}</p>}
      <p>This rating judges redemption value at this transfer ratio, without promotional bonuses. Search convenience alone does not earn a strong rating. Compare the actual cash price minus mandatory award charges against the bank points needed and your card’s other booking options.</p>
      <ul className="transfer-source-list">{value.guidance.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title}<ExternalLink size={12} aria-hidden="true" /></a></li>)}</ul>
      <p>Value review: Dec 24, 2026. Published rules and reporting were reviewed; live award-seat availability was not measured.</p>
    </Disclosure>}

    {estimate.evidence && estimate.low !== null && estimate.high !== null && selectedRatio && <Disclosure className="transfer-disclosure" label={<>Published value estimates · {valueRangeLabel(estimate.low, estimate.high)} / bank point</>}>
      <p>These benchmarks measure different booking samples. Their spread is not a confidence interval, a quote for your trip or the basis of the color rating.</p>
      {estimate.evidence.note && <p>{estimate.evidence.note}</p>}
      <ul className="transfer-value-sources">{estimate.evidence.observations.map(item => <li key={item.source}><a href={VALUE_SOURCES[item.source].url} target="_blank" rel="noreferrer">{VALUE_SOURCES[item.source].title} <ExternalLink size={11} aria-hidden="true" /></a><span>{item.cents.toFixed(2)}¢ / partner point</span></li>)}</ul>
      {estimate.evidence.observations.some(item => item.source === 'awardwallet') && <p className="transfer-attribution">Point and mile values are calculated and managed by <a href={VALUE_SOURCES.awardwallet.url} target="_blank" rel="noreferrer">AwardWallet</a>.</p>}
    </Disclosure>}

    {route.changes?.some(change => change.date > date) && <div className="transfer-upcoming-detail">{route.changes.filter(change => change.date > date).map(change => <p key={change.date}><strong>From {dateLabel(change.date)}: {change.after ? ratioLabel(change.after) : 'Transfers end'}.</strong> {change.description}</p>)}</div>}

    <Disclosure className="transfer-disclosure" label={<>Transfer rules & notes</>}>
      {!tiers.length && <p>{program.access}</p>}
      {rules ? <p>Minimum {number(rules.minimum)} {program.currency}; increments of {number(rules.increment)}.</p> : <p>{route.program === 'capital-one' ? 'At least 1,000 miles required. Partner-specific increments need confirmation.' : 'Confirm partner-specific minimums and increments with the issuer.'}</p>}
      {mode === 'send' && rules && selectedRatio && (amount < rules.minimum || amount % rules.increment !== 0) && <p className="transfer-inline-warning">The example amount does not meet this minimum or increment.</p>}
      {route.notes && <p>{route.notes}</p>}
      {tiers.length > 0 && <p>{program.access}</p>}
      {partner.family === 'Avios' && <p>Moving Avios between linked airline accounts is a separate step with its own rules.</p>}
      {partner.family === 'Virgin Points' && <p>Virgin Red and Flying Club share Virgin Points when linked.</p>}
      <p>Confirm award availability before transferring. Transfers are generally irreversible.</p>
    </Disclosure>

    {(route.changes?.length || route.addedOn) ? <Disclosure className="transfer-disclosure" label={<>Change history</>}>
      {route.addedOn && <p><strong>{dateLabel(route.addedOn)}:</strong> Direct transfers added.</p>}
      {route.changes?.map(change => <p key={change.date}><strong>{dateLabel(change.date)}:</strong> {change.before ? ratioLabel(change.before) : 'Unavailable'} → {change.after ? ratioLabel(change.after) : 'Transfers ended'}. {change.description}</p>)}
    </Disclosure> : null}

    <Disclosure className="transfer-disclosure" label="Transfer evidence & sources" count={sources.length}>
      <p>Transfer rates reviewed {dateLabel(TRANSFERS_VERIFIED_ON)} · US programs</p>
      <ul className="transfer-source-list">{sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title}<ExternalLink size={12} aria-hidden="true" /></a></li>)}</ul>
    </Disclosure>
  </>;
}
