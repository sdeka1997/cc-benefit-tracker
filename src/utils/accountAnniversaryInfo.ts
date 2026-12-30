import { getCardReference } from '../data/cardDetails';
import type { CreditCard } from '../types/index';

export interface AccountAnniversaryInfo { explanation: string; flag?: string; source?: string }
export function accountAnniversaryInfo(card: CreditCard): AccountAnniversaryInfo {
  return getCardReference(card)?.anniversaryInfo ?? { explanation: 'The opening date normally supplies the annual anniversary. Use an override only if the issuer confirms a different date. Fee posting and issued-certificate expiration are separate.' };
}
