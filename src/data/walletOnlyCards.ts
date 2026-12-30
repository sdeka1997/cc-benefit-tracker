import type { CreditCard } from '../types/index.ts';
import type { CardReference } from '../types/cardReference.ts';

// Reference-only accounts: no cap trackers, activation reminders, or fake credits.
export const WALLET_ONLY_CARDS: CreditCard[] = [
  { id: 'amex-blue-business-plus', name: 'American Express Blue Business Plus', issuer: 'American Express', annualFeeAmount: 0, annualFeeDate: '', benefits: [] },
  { id: 'bofa-customized-cash', name: 'Bank of America Customized Cash Rewards', issuer: 'Bank of America', annualFeeAmount: 0, annualFeeDate: '', benefits: [] },
  { id: 'cap1-savor', name: 'Capital One Savor', issuer: 'Capital One', annualFeeAmount: 0, annualFeeDate: '', benefits: [] },
  { id: 'citi-custom-cash', name: 'Citi Custom Cash', issuer: 'Citi', annualFeeAmount: 0, annualFeeDate: '', benefits: [] },
  { id: 'discover-it', name: 'Discover it Cash Back', issuer: 'Discover', annualFeeAmount: 0, annualFeeDate: '', benefits: [] },
  { id: 'wells-fargo-autograph', name: 'Wells Fargo Autograph', issuer: 'Wells Fargo', annualFeeAmount: 0, annualFeeDate: '', benefits: [] },
];

export const WALLET_ONLY_REFERENCES: Record<string, CardReference> = {
  'amex-blue-business-plus': {
    color: 'sky', rewardProgram: 'Amex Membership Rewards', notes: '', verifiedOn: '2026-12-29',
    source: 'https://www.americanexpress.com/us/credit-cards/business/business-credit-cards/american-express-blue-business-plus-credit-card-amex/',
    additionalSources: [{ label: 'Benefit terms', url: 'https://global.americanexpress.com/card-benefits/terms/blue-business-plus' }],
    earningRates: [
      { rate: '2x', category: 'Eligible everyday purchases', details: 'First $50,000 per calendar year; 1x thereafter.' },
      { rate: '2x', category: 'Eligible Amex Travel purchases', details: 'These purchases do not count toward the $50,000 limit. See eligible booking terms.' },
    ],
    highlights: [
      'Purchase protection: eligible purchases covered for accidental damage or theft for up to 90 days; $1,000 per purchase and $50,000 per account per calendar year. Exclusions apply.',
      'Extended warranty: up to one additional year on eligible original warranties of five years or less.',
      'Secondary car-rental loss/damage coverage on eligible rentals when the entire rental is paid with the card and rental-company collision coverage is declined. Territory and vehicle exclusions apply.',
      'Global Assist referrals when more than 100 miles from home; third-party services are paid by you.',
      'Amex Offers require enrollment; employee cards have no annual fee. Expanded Buying Power is conditional, not unlimited.',
    ],
  },
  'bofa-customized-cash': {
    color: 'crimson', rewardProgram: 'Bank of America Cash Rewards', notes: '', verifiedOn: '2026-12-29',
    source: 'https://www.bankofamerica.com/credit-cards/products/cash-back-credit-card/',
    additionalSources: [{ label: 'Categories & exclusions', url: 'https://www.bankofamerica.com/credit-cards/products/cash-back-credit-card/cash-back-category-choices/' }],
    variantNote: 'Standard ongoing rates shown. Your chosen category, relationship tier and any introductory offer change your actual earnings.',
    earningRates: [
      { rate: '3%', category: 'Your chosen category', details: 'Gas/EV, online shopping, dining, travel, drugstores, or home improvement/furnishings. Change once per calendar month.' },
      { rate: '2%', category: 'Grocery stores & wholesale clubs', details: 'Shares a $2,500 quarterly purchase limit with the choice category; both earn 1% above it.' },
      { rate: '1%', category: 'Other purchases', details: 'Relationship bonuses depend on enrollment and tier. Eligible new accounts may receive an additional 3% in the choice category for their first year; not assumed here.' },
    ],
    highlights: ['No annual fee. Cash rewards remain available while the account is open.', 'Redeem for statement credits or eligible account deposits. Network benefits depend on your issued card and benefits guide.'],
  },
  'cap1-savor': {
    color: 'copper', rewardProgram: 'Capital One Cash Back', notes: '', verifiedOn: '2026-12-29',
    source: 'https://www.capitalone.com/credit-cards/savor/',
    variantNote: 'Current no-annual-fee Savor shown. Legacy Savor terms can differ; check your account before using these rates for comparisons.',
    earningRates: [
      { rate: '8%', category: 'Capital One Entertainment', details: 'Eligible purchases through the ticketing platform.' },
      { rate: '5%', category: 'Hotels, vacation rentals & rental cars', details: 'Book through Capital One Travel.' },
      { rate: '3%', category: 'Dining, groceries, entertainment & popular streaming', details: 'Grocery superstores such as Walmart and Target are excluded; merchant and streaming exclusions apply.' },
      { rate: '1%', category: 'All other purchases', details: '' },
    ],
    highlights: ['No foreign transaction fees.', 'Hertz Five Star status with eligible enrollment.', 'Capital One Café handcrafted drinks: 50% off.', 'Eligible Capital One Travel bookings have a 24-hour price-match policy; requirements apply.', 'Extended warranty and concierge benefits are subject to the guide for your issued card.'],
  },
  'citi-custom-cash': {
    color: 'ocean', rewardProgram: 'Citi ThankYou Rewards', notes: '', verifiedOn: '2026-12-29',
    source: 'https://www.citi.com/usc/Multi/Featured/default.htm',
    additionalSources: [{ label: 'Existing cardholder information', url: 'https://www.citi.com/credit-cards/citi-custom-cash-credit-card' }],
    earningRates: [
      { rate: '5%', category: 'Highest eligible spending category each billing cycle', details: 'First $500, then 1%. Dining, gas, groceries, select travel/transit/streaming, drugstores, home improvement, fitness clubs or live entertainment. Earned as 5 ThankYou points per dollar; Cash redemption at 1 cent per point.' },
      { rate: '1%', category: 'All other purchases', details: 'Earned as 1 ThankYou point per dollar. Each account has its own billing cycle and cap.' },
    ],
    highlights: ['No annual fee; 3% foreign purchase fee.', 'Highest eligible category is determined automatically; no category activation.', 'Cash redemption options include statement credit, deposit or check; other ThankYou redemptions have their own values.', 'Closed to new applications; existing accounts remain supported. Multiple owned accounts can be recorded here.'],
  },
  'discover-it': {
    color: 'copper', rewardProgram: 'Discover Cashback Bonus', notes: '', verifiedOn: '2026-12-29',
    source: 'https://www.discover.com/credit-cards/cash-back/it-card/',
    additionalSources: [{ label: 'Quarterly category terms', url: 'https://www.discover.com/credit-cards/cash-back/cashback-calendar.html' }],
    variantNote: 'Discover it Cash Back shown. Quarterly categories and account migration details must be checked against your own account; activation is not tracked here.',
    earningRates: [
      { rate: '5%', category: 'Activated quarterly categories', details: 'Up to $1,500 in combined eligible purchases per quarter, then 1%. Categories change; see the issuer calendar.' },
      { rate: '1%', category: 'All other purchases', details: '' },
    ],
    highlights: ['No annual fee; $0 liability for unauthorized purchases.', 'Cashback Match applies automatically to eligible first-year accounts; not a recurring annual benefit.', 'Account-specific Capital One migration features depend on your issuer notice.'],
  },
  'wells-fargo-autograph': {
    color: 'crimson', rewardProgram: 'Wells Fargo Rewards', notes: '', verifiedOn: '2026-12-29',
    source: 'https://creditcards.wellsfargo.com/autograph-visa-credit-card/',
    additionalSources: [{ label: 'Guide to benefits', url: 'https://www.wellsfargo.com/credit-cards/documents/autograph-visa-benefits/' }],
    earningRates: [
      { rate: '3x', category: 'Dining, travel, gas/EV, transit, popular streaming & phone plans', details: 'Unlimited; eligible merchant codes and service-provider exclusions apply.' },
      { rate: '1x', category: 'All other purchases', details: '' },
    ],
    highlights: ['No foreign transaction fees; Wells Fargo Rewards partner transfers available.', 'Cellphone protection: up to $600 per claim, $25 deductible and two paid claims per 12 months. Pay your full monthly phone bill with the card; coverage begins the following month. Exclusions apply.', 'Secondary rental collision coverage requires paying the full rental cost and declining rental-company coverage.', 'Travel/emergency referrals and Roadside Dispatch: you pay service costs.', 'Visa Signature concierge, qualifying hotel collection benefits, merchant deals and zero-liability protection; terms apply.'],
  },
};
