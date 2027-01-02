import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { createElement, act, useEffect } from 'react';
import { addDays, addMonths, endOfMonth, format } from 'date-fns';
import type { CreditCard } from '../src/types/index.ts';

const browser = new Window({ url: 'http://localhost:5173/' });
Object.assign(globalThis, { window: browser, document: browser.document, HTMLElement: browser.HTMLElement, Event: browser.Event, IS_REACT_ACT_ENVIRONMENT: true });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: browser.navigator });
const { createRoot } = await import('react-dom/client');
const { ProfileView } = await import('../src/components/ProfileView.tsx');
const { useCreditCards } = await import('../src/hooks/useCreditCards.ts');
const { BenefitGroup } = await import('../src/components/BenefitGroup.tsx');
const { CashEntryCards } = await import('../src/components/CashEntryCards.tsx');
const { groupBenefitsByExpiry, groupBenefitsByCategory, groupBenefitsByCard } = await import('../src/utils/groupingUtils.ts');
const { PREPOPULATED_CARDS } = await import('../src/data/prepopulatedCards.ts');
const { createWelcomeCertificates } = await import('../src/utils/certificates.ts');
const { createCardAccounts } = await import('../src/utils/cardCatalog.ts');
const { annualFeeDateInput } = await import('../src/utils/annualFeeDate.ts');
const { normalizeCard } = await import('../src/utils/migrationUtils.ts');

const makeCard = (id: string, name: string): CreditCard => ({ id, name, issuer: '', annualFeeAmount: 495, annualFeeDate: '2026-03-24T12:00:00.000Z', isAnnualFeeDateSet: false, benefits: [] });
let latest: CreditCard[] = [];
function Wallet() {
  const state = useCreditCards();
  useEffect(() => { latest = state.cards; }, [state.cards]);
  return createElement(ProfileView, {
    cards: state.cards, onUpdateCardDetails: state.updateCardDetails, onDeleteCard: state.deleteCard,
    onCloseCard: state.closeCard, onReopenCard: state.reopenCard,
    onAddCertificates: state.addCertificates, onUpdateBenefit: state.updateBenefit, setIsModalOpen: () => {},
  });
}

async function click(element: Element | undefined | null) {
  assert.ok(element, 'Expected clickable control');
  if (element.textContent?.trim() === 'View details') {
    for (const open of browser.document.querySelectorAll('dialog[open]')) {
      await act(async () => open.querySelector('[aria-label="Close card details"]')?.dispatchEvent(new browser.MouseEvent('click', { bubbles: true })));
    }
  }
  await act(async () => { element.dispatchEvent(new browser.MouseEvent('click', { bubbles: true })); });
}

async function fillControl(element: Element | undefined | null, value: string) {
  assert.ok(element);
  await act(async () => {
    const prototype = element.tagName === 'SELECT' ? browser.HTMLSelectElement.prototype : browser.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(new browser.Event('input', { bubbles: true }));
    element.dispatchEvent(new browser.Event('change', { bubbles: true }));
  });
}
function inputForLabel(label: Element | undefined | null) {
  return label?.querySelector('input') || browser.document.getElementById(label?.getAttribute('for') ?? '');
}
function row(name: string) {
  const result = [...browser.document.querySelectorAll('.wallet-card')].find(element => element.querySelector('h3')?.firstChild?.textContent === name);
  assert.ok(result, `Expected card ${name}`);
  return result;
}
function button(element: Element, name: string) {
  const result = [...element.querySelectorAll('button')].find(candidate => candidate.textContent?.trim() === name);
  assert.ok(result, `Expected button ${name}`);
  return result;
}
async function openCardEditor(name: string) {
  const card = row(name);
  const panel = card.querySelector('.wallet-expanded-details');
  if (panel?.hasAttribute('hidden')) {
    assert.ok(![...card.querySelectorAll('button')].some(candidate => candidate.textContent?.trim() === 'Edit card'));
    await click(button(card, 'View details'));
  }
  assert.ok(!button(card, 'Edit card').closest('[hidden]'));
  await click(button(card, 'Edit card'));
}
async function enterDate(name: string, value: string) {
  const input = [...row(name).querySelectorAll('label')].find(label => label.textContent?.startsWith('Annual fee date'))?.querySelector('input');
  assert.ok(input);
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(browser.HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input, value);
    input.dispatchEvent(new browser.Event('input', { bubbles: true }));
    input.dispatchEvent(new browser.Event('change', { bubbles: true }));
  });
}
async function submitDate(name: string) {
  const form = row(name).querySelector('.wallet-card-editor');
  assert.ok(form);
  await act(async () => { form.dispatchEvent(new browser.Event('submit', { bubbles: true, cancelable: true })); });
}

test('wallet date editors save only the named account, keep order, and cancel without leaking drafts', async () => {
  browser.localStorage.clear();
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([makeCard('palladium', 'Bilt Palladium'), makeCard('strata', 'Citi Strata Elite')]));
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => { root.render(createElement(Wallet)); });
    await click(button(row('Bilt Palladium'), 'View details'));
    await click(button(row('Citi Strata Elite'), 'View details'));
    await openCardEditor('Citi Strata Elite');
    assert.equal([...row('Citi Strata Elite').querySelectorAll('label')].find(label => label.textContent?.startsWith('Annual fee date'))?.querySelector('input')?.getAttribute('value'), '');
    await enterDate('Citi Strata Elite', '2026-11-15');
    await submitDate('Citi Strata Elite');
    assert.equal(annualFeeDateInput(latest.find(c => c.id === 'strata')!), '2026-11-15');
    assert.equal(annualFeeDateInput(latest.find(c => c.id === 'palladium')!), '');
    assert.deepEqual([...browser.document.querySelectorAll('.wallet-card h3')].map(h => h.textContent), ['Bilt Palladium', 'Citi Strata Elite']);
    await openCardEditor('Bilt Palladium');
    assert.equal(([...row('Bilt Palladium').querySelectorAll('label')].find(label => label.textContent?.startsWith('Annual fee date'))?.querySelector('input') as HTMLInputElement).value, '');
    await enterDate('Bilt Palladium', '2026-07-22');
    await submitDate('Bilt Palladium');
    await openCardEditor('Citi Strata Elite');
    assert.equal(([...row('Citi Strata Elite').querySelectorAll('label')].find(label => label.textContent?.startsWith('Annual fee date'))?.querySelector('input') as HTMLInputElement).value, '2026-11-15');
    await enterDate('Citi Strata Elite', '2026-12-30');
    await click(button(row('Citi Strata Elite'), 'Cancel'));
    await openCardEditor('Citi Strata Elite');
    assert.equal(([...row('Citi Strata Elite').querySelectorAll('label')].find(label => label.textContent?.startsWith('Annual fee date'))?.querySelector('input') as HTMLInputElement).value, '2026-11-15');
    assert.equal(annualFeeDateInput(latest.find(c => c.id === 'palladium')!), '2026-07-22');
    const stored = JSON.parse(browser.localStorage.getItem('cc-benefit-tracker:cards')!) as CreditCard[];
    assert.deepEqual(stored.map(c => c.id), ['palladium', 'strata']);
    assert.equal(annualFeeDateInput(stored[1]), '2026-11-15');
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});


function BenefitDashboard({ mode }: { mode: 'expiry' | 'category' | 'card' }) {
  const state = useCreditCards();
  const group = mode === 'expiry' ? groupBenefitsByExpiry : mode === 'category' ? groupBenefitsByCategory : groupBenefitsByCard;
  return createElement('div', null, mode !== 'expiry' && createElement(CashEntryCards, {cards: state.cards, onSetCashBalance: state.setCashBalance, onUpdateBenefit: state.updateBenefit}), Object.entries(group(state.cards)).map(([groupKey, benefits]) => createElement(BenefitGroup, {
    key: groupKey, groupKey, benefits, isCollapsed: false, onToggle: () => {},
    isByExpiry: mode === 'expiry', showGlobalExpiryDate: true, onToggleExpiry: () => {},
    onAddUsage: state.addUsage, onDeleteUsage: state.deleteUsage, onUpdateBenefit: state.updateBenefit, onSetCashBalance: state.setCashBalance,
  })));
}

test('last four saved on one Ink account appear beside its benefit name in every view after reload', async () => {
  browser.localStorage.clear();
  const ink = PREPOPULATED_CARDS.find(c => c.id === 'chase-ink-unlimited')!;
  const accounts = createCardAccounts(ink, 2);
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify(accounts));
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(Wallet)));
    const first = browser.document.querySelector('.wallet-card')!;
    await click(button(first, 'View details'));
    await click(button(first, 'Edit card'));
    const input = [...first.querySelectorAll('label')].find(label => label.textContent?.startsWith('Last four'))?.querySelector('input');
    assert.ok(input);
    await act(async () => {
      Object.getOwnPropertyDescriptor(browser.HTMLInputElement.prototype, 'value')!.set!.call(input, '5532');
      input.dispatchEvent(new browser.Event('input', { bubbles: true }));
      input.dispatchEvent(new browser.Event('change', { bubbles: true }));
    });
    await act(async () => first.querySelector('form.wallet-editor')!.dispatchEvent(new browser.Event('submit', { bubbles: true, cancelable: true })));
    assert.equal(first.querySelector('h3')?.textContent, 'Ink Business Unlimited (...5532)');
    assert.ok(!first.querySelector('.wallet-account-number'));
    assert.ok(!browser.document.querySelectorAll('.wallet-card')[1].querySelector('h3')?.textContent?.includes('(...'));
    const stored = JSON.parse(browser.localStorage.getItem('cc-benefit-tracker:cards')!) as CreditCard[];
    assert.equal(stored[0].details?.lastFour, '5532');
    assert.equal(stored[1].details?.lastFour, undefined);
    for (const mode of ['expiry', 'category', 'card'] as const) {
      await act(async () => root.render(createElement(BenefitDashboard, { mode, key: mode })));
      const labels = [...browser.document.querySelectorAll('.benefit-account-label')].map(label => label.textContent);
      assert.ok(labels.includes('Ink Business Unlimited (...5532)'), mode);
      assert.ok(labels.includes('Ink Business Unlimited'), mode);
      assert.equal(labels.filter(label => label?.includes('5532')).length, 1, mode);
      assert.ok(!container.textContent?.includes('Add last four'));
    }
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});


test('Boundless opening-date and welcome-certificate forms preserve account identity', async () => {
  browser.localStorage.clear();
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'chase-bonvoy-boundless')!, 1)[0];
  card.details = { lastFour: '1111', nickname: 'Hotel card', rewardProgram: 'Marriott', earningRates: [], notes: 'Keep notes' };
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  const setValue = async (input: Element | null, value: string) => {
    assert.ok(input);
    await act(async () => {
      Object.getOwnPropertyDescriptor(browser.HTMLInputElement.prototype, 'value')!.set!.call(input, value);
      input.dispatchEvent(new browser.Event('input', { bubbles: true }));
      input.dispatchEvent(new browser.Event('change', { bubbles: true }));
    });
  };
  try {
    await act(async () => root.render(createElement(Wallet)));
    assert.ok(row('Hotel card').querySelector('.wallet-compact-facts')?.textContent?.includes('1 tracked perk'));
    assert.ok(!row('Hotel card').textContent?.includes('Delete card'));
    await click(button(row('Hotel card'), 'View details'));
    const year = new Date().getFullYear();
    await openCardEditor('Hotel card');
    const openingForm = row('Hotel card').querySelector('form.wallet-card-editor');
    assert.ok(openingForm);
    assert.ok(openingForm.textContent?.includes('Close card'));
    assert.ok(openingForm.textContent?.includes('Delete card'));
    await setValue(inputForLabel([...openingForm.querySelectorAll('label')].find(label => label.textContent?.startsWith('Card opening date'))), `${year}-12-31`);
    await act(async () => openingForm.dispatchEvent(new browser.Event('submit', { bubbles: true, cancelable: true })));
    assert.equal(latest[0].details?.lastFour, '1111');
    assert.equal(latest[0].details?.openedOn, `${year}-12-31`);
    assert.equal(Object.values(groupBenefitsByExpiry(latest)).flat().length, 0);
    await click(button(row('Hotel card'), 'Add certificates'));
    const welcome = row('Hotel card').querySelector('form.certificate-add-form');
    assert.ok(welcome);
    const inputs = welcome.querySelectorAll('input');
    await setValue(inputs[0], '5');
    await setValue(inputs[1], '50000');
    await setValue(inputs[2], `${year + 1}-12-31`);
    await act(async () => welcome.dispatchEvent(new browser.Event('submit', { bubbles: true, cancelable: true })));
    assert.equal(latest[0].benefits.filter(b => b.isCustom).length, 5);
    assert.equal(latest[0].details?.lastFour, '1111');
    assert.equal(latest[0].details?.notes, 'Keep notes');
    assert.equal(Object.values(groupBenefitsByExpiry(latest, new Date(year, 11, 30))).flat().length, 0);
    assert.equal(Object.values(groupBenefitsByExpiry(latest, new Date(year, 11, 31))).flat().length, 5);
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});

test('card details and earning rates edit independently without dropping dates or account identifiers', async () => {
  browser.localStorage.clear();
  const card = makeCard('account', 'Test Card');
  card.details = { nickname: 'Account', lastFour: '1234', openedOn: '2025-01-01', notes: 'Keep notes', rewardProgram: 'Points', earningRates: [{ rate: '2x', category: 'All purchases', details: '' }] };
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  async function fill(input: Element | null | undefined, value: string) {
    assert.ok(input);
    await act(async () => {
      Object.getOwnPropertyDescriptor(browser.HTMLInputElement.prototype, 'value')!.set!.call(input, value);
      input.dispatchEvent(new browser.Event('input', { bubbles: true }));
      input.dispatchEvent(new browser.Event('change', { bubbles: true }));
    });
  }
  try {
    await act(async () => root.render(createElement(Wallet)));
    await openCardEditor('Account');
    const form = row('Account').querySelector('.wallet-card-editor')!;
    const field = (label: string) => inputForLabel([...form.querySelectorAll('label')].find(item => item.textContent?.startsWith(label)));
    await fill(field('Annual fee date'), '2026-04-01');
    await fill(field('Card opening date'), '2025-03-30');
    await act(async () => form.dispatchEvent(new browser.Event('submit', { bubbles: true, cancelable: true })));
    assert.equal(latest[0].annualFeeDate, '2026-04-01');
    assert.equal(latest[0].details?.openedOn, '2025-03-30');
    assert.equal(latest[0].details?.earningRates[0].rate, '2x');
    await click(button(row('Account'), 'Customize rates'));
    const rates = row('Account').querySelector('.wallet-earning-editor')!;
    await fill(rates.querySelector('.wallet-rule-row input'), '3x');
    await act(async () => rates.dispatchEvent(new browser.Event('submit', { bubbles: true, cancelable: true })));
    assert.equal(latest[0].details?.earningRates[0].rate, '3x');
    assert.equal(latest[0].annualFeeDate, '2026-04-01');
    assert.equal(latest[0].details?.openedOn, '2025-03-30');
    assert.equal(latest[0].details?.lastFour, '1234');
    assert.equal(latest[0].details?.notes, 'Keep notes');
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});


test('five independent certificates render as one expandable group and only the selected award is redeemed or edited', async () => {
  browser.localStorage.clear();
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'chase-bonvoy-boundless')!, 1)[0];
  const calendarDate = (days: number) => {
    const date = new Date(); date.setDate(date.getDate() + days);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };
  const certificates = [5, 20, 50, 100, 180].map(days => createWelcomeCertificates({ quantity: 1, pointLimit: 50000, expirationDate: calendarDate(days) })[0]);
  card.benefits.push(...certificates);
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  const storedCertificates = () => (JSON.parse(browser.localStorage.getItem('cc-benefit-tracker:cards')!) as CreditCard[])[0].benefits.filter(b => b.requiresIssuance);
  try {
    await act(async () => root.render(createElement(BenefitDashboard, { mode: 'card' })));
    assert.equal(container.querySelectorAll('.certificate-group-card').length, 1);
    assert.ok(container.querySelector('.benefit-tile-balance')?.textContent?.includes('5 remaining'));
    const details = container.querySelector('.certificate-group-list')!;
    assert.equal(details.hasAttribute('open'), false);
    await click(details.querySelector('summary'));
    assert.equal(details.hasAttribute('open'), true);
    assert.equal(details.querySelectorAll('.certificate-individual').length, 5);
    const chosen = certificates[1];
    const chosenRow = () => container.querySelector(`[data-certificate-id="${chosen.id}"]`)!;
    await click(button(chosenRow(), 'Mark used'));
    assert.ok(container.querySelector('.benefit-tile-balance')?.textContent?.includes('4 remaining'));
    assert.equal(storedCertificates().find(b => b.id === chosen.id)?.usages.length, 1);
    assert.equal(storedCertificates().filter(b => b.id !== chosen.id).reduce((sum, b) => sum + b.usages.length, 0), 0);
    await click(button(chosenRow(), 'Undo'));
    assert.ok(container.querySelector('.benefit-tile-balance')?.textContent?.includes('5 remaining'));
    await click(button(chosenRow(), 'Edit date'));
    const input = chosenRow().querySelector('input')!;
    const newExpiry = calendarDate(3);
    await act(async () => {
      Object.getOwnPropertyDescriptor(browser.HTMLInputElement.prototype, 'value')!.set!.call(input, newExpiry);
      input.dispatchEvent(new browser.Event('input', { bubbles: true }));
      input.dispatchEvent(new browser.Event('change', { bubbles: true }));
    });
    await act(async () => chosenRow().querySelector('form')!.dispatchEvent(new browser.Event('submit', { bubbles: true, cancelable: true })));
    assert.equal(storedCertificates().find(b => b.id === chosen.id)?.expirationDate, newExpiry);
    assert.equal(storedCertificates().find(b => b.id === certificates[0].id)?.expirationDate, certificates[0].expirationDate);
    await act(async () => root.render(createElement(BenefitDashboard, { mode: 'expiry' })));
    assert.equal(container.querySelectorAll('.certificate-group-card').length, 1);
    assert.equal(container.querySelectorAll('.certificate-individual').length, 5);
    assert.ok(!container.textContent?.includes('$0.00 remaining'));
    assert.deepEqual(storedCertificates().map(b => b.id).sort(), certificates.map(b => b.id).sort());
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});

for (const [templateId, type, expectedType] of [
  ['chase-bonvoy-boundless', 'nightly_upgrade', 'nightly_upgrade'],
  ['atmos-summit', 'companion_award', 'companion_award'],
] as const) test(`${templateId} adds ${type} through the shared certificate form`, async () => {
  browser.localStorage.clear();
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === templateId)!, 1)[0];
  card.details = { lastFour: '1234', rewardProgram: '', earningRates: [], notes: 'Keep' };
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div'); browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(Wallet)));
    const walletCard = container.querySelector('.wallet-card')!;
    await click(button(walletCard, 'View details'));
    await click(button(walletCard, 'Add certificates'));
    const form = walletCard.querySelector('form.certificate-add-form')!;
    const select = form.querySelector('select')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(browser.HTMLSelectElement.prototype, 'value')!.set!.call(select, type);
      select.dispatchEvent(new browser.Event('change', { bubbles: true }));
    });
    assert.ok(!form.textContent?.includes('Points per night'));
    const inputs = form.querySelectorAll('.certificate-fields input');
    assert.equal(inputs.length, 2);
    for (const [index, value] of ['2', `${new Date().getFullYear() + 1}-12-31`].entries()) await act(async () => {
      Object.getOwnPropertyDescriptor(browser.HTMLInputElement.prototype, 'value')!.set!.call(inputs[index], value);
      inputs[index].dispatchEvent(new browser.Event('input', { bubbles: true }));
      inputs[index].dispatchEvent(new browser.Event('change', { bubbles: true }));
    });
    await act(async () => form.dispatchEvent(new browser.Event('submit', { bubbles: true, cancelable: true })));
    assert.equal(latest[0].benefits.filter(b => b.isCustom && b.certificateType === expectedType).length, 2);
    assert.equal(latest[0].details?.lastFour, '1234');
    assert.equal(latest[0].details?.notes, 'Keep');
    await act(async () => root.render(createElement(BenefitDashboard, { mode: 'card' })));
    const group = container.querySelector('.certificate-group-card');
    assert.ok(group);
    assert.equal(group.querySelectorAll('.certificate-individual').length, 2);
  } finally {
    await act(async () => root.unmount()); container.remove();
  }
});

test('Bilt plan and cash issuance save through the wallet without changing account identifiers or fee dates', async () => {
  browser.localStorage.clear();
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'bilt-palladium')!, 1)[0];
  card.annualFeeDate = '2026-03-15'; card.isAnnualFeeDateSet = true;
  card.details = { nickname: 'Palladium', lastFour: '2222', openedOn: '2026-03-10', rewardProgram: 'Bilt', earningRates: [], notes: 'Preserve' };
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div'); browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(Wallet)));
    await openCardEditor('Palladium');
    const form = row('Palladium').querySelector('.wallet-card-editor')!;
    await fillControl(form.querySelector('select'), 'refreshed');
    const input = (label: string) => [...form.querySelectorAll('label')].find(item => item.textContent?.startsWith(label))?.querySelector('input');
    await fillControl(input('New benefits effective date'), format(new Date(), 'yyyy-MM-dd'));
    await fillControl(input('Account anniversary override'), '2027-03-20');
    await act(async () => form.dispatchEvent(new browser.Event('submit', { bubbles: true, cancelable: true })));
    assert.equal(latest[0].details?.biltBenefitPlan, 'refreshed');
    assert.equal(latest[0].details?.anniversaryOn, '2027-03-20');
    assert.equal(latest[0].annualFeeDate, '2026-03-15');
    assert.equal(latest[0].details?.lastFour, '2222');
    assert.equal(latest[0].details?.notes, 'Preserve');
    assert.equal(Object.values(groupBenefitsByExpiry(latest)).flat().length, 0);
    assert.ok(![...row('Palladium').querySelectorAll('button')].some(button => button.textContent?.trim() === '+ Add month'));
    await act(async () => root.render(createElement(BenefitDashboard, {mode: 'card'})));
    await click(button(container, '+ Add month'));
    const cashForm = container.querySelector('.cash-balance-form')!;
    const expiry = endOfMonth(addMonths(new Date(), 12));
    await fillControl(cashForm.querySelector('input[min][max]'), format(expiry, 'yyyy'));
    await fillControl(cashForm.querySelector('select'), format(expiry, 'MM'));
    await fillControl(cashForm.querySelector('[aria-label="Balance shown in Bilt"]'), '600');
    await act(async () => cashForm.dispatchEvent(new browser.Event('submit', { bubbles: true, cancelable: true })));
    const savedCard = (JSON.parse(browser.localStorage.getItem('cc-benefit-tracker:cards')!) as CreditCard[])[0];
    const cash = savedCard.benefits.find(b => b.name === 'Bilt Cash')!;
    assert.equal(cash.totalAmount, 600);
    assert.equal(cash.requiresIssuance, true);
    assert.equal(cash.expirationDate, format(expiry, 'yyyy-MM-dd'));
    assert.equal(cash.issueDate, undefined);
    assert.equal(Object.values(groupBenefitsByExpiry([savedCard])).flat().length, 1);
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('existing and new Strata Elite accounts show the Admirals Club allowance separately from the title', () => {
  const template = PREPOPULATED_CARDS.find(c => c.id === 'citi-strata-elite')!;
  const [card] = createCardAccounts(template, 1);
  const passes = card.benefits.find(benefit => benefit.catalogBenefitId === 'admirals-club-passes')!;
  assert.equal(passes.name, 'Admirals Club Passes');
  assert.equal(passes.totalAmount, 4);
  const usage = { id: 'pass-use', amount: 1, date: format(new Date(), 'yyyy-MM-dd'), description: 'Lounge visit' };
  passes.name = '4 Admirals Club Passes';
  passes.usages = [usage];
  const saved = normalizeCard(card).benefits.find(benefit => benefit.id === passes.id)!;
  assert.equal(saved.name, 'Admirals Club Passes');
  assert.equal(saved.totalAmount, 4);
  assert.deepEqual(saved.usages, [usage]);
});

test('partial DoorDash redemption consumes the coupon and deleting the entry restores it', async () => {
  browser.localStorage.clear();
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'chase-ink-preferred')!, 1)[0];
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div'); browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(BenefitDashboard, { mode: 'card' })));
    const benefit = container.querySelector('.benefit-item')!;
    await click(button(benefit, 'Redeem'));
    await fillControl(benefit.querySelector('input[type="number"]'), '8');
    await click(benefit.querySelector('button[title="Confirm"]'));
    assert.ok(benefit.textContent?.includes('Used · $8.00 saved'));
    assert.ok(!benefit.textContent?.includes('$2.00 remaining'));
    await click([...benefit.querySelectorAll('button')].find(b => b.textContent?.includes('1 entry')));
    await click(benefit.querySelector('button[title="Delete Entry"]'));
    assert.ok(benefit.textContent?.includes('$10.00 remaining'));
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('a newly published benefit absent from stored cards can record usage and survive reload', async () => {
  browser.localStorage.clear();
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'chase-sapphire-preferred')!, 1)[0];
  card.benefits = card.benefits.filter(b => b.frequency !== 'interval');
  card.details = { nickname: 'Former card', lastFour: '4321', rewardProgram: 'Points', earningRates: [], notes: 'Keep' };
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div'); browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(BenefitDashboard, { mode: 'card' })));
    const benefit = [...container.querySelectorAll('.benefit-item')].find(b => b.textContent?.includes('NEXUS'))!;
    assert.ok(benefit);
    await click(button(benefit, 'Add'));
    await fillControl(benefit.querySelector('input[type="number"]'), '120');
    await click(benefit.querySelector('button[title="Confirm"]'));
    const stored = (JSON.parse(browser.localStorage.getItem('cc-benefit-tracker:cards')!) as CreditCard[])[0];
    assert.equal(stored.benefits.find(b => b.name.includes('NEXUS'))?.usages.length, 1);
    assert.equal(stored.details?.lastFour, '4321');
    await act(async () => root.render(createElement(BenefitDashboard, { mode: 'card', key: 'reload' })));
    assert.ok(container.textContent?.includes('1 entry'));
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('monthly Bilt Cash renders once in the wallet and all benefit views, with FIFO redemption and grouped undo', async () => {
  browser.localStorage.clear();
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'bilt-palladium')!, 1)[0];
  card.details = { nickname: 'Cash account', lastFour: '1234', rewardProgram: 'Bilt', earningRates: [], notes: '' };
  const grants = Array.from({length: 11}, (_, i) => ({ ...createWelcomeCertificates({type: 'bilt_cash', quantity: 1, amount: i + 1, issueDate: format(new Date(), 'yyyy-MM-dd'), expirationDate: format(addDays(new Date(), 10 + i * 20), 'yyyy-MM-dd')})[0], earnedMonth: `${new Date().getFullYear() - 1}-${String(i + 1).padStart(2, '0')}` }));
  card.benefits.push(...grants);
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div'); browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(Wallet)));
    const walletCard = row('Cash account');
    assert.ok(walletCard.querySelector('.wallet-compact-facts')?.textContent?.includes('1 tracked perk'));
    await click(button(walletCard, 'View details'));
    assert.equal(walletCard.querySelectorAll('.cash-balance-card').length, 0);
    const cashBadges = [...walletCard.querySelectorAll('button.badge')].filter(b => b.textContent?.includes('Bilt Cash'));
    assert.equal(cashBadges.length, 0);
    for (const control of ['Redeem cash', 'Monthly balances', 'Hide from tracker', '+ Add month']) assert.ok(![...walletCard.querySelectorAll('button, summary')].some(element => element.textContent?.trim().startsWith(control)), control);
    await act(async () => root.render(createElement(BenefitDashboard, {mode: 'card'})));
    const cash = container.querySelector('.cash-balance-card')!;
    assert.ok(cash.textContent?.includes('$66.00'));
    const monthCount = new Set(grants.map(grant => grant.expirationDate?.slice(0, 7))).size;
    assert.equal(cash.querySelectorAll('tbody tr').length, monthCount);
    await click(button(cash, 'Redeem cash'));
    await fillControl(cash.querySelector('.cash-redemption-form input[type="number"]'), '3.50');
    await act(async () => cash.querySelector('form.cash-redemption-form')!.dispatchEvent(new browser.Event('submit', {bubbles: true, cancelable: true})));
    const stored = (JSON.parse(browser.localStorage.getItem('cc-benefit-tracker:cards')!) as CreditCard[])[0];
    assert.deepEqual(stored.benefits.filter(b => b.name === 'Bilt Cash').map(b => b.id), grants.map(g => g.id));
    assert.equal(stored.benefits.find(b => b.id === grants[0].id)?.usages[0].amount, 1);
    assert.equal(stored.benefits.find(b => b.id === grants[1].id)?.usages[0].amount, 2);
    assert.equal(stored.benefits.find(b => b.id === grants[2].id)?.usages[0].amount, .5);
    assert.ok(cash.querySelector('.benefit-tile-balance')?.textContent?.includes('$62.50'));
    assert.equal(cash.querySelectorAll('.cash-history-row').length, 1);
    await click(button(cash, 'Undo'));
    assert.ok(cash.querySelector('.benefit-tile-balance')?.textContent?.includes('$66.00'));
    for (const mode of ['expiry', 'category', 'card'] as const) {
      await act(async () => root.render(createElement(BenefitDashboard, {mode, key: mode})));
      assert.equal(container.querySelectorAll('.cash-balance-card').length, mode === 'expiry' ? 3 : 1, mode);
      if (mode === 'expiry') {
        assert.ok(![...container.querySelectorAll('button')].some(button=>button.textContent?.trim()==='Redeem cash'));
        assert.equal(container.querySelectorAll('a[href="#cards"]').length,3);
      }
      assert.equal(container.querySelectorAll('.cash-monthly-balances tbody tr').length, mode === 'expiry' ? 11 : monthCount, mode);
    }
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('Bilt Cash sets the exact amount shown for an expiration month and retains redemption history', async () => {
  browser.localStorage.clear();
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'bilt-palladium')!, 1)[0];
  const previousMonthEnd = endOfMonth(addMonths(new Date(), -1));
  const receivedOn = format(previousMonthEnd, 'yyyy-MM-dd');
  const expiry = endOfMonth(addMonths(previousMonthEnd, 12));
  const [monthly] = createWelcomeCertificates({ type: 'bilt_cash', quantity: 1, amount: 10.63, issueDate: receivedOn, expirationDate: format(expiry, 'yyyy-MM-dd') });
  const [sameMonth] = createWelcomeCertificates({ type: 'bilt_cash', quantity: 1, amount: 2.49, issueDate: receivedOn, expirationDate: format(addDays(expiry, -5), 'yyyy-MM-dd') });
  const [otherExpiry] = createWelcomeCertificates({ type: 'bilt_cash', quantity: 1, amount: 20, issueDate: receivedOn, expirationDate: format(addDays(expiry, 10), 'yyyy-MM-dd') });
  const usage = { id: 'existing-redemption', amount: 3, date: receivedOn, description: 'Travel' };
  card.benefits.push({ ...monthly, issueDate: undefined, earnedMonth: receivedOn.slice(0, 7), usedAmount: 3, usages: [usage] }, sameMonth, otherExpiry);
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div'); browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  const rows = () => [...container.querySelectorAll('.cash-monthly-balances tbody tr')];
  const saveBalance = async (amount: string) => {
    const form = container.querySelector('.cash-balance-form')!;
    await fillControl(form.querySelector('input[type="number"]'), amount);
    await act(async () => form.dispatchEvent(new browser.Event('submit', { bubbles: true, cancelable: true })));
  };
  const balanceButton = () => rows()[0].querySelector('button[aria-label^="Set balance for"]');
  const stored = () => (JSON.parse(browser.localStorage.getItem('cc-benefit-tracker:cards')!) as CreditCard[])[0];
  try {
    await act(async () => root.render(createElement(BenefitDashboard, { mode: 'card' })));
    assert.equal(rows().length, 2);
    assert.equal(rows()[0].querySelectorAll('.cash-expiry-button').length, 2);
    assert.equal(balanceButton()?.textContent, '$10.12');
    await click(balanceButton());
    const form = rows()[0].querySelector('.cash-balance-form')!;
    assert.equal((form.querySelector('input[type="number"]') as HTMLInputElement)?.value, '10.12');
    await saveBalance('13.20');
    assert.equal(balanceButton()?.textContent, '$13.20');
    assert.match(container.querySelector('.cash-balance-card .benefit-tile-balance')?.textContent ?? '', /\$33\.20/);

    await act(async () => root.render(createElement(BenefitDashboard, { mode: 'card', key: 'reload' })));
    assert.equal(balanceButton()?.textContent, '$13.20');
    const beforeRepeat = browser.localStorage.getItem('cc-benefit-tracker:cards');
    await click(balanceButton());
    await saveBalance('13.20');
    assert.equal(browser.localStorage.getItem('cc-benefit-tracker:cards'), beforeRepeat);
    await click(balanceButton());
    await saveBalance('0');
    assert.equal(balanceButton()?.textContent, '$0.00');
    assert.deepEqual(stored().benefits.find(b => b.id === monthly.id)?.usages, [usage]);
    assert.equal(stored().benefits.find(b => b.id === monthly.id)?.totalAmount, 3);
    assert.equal(stored().benefits.find(b => b.id === otherExpiry.id)?.totalAmount, 20);
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('Bilt legacy selection updates the actual earning table and published-rate reset follows that selection', async () => {
  browser.localStorage.clear();
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'bilt-palladium')!, 1)[0];
  const { CARD_REFERENCES } = await import('../src/data/cardDetails.ts');
  card.details = { nickname: 'Legacy earner', earningRatesSource: 'published', lastFour: '1234', rewardProgram: 'Bilt', notes: 'Keep', earningRates: CARD_REFERENCES['bilt-palladium'].earningRates.map(row => ({details: row.details, category: row.category, rate: row.rate})) };
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div'); browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(Wallet)));
    await openCardEditor('Legacy earner');
    const editor = row('Legacy earner').querySelector('.wallet-card-editor')!;
    await fillControl(editor.querySelector('select'), 'legacy');
    await act(async () => editor.dispatchEvent(new browser.Event('submit', {bubbles: true, cancelable: true})));
    const walletCard = row('Legacy earner');
    assert.ok(walletCard.querySelector('.wallet-rates')?.textContent?.includes('4% Bilt Cash'));
    assert.ok(walletCard.querySelector('.wallet-rates')?.textContent?.includes('Up to 1x'));
    assert.ok(!walletCard.querySelector('.wallet-rates')?.textContent?.includes('Up to 1.25x'));
    await click(button(walletCard, 'Customize rates'));
    await fillControl(walletCard.querySelector('.wallet-rule-row input'), 'Custom offer');
    await act(async () => walletCard.querySelector('.wallet-earning-editor')!.dispatchEvent(new browser.Event('submit', {bubbles: true, cancelable: true})));
    assert.equal(latest[0].details?.earningRatesSource, 'custom');
    assert.ok(walletCard.querySelector('.wallet-rates')?.textContent?.includes('Custom offer'));
    await click(button(walletCard, 'Customize rates'));
    await click(button(walletCard, 'Use published rates'));
    await act(async () => walletCard.querySelector('.wallet-earning-editor')!.dispatchEvent(new browser.Event('submit', {bubbles: true, cancelable: true})));
    assert.equal(latest[0].details?.earningRatesSource, 'published');
    assert.ok(walletCard.querySelector('.wallet-rates')?.textContent?.includes('4% Bilt Cash'));
    assert.equal(latest[0].details?.lastFour, '1234');
    assert.equal(latest[0].details?.notes, 'Keep');
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('wallet displays alphabetical names with stable duplicates and leaves saved order unchanged', async () => {
  browser.localStorage.clear();
  const cards = [makeCard('z', 'Zulu'), makeCard('second', 'Beta'), makeCard('a', 'Alpha'), makeCard('first', 'Beta')];
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify(cards));
  const container = browser.document.createElement('div'); browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(Wallet)));
    assert.deepEqual([...container.querySelectorAll('.wallet-card h3')].map(element => element.textContent), ['Alpha', 'Beta', 'Beta', 'Zulu']);
    await openCardEditor('Zulu');
    await enterDate('Zulu', '2026-06-01');
    await submitDate('Zulu');
    assert.deepEqual((JSON.parse(browser.localStorage.getItem('cc-benefit-tracker:cards')!) as CreditCard[]).map(card => card.id), ['z', 'second', 'a', 'first']);
    assert.deepEqual([...container.querySelectorAll('.wallet-card h3')].map(element => element.textContent), ['Alpha', 'Beta', 'Beta', 'Zulu']);
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('benefit rules live inside protections and annual schedule requests its opening date once', async () => {
  browser.localStorage.clear();
  const card = createCardAccounts(PREPOPULATED_CARDS.find(card => card.id === 'atmos-summit')!, 1)[0];
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div'); browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(Wallet)));
    await click(button(container, 'View details'));
    assert.equal(container.querySelectorAll('.wallet-benefit-rules').length, 1);
    assert.ok(container.querySelector('.wallet-benefit-rules')?.closest('.wallet-perks'));
    assert.ok(![...container.querySelectorAll('summary')].some(summary => summary.textContent === 'Benefit rules'));
    const annual = [...container.querySelectorAll('.wallet-tracked-perks .badge')].find(badge => badge.textContent?.includes('Companion Award · 25K points'))!;
    assert.equal(annual.textContent?.match(/Set opening date/g)?.length, 1);
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('anniversary override stays beside opening date and Bilt timing help is available on click', async () => {
  browser.localStorage.clear();
  const card = createCardAccounts(PREPOPULATED_CARDS.find(card => card.id === 'bilt-palladium')!, 1)[0];
  card.details = {nickname: 'Timing', rewardProgram: 'Bilt', earningRates: [], notes: ''};
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div'); browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(Wallet)));
    await openCardEditor('Timing');
    const field = row('Timing').querySelector('.wallet-opening-date')!;
    assert.ok(field.querySelector('.wallet-date-override'));
    assert.ok(field.textContent?.includes('Billing-cycle anniversary'));
    const help = field.querySelector('button[aria-label="Account anniversary timing"]')!;
    await click(help);
    assert.equal(help.getAttribute('aria-expanded'), 'true');
    assert.ok(field.querySelector('[role="note"]')?.textContent?.includes('first day of the billing cycle'));
    assert.ok(field.querySelector('[role="note"] a'));
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('only first-year free nights show a start caption, which disappears after eligibility begins', async () => {
  browser.localStorage.clear();
  const year = new Date().getFullYear();
  const cards = [
    ['chase-bonvoy-boundless', 'Future free night', `${year}-01-01`],
    ['chase-bonvoy-boundless', 'Established free night', `${year - 2}-01-01`],
    ['atmos-summit', 'Summit renewal', `${year}-01-01`],
  ].map(([template, nickname, openedOn]) => {
    const card = createCardAccounts(PREPOPULATED_CARDS.find(card => card.id === template)!, 1)[0];
    card.details = {nickname, openedOn, rewardProgram: '', earningRates: [], notes: ''};
    return card;
  });
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify(cards));
  const container = browser.document.createElement('div'); browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(Wallet)));
    for (const name of ['Future free night', 'Established free night', 'Summit renewal']) await click(button(row(name), 'View details'));
    assert.ok(row('Future free night').querySelector('.wallet-tracked-perks')?.textContent?.includes('Starts'));
    assert.ok(!row('Established free night').querySelector('.wallet-tracked-perks')?.textContent?.includes('Starts'));
    assert.ok(!row('Established free night').querySelector('.wallet-tracked-perks')?.textContent?.includes('renewal'));
    assert.ok(!row('Summit renewal').querySelector('.wallet-tracked-perks')?.textContent?.includes('renewal'));
    assert.ok(!row('Summit renewal').querySelector('.wallet-tracked-perks')?.textContent?.includes('Starts'));
  } finally { await act(async () => root.unmount()); container.remove(); }
});


test('card modal opens without focusing close, traps keyboard navigation and discards unsaved changes on dismissal', async () => {
  browser.localStorage.clear();
  const card = makeCard('modal-card', 'Modal card');
  card.details = { nickname: '', lastFour: '1234', rewardProgram: '', earningRates: [], notes: '' };
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div'); browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(Wallet)));
    const walletCard = row('Modal card');
    const trigger = button(walletCard, 'View details') as HTMLElement;
    trigger.focus();
    await click(trigger);
    const dialog = walletCard.querySelector('dialog')!;
    assert.ok(dialog.open);
    assert.equal(browser.document.activeElement, dialog);
    assert.equal(dialog.querySelector('h2')?.textContent, 'Modal card (...1234)');
    assert.equal(browser.document.body.style.overflow, 'hidden');
    await act(async () => dialog.dispatchEvent(new browser.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })));
    assert.notEqual(browser.document.activeElement, dialog);
    await click(button(walletCard, 'Edit card'));
    const nickname = [...walletCard.querySelectorAll('label')].find(label => label.textContent?.startsWith('Card nickname'))?.querySelector('input');
    await fillControl(nickname, 'Unsaved nickname');
    await act(async () => dialog.dispatchEvent(new browser.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
    assert.ok(!dialog.open);
    assert.equal(browser.document.activeElement, trigger);
    assert.equal(browser.document.body.style.overflow, '');
    await click(trigger);
    await click(button(walletCard, 'Edit card'));
    assert.equal(([...walletCard.querySelectorAll('label')].find(label => label.textContent?.startsWith('Card nickname'))?.querySelector('input') as HTMLInputElement).value, '');
    await click(dialog.querySelector('[aria-label="Close card details"]'));
    assert.ok(!dialog.open);
    assert.equal(latest[0].details?.lastFour, '1234');
    assert.equal(latest[0].details?.nickname, '');
  } finally { await act(async () => root.unmount()); container.remove(); }
});


test('eligible annual award requests an actual expiration, then becomes one usable certificate', async () => {
  browser.localStorage.clear();
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c=>c.id==='chase-bonvoy-boundless')!,1)[0];
  card.details={openedOn:'2020-01-01',rewardProgram:'Marriott',earningRates:[],notes:''};
  browser.localStorage.setItem('cc-benefit-tracker:cards',JSON.stringify([card]));
  const container=browser.document.createElement('div');browser.document.body.append(container);
  const root=createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async()=>root.render(createElement(BenefitDashboard,{mode:'card'})));
    const pending=container.querySelector('.benefit-item')!;
    assert.ok(pending.textContent?.includes('Add the expiration date shown on your issued award.'));
    assert.equal(container.querySelectorAll('.certificate-group-card').length,0);
    await click(button(pending,'Add expiration date'));
    const expiry=`${new Date().getFullYear()+1}-08-21`;
    await fillControl(pending.querySelector('input[type="date"]'),expiry);
    await click(pending.querySelector('button[title="Save Expiration Date"]'));
    const group=container.querySelector('.certificate-group-card')!;
    assert.ok(group);
    assert.equal(group.querySelector('summary')?.textContent,'Certificates (1)');
    assert.ok(!container.textContent?.includes('Add the expiration date shown'));
    const saved = normalizeCard((JSON.parse(browser.localStorage.getItem('cc-benefit-tracker:cards')!) as CreditCard[])[0]);
    const issued=saved.benefits.filter(b=>b.requiresIssuance);
    assert.equal(issued.length,1);
    assert.equal(issued[0].expirationDate?.slice(0,10),expiry);
    assert.equal(new Set(saved.benefits.map(b=>b.id)).size,saved.benefits.length);
    assert.equal(issued[0].awardSource,'annual');
    assert.equal(issued[0].annualAwardPeriodStart,`${new Date().getFullYear()}-01-01`);
  } finally {await act(async()=>root.unmount());container.remove();}
});

test('a split cash redemption stays whole in history and undo after one grant expires', async () => {
  browser.localStorage.clear();
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'bilt-palladium')!, 1)[0];
  const date = (days: number) => format(addDays(new Date(), days), 'yyyy-MM-dd');
  for (const days of [-1, 10]) {
    const grant = createWelcomeCertificates({ type: 'bilt_cash', quantity: 1, amount: 10, issueDate: date(-20), expirationDate: date(days) })[0];
    grant.usages.push({ id: crypto.randomUUID(), redemptionId: 'one-purchase', amount: days < 0 ? 10 : 3, date: date(-5), description: 'Hotel' });
    card.benefits.push(grant);
  }
  const key = 'cc-benefit-tracker:cards';
  browser.localStorage.setItem(key, JSON.stringify([card]));
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(BenefitDashboard, { mode: 'card' })));
    const cash = container.querySelector('.cash-balance-card')!;
    assert.match(cash.querySelector('.cash-history-row')!.textContent!, /\$13\.00/);
    assert.match(cash.querySelector('.benefit-tile-balance')!.textContent!, /\$7\.00/);
    await click(button(cash, 'Undo'));
    const saved: CreditCard[] = JSON.parse(browser.localStorage.getItem(key)!);
    assert.equal(saved[0].benefits.flatMap(b => b.usages).length, 0);
    assert.match(cash.querySelector('.benefit-tile-balance')!.textContent!, /\$10\.00/);
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('a certificate date editor cannot overwrite a new expiration received during editing', async () => {
  const { CertificateGroupCard } = await import('../src/components/CertificateGroupCard.tsx');
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  let saved = false;
  const award = createWelcomeCertificates({ quantity: 1, pointLimit: 50000, expirationDate: '2090-01-01' })[0];
  const render = (expirationDate: string) => act(async () => root.render(createElement(CertificateGroupCard, {
    certificates: [{ ...award, expirationDate, cardId: 'account', cardName: 'Test', annualFeeDate: '' }],
    onUpdateBenefit: () => { saved = true; }, onAddUsage: () => {}, onDeleteUsage: () => {},
  })));
  try {
    await render('2090-01-01');
    await click(container.querySelector('summary'));
    await click(button(container, 'Edit date'));
    await fillControl(container.querySelector('input'), '2090-02-02');
    await render('2090-03-03');
    await act(async () => { container.querySelector('form')!.dispatchEvent(new browser.Event('submit', { bubbles: true, cancelable: true })); });
    assert.equal(saved, false);
    assert.match(container.querySelector('[role="alert"]')!.textContent, /changed/);
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('closed card details preserve the cash reminder without suggesting deletion', async () => {
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'bilt-palladium')!, 1)[0];
  card.benefits.push(...createWelcomeCertificates({
    quantity: 1, type: 'bilt_cash', issueDate: '2025-01-03', expirationDate: '2090-06-30', amount: 123.45,
  }));
  card.closedDate = '2025-02-01';
  browser.localStorage.clear();
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(Wallet)));
    await fillControl(container.querySelector('select'), 'closed');
    await click(button(container, 'View details'));
    assert.match(container.textContent, /\$123\.45 in Bilt Cash/);
    assert.doesNotMatch(container.textContent, /You can delete it|No active perks/);
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('the Travel nickname keeps non-travel benefits in the account view', async () => {
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'citi-strata-elite')!, 1)[0];
  card.details = { nickname: 'Travel', notes: '', rewardProgram: '', earningRates: [] };
  browser.localStorage.clear();
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(BenefitDashboard, { mode: 'card' })));
    assert.match(container.textContent, /Splurge Credit/);
    assert.match(container.textContent, /Hotel Credit/);
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('the transfer announcement follows the catalog and disappears on the effective date', async () => {
  const { TransferPartners } = await import('../src/components/TransferPartners.tsx');
  const { TRANSFER_PARTNERS } = await import('../src/data/transferPartners.ts');
  const partner = TRANSFER_PARTNERS.find(p => p.id === 'hyatt')!;
  const change = partner.routes.find(r => r.program === 'bilt')!.changes![0];
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  const render = (today: string) => act(async () => root.render(createElement(TransferPartners, { cards: [], signedIn: false, today })));
  try {
    await render('2026-12-31');
    const banner = container.querySelector('.transfer-change-banner')!;
    assert(banner.textContent.includes(change.description));
    await click(button(banner, 'See change'));
    assert.equal(container.querySelector('#transfer-detail-title')?.textContent, partner.name);
    await render(change.date);
    assert(!container.querySelector('.transfer-change-banner')?.textContent.includes(change.description));
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('audit - backdated Bilt redemption uses the earliest balance available on the selected day', async () => {
  browser.localStorage.clear();
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'bilt-palladium')!, 1)[0];
  const day = (offset: number) => format(addDays(new Date(), offset), 'yyyy-MM-dd');
  const grants = [-1, 30].map(offset => createWelcomeCertificates({
    type: 'bilt_cash', quantity: 1, amount: 20, issueDate: day(-10), expirationDate: day(offset),
  })[0]);
  card.benefits.push(...grants);
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(BenefitDashboard, {mode: 'card'})));
    const cash = container.querySelector('.cash-balance-card')!;
    await click(button(cash, 'Redeem cash'));
    await fillControl(cash.querySelector('.cash-redemption-form input[type="number"]'), '10');
    await fillControl(cash.querySelector('.cash-redemption-form input[type="date"]'), day(-2));
    await act(async () => cash.querySelector('form.cash-redemption-form')!.dispatchEvent(new browser.Event('submit', {bubbles: true, cancelable: true})));
    const stored = (JSON.parse(browser.localStorage.getItem('cc-benefit-tracker:cards')!) as CreditCard[])[0];
    assert.deepEqual(grants.map(g => stored.benefits.find(b => b.id === g.id)?.usages.map(u => u.amount)), [[10], []]);
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('the wallet can adopt a catalog fee and preserve a personal override after reload', async () => {
  browser.localStorage.clear();
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'bilt-palladium')!, 1)[0];
  card.annualFeeAmount = 0;
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const name = 'Bilt Palladium';
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(Wallet)));
    await openCardEditor(name);
    await click(button(row(name), 'Use catalog fee ($495)'));
    await enterDate(name, '2026-04-20');
    await submitDate(name);
    assert.equal(latest[0].annualFeeAmount, 495);
    await openCardEditor(name);
    await fillControl(row(name).querySelector('.wallet-card-editor input[type="number"]'), '315.25');
    await submitDate(name);
    const saved = normalizeCard(JSON.parse(browser.localStorage.getItem('cc-benefit-tracker:cards')!)[0]);
    assert.equal(saved.annualFeeAmount, 315.25);
    assert.equal(saved.annualFeeDate, '2026-04-20');
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('hidden Bilt balances can be restored and do not block new cash entry', async () => {
  browser.localStorage.clear();
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'bilt-palladium')!, 1)[0];
  const grant = createWelcomeCertificates({type: 'bilt_cash', quantity: 1, amount: 15,
    issueDate: format(addDays(new Date(), -2), 'yyyy-MM-dd'), expirationDate: format(addDays(new Date(), 5), 'yyyy-MM-dd')})[0];
  card.benefits.push({...grant, isHidden:true});
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(BenefitDashboard, {mode:'card'})));
    assert.ok(button(container, '+ Add month'));
    assert.doesNotMatch(container.textContent!, /\$15\.00/);
    await act(async () => root.render(createElement(Wallet)));
    await click(button(row('Bilt Palladium'), 'View details'));
    await click(button(container, 'Show hidden Bilt Cash in tracker (1)'));
    await act(async () => root.render(createElement(BenefitDashboard, {mode:'card'})));
    assert.match(container.querySelector('.cash-balance-card')!.textContent!, /\$15\.00/);
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('switching from a scheduled Bilt refresh to legacy removes the hidden date and restores the rates', async () => {
  const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'bilt-palladium')!, 1)[0];
  browser.localStorage.clear();
  browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(Wallet)));
    const name = 'Bilt Palladium';
    await openCardEditor(name);
    await fillControl(row(name).querySelector('.wallet-plan-fields select'), 'refreshed');
    await fillControl(row(name).querySelector('.wallet-plan-fields input'), '2099-06-01');
    await submitDate(name);
    assert.equal(latest[0].details?.biltEffectiveOn, '2099-06-01');
    await openCardEditor(name);
    await fillControl(row(name).querySelector('.wallet-plan-fields select'), 'legacy');
    await submitDate(name);
    assert.equal(latest[0].details?.biltBenefitPlan, 'legacy');
    assert.equal(latest[0].details?.biltEffectiveOn, '');
    assert.ok(row(name).querySelector('.wallet-rates')?.textContent?.includes('4% Bilt Cash'));
  } finally { await act(async () => root.unmount()); container.remove(); }
});

for (const product of ['atmos-summit', 'chase-bonvoy-boundless']) {
  test(`${product} keeps the original award year when confirmation spans an anniversary`, async t => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-08-19T23:58:00') });
    const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === product)!, 1)[0];
    card.details = { openedOn: '2025-08-20', rewardProgram: '', earningRates: [], notes: '' };
    browser.localStorage.clear();
    browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([card]));
    const container = browser.document.createElement('div');
    browser.document.body.append(container);
    const root = createRoot(container as unknown as HTMLDivElement);
    const render = () => act(async () => root.render(createElement(BenefitDashboard, { mode: 'card' })));
    try {
      await render();
      await click(button(container, 'Add expiration date'));
      await fillControl(container.querySelector('.benefit-item input[type="date"]'), '2027-08-21');
      t.mock.timers.tick(240000);
      await render();
      await click(container.querySelector('button[title="Save Expiration Date"]'));
      const saved = () => normalizeCard(JSON.parse(browser.localStorage.getItem('cc-benefit-tracker:cards')!)[0]);
      const years = () => saved().benefits.filter(b => b.awardSource === 'annual').map(b => b.annualAwardPeriodStart).sort();
      assert.deepEqual(years(), ['2026-08-20']);
      await click(button(container, 'Add expiration date'));
      await fillControl(container.querySelector('.benefit-item input[type="date"]'), '2028-08-21');
      await click(container.querySelector('button[title="Save Expiration Date"]'));
      assert.deepEqual(years(), ['2026-08-20', '2027-08-20']);
      assert.ok(!container.textContent?.includes('Add expiration date'));
    } finally { await act(async () => root.unmount()); container.remove(); }
  });

  test(`${product} allows correction of an expired renewal without counting it twice`, async t => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 30, 12) });
    const { applyBenefitUpdates } = await import('../src/utils/benefitUpdates.ts');
    const { getTrackedBenefits } = await import('../src/utils/cardStatus.ts');
    const card = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === product)!, 1)[0];
    card.details = { openedOn: '2025-08-20', rewardProgram: '', earningRates: [], notes: '' };
    const award = card.benefits.find(b => b.annualCardBenefit)!;
    const mistaken = applyBenefitUpdates(card, [{ benefitId: award.id, updates: { isExpirationSet: true, expirationDate: '2026-08-21' } }]);
    browser.localStorage.clear();
    browser.localStorage.setItem('cc-benefit-tracker:cards', JSON.stringify([mistaken]));
    const container = browser.document.createElement('div');
    browser.document.body.append(container);
    const root = createRoot(container as unknown as HTMLDivElement);
    try {
      await act(async () => root.render(createElement(Wallet)));
      const matching = () => getTrackedBenefits(latest[0]).filter(b => b.catalogBenefitId === award.catalogBenefitId);
      assert.equal(matching().length, 0);
      await click(button(container, 'View details'));
      const archive = [...container.querySelectorAll('summary')].find(s => s.textContent === 'Expired certificates (1)');
      await click(archive);
      const row = archive!.parentElement!;
      assert.match(row.textContent!, /Expired Aug 21, 2026/);
      assert.ok(!row.textContent?.includes('Mark used'));
      await click(button(row, 'Edit date'));
      await fillControl(row.querySelector('input'), '2027-08-21');
      await act(async () => row.querySelector('form')!.dispatchEvent(new browser.Event('submit', { bubbles: true, cancelable: true })));
      assert.equal(container.textContent?.includes('Expired certificates'), false);
      assert.deepEqual(matching().map(b => b.id), [award.id]);
      assert.equal(matching()[0].expirationDate, '2027-08-21');
      assert.equal(matching()[0].annualAwardPeriodStart, '2026-08-20');
      assert.equal(getTrackedBenefits(latest[0], new Date(2027, 7, 20)).filter(b => b.catalogBenefitId === award.catalogBenefitId).length, 2);
    } finally { await act(async () => root.unmount()); container.remove(); }
  });
}

test('editing an anniversary cannot combine two fully used travel credits into one period', async () => {
  const [card] = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'cap1-venture-x')!, 1);
  card.details = { openedOn: '2024-11-01', rewardProgram: '', notes: '', earningRates: [] };
  const credit = card.benefits.find(b => b.frequency === 'anniversary')!;
  credit.usages = ['2025-10-30', '2025-11-02'].map(date => ({ id: date, date, amount: 300, description: 'Travel' }));
  const key = 'cc-benefit-tracker:cards';
  browser.localStorage.clear();
  browser.localStorage.setItem(key, JSON.stringify([card]));
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(Wallet)));
    await openCardEditor('Venture X');
    const input = container.querySelector('.wallet-date-override-fields input');
    await fillControl(input, '2024-10-30');
    await submitDate('Venture X');
    assert.match(container.querySelector('[role="alert"]')!.textContent!, /Travel Credit.*2025-10-30/);
    assert.equal(browser.localStorage.getItem(key), JSON.stringify([card]));
    await fillControl(input, '2024-10-31');
    await submitDate('Venture X');
    assert.equal(latest[0].details?.anniversaryOn, '2024-10-31');
    assert.deepEqual(latest[0].benefits.find(b => b.id === credit.id)?.usages, credit.usages);
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('an expired cash grant stays editable beside an active grant without inflating balances', async () => {
  const [card] = createCardAccounts(PREPOPULATED_CARDS.find(c => c.id === 'bilt-palladium')!, 1);
  const day = (offset: number) => format(addDays(new Date(), offset), 'yyyy-MM-dd');
  for (const [amount, expiryOffset] of [[40, 20], [50, 21]]) card.benefits.push(...createWelcomeCertificates({
    type: 'bilt_cash', quantity: 1, amount, issueDate: day(-20), expirationDate: day(expiryOffset),
  }));
  const key = 'cc-benefit-tracker:cards';
  browser.localStorage.clear();
  browser.localStorage.setItem(key, JSON.stringify([card]));
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  const edit = async (value: string) => {
    await click(container.querySelector('.cash-expiry-button'));
    await fillControl(container.querySelector('.cash-expiry-form input'), value);
    await act(async () => container.querySelector('.cash-expiry-form')!.dispatchEvent(new browser.Event('submit', { bubbles: true, cancelable: true })));
  };
  try {
    await act(async () => root.render(createElement(BenefitDashboard, { mode: 'card' })));
    await edit(day(-1));
    await act(async () => root.render(createElement(BenefitDashboard, { mode: 'expiry', key: 'expiry' })));
    assert.equal(container.querySelectorAll('.cash-expiry-button').length, 1);
    await act(async () => root.render(createElement(BenefitDashboard, { mode: 'card', key: 'reload' })));
    assert.equal(container.querySelectorAll('.cash-expiry-button').length, 2);
    assert.match(container.querySelector('.cash-balance-card')!.textContent!, /Expired/);
    assert.match(container.querySelector('.cash-balance-card .benefit-tile-balance')!.textContent!, /\$50\.00/);
    await edit(day(21));
    assert.match(container.querySelector('.cash-balance-card .benefit-tile-balance')!.textContent!, /\$90\.00/);
    assert.equal(container.querySelectorAll('.cash-expiry-button').length, 1);
    const saved: CreditCard = JSON.parse(browser.localStorage.getItem(key)!)[0];
    assert.deepEqual(saved.benefits.map(b => b.id), card.benefits.map(b => b.id));
  } finally { await act(async () => root.unmount()); container.remove(); }
});

test('tracker group headings are focusable native buttons that announce their open state', async () => {
  const container = browser.document.createElement('div');
  browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  let toggles = 0;
  const render = (isCollapsed: boolean) => act(async () => root.render(createElement(BenefitGroup, {
    groupKey: 'Travel', benefits: [], isCollapsed, onToggle: () => { toggles++; },
    isByExpiry: false, showGlobalExpiryDate: true, onToggleExpiry: () => {},
    onAddUsage: () => {}, onDeleteUsage: () => {}, onUpdateBenefit: () => {},
  })));
  try {
    await render(false);
    const trigger = container.querySelector('button.group-header')!;
    assert.equal(trigger.getAttribute('aria-expanded'), 'true');
    trigger.focus();
    assert.equal(browser.document.activeElement, trigger);
    await click(trigger);
    assert.equal(toggles, 1);
    await render(true);
    assert.equal(trigger.getAttribute('aria-expanded'), 'false');
    assert.equal(browser.document.activeElement, trigger);
  } finally { await act(async () => root.unmount()); container.remove(); }
});
