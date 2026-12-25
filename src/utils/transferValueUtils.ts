import { PARTNER_VALUE_EVIDENCE } from '../data/transferValues.ts';
import { TRANSFER_VALUE_GUIDANCE, VALUE_LABELS } from '../data/transferGuidance.ts';
import type { ValueTone } from '../data/transferGuidance.ts';
import type { PartnerValueEvidence } from '../data/transferValues.ts';
import type { TransferRatio } from '../types/transfers.ts';

export function estimateTransferValue(partnerId: string, ratio: TransferRatio | null, evidence: PartnerValueEvidence | undefined = PARTNER_VALUE_EVIDENCE[partnerId]) {
  if (!ratio || !evidence || new Set(evidence.observations.map(item => item.source)).size < 2) {
    return { low: null, high: null, evidence };
  }
  const estimates = evidence.observations.map(item => item.cents * ratio.to / ratio.from);
  return { low: Math.min(...estimates), high: Math.max(...estimates), evidence };
}

export function assessTransferValue(partnerId: string, ratio: TransferRatio | null) {
  const guidance = TRANSFER_VALUE_GUIDANCE[partnerId];
  if (!ratio || !guidance) {
    return { tone: 'unrated' as ValueTone, label: VALUE_LABELS.unrated,
      reason: ratio ? 'Redemption-value evidence has not been reviewed sufficiently to rate this connection.' : 'This transfer is unavailable on the selected date.',
      guidance };
  }
  const reduced = ratio.to / ratio.from + 1e-9 < guidance.minimumRatio;
  const tone = reduced ? guidance.reducedTone : guidance.tone;
  return { tone, label: VALUE_LABELS[tone], reason: reduced ? guidance.reducedReason : guidance.reason, guidance };
}

export function valueRangeLabel(low: number, high: number): string {
  return `${low.toFixed(2)}–${high.toFixed(2)}¢`;
}
