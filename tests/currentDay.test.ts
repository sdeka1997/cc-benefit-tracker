import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { createElement, act } from 'react';
import { useCurrentDay } from '../src/hooks/useCurrentDay.ts';
const browser = new Window({ url: 'http://localhost:5173/' });
Object.assign(globalThis, { window: browser, document: browser.document, HTMLElement: browser.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: browser.navigator });
const { createRoot } = await import('react-dom/client');

test('returning to an app open across midnight advances its calendar day', async () => {
  let now = new Date(2026, 11, 31, 23, 59);
  const clock = () => now;
  function Clock() { return createElement('span', null, useCurrentDay(clock)); }
  const container = browser.document.createElement('div'); browser.document.body.append(container);
  const root = createRoot(container as unknown as HTMLDivElement);
  try {
    await act(async () => root.render(createElement(Clock)));
    assert.equal(container.textContent, '2026-12-31');
    now = new Date(2027, 0, 1, 0, 1);
    await act(async () => browser.dispatchEvent(new browser.Event('focus')));
    assert.equal(container.textContent, '2027-01-01');
    now = new Date(2027, 0, 2);
    await act(async () => browser.document.dispatchEvent(new browser.Event('visibilitychange')));
    assert.equal(container.textContent, '2027-01-02');
  } finally { await act(async () => root.unmount()); container.remove(); }
});
