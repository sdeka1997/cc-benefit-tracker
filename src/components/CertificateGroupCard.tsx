import { belongsToAward } from '../utils/annualAward';
import { format } from 'date-fns';
import type { BenefitUpdateHandler } from '../utils/benefitUpdates';
import { Disclosure } from './Disclosure';
import { useState } from 'react';
import type { GroupedBenefits } from '../utils/groupingUtils';
import { calculateBenefitMetrics } from '../utils/benefitMetrics';
import { getAwardTitle } from '../utils/stringUtils';
import { CertificateRow } from './CertificateRow';
import { BenefitTile } from './BenefitTile';

type Certificate = GroupedBenefits[string][number];
interface Props {
  certificates: Certificate[];
  onAddUsage: (cardId: string, id: string, amount: number, description: string, date: string) => void;
  onDeleteUsage: (cardId: string, id: string, usageId: string) => void;
  onUpdateBenefit: BenefitUpdateHandler;
}
export function CertificateGroupCard({ certificates, onAddUsage, onDeleteUsage, onUpdateBenefit }: Props) {
  const [error, setError] = useState('');
  const rows = certificates.map((certificate, index) => ({ certificate, index, metrics: calculateBenefitMetrics(certificate, certificate.annualFeeDate) })).sort((a, b) => Number(a.metrics.isFullyUsed) - Number(b.metrics.isFullyUsed) || (a.metrics.expiryDate?.getTime() ?? Infinity) - (b.metrics.expiryDate?.getTime() ?? Infinity));
  const remaining = rows.filter(row => !row.metrics.isFullyUsed).length;
  const next = rows.find(row => !row.metrics.isFullyUsed);
  const first = certificates[0];
  const companion = first.certificateType === 'companion_award' || first.certificateType === 'companion_fare';
  const upgrade = first.certificateType === 'nightly_upgrade';
  const title = getAwardTitle(first, certificates.length);
  return <BenefitTile className="certificate-group-card" accountName={first.cardName} lastFour={first.cardLastFour} balance={`${remaining} remaining`} title={title}
    caption={next ? `Next expires ${next.metrics.expiryDate?.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} · ${next.metrics.daysLeft} days left` : 'All certificates used'}>
    {error && <p role="alert" className="wallet-form-error">{error}</p>}
    <Disclosure className="certificate-group-list" label="Certificates" count={certificates.length}>
      {rows.map(({ certificate, index, metrics }) => <CertificateRow key={certificate.id}
        certificate={certificate} cardId={certificate.cardId} title={`Certificate ${index + 1}`}
        caption={`${metrics.isFullyUsed ? 'Used' : `${metrics.daysLeft} days left`} · Expires ${metrics.expiryDate?.toLocaleDateString() ?? 'not set'}`}
        used={metrics.isFullyUsed} onUpdateBenefit={onUpdateBenefit}>
        {metrics.isFullyUsed ? <button type="button" className="wallet-text-button" onClick={() => {
          const usage = certificate.usages.filter(item => belongsToAward(certificate, item)).at(-1);
          if (!usage) return;
          try {
            onDeleteUsage(certificate.cardId, certificate.id, usage.id);
            setError('');
          } catch (failure) { setError((failure as Error).message); }
        }}>Undo</button> : <button type="button" className="btn btn-outline" onClick={() => {
          try {
            onAddUsage(certificate.cardId, certificate.id, 1, companion ? 'Companion award used' : upgrade ? 'Upgrade award used' : 'Free night redeemed', format(new Date(), 'yyyy-MM-dd'));
            setError('');
          } catch (failure) { setError((failure as Error).message); }
        }}>Mark used</button>}
      </CertificateRow>)}
    </Disclosure>
  </BenefitTile>;
}
