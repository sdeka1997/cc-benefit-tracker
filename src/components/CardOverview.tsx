import { PREPOPULATED_CARDS } from '../data/prepopulatedCards';
import { isCardClosed, isBeforeOpening } from '../utils/accountDates';
import { Disclosure } from './Disclosure';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CreditCard as CardIcon, ExternalLink, Pencil, Plus, Trash2, ArrowUpRight, X } from 'lucide-react';
import type { CardDetails, CreditCard } from '../types/index';
import { getCardDetails, getCardReference, sameEarningRates, CARD_DETAILS_VERIFIED } from '../data/cardDetails';
import { canonicalJson } from '../utils/structuralData';
import { annualFeeDateInput } from '../utils/annualFeeDate';
import { accountSuffix, getDisplayCardName } from '../utils/stringUtils';
import { OpeningDateField } from './OpeningDateField';

// Compare with the values shown when editing began. Treat coupled fields (e.g.
// a plan and its effective date) as a unit to avoid creating an invalid pair.
function mergeEdit<T>(original: T, draft: T, current: T): T {
  if (canonicalJson(original) === canonicalJson(draft)) return current;
  if (canonicalJson(original) !== canonicalJson(current) && canonicalJson(current) !== canonicalJson(draft)) {
    throw new Error('This field changed on another device. Copy your changes, then cancel and reopen the editor to review the latest values.');
  }
  return draft;
}

const plan = (d: CardDetails) => ({ biltBenefitPlan: d.biltBenefitPlan, biltEffectiveOn: d.biltEffectiveOn });
const rates = (d: CardDetails) => ({ earningRatesSource: d.earningRatesSource, earningRates: d.earningRates });

export function CardArtwork({ card }: { card: CreditCard }) {
  const reference = getCardReference(card);
  return <div className={`wallet-art wallet-art-${reference?.color ?? 'slate'}`} aria-hidden="true"><div className="wallet-art-heading"><span>{card.issuer}</span><CardIcon size={18} /></div><strong>{getDisplayCardName(card.name, card.issuer)}</strong><small>{reference?.rewardProgram ?? 'Your card'}</small></div>;
}

export function CardOverview({ card, visibleBenefits, onSave, children, accountActions }: { card: CreditCard; visibleBenefits: number; onSave: (id: string, details: CardDetails, annualFeeDate?: string, annualFeeAmount?: number) => void; children?: ReactNode; accountActions?: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState<'card' | 'rates' | null>(null);
  const [draft, setDraft] = useState<CardDetails>(getCardDetails(card));
  const original = useRef({ details: draft, feeDate: '', amount: card.annualFeeAmount });
  const publishedFee = PREPOPULATED_CARDS.find(template => template.id === (card.templateId ?? card.id))?.annualFeeAmount;
  const [amount, setAmount] = useState(String(card.annualFeeAmount));
  const [feeDate, setFeeDate] = useState('');
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [usePublishedRates, setUsePublishedRates] = useState(false);
  const panelId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const details = getCardDetails(card);
  const reference = getCardReference(card);
  const name = getDisplayCardName(card.name, card.issuer);
  const suffix = accountSuffix(details.lastFour);
  const status = isCardClosed(card) ? 'Closed' : isBeforeOpening(card) ? 'Upcoming' : 'Active';
  const closeDetails = () => { setExpanded(false); setEditing(null); setSaved(false); setSaveError(''); };
  useEffect(() => {
    if (!expanded || !dialog.current) return;
    const modal = dialog.current;
    const previous = document.activeElement as HTMLElement | null;
    const { overflow, paddingRight } = document.body.style;
    const scrollX = window.scrollX, scrollY = window.scrollY;
    const gutter = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    document.body.style.overflow = 'hidden';
    if (gutter) document.body.style.paddingRight = `${parseFloat(window.getComputedStyle(document.body).paddingRight || '0') + gutter}px`;
    modal.showModal();
    modal.focus({ preventScroll: true });
    return () => {
      modal.close();
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
      window.scrollTo(scrollX, scrollY);
    };
  }, [expanded]);
  const beginEdit = (section: 'card' | 'rates') => {
    original.current = { details: structuredClone(details), feeDate: annualFeeDateInput(card), amount: card.annualFeeAmount };
    setAmount(String(card.annualFeeAmount));
    setDraft(original.current.details);
    setUsePublishedRates(false);
    setFeeDate(original.current.feeDate);
    setEditing(section);
    setExpanded(true);
    setSaved(false);
    setSaveError('');
  };
  return <>
    <div className="wallet-card-intro"><CardArtwork card={card} /><div className="wallet-card-heading">
      <div className="wallet-eyebrow">{card.issuer} <span className={`wallet-status ${status === 'Closed' ? 'closed' : ''}`}>{status}</span></div>
      <h3>{details.nickname || name}{suffix && <span className="wallet-inline-last-four">{suffix}</span>}</h3>{details.nickname && <p>{name}</p>}
      <p>{details.rewardProgram || 'Rewards program not set'}</p>
      <p className="wallet-compact-facts"><strong>${card.annualFeeAmount.toLocaleString()}/yr</strong><span>·</span>{card.benefits.length === 0 ? 'Reference only' : `${visibleBenefits} tracked ${visibleBenefits === 1 ? 'perk' : 'perks'}`}</p>
    </div></div>
    <div className="wallet-card-footer"><button type="button" className="wallet-text-button wallet-details-toggle" aria-haspopup="dialog" aria-expanded={expanded} aria-controls={panelId} onClick={() => setExpanded(true)}>View details<ArrowUpRight size={15} /></button></div>
    <dialog ref={dialog} tabIndex={-1} id={panelId} hidden={!expanded} className="wallet-details-modal wallet-expanded-details" role="dialog" aria-modal="true" aria-labelledby={`${panelId}-title`} onCancel={event => { event.preventDefault(); closeDetails(); }} onClick={event => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeDetails();
    }} onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); closeDetails(); }
      if (event.key !== 'Tab') return;
      const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], summary')].filter(element => {
        const collapsed = element.closest('details:not([open])');
        return !element.closest('[hidden]') && (!collapsed || element === collapsed.querySelector('summary'));
      });
      const first = focusable[0], last = focusable.at(-1);
      if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget) && last) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last && first) { event.preventDefault(); first.focus(); }
    }}>
      {expanded && <header className="wallet-modal-header"><div className="wallet-modal-identity"><CardArtwork card={card} /><div><p className="wallet-eyebrow">{card.issuer} · {status}</p><h2 id={`${panelId}-title`}>{details.nickname || name}{suffix && <span>{suffix}</span>}</h2><p>{details.rewardProgram || 'Rewards program not set'} · ${card.annualFeeAmount.toLocaleString()}/yr</p></div></div><div className="wallet-modal-actions"><button type="button" className="wallet-text-button" onClick={() => beginEdit('card')}><Pencil size={14} /> Edit card</button><button type="button" className="wallet-modal-close" aria-label="Close card details" onClick={closeDetails}><X size={20} /></button></div></header>}
      <div className="wallet-modal-body">
      {saveError && <p className="wallet-form-error" role="alert">{saveError}</p>}
      {editing === 'card' && <form className="wallet-editor wallet-card-editor" aria-label={`Edit ${name}`} onSubmit={event => {
        event.preventDefault();
        try {
          const before = original.current.details;
          const nextAmount = mergeEdit(original.current.amount, Number(amount), card.annualFeeAmount);
          const nextFee = mergeEdit(original.current.feeDate, feeDate, annualFeeDateInput(card));
          onSave(card.id, {
            ...details,
            nickname: mergeEdit(before.nickname, draft.nickname?.trim(), details.nickname),
            lastFour: mergeEdit(before.lastFour, draft.lastFour, details.lastFour),
            openedOn: mergeEdit(before.openedOn, draft.openedOn, details.openedOn),
            anniversaryOn: mergeEdit(before.anniversaryOn, draft.anniversaryOn, details.anniversaryOn),
            notes: mergeEdit(before.notes, draft.notes, details.notes),
            ...mergeEdit(plan(before), plan(draft), plan(details)),
          }, nextFee === annualFeeDateInput(card) ? undefined : nextFee, nextAmount === card.annualFeeAmount ? undefined : nextAmount);
          setSaveError(''); setEditing(null); setSaved(true);
        } catch (failure) { setSaveError((failure as Error).message); }
      }}>
        <div className="wallet-section-heading"><h4>Card details</h4></div>
        <div className="wallet-edit-fields"><label>Card nickname<input value={draft.nickname ?? ''} maxLength={80} placeholder="e.g. Consulting" onChange={e => setDraft({ ...draft, nickname: e.target.value })} /></label>
        <label>Last four digits<input type="text" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" value={draft.lastFour ?? ''} placeholder="1234" onChange={e => setDraft({ ...draft, lastFour: e.target.value.replace(/\D/g, '') })} /></label>
        <OpeningDateField card={card} value={draft.openedOn ?? ''} anniversary={draft.anniversaryOn ?? ''} onChange={openedOn => setDraft({ ...draft, openedOn })} onAnniversaryChange={anniversaryOn => setDraft({ ...draft, anniversaryOn })} feeField={Number(amount) > 0 || !!publishedFee || !!feeDate ? <label>Annual fee date<input type="date" value={feeDate} onChange={e => setFeeDate(e.target.value)} /></label> : undefined} /></div>
        <div className="wallet-edit-fields">
          <label>Annual fee ($)<input type="number" min="0" step="0.01" required value={amount} onChange={e => setAmount(e.target.value)} /></label>
          {publishedFee !== undefined && Number(amount) !== publishedFee && <button type="button" className="wallet-text-button" onClick={() => setAmount(String(publishedFee))}>Use catalog fee (${publishedFee})</button>}
        </div>
        {reference?.planVariants && <div className="wallet-plan-fields"><label>Benefit plan<select value={String(draft[reference.planVariants.selectionField] ?? '')} onChange={event => {
          const plans = reference.planVariants!;
          const selection = event.target.value;
          setDraft({ ...draft, [plans.selectionField]: selection || undefined,
            [plans.effectiveDateField]: plans.variants[selection]?.requiresEffectiveDate ? draft[plans.effectiveDateField] : '' });
        }}><option value="">Not selected — keep saved settings</option>{Object.entries(reference.planVariants.variants).map(([key,variant])=><option key={key} value={key}>{variant.label}</option>)}</select></label>{reference.planVariants.variants[String(draft[reference.planVariants.selectionField])]?.requiresEffectiveDate && <label>New benefits effective date<input type="date" required value={String(draft[reference.planVariants.effectiveDateField] ?? '')} onChange={e=>setDraft({...draft,[reference.planVariants!.effectiveDateField]:e.target.value})} /></label>}<p className="wallet-muted">{reference.planVariants.description}</p></div>}
        <label>Notes<textarea value={draft.notes} maxLength={3000} rows={2} onChange={e => setDraft({ ...draft, notes: e.target.value })} /></label>
        <div className="wallet-editor-actions"><button type="submit" className="btn btn-primary">Save card</button><button type="button" className="btn btn-outline" onClick={() => { setEditing(null); setSaveError(''); }}>Cancel</button></div>
        {accountActions}
      </form>}
      {!!card.reviewIssues?.length && <Disclosure className="wallet-data-review" label="Saved details to review" count={card.reviewIssues.length}><ul>{card.reviewIssues.map((issue,index)=><li key={`${issue.code}:${issue.benefitId ?? index}`}>{issue.message}</li>)}</ul></Disclosure>}
      {saved && <p role="status" className="wallet-muted">Changes saved.</p>}
      <div className="wallet-section-heading"><h4>Earning rates</h4>{editing !== 'rates' && <button type="button" className="wallet-text-button" onClick={() => beginEdit('rates')}>Customize rates</button>}</div>
      {editing !== 'rates' && reference && details.earningRatesSource !== 'published' && !sameEarningRates(details.earningRates, reference.earningRates) && <p className="wallet-muted">Published rates differ from your saved rates. <button type="button" className="wallet-text-button" onClick={() => beginEdit('rates')}>Review published rates</button></p>}
      {editing === 'rates' ? <form className="wallet-editor wallet-earning-editor" aria-label={`Customize rates for ${name}`} onChange={() => setUsePublishedRates(false)} onSubmit={event => {
        event.preventDefault();
        try {
          const before = original.current.details;
          const nextRates = usePublishedRates || canonicalJson(draft.earningRates) !== canonicalJson(before.earningRates)
            ? rates({ ...draft, earningRatesSource: usePublishedRates ? 'published' : 'custom',
              earningRates: draft.earningRates.map(r => ({ category: r.category.trim(), rate: r.rate.trim(), details: r.details?.trim() ?? '' })) })
            : rates(before);
          onSave(card.id, {
            ...details,
            rewardProgram: mergeEdit(before.rewardProgram, draft.rewardProgram.trim(), details.rewardProgram),
            ...mergeEdit(rates(before), nextRates, rates(details)),
          });
          setSaveError(''); setEditing(null); setSaved(true);
        } catch (failure) { setSaveError((failure as Error).message); }
      }}>
        <label>Rewards program<input value={draft.rewardProgram} maxLength={100} onChange={e => setDraft({ ...draft, rewardProgram: e.target.value })} /></label>
        {draft.earningRates.map((r, index) => <div key={index} className="wallet-rule-row" role="group" aria-label={`Earning rule ${index + 1}`}>
          <label><span className="sr-only">Rate {index + 1}</span><input required value={r.rate} maxLength={30} placeholder="3x" onChange={e => setDraft({ ...draft, earningRates: draft.earningRates.map((v, i) => i === index ? { ...v, rate: e.target.value } : v) })} /></label>
          <label><span className="sr-only">Category {index + 1}</span><input required value={r.category} maxLength={150} placeholder="Category" onChange={e => setDraft({ ...draft, earningRates: draft.earningRates.map((v, i) => i === index ? { ...v, category: e.target.value } : v) })} /></label>
          <button type="button" className="wallet-rule-remove" aria-label={`Remove earning rule ${index + 1}`} onClick={() => { setUsePublishedRates(false); setDraft({ ...draft, earningRates: draft.earningRates.filter((_, i) => i !== index) }); }}><Trash2 size={15} /></button>
          <Disclosure className="wallet-rule-requirements" label={<>Caps & requirements</>}><label><span className="sr-only">Requirements for rule {index + 1}</span><input value={r.details} maxLength={600} onChange={e => setDraft({ ...draft, earningRates: draft.earningRates.map((v, i) => i === index ? { ...v, details: e.target.value } : v) })} /></label></Disclosure>
        </div>)}
        <button type="button" className="wallet-text-button" onClick={() => { setUsePublishedRates(false); setDraft({ ...draft, earningRates: [...draft.earningRates, { category: '', rate: '', details: '' }] }); }}><Plus size={14} /> Add rule</button>
        <div className="wallet-editor-actions"><button type="submit" className="btn btn-primary">Save rates</button><button type="button" className="btn btn-outline" onClick={() => { setEditing(null); setSaveError(''); }}>Cancel</button>{reference && <button type="button" className="wallet-text-button" onClick={() => { setUsePublishedRates(true); setDraft({ ...draft, rewardProgram: reference.rewardProgram, earningRates: structuredClone(reference.earningRates) }); }}>Use published rates</button>}</div>
      </form> : <>
        {reference?.variantNote && <p className="wallet-variant-note">{reference.variantNote}</p>}
        {details.earningRates.length ? <table className="wallet-rates"><caption className="sr-only">{name} earning rates</caption><thead><tr><th scope="col">Earn</th><th scope="col">Category & requirements</th></tr></thead><tbody>{details.earningRates.map((r, i) => <tr key={i}><td><strong>{r.rate}</strong></td><td>{r.category}{r.details && <small>{r.details}</small>}</td></tr>)}</tbody></table> : <p className="wallet-muted">No earning rules recorded.</p>}
        {details.notes && <div className="wallet-notes"><h4>Your notes</h4><p>{details.notes}</p></div>}
      </>}
      {reference && <><Disclosure className="wallet-perks" label={<>Benefits & protections</>}><ul>{reference.highlights.map(h => <li key={h}>{h}</li>)}</ul>{card.benefits.some(benefit => benefit.terms && !benefit.isCustom) && <div className="wallet-benefit-rules"><h5>Benefit rules</h5><ul>{card.benefits.filter(benefit => benefit.terms && !benefit.isCustom).map(benefit => <li key={benefit.id}><strong>{benefit.name}:</strong> {benefit.terms}</li>)}</ul></div>}</Disclosure><div className="wallet-source"><a href={reference.source} target="_blank" rel="noreferrer">Issuer details & terms <ExternalLink size={12} /></a><span>Reviewed {reference.verifiedOn ?? CARD_DETAILS_VERIFIED}</span></div>{reference.additionalSources && <div className="wallet-reference-links">{reference.additionalSources.map(source => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label} <ExternalLink size={12} /></a>)}</div>}</>}
      {children}
      </div>
    </dialog>
  </>;
}
