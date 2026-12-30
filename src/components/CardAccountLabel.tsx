import { accountSuffix } from '../utils/stringUtils';
export function CardAccountLabel({ name, lastFour }: { name: string; lastFour?: string }) {
  return <span className="benefit-account-label">{name}{accountSuffix(lastFour)}</span>;
}
