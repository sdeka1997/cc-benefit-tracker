import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowRightLeft, CalendarDays, Check, ChevronRight, ExternalLink, Info, Plane, Search, TrainFront, X, Building2 } from 'lucide-react';
import { TRANSFER_PARTNERS, TRANSFER_PROGRAMS, TRANSFERS_VERIFIED_ON } from '../data/transferPartners';
import { localDateString, ratioLabel, receivedPoints, recognizedProgram, requiredPoints, transferRules, walletPreferences, transferRateOptions } from '../utils/transferUtils';
import type { CreditCard } from '../types/index';
import type { PartnerCategory, ProgramId, TransferPartner, TransferPreferences, TransferRoute } from '../types/transfers';
import { TransferDetailsContent } from './TransferDetailsContent';
import { VALUE_SOURCES } from '../data/transferValues';
import { TRANSFER_VALUE_GUIDANCE, VALUE_LABELS } from '../data/transferGuidance';
import { assessTransferValue } from '../utils/transferValueUtils';
import '../styles/transfers.css';

const number = (value: number) => value.toLocaleString('en-US');
const dateLabel = (date: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${date}T12:00:00`));
const categoryIcon = { Airline: Plane, Hotel: Building2, Rail: TrainFront };
const initialPreferences: TransferPreferences = { chase: 'preferred', citi: 'premium', bilt: 'blue' };

interface Selection { partner: TransferPartner; route: TransferRoute }
interface Props { cards: CreditCard[]; signedIn: boolean }

export function TransferPartners({ cards, signedIn }: Props) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<PartnerCategory | 'All'>('All');
  const [programs, setPrograms] = useState<ProgramId[]>(TRANSFER_PROGRAMS.map(program => program.id));
  const [onlyMine, setOnlyMine] = useState(false);
  const [preferences, setPreferences] = useState(initialPreferences);
  const today = localDateString();
  const [asOf, setAsOf] = useState(today < TRANSFERS_VERIFIED_ON ? TRANSFERS_VERIFIED_ON : today);
  const [amountInput, setAmountInput] = useState('10000');
  const [mode, setMode] = useState<'send' | 'receive'>('send');
  const [calculatorDraft, setCalculatorDraft] = useState({ amount: amountInput, mode, bilt: preferences.bilt });
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [calculatorEnabled, setCalculatorEnabled] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [showMethod, setShowMethod] = useState(false);
  const calculatorRef = useRef<HTMLDivElement>(null);
  const calculatorButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const methodRef = useRef<HTMLDialogElement>(null);
  const amount = Math.min(1000000000, Math.max(0, Math.floor(Number(amountInput) || 0)));
  const detected = new Set(cards.map(recognizedProgram).filter((id): id is ProgramId => id !== null));
  const activePreferences = onlyMine ? { ...preferences, ...walletPreferences(cards) } : preferences;
  const visiblePrograms = TRANSFER_PROGRAMS.filter(program => programs.includes(program.id) && (!onlyMine || detected.has(program.id)));
  const visiblePartners = TRANSFER_PARTNERS.filter(partner => {
    if (category !== 'All' && partner.category !== category) return false;
    if (!`${partner.name} ${partner.currency} ${partner.family ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return partner.routes.some(route => visiblePrograms.some(program => program.id === route.program)
      && (!route.addedOn || route.addedOn <= asOf));
  });
  const futureChanges = TRANSFER_PARTNERS.flatMap(partner => partner.routes.flatMap(route => (route.changes ?? []).filter(change => change.date > asOf).map(change => ({ partner, route, change }))));

  useEffect(() => {
    let previousDay = localDateString();
    const timer = window.setInterval(() => {
      const nextDay = localDateString();
      if (nextDay !== previousDay) {
        const oldDay = previousDay;
        setAsOf(value => value === oldDay ? nextDay : value);
        previousDay = nextDay;
      }
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (selection && dialog && !dialog.open) dialog.showModal();
    if (!selection && dialog?.open) dialog.close();
  }, [selection]);

  useEffect(() => {
    const dialog = methodRef.current;
    if (showMethod && dialog && !dialog.open) dialog.showModal();
    if (!showMethod && dialog?.open) dialog.close();
  }, [showMethod]);

  useLayoutEffect(() => {
    if (!calculatorOpen) return;
    const positionCalculator = () => {
      const panel = calculatorRef.current;
      const button = calculatorButtonRef.current;
      if (!panel || !button) return;
      if (window.matchMedia('(max-width: 600px)').matches) {
        panel.style.removeProperty('top');
        panel.style.removeProperty('left');
        return;
      }
      const anchor = button.getBoundingClientRect();
      const box = panel.getBoundingClientRect();
      panel.style.left = `${Math.max(12, Math.min(window.innerWidth - box.width - 12, anchor.right - box.width))}px`;
      const below = anchor.bottom + 8;
      const above = anchor.top - box.height - 8;
      panel.style.top = `${below + box.height <= window.innerHeight - 12 ? below : Math.max(12, above)}px`;
    };
    positionCalculator();
    window.addEventListener('resize', positionCalculator);
    window.addEventListener('scroll', positionCalculator, true);
    return () => {
      window.removeEventListener('resize', positionCalculator);
      window.removeEventListener('scroll', positionCalculator, true);
    };
  }, [calculatorOpen, visiblePrograms.length]);

  const resetFilters = () => {
    setSearch(''); setCategory('All'); setPrograms(TRANSFER_PROGRAMS.map(program => program.id)); setOnlyMine(false);
  };
  const toggleProgram = (id: ProgramId) => setPrograms(previous => previous.includes(id) ? previous.filter(program => program !== id) : [...previous, id]);

  const rateCell = (partner: TransferPartner, programId: ProgramId) => {
    const route = partner.routes.find(item => item.program === programId);
    if (!route || (route.addedOn && route.addedOn > asOf)) return <span className="transfer-unavailable" aria-label="No direct transfer">—</span>;
    const options = transferRateOptions(route, asOf, activePreferences, onlyMine);
    const split = options.length > 1;
    const upcoming = route.changes?.find(change => change.date > asOf);
    const hasRate = options.some(option => option.ratio);
    const badge = upcoming ? `Changes ${dateLabel(upcoming.date).split(',')[0]}` : route.addedOn && asOf >= route.addedOn && (new Date(`${asOf}T12:00:00`).getTime() - new Date(`${route.addedOn}T12:00:00`).getTime()) / 86400000 <= 60 ? 'New partner' : route.changes?.length && hasRate ? 'Rate changed' : null;
    const dateBadge = badge && <span className={`transfer-badge ${upcoming ? 'amber' : badge === 'New partner' ? 'green' : 'blue'}`}>{upcoming && <CalendarDays size={10} aria-hidden="true" />}{badge}</span>;
    const buttons = options.map(option => {
      const value = option.ratio;
      const rules = transferRules(programId, option.preferences, partner.id);
      const output = value ? (mode === 'send' ? receivedPoints(amount, value) : rules ? requiredPoints(amount, value, rules) : null) : null;
      const assessment = assessTransferValue(partner.id, value);
      return <button key={option.label || 'shared'} className={`transfer-rate ${split ? 'transfer-rate-tier' : ''} ${upcoming ? 'has-change' : ''} ${!value ? 'has-ended' : `value-${assessment.tone}`}`} onClick={() => { if (!onlyMine) setPreferences(option.preferences); setSelection({ partner, route }); }} aria-label={`${partner.name}, ${TRANSFER_PROGRAMS.find(p => p.id === programId)?.name}${option.label ? `, ${option.label}` : ''}: ${value ? ratioLabel(value) : 'transfers ended'}${calculatorEnabled && output !== null ? `, ${number(output)} ${mode === 'send' ? partner.currency : 'source points needed'}` : ''}${badge ? `, ${badge}` : ''}${value ? `, ${assessment.label}` : ''}. View details.`}>
        {option.label && <span className="transfer-rate-card-group" title={option.cards}>{option.label}</span>}
        <span className="transfer-ratio">{value ? ratioLabel(value) : 'Ended'} <ChevronRight size={12} aria-hidden="true" /></span>
        {calculatorEnabled && value && <span className="transfer-output">{output === null ? 'Check increments' : number(output)}{mode === 'receive' && output !== null ? ' needed' : ''}</span>}
        {!split && dateBadge}
      </button>;
    });
    return split ? <div className="transfer-rate-pair">{buttons}{dateBadge}</div> : buttons[0];
  };

  return (
    <section className={`transfers ${calculatorEnabled ? 'calculator-open' : ''}`} aria-label="Transfer partner explorer">
      <div className="transfer-hero">
        <div>
          <h2><ArrowRightLeft size={22} aria-hidden="true" /> Transfer partners</h2>
          <p>{TRANSFER_PROGRAMS.length} rewards programs · Airlines, hotels & rail</p>
        </div>
        <div className="transfer-hero-bottom">
          <button className="transfer-source-link" onClick={() => setShowMethod(true)}><Check size={13} aria-hidden="true" /> Researched {dateLabel(TRANSFERS_VERIFIED_ON)} <Info size={13} aria-hidden="true" /></button>
        </div>
      </div>

      {futureChanges.length > 0 && <div className="transfer-change-banner"><CalendarDays size={19} aria-hidden="true" /><p><strong>Bilt → Hyatt changes {dateLabel('2027-01-01')}.</strong> 10,000 Bilt points will become 7,500 Hyatt points instead of 10,000.</p><button onClick={() => setSelection({ partner: futureChanges[0].partner, route: futureChanges[0].route })}>See change <ArrowRight size={14} aria-hidden="true" /></button></div>}
      {asOf > today && <p className="transfer-preview-note">Previewing known rates for {dateLabel(asOf)}. Includes announced changes; future unannounced changes aren’t predicted. <button onClick={() => setAsOf(today < TRANSFERS_VERIFIED_ON ? TRANSFERS_VERIFIED_ON : today)}>Back to current rates</button></p>}

      <div className="transfer-filter-bar">
        <label className="transfer-search"><Search size={17} aria-hidden="true" /><span className="sr-only">Search partners or currencies</span><input type="search" placeholder="Search partners or currencies…" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <div className="transfer-category-filter" role="group" aria-label="Partner category">{(['All', 'Airline', 'Hotel', 'Rail'] as const).map(item => <button key={item} className={category === item ? 'selected' : ''} aria-pressed={category === item} onClick={() => setCategory(item)}>{item === 'All' ? 'All partners' : item === 'Airline' ? 'Airlines' : item === 'Hotel' ? 'Hotels' : 'Rail'}</button>)}</div>
      </div>
      <div className="transfer-program-filter" role="group" aria-label="Rewards programs">{TRANSFER_PROGRAMS.map(program => <button key={program.id} className={programs.includes(program.id) ? 'selected' : ''} aria-pressed={programs.includes(program.id)} onClick={() => toggleProgram(program.id)}><span className="transfer-program-dot" style={{ background: program.color }} />{program.name}{programs.includes(program.id) && <Check size={12} aria-hidden="true" />}</button>)}</div>
      <div className="transfer-result-bar">
        <span role="status" aria-live="polite">{visiblePartners.length} {visiblePartners.length === 1 ? 'partner' : 'partners'} <span className="transfer-result-muted">· {visiblePrograms.length} programs</span></span>
        <div><label title={signedIn ? 'Recognized active rewards cards in your profile' : 'Sign in to filter using your saved cards'}><input type="checkbox" checked={onlyMine} disabled={!signedIn} onChange={event => setOnlyMine(event.target.checked)} /> My cards</label></div>
      </div>
      <div className="transfer-table-tools">
      <div className="transfer-value-legend" aria-label="Transfer value guide">
        <span>Value guide</span>
        {(['high', 'mixed', 'low', 'unrated'] as const).map(tone => <button key={tone} onClick={() => setShowMethod(true)} title="How the transfer value guide works"><span className={`transfer-value-dot value-${tone}`} aria-hidden="true" />{VALUE_LABELS[tone]}</button>)}
        <button className="transfer-value-method" onClick={() => setShowMethod(true)} aria-label="Value guide methodology"><Info size={13} aria-hidden="true" /></button>
      </div>
        <div className="transfer-tools">
          <label className="transfer-date"><span>As of</span><input type="date" min={TRANSFERS_VERIFIED_ON} value={asOf} onChange={event => { if (event.target.value >= TRANSFERS_VERIFIED_ON) setAsOf(event.target.value); }} /></label>
          <button ref={calculatorButtonRef} className={`transfer-calculator-toggle ${calculatorEnabled || calculatorOpen ? 'selected' : ''}`} popoverTarget="transfer-calculator-panel" aria-label="Calculator" aria-expanded={calculatorOpen} aria-controls="transfer-calculator-panel"><ArrowRightLeft size={14} aria-hidden="true" /> Calculator {calculatorEnabled && <span className="transfer-calculator-active-amount" aria-hidden="true">{number(amount)}</span>} <ChevronRight className={calculatorOpen ? 'expanded' : ''} size={13} aria-hidden="true" /></button>
        </div>
      </div>
      <div ref={calculatorRef} popover="auto" className="transfer-calculator-panel" id="transfer-calculator-panel" role="dialog" aria-labelledby="transfer-calculator-title" onBeforeToggle={event => {
        if (event.newState === 'open') setCalculatorDraft({ amount: amountInput, mode, bilt: preferences.bilt });
      }} onToggle={event => {
        const open = event.newState === 'open';
        setCalculatorOpen(open);
        if (!open && (document.activeElement === document.body || calculatorRef.current?.contains(document.activeElement))) {
          calculatorButtonRef.current?.focus({ preventScroll: true });
        }
      }}>
        <div className="transfer-calculator-heading"><h3 id="transfer-calculator-title">Transfer calculator</h3><button className="transfer-close" popoverTarget="transfer-calculator-panel" popoverTargetAction="hide" aria-label="Close calculator"><X size={16} aria-hidden="true" /></button></div>
        <form onSubmit={event => {
          event.preventDefault();
          setAmountInput(calculatorDraft.amount);
          setMode(calculatorDraft.mode);
          setPreferences(previous => ({ ...previous, bilt: calculatorDraft.bilt }));
          setCalculatorEnabled(true);
          calculatorRef.current?.hidePopover();
        }}>
          <div className="transfer-calculator">
            <div className="transfer-calculation-mode" role="group" aria-label="Calculator direction">
              <button type="button" className={calculatorDraft.mode === 'send' ? 'selected' : ''} onClick={() => setCalculatorDraft(previous => ({ ...previous, mode: 'send' }))} aria-pressed={calculatorDraft.mode === 'send'}>Transfer</button>
              <button type="button" className={calculatorDraft.mode === 'receive' ? 'selected' : ''} onClick={() => setCalculatorDraft(previous => ({ ...previous, mode: 'receive' }))} aria-pressed={calculatorDraft.mode === 'receive'}>Receive</button>
            </div>
            <label className="transfer-amount"><span className="sr-only">{calculatorDraft.mode === 'send' ? 'Points to transfer' : 'Partner points needed'}</span><input type="number" required min="0" max="1000000000" step="1" value={calculatorDraft.amount} onChange={event => setCalculatorDraft(previous => ({ ...previous, amount: event.target.value }))} /> <span>{calculatorDraft.mode === 'send' ? 'bank points' : 'partner points'}</span></label>
            {visiblePrograms.some(program => program.id === 'bilt') && <label className="transfer-bilt-status">Bilt status<select value={calculatorDraft.bilt} onChange={event => setCalculatorDraft(previous => ({ ...previous, bilt: event.target.value as TransferPreferences['bilt'] }))}><option value="blue">Blue</option><option value="silver-plus">Silver / Gold / Platinum</option></select></label>}
          </div>
          <div className="transfer-calculator-actions">
            {calculatorEnabled && <button type="button" className="transfer-calculator-clear" onClick={() => { setCalculatorEnabled(false); calculatorRef.current?.hidePopover(); }}>Clear calculation</button>}
            <button type="submit" className="transfer-calculator-apply">Apply</button>
          </div>
        </form>
      </div>
      {onlyMine && <p className="transfer-wallet-note">Showing recognized active rewards cards. Chase and Citi tiers follow your saved cards. Bilt membership can work without a Bilt card; use All programs to explore other access. <button onClick={() => setOnlyMine(false)}>All programs</button></p>}

      {visiblePartners.length > 0 && visiblePrograms.length > 0 ? <>
        <div className="transfer-table-wrap"><table className="transfer-table"><caption className="sr-only">Direct transfers, base rates as of {dateLabel(asOf)}. {calculatorEnabled && (mode === 'send' ? `Outputs for ${number(amount)} originating points.` : `Originating points needed to receive ${number(amount)} partner points.`)} Different card-group rates appear together in the same cell. Select a rate for sources, restrictions and changes.</caption><thead><tr><th scope="col">Transfer partner<span>DIRECT CONNECTIONS</span></th>{visiblePrograms.map(program => <th scope="col" key={program.id}><span className="transfer-column-name" style={{ color: program.color }}>{program.name}</span><span>{program.currency}</span></th>)}</tr></thead><tbody>{visiblePartners.map(partner => { const Icon = categoryIcon[partner.category]; return <tr key={partner.id}><th scope="row"><div className="transfer-partner-name"><Icon size={15} aria-hidden="true" /><span>{partner.name}</span></div><div className="transfer-partner-meta">{partner.category}{partner.family && <span>{partner.family}</span>}</div></th>{visiblePrograms.map(program => <td key={program.id}>{rateCell(partner, program.id)}</td>)}</tr>; })}</tbody></table></div>
        <div className="transfer-mobile-list">{visiblePartners.map(partner => { const Icon = categoryIcon[partner.category]; return <article className="transfer-mobile-card" key={partner.id}><h3><Icon size={17} aria-hidden="true" />{partner.name}</h3><p>{partner.category} · {partner.currency}</p><div>{visiblePrograms.filter(program => partner.routes.some(route => route.program === program.id)).map(program => <div className="transfer-mobile-rate" key={program.id}><span style={{ color: program.color }}>{program.name}</span>{rateCell(partner, program.id)}</div>)}</div></article>; })}</div>
      </> : <div className="transfer-empty"><Search size={28} aria-hidden="true" /><h3>No matching partners</h3><p>{onlyMine && detected.size === 0 ? 'No supported rewards cards were recognized in your active cards. You can still explore all programs.' : 'Try a different search, category, or rewards program.'}</p><button onClick={resetFilters}>Reset filters</button></div>}
      <div className="transfer-footnotes"><p><strong>Base rates, without promotional bonuses.</strong> A larger ratio doesn’t necessarily mean more value. Check award availability, fees, and the final amount with the issuer before moving points.</p><p>{!calculatorEnabled ? 'Open Calculator to compare transfer amounts.' : mode === 'send' ? 'Amounts illustrate the conversion; a chosen amount may not meet a partner’s minimum or increment.' : '“Check increments” means the exact transfer steps need confirmation with the issuer.'} Where rates differ, both card groups appear together. “Other cards” includes Strata, Double Cash and Custom Cash; select a rate for the full card list. Virgin Red and Flying Club share Virgin Points.</p><button onClick={() => setShowMethod(true)}>Sources & research notes <ExternalLink size={12} aria-hidden="true" /></button></div>

      <dialog ref={dialogRef} className="transfer-dialog" onCancel={() => setSelection(null)} onClose={() => setSelection(null)} onClick={event => { if (event.target === event.currentTarget) { const box = event.currentTarget.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) setSelection(null); } }} aria-labelledby="transfer-detail-title">
        {selection && <>
          <div className="transfer-dialog-top"><span className="transfer-eyebrow">TRANSFER DETAILS</span><button className="transfer-close" onClick={() => setSelection(null)} aria-label="Close transfer details" autoFocus><X size={20} /></button></div>
          <TransferDetailsContent
            partner={selection.partner}
            route={selection.route}
            preferences={activePreferences}
            date={asOf}
            amount={amount}
            mode={mode}
            readOnly={onlyMine}
            onChooseTier={change => setPreferences(previous => ({ ...previous, ...change }))}
          />
        </>}

      </dialog>

      <dialog ref={methodRef} className="transfer-dialog" onCancel={() => setShowMethod(false)} onClose={() => setShowMethod(false)} aria-labelledby="transfer-method-title"><div className="transfer-dialog-top"><span className="transfer-eyebrow">ABOUT THIS GUIDE</span><button className="transfer-close" onClick={() => setShowMethod(false)} aria-label="Close research notes" autoFocus><X size={20} /></button></div><h2 id="transfer-method-title">How to read this guide</h2><div className="transfer-detail-section"><h3>Reviewed {dateLabel(TRANSFERS_VERIFIED_ON)}</h3><p>We compared issuer catalogs, receiving loyalty programs, dated announcements, and specialist reporting. A repeated article isn’t treated as an independent confirmation. Current transfer instructions take precedence over older general guides.</p><p>The data covers US rewards programs. It is a researched reference, not a live feed or a test of transfers in your bank account. Scheduled changes apply by date; unannounced changes need another research review.</p></div><div className="transfer-detail-section"><h3>One published discrepancy</h3><p>For Amex → Iberia, the indexed transfer catalog and multiple US guides support 1:1. An Amex educational article prints 1:0.8. We use 1:1 and retain the conflicting source in that connection’s details.</p><p>Some dynamic catalog pages could only be checked through indexed text or published transfer-screen images. Citi’s newer JAL and Copa connections include that evidence in their details.</p></div><div className="transfer-detail-section"><h3>Transfer value guide</h3><p>Value ratings cover {TRANSFER_PARTNERS.filter(partner => TRANSFER_VALUE_GUIDANCE[partner.id]).length} of {TRANSFER_PARTNERS.length} partners. Gray connections still have researched transfer rates; their redemption value needs further review.</p><p>No ratings come from the original PDF. Colors judge redemption value after the selected transfer ratio and award charges, relative to paying cash or using the originating points another way. Availability and booking friction qualify the rating; convenient searching alone does not earn green.</p><p><strong>Strong value:</strong> compelling transfer economics for realistic, stated uses, supported by redemption evidence. <strong>Situational value:</strong> worthwhile for particular bookings, with meaningful limitations. <strong>Usually poor value:</strong> generally weak against the originating points’ alternatives; top-ups and exceptional awards can still work. <strong>Not assessed:</strong> insufficient value research to assign a rating.</p><p>Open a rate for the economic rationale, constraints and sources. Reduced card-tier rates and dated changes can change the recommendation. There is no target number of green cells, and green never means transfer before finding an award.</p><p>We reviewed program rules and independent reporting, not a controlled sample of live award searches. Current recommendations describe current program uses; selecting an earlier date adjusts transfer rates but does not reconstruct historical award rules.</p><h3>Secondary monetary benchmarks</h3><p>Published estimates support the economic review and remain in the details. No single cents threshold determines the rating. They are adjusted for the transfer ratio. The range preserves disagreement between economy-flight medians and mixed-cabin averages; it is not a confidence interval or a guaranteed return. Your exact award, cash charges and card alternatives determine whether to transfer.</p><ul className="transfer-source-list">{Object.entries(VALUE_SOURCES).map(([id, source]) => <li key={id}><a href={source.url} target="_blank" rel="noreferrer">{source.title} · {source.method}<ExternalLink size={12} aria-hidden="true" /></a></li>)}</ul><p>Point and mile values are calculated and managed by <a href={VALUE_SOURCES.awardwallet.url} target="_blank" rel="noreferrer">AwardWallet</a>. Valuation snapshots were researched December 24, 2026.</p><p>Amber calendar badges indicate scheduled rate changes separately from value shading. Where card groups have different rates, both appear in the same cell with separate value shading. Select either rate for the full card list and details.</p></div><div className="transfer-detail-section"><h3>Program references</h3><ul className="transfer-source-list">{TRANSFER_PROGRAMS.map(program => <li key={program.id}><a href={program.sources[0].url} target="_blank" rel="noreferrer">{program.name} · {program.sources[0].title}<ExternalLink size={13} aria-hidden="true" /></a></li>)}</ul></div></dialog>
    </section>
  );
}
