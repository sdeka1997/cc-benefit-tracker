import { format } from 'date-fns';
import type { Benefit, CreditCard } from '../types/index';
import { normalizeCard } from './migrationUtils';
import { annualAwardPeriod } from './annualAward';
import { savedDate } from './dateUtils';
import { canonicalJson } from './structuralData';
import { validateBenefitUsage } from './usageValidation';

export interface BenefitUpdate { benefitId: string; updates: Partial<Benefit>; }
export type BenefitUpdateHandler = (cardId: string, benefitId: string, updates: Partial<Benefit>, additional?: BenefitUpdate[]) => void;

/** Validate every affected grant before returning one atomic account update. */
export function applyBenefitUpdates(raw: CreditCard, changes: BenefitUpdate[]): CreditCard {
  const card=normalizeCard(raw);
  if(new Set(changes.map(change=>change.benefitId)).size!==changes.length) throw new Error('A benefit can only be updated once in a batch.');
  for(const change of changes) if(card.benefits.filter(b=>b.id===change.benefitId).length!==1) throw new Error('This benefit cannot be identified uniquely. Review duplicate benefits before editing.');
  const byId=new Map(changes.map(change=>[change.benefitId,change.updates]));
  return {...card,benefits:card.benefits.map(benefit=>{
    const updates=byId.get(benefit.id); if(!updates)return benefit;
    if(updates.id && updates.id!==benefit.id)throw new Error('Benefit identifiers cannot be changed.');
    const next={...benefit,...updates};
    if(updates.expirationDate){
      const expiry=savedDate(updates.expirationDate),issued=savedDate(next.issueDate)??savedDate(next.annualAwardPeriodStart);
      if(!expiry||(issued&&expiry<issued))throw new Error('Use a valid expiration on or after issuance.');
    }
    if(updates.usages){
      if(new Set(updates.usages.map(usage=>usage.id)).size!==updates.usages.length)throw new Error('Usage entries must have distinct identifiers.');
      const original=new Map(benefit.usages.map(usage=>[usage.id,usage]));
      const unchanged=updates.usages.filter(usage=>canonicalJson(original.get(usage.id))===canonicalJson(usage));
      const added=updates.usages.filter(usage=>canonicalJson(original.get(usage.id))!==canonicalJson(usage));
      let checked={...next,usages:unchanged};
      for(const usage of added){validateBenefitUsage(card,checked,usage.amount,usage.date);checked={...checked,usages:[...checked.usages,usage]};}
    }
    const period=benefit.annualCardBenefit&&!benefit.requiresIssuance&&updates.isExpirationSet&&updates.expirationDate?annualAwardPeriod(card.details?.openedOn,new Date(),card.details?.anniversaryOn):null;
    if(period?.eligible && savedDate(updates.expirationDate)! < period.start) throw new Error('This expiration is before the anniversary year being confirmed. Add an older issued certificate separately.');
    return {...next,usedAmount:next.usages.reduce((sum,usage)=>sum+usage.amount,0),...(period?.eligible?{awardSource:'annual' as const,annualAwardPeriodStart:format(period.start,'yyyy-MM-dd')}:{})};
  })};
}
