import type { CreditCard } from '../types/index';
import { assertWalletShape, canonicalJson } from './structuralData';

const unassigned = 'unscoped-device';
const recoveryKey = (uid: string) => `cc-benefit-tracker:recovery:${uid}`;
const dismissedKey = (uid: string) => `cc-benefit-tracker:recovery-reviewed:${uid}`;
interface Entry { savedAt: string; state: { unscopedDeviceCopy?: { cards: CreditCard[] } } }

function entries(uid: string): Entry[] {
  const value = JSON.parse(localStorage.getItem(recoveryKey(uid)) ?? '[]');
  if (!Array.isArray(value)) throw new Error('The device recovery archive needs review.');
  return value;
}

export function backup(uid: string | null, state: unknown): string {
  const owner = uid || unassigned;
  const previous = entries(owner);
  const last = previous.at(-1);
  if (last && canonicalJson(last.state) === canonicalJson(state)) return last.savedAt;
  const savedAt = new Date().toISOString();
  // Unassigned copies must survive unrelated sign-ins until ownership can be matched.
  const value = JSON.stringify([...(uid ? previous.slice(-4) : previous), { savedAt, state }]);
  localStorage.setItem(recoveryKey(owner), value);
  if (localStorage.getItem(recoveryKey(owner)) !== value) throw new Error('Could not save the recovery copy.');
  return savedAt;
}

export interface RecoveryOffer { uid: string; savedAt: string; cards: CreditCard[] }

/** Old devices had no owner key. Never infer ownership from a product, name or last four. */
export function findRecovery(uid: string, cloud: CreditCard[]): RecoveryOffer | null {
  const reviewed = localStorage.getItem(dismissedKey(uid)) ?? '';
  const accountIds = new Set(cloud.map(card => card.id));
  const legacyAccountId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
  for (const entry of entries(unassigned).reverse()) {
    const saved = entry?.state?.unscopedDeviceCopy?.cards;
    if (!saved || entry.savedAt <= reviewed) continue;
    assertWalletShape(saved);
    const cards = saved.filter(card => legacyAccountId.test(card.id) && accountIds.has(card.id));
    if (cards.some(card => canonicalJson(card) !== canonicalJson(cloud.find(c => c.id === card.id)))) {
      return { uid, savedAt: entry.savedAt, cards };
    }
  }
  return null;
}

export function dismissRecovery(offer: RecoveryOffer) {
  localStorage.setItem(dismissedKey(offer.uid), offer.savedAt);
}

export function downloadWallet(value: unknown, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
