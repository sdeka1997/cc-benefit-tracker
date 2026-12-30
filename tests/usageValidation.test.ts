import assert from 'node:assert/strict';
import test from 'node:test';
import { validateBenefitUsage } from '../src/utils/usageValidation.ts';
import type { Benefit, CreditCard } from '../src/types/index.ts';
const now=new Date(2026,11,30);
const certificate=():Benefit=>({id:'award',name:'Award',totalAmount:1,usedAmount:0,frequency:'anniversary',periodType:'rolling',category:'Other',unit:'passes',certificateType:'companion_award',certificatePointLimit:25000,requiresIssuance:true,isExpirationSet:true,issueDate:'2026-08-20',annualAwardPeriodStart:'2026-08-20',expirationDate:'2027-08-21',usages:[],lastResetDate:''});
const card=(b:Benefit):CreditCard=>({id:'account',name:'Account',issuer:'Other',annualFeeDate:'',annualFeeAmount:0,benefits:[b]});
const use=(b:Benefit,amount=1,date='2026-12-30')=>validateBenefitUsage(card(b),b,amount,date,now);

test('certificate redemption enforces fixed availability, whole units and one use',()=>{
  const b=certificate(); use(b);
  for(const amount of [-1,0,NaN,Infinity,.5,2]) assert.throws(()=>use(b,amount));
  assert.throws(()=>use(b,1,'2026-08-19'));
  assert.throws(()=>use({...b,expirationDate:'2026-12-01'}));
  assert.throws(()=>use(b,1,'2026-12-31'));
  assert.throws(()=>use({...b,usages:[{id:'spent',amount:1,date:'2026-09-01',description:''}]}));
  assert.throws(()=>use({...b,isExpirationSet:false}));
  assert.throws(()=>use({...b,requiresIssuance:false,annualCardBenefit:true,expirationDate:undefined,isExpirationSet:false}));
});

test('an optional unknown receipt date is not fabricated or required',()=>{
  const b={...certificate(),issueDate:undefined,annualAwardPeriodStart:undefined};
  use(b,1,'2026-07-01');
  assert.equal(b.issueDate,undefined);
});

test('monthly credits reset independently; a partially spent single-use coupon stays spent',()=>{
  const monthly:Benefit={...certificate(),unit:'$',totalAmount:20,certificateType:undefined,requiresIssuance:false,frequency:'monthly',issueDate:undefined,annualAwardPeriodStart:undefined,isExpirationSet:false,expirationDate:undefined,usages:[{id:'november',amount:20,date:'2026-11-01',description:''}]};
  use(monthly,20);
  assert.throws(()=>use(monthly,20.001));
  assert.throws(()=>use({...monthly,usages:[...monthly.usages,{id:'december',amount:5,date:'2026-12-01',description:''}]},16));
  const coupon={...monthly,redemptionMode:'single_use' as const,usages:[{id:'partial',amount:5,date:'2026-12-01',description:''}]};
  assert.throws(()=>use(coupon,1));
});

test('application reimbursements enforce their interval on either side of a backdated entry',()=>{
  const interval:Benefit={...certificate(),unit:'$',totalAmount:120,requiresIssuance:false,certificateType:undefined,frequency:'interval',resetIntervalMonths:48,issueDate:undefined,annualAwardPeriodStart:undefined,isExpirationSet:false,expirationDate:undefined,usages:[{id:'previous',amount:100,date:'2022-12-30',description:''}]};
  use(interval,120,'2026-12-30');
  assert.throws(()=>use(interval,120,'2026-12-29'));
  assert.throws(()=>use(interval,120,'2020-01-01'));
  assert.throws(()=>use({...interval,resetIntervalMonths:undefined},120));
});

test('closure stops recurring benefits but preserves actually issued certificates',()=>{
  const b=certificate(); validateBenefitUsage({...card(b),closedDate:'2026-10-01'},b,1,'2026-12-30',now);
  const recurring={...b,requiresIssuance:false};
  assert.throws(()=>validateBenefitUsage({...card(recurring),closedDate:'2026-10-01'},recurring,1,'2026-12-30',now));
});
