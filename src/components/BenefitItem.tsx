import React, { useState } from 'react';
import { Trash2, ChevronDown, ChevronUp, History, Plus, X as CloseIcon, Check, Calendar, AlertCircle } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { benefitHistory } from '../utils/benefitHistory';
import type { Benefit } from '../types/index';
import { getStatusColor } from '../utils/dateUtils';
import { getDisplayBenefitName, getAwardTitle } from '../utils/stringUtils';
import { formatBenefitValue, getBenefitScheduleLabel } from '../utils/formatUtils';
import { calculateBenefitMetrics, needsAnniversaryDate } from '../utils/benefitMetrics';
import { MinimalButton } from './MinimalButton';
import { STATUS_COLORS, BENEFIT_CONFIGS } from '../constants';
import { benefitDateNeeded, annualCertificateExpirationNeeded } from '../utils/benefitRules';

interface BenefitItemProps {
  benefit: Benefit;
  onAddUsage: (benefitId: string, amount: number, description: string, date: string) => void;
  onDeleteUsage: (benefitId: string, usageId: string) => void;
  onUpdateBenefit?: (bId: string, updates: Partial<Benefit>) => void;
  annualFeeDate?: string;
  hideBorder?: boolean;
  hideAddButton?: boolean;
}

export const BenefitItem: React.FC<BenefitItemProps> = ({ 
  benefit, 
  onAddUsage, 
  onDeleteUsage, 
  onUpdateBenefit,
  annualFeeDate, 
  hideBorder, 
  hideAddButton 
}) => {
  const [error, setError] = useState('');
  const [quickAmount, setQuickAmount] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [usageDate, setUsageDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [showHistory, setShowHistory] = useState(false);
  const [historyScope, setHistoryScope] = useState<'period' | 'all'>('period');
  const periodHistory = benefitHistory(benefit, annualFeeDate, 'period');
  const visibleHistory = historyScope === 'all' ? benefitHistory(benefit, annualFeeDate, 'all') : periodHistory;
  const [showAddForm, setShowAddForm] = useState(false);
  const [isEditingExpiration, setIsEditingExpiration] = useState(false);
  const [tempExpirationDate, setTempExpirationDate] = useState<string>(benefit.expirationDate ? benefit.expirationDate.split('T')[0] : '');

  // Calculate current period metrics using centralized utility
  const metrics = calculateBenefitMetrics(benefit, annualFeeDate);
  const { currentUsedAmount, remaining, remainingPercent, percent, expiryDate } = metrics;

  const isMonetary = !benefit.unit || benefit.unit === '$';
  const displayName = getDisplayBenefitName(benefit.name);
  const config = BENEFIT_CONFIGS[displayName];

  const handleAdd = () => {
    const amount = parseFloat(quickAmount);
    if (!isNaN(amount) && amount > 0 && amount <= remaining) {
      // Parse the local date string (YYYY-MM-DD) correctly to avoid UTC timezone shifts
      const [year, month, day] = usageDate.split('-').map(Number);
      const localDate = new Date(year, month - 1, day, 12, 0, 0); // Set to noon local time
      
      try { onAddUsage(benefit.id, amount, description || 'Manual entry', localDate.toISOString()); setError(''); } catch (failure) { setError((failure as Error).message); return; }
      setQuickAmount('');
      setDescription('');
      setUsageDate(format(new Date(), 'yyyy-MM-dd'));
      setShowAddForm(false);
    }
  };

  const subHeaderParts = [
    config?.hideTotalInSubheader ? null : formatBenefitValue(benefit.totalAmount, benefit.unit),
    getBenefitScheduleLabel(benefit),
    benefit.category?.toLowerCase()
  ].filter(Boolean);

  const needsInfo = benefitDateNeeded(benefit);
  const needsExpiration = annualCertificateExpirationNeeded(benefit);
  const hasEditableExpiry = needsAnniversaryDate(benefit) && (!!benefit.requiresIssuance || !!benefit.isExpirationSet || !benefit.accountAnniversary || needsExpiration);

  return (
    <div className="benefit-item" style={hideBorder ? { borderTop: 'none', marginTop: 0, paddingTop: 0 } : {}}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <h4 style={{ margin: 0 }}>{getAwardTitle(benefit)}</h4>
            {hasEditableExpiry && (!needsInfo || needsExpiration) && (!needsExpiration || isEditingExpiration) && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                {isEditingExpiration || !benefit.isExpirationSet ? (
                  <>
                    <Calendar size={14} color="var(--text-muted)" />
                    <input 
                      type="date" 
                      value={tempExpirationDate} 
                      onChange={e => setTempExpirationDate(e.target.value)}
                      style={{ 
                        height: '20px', 
                        padding: '0 4px', 
                        fontSize: '0.65rem', 
                        borderRadius: '4px', 
                        border: `1px solid ${needsInfo ? 'var(--warning)' : 'var(--border-color)'}`,
                      }}
                      autoFocus={isEditingExpiration}
                    />
                    <button 
                      onClick={() => {
                        if (!tempExpirationDate || !onUpdateBenefit) return;
                        try {
                          onUpdateBenefit(benefit.id, { expirationDate: tempExpirationDate, isExpirationSet: true });
                          setError(''); setIsEditingExpiration(false);
                        } catch (failure) { setError((failure as Error).message); }
                      }}
                      style={{ background: 'none', border: 'none', color: 'var(--success)', cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center' }}
                      title="Save Expiration Date"
                    >
                      <Check size={14} />
                    </button>
                    {benefit.isExpirationSet && (
                      <button 
                        onClick={() => {
                          if (!onUpdateBenefit) return;
                          onUpdateBenefit(benefit.id, { expirationDate: '', isExpirationSet: false });
                          setTempExpirationDate('');
                          setIsEditingExpiration(false);
                        }}
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center' }}
                        title="Clear Expiration Date"
                      >
                        <CloseIcon size={14} />
                      </button>
                    )}
                  </>
                ) : (
                  <MinimalButton 
                    onClick={() => {
                      setIsEditingExpiration(true);
                      setTempExpirationDate(benefit.expirationDate ? benefit.expirationDate.split('T')[0] : '');
                    }}
                    color="var(--primary)"
                    title={`Expires: ${expiryDate?.toLocaleDateString() ?? 'not set'}`}
                  >
                    <Calendar size={14} />
                  </MinimalButton>
                )}
              </div>
            )}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '2px' }}>
            <span>{subHeaderParts.join(' • ')}</span>
          </div>
        </div>
      </div>

      {needsInfo && (
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          gap: '6px', 
          backgroundColor: 'rgba(245, 158, 11, 0.1)', 
          padding: '4px 8px', 
          borderRadius: '4px', 
          marginTop: '8px',
          border: '1px solid rgba(245, 158, 11, 0.2)'
        }}>
          <AlertCircle size={12} color="var(--warning)" />
          <span style={{ fontSize: '0.65rem', color: '#92400e', fontWeight: '500' }}>
            {needsExpiration ? 'Add the expiration date shown on your issued award.' : 'Set the card opening date or account anniversary in My Wallet → Edit card. Fee dates do not control benefit resets.'}
          </span>
          {needsExpiration && !isEditingExpiration && <button type="button" className="wallet-text-button" onClick={() => { setTempExpirationDate(''); setIsEditingExpiration(true); }}>Add expiration date</button>}
        </div>
      )}

      {error && <p role="alert" className="wallet-form-error">{error}</p>}
      <div className="progress-container" style={{ marginTop: '12px' }}>
        <div 
          className="progress-bar" 
          style={{ 
            width: `${percent}%`, 
            background: getStatusColor(metrics.daysLeft, metrics.isFullyUsed)
          }} 
        />
      </div>

      {!hideAddButton && !needsInfo && showAddForm && (
        <div style={{ display: 'flex', gap: '6px', marginTop: '10px', padding: '8px', background: '#f8fafc', borderRadius: '4px', border: '1px solid var(--border-color)', alignItems: 'center' }}>
          <input 
            type="date"
            max={format(new Date(), 'yyyy-MM-dd')}
            value={usageDate}
            onChange={(e) => setUsageDate(e.target.value)}
            style={{ width: '110px', padding: '4px 6px', fontSize: '0.8rem', borderRadius: '4px', border: '1px solid var(--border-color)' }}
            autoFocus
          />
          <input 
            type="number" 
            min="0.01"
            max={remaining}
            step="any"
            placeholder={isMonetary ? "$" : "#"} 
            value={quickAmount}
            onChange={(e) => setQuickAmount(e.target.value)}
            style={{ width: '60px', padding: '4px 6px', fontSize: '0.85rem', borderRadius: '4px', border: '1px solid var(--border-color)' }}
          />
          <input 
            placeholder="Note" 
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            style={{ flex: 1, padding: '4px 6px', fontSize: '0.85rem', borderRadius: '4px', border: '1px solid var(--border-color)' }}
          />
          <MinimalButton onClick={handleAdd} color={STATUS_COLORS.SUCCESS} title="Confirm">
            <Check size={16} />
          </MinimalButton>
          <MinimalButton onClick={() => setShowAddForm(false)} color={STATUS_COLORS.MUTED} title="Cancel">
            <CloseIcon size={16} />
          </MinimalButton>
        </div>
      )}
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button 
            onClick={() => setShowHistory(!showHistory)}
            style={{ 
              background: 'none', 
              border: 'none', 
              color: 'var(--primary)', 
              fontSize: '0.75rem', 
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: 0
            }}
          >
            <History size={14} />
            {visibleHistory.length} {visibleHistory.length === 1 ? 'entry' : 'entries'} {showHistory ? <ChevronUp size={12}/> : <ChevronDown size={12}/>}
          </button>
          
          {!hideAddButton && !needsInfo && (
            <button 
              onClick={() => setShowAddForm(!showAddForm)} 
              style={{ 
                background: 'none', 
                border: 'none', 
                color: showAddForm ? 'var(--primary)' : 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '0.75rem',
                fontWeight: '500',
                cursor: 'pointer',
                padding: '0 4px'
              }}
              title="Log Usage"
            >
              <Plus size={14} />
              <span>{benefit.redemptionMode === 'single_use' ? 'Redeem' : 'Add'}</span>
            </button>
          )}
        </div>
        <div style={{ fontSize: '0.75rem', textAlign: 'right', color: remainingPercent < 10 ? STATUS_COLORS.DANGER : STATUS_COLORS.MUTED, fontWeight: '500' }}>
          {needsInfo ? 'Date needed' : benefit.redemptionMode === 'single_use' && metrics.isFullyUsed ? `Used · ${formatBenefitValue(currentUsedAmount, benefit.unit)} saved` : config?.displayMode === 'spent'
            ? `${formatBenefitValue(currentUsedAmount, benefit.unit)} spent`
            : (remaining > 0 ? `${formatBenefitValue(remaining, benefit.unit)} remaining` : 'Fully used!')}
        </div>
      </div>

      {showHistory && (
        <div className="benefit-history">
          <div className="benefit-history-scope" aria-label="Usage history period"><button type="button" aria-pressed={historyScope === 'period'} onClick={() => setHistoryScope('period')}>Current period ({periodHistory.length})</button><button type="button" aria-pressed={historyScope === 'all'} onClick={() => setHistoryScope('all')}>All history ({benefit.usages.length})</button></div>
        <div style={{ marginTop: '6px', maxHeight: '150px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '4px', padding: '8px' }}>
          {visibleHistory.length === 0 ? (
            <div style={{ fontSize: '0.75rem', color: STATUS_COLORS.MUTED, textAlign: 'center' }}>{historyScope === 'period' ? 'No entries this period' : 'No entries yet'}</div>
          ) : (
            visibleHistory.map((usage) => (
              <div key={usage.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', padding: '4px 0', borderBottom: '1px solid #f1f5f9' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: '500' }}>{formatBenefitValue(usage.amount, benefit.unit)} - {usage.description}</div>
                  <div style={{ color: STATUS_COLORS.MUTED, fontSize: '0.65rem' }}>{parseISO(usage.date).toLocaleDateString()}</div>
                </div>
                <MinimalButton onClick={() => onDeleteUsage(benefit.id, usage.id)} color={STATUS_COLORS.DANGER} title="Delete Entry">
                  <Trash2 size={12} />
                </MinimalButton>
              </div>
            ))
          )}
        </div>
        </div>
      )}
    </div>
  );
};
