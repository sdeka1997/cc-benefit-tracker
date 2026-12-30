# Wallet reference research and spending analysis

Reviewed December 29, 2026. Published references for the six newly added products live in `src/data/walletOnlyCards.ts`. The UI exposes issuer sources, review dates, protections and relevant account-variant qualifications. These are summaries of published terms; the linked guides and each account's agreement control eligibility and exclusions. No automatic refresh or account-specific verification is implied.

| Product | Issuer references |
| --- | --- |
| American Express Blue Business Plus | [Product, earning terms and protections](https://www.americanexpress.com/us/credit-cards/business/business-credit-cards/american-express-blue-business-plus-credit-card-amex/), [benefit terms](https://global.americanexpress.com/card-benefits/terms/blue-business-plus) |
| Bank of America Customized Cash Rewards | [Product](https://www.bankofamerica.com/credit-cards/products/cash-back-credit-card/), [categories and merchant exclusions](https://www.bankofamerica.com/credit-cards/products/cash-back-credit-card/cash-back-category-choices/) |
| Capital One Savor | [Current product and benefit terms](https://www.capitalone.com/credit-cards/savor/) |
| Citi Custom Cash | [Issuer earning disclosures](https://www.citi.com/usc/Multi/Featured/default.htm), [existing cardholder information](https://www.citi.com/credit-cards/citi-custom-cash-credit-card) |
| Discover it Cash Back | [Current product](https://www.discover.com/credit-cards/cash-back/it-card/), [category calendar and conditions](https://www.discover.com/credit-cards/cash-back/cashback-calendar.html) |
| Wells Fargo Autograph | [Product and earning terms](https://creditcards.wellsfargo.com/autograph-visa-credit-card/), [guide to benefits](https://www.wellsfargo.com/credit-cards/documents/autograph-visa-benefits/) |

Issuer marketing pages can contain new-account offers alongside ongoing terms, or older promotional pages. New-account bonuses and promotional APRs are not recurring benefits and are not turned into tracked tasks. The displayed tables use standard ongoing rates, with account-specific conditions recorded separately. Expired portal promotions are not added as permanent earning rules. Savor's current product is a reference default, not confirmation of an existing cardholder's legacy terms.

## Tracking behavior

The six templates have `benefits: []`. They create no expiring credits, spending-cap progress bars, category activation tasks, or insurance claim balances. Static status/enrollment benefits remain descriptions. Adding any number of these accounts leaves the existing benefit tracker unchanged. The user can still give each account a nickname and edit reference earning details.

## Boundaries for future spending analysis

The displayed earning table is the current source for published rates and qualifications. The earlier unused `PublishedEarningRule` schema and duplicate numeric rule arrays were removed during the application audit; a future recommendation engine should introduce a validated model when there is a real consumer, rather than keep two independently maintained copies today.

Before recommending a card or evaluating past transactions, implementation must:

- Confirm each account's product variant, selected categories, relationship tier, current promotional terms, billing dates and activation state. Maintain caps separately for each owned account and share them only across the rules specified for that account.
- Resolve eligible merchant classifications and booking channels. A broad category match is insufficient for merchant exclusions or portal rates. Unknown context should remain unknown rather than receive a confident recommendation.
- Handle purchases, returns and refunds in the applicable period; highest-category bonuses require the complete billing cycle. Do not simply assign the top rate to each transaction independently.
- Compare cash back with points using explicit redemption-value assumptions, fees and relevant protections. Include account-specific rules for combining or transferring rewards and spending thresholds for certificates or status when requested.
- Build a transaction-import and account-mapping flow before connecting Plaid. Imported transactions alone do not supply all reward eligibility information. No Plaid connection, credential collection, spending audit, or recommendation UI is added by this change.

Published rules are reference inputs. Editing display rates does not silently update the published rules, and future analysis must detect and resolve those overrides before scoring. User-facing tracking remains focused on tangible credits, passes, certificates and other consumable perks.
