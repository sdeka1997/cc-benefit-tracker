export function CardAccountLabel({ name, lastFour }: { name: string; lastFour?: string }) {
  const digits = lastFour && /^\d{4}$/.test(lastFour) ? lastFour : '';
  return <span className="benefit-account-label">{name}{digits ? ` (...${digits})` : ''}</span>;
}
