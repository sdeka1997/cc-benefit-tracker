import { EXPIRY_GROUPS, TRAVEL_CATEGORIES } from '../constants';
import { IndependentCardGrid } from './IndependentCardGrid';
import type { BenefitUpdateHandler } from '../utils/benefitUpdates';
import React from 'react';
import { ChevronDown, ChevronUp, Clock, CreditCard as CardIcon } from 'lucide-react';
import { addDays } from 'date-fns';
import { CardAccountLabel } from './CardAccountLabel';
import { CertificateGroupCard } from './CertificateGroupCard';
import { CashBalanceCard } from './CashBalanceCard';
import { certificateDisplayItems } from '../utils/certificateGrouping';
import { BenefitItem } from './BenefitItem';
import { getStatusColor } from '../utils/dateUtils';
import { calculateBenefitMetrics } from '../utils/benefitMetrics';
import { benefitDateNeeded } from '../utils/benefitRules';
import type { WelcomeCertificateInput } from '../utils/certificates';
import type { GroupedBenefits, AnnualFeeEntry } from '../utils/groupingUtils';

interface BenefitGroupProps {
  groupKey: string;
  benefits: GroupedBenefits[string];
  isCollapsed: boolean;
  onToggle: () => void;
  isByExpiry: boolean;
  showGlobalExpiryDate: boolean;
  onToggleExpiry: () => void;
  hideCardLabel: boolean;
  annualFees?: AnnualFeeEntry[];
  onAddUsage: (cardId: string, bId: string, amt: number, desc: string, date: string) => void;
  onDeleteUsage: (cardId: string, bId: string, uId: string) => void;
  onUpdateBenefit: BenefitUpdateHandler;
  onAddCertificates?: (id: string, input: WelcomeCertificateInput) => void;
}

export const BenefitGroup: React.FC<BenefitGroupProps> = ({
  groupKey,
  benefits,
  isCollapsed,
  onToggle,
  isByExpiry,
  showGlobalExpiryDate,
  onToggleExpiry,
  hideCardLabel,
  annualFees,
  onAddUsage,
  onDeleteUsage,
  onUpdateBenefit,
  onAddCertificates
}) => {
  const groupName = groupKey.includes('|') ? groupKey.slice(groupKey.indexOf('|') + 1) : groupKey;

  let groupRemaining = 0;
  benefits.forEach(b => {
    const { remaining } = calculateBenefitMetrics(b, b.annualFeeDate);
    const isMonetary = !b.unit || b.unit === '$';
    if (isMonetary) {
      groupRemaining += remaining;
    }
  });

  const getHeaderStatusColor = () => {
    return 'var(--status-green)'; 
  };

  const renderBenefits = (items: GroupedBenefits[string]) => certificateDisplayItems(items).map(item => item.kind === 'certificates'
    ? <CertificateGroupCard key={item.key} certificates={item.certificates} onAddUsage={onAddUsage} onDeleteUsage={onDeleteUsage} onUpdateBenefit={onUpdateBenefit} />
    : item.kind === 'cash' ? <CashBalanceCard key={item.key} grants={item.grants} scope={isByExpiry ? 'expiry' : 'all'} onUpdateBenefit={onUpdateBenefit} onAddCash={onAddCertificates ? input => onAddCertificates(item.grants[0].cardId, input) : undefined} />
    : <BenefitCard key={`${item.benefit.cardId}:${item.benefit.id}`} b={item.benefit} hideCardLabel={hideCardLabel} isByExpiry={isByExpiry} showGlobalExpiryDate={showGlobalExpiryDate} onToggleExpiry={onToggleExpiry} onAddUsage={onAddUsage} onDeleteUsage={onDeleteUsage} onUpdateBenefit={onUpdateBenefit} />);

  const feeCards = annualFees?.map(fee => <AnnualFeeCard
    key={`fee-${fee.cardId}`} fee={fee}
    showGlobalExpiryDate={showGlobalExpiryDate} onToggleExpiry={onToggleExpiry}
  />);

  return (
    <div style={{ marginBottom: '2rem' }}>
      <div className="group-header" style={{ justifyContent: 'space-between', display: 'flex', width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer' }} onClick={onToggle}>
          {isCollapsed ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
          <span style={{ textTransform: 'capitalize', fontWeight: 'bold' }}>{groupName}</span>
          {groupKey !== EXPIRY_GROUPS.FULLY_USED && benefits.some(b => !b.unit || b.unit === '$') && (
            <span className="badge" style={{ backgroundColor: getHeaderStatusColor(), color: 'var(--text-main)', border: 'none', fontWeight: 'bold' }}>
              ${groupRemaining.toFixed(2)} remaining
            </span>
          )}
        </div>
      </div>
      
      {!isCollapsed && (
        <div className="benefit-group-content">
          {groupKey === 'Travel' ? <>
            {TRAVEL_CATEGORIES.map(subCat => {
              const subBenefits = benefits.filter(b => b.category === subCat);
              if (!subBenefits.length) return null;
              return <section key={subCat}>
                <div style={{ marginTop: '1rem', marginBottom: '0.5rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '4px' }}>
                  <h5 style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{subCat}</h5>
                </div>
                <IndependentCardGrid gap={24}>{renderBenefits(subBenefits)}</IndependentCardGrid>
              </section>;
            })}
            {!!feeCards?.length && <IndependentCardGrid gap={24}>{feeCards}</IndependentCardGrid>}
          </> : <IndependentCardGrid gap={24}>{renderBenefits(benefits)}{feeCards}</IndependentCardGrid>}
        </div>
      )}
    </div>
  );
};

interface AnnualFeeCardProps {
  fee: AnnualFeeEntry;
  showGlobalExpiryDate: boolean;
  onToggleExpiry: () => void;
}

const AnnualFeeCard: React.FC<AnnualFeeCardProps> = ({ fee, showGlobalExpiryDate, onToggleExpiry }) => {
  const statusColor = getStatusColor(fee.daysLeft, false);

  return (
    <div className="card" style={{
      padding: '1rem',
      border: '1px solid rgba(245, 158, 11, 0.3)',
      backgroundColor: 'rgba(245, 158, 11, 0.04)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
        <CardAccountLabel name={fee.cardName} lastFour={fee.cardLastFour} />
        <span
          className="badge"
          style={{ color: statusColor, display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.65rem', cursor: 'pointer', userSelect: 'none' }}
          onClick={onToggleExpiry}
        >
          <Clock size={10} />
          {showGlobalExpiryDate ? fee.dueDate.toLocaleDateString() : `${fee.daysLeft}d left`}
        </span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <CardIcon size={14} color="var(--text-muted)" />
          <span style={{ fontWeight: '600', fontSize: '0.9rem' }}>Annual Fee</span>
        </div>
        <span style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--text-main)' }}>
          ${fee.amount}
        </span>
      </div>
    </div>
  );
};

interface BenefitCardProps {
  b: GroupedBenefits[string][number];
  hideCardLabel: boolean;
  isByExpiry: boolean;
  showGlobalExpiryDate: boolean;
  onToggleExpiry: () => void;
  onAddUsage: BenefitGroupProps['onAddUsage'];
  onDeleteUsage: BenefitGroupProps['onDeleteUsage'];
  onUpdateBenefit: BenefitGroupProps['onUpdateBenefit'];
}

const BenefitCard: React.FC<BenefitCardProps> = ({
  b,
  hideCardLabel,
  isByExpiry,
  showGlobalExpiryDate,
  onToggleExpiry,
  onAddUsage,
  onDeleteUsage,
  onUpdateBenefit
}) => {
  const { daysLeft, isFullyUsed, expiryDate } = calculateBenefitMetrics(b, b.annualFeeDate);
  const hasHeader = !hideCardLabel || isByExpiry;
  const needsInfo = benefitDateNeeded(b);
  const resetDate = expiryDate ? addDays(expiryDate, 1) : null;

  return (
    <div className="card" style={{ 
      padding: '1rem', 
      opacity: isFullyUsed ? 0.7 : 1,
      backgroundColor: needsInfo ? 'rgba(245, 158, 11, 0.05)' : 'white',
      border: needsInfo ? '1px solid rgba(245, 158, 11, 0.3)' : '1px solid var(--border-color)',
      boxShadow: needsInfo ? '0 0 10px rgba(245, 158, 11, 0.1)' : 'none'
    }}>
      {hasHeader && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
          {!hideCardLabel && <CardAccountLabel name={b.cardName} lastFour={b.cardLastFour} />}
          {needsInfo ? <span className="badge">Date needed</span> : (
            <span 
              className="badge" 
              style={{ 
                color: isFullyUsed ? 'var(--text-muted)' : getStatusColor(daysLeft, isFullyUsed), 
                display: 'flex', 
                alignItems: 'center', 
                gap: '4px', 
                fontSize: '0.65rem',
                cursor: (isFullyUsed || b.frequency === 'interval') ? 'default' : 'pointer',
                userSelect: 'none',
                opacity: isFullyUsed ? 0.8 : 1
              }}
              onClick={(isFullyUsed || b.frequency === 'interval') ? undefined : onToggleExpiry}
            >
              <Clock size={10} />
              {isFullyUsed 
                ? b.requiresIssuance ? 'Used' : resetDate ? `Available on ${resetDate.toLocaleDateString()}` : 'Date needed'
                : b.frequency === 'interval'
                  ? 'Available now'
                  : (showGlobalExpiryDate)
                    ? expiryDate?.toLocaleDateString() ?? 'No expiration'
                    : Number.isFinite(daysLeft) ? `${daysLeft}d left` : 'No expiration'
              }
            </span>
          )}
        </div>
      )}
      <BenefitItem 
        benefit={b} 
        annualFeeDate={b.annualFeeDate}
        hideBorder={!hasHeader}
        hideAddButton={isFullyUsed}
        onAddUsage={(bId, amt, desc, date) => onAddUsage(b.cardId, bId, amt, desc, date)}
        onDeleteUsage={(bId, uId) => onDeleteUsage(b.cardId, bId, uId)}
        onUpdateBenefit={(bId, updates) => onUpdateBenefit(b.cardId, bId, updates)}
      />
    </div>
  );
};
