import type { ReactNode } from 'react';
import { CardAccountLabel } from './CardAccountLabel';

interface Props {
  accountName?: string;
  lastFour?: string;
  balance: ReactNode;
  emphasizeBalance?: boolean;
  title: string;
  caption: string;
  className?: string;
  children: ReactNode;
}

export function BenefitTile({ accountName, lastFour, balance, title, caption, emphasizeBalance = false, className = '', children }: Props) {
  return <section className={`card benefit-tile ${emphasizeBalance ? 'benefit-tile--balance' : ''} ${className}`}>
    <div className="benefit-tile-header">
      {accountName && <CardAccountLabel name={accountName} lastFour={lastFour} />}
      {!emphasizeBalance && <span className="benefit-tile-balance">{balance}</span>}
    </div>
    <div className="benefit-tile-heading"><h4>{title}</h4>{emphasizeBalance && <span className="benefit-tile-balance">{balance}</span>}</div>
    <p className="benefit-tile-caption">{caption}</p>
    {children}
  </section>;
}
