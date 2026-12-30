# Catalog benefit and date audit — December 29, 2026

Review of all 16 catalog products, including Sapphire Preferred and Atmos Ascent, which are no longer in the user's wallet. Duplicate account copies share product terms but retain separate dates and certificates. The tables describe findings from the initial audit; see the implementation status below for subsequent changes authorized by the user.

**Correction, December 30:** The initial reading of Strata Elite's shorter FAQ incorrectly implied that a hotel booking below $300 forfeits the balance. [Citi's detailed terms](https://online.citi.com/US/nga/cards/displayterms?HKOP=81cde09446287772300bfcc08768da4bcb0372f9e66676fec62bbc0695a144fc&app=UNSOL) explicitly preserve the remainder for another qualifying booking within the same calendar year. The implementation uses a divisible dollar balance, not single-use redemption, for Strata's hotel benefit.

## Which dates matter?

There are more than three useful dates, but they should only be requested where relevant:

| Date or period | Purpose | Examples |
| --- | --- | --- |
| Account opening date | Starts introductory spending windows and first-year offers; often supplies the anniversary anchor | Boundless first annual award eligibility; introductory bonuses |
| Issuer-defined account anniversary | Renews account-year benefits; not necessarily the annual fee posting date or exact opening-day anniversary | Venture X travel credit; Summit annual 25K companion award; Sapphire hotel credit; Bilt annual benefits |
| Annual fee posting date | Fee reminders; sometimes qualification for a specific fee-related relationship credit | All fee reminders; Strata Elite Citigold Private Client credit eligibility |
| Award/certificate issuance date | Records when a particular award actually arrived | Marriott welcome awards; earned Summit 100K companion award |
| Actual certificate expiration date | Controls the deadline for using that certificate | Every individual free night or companion award; use the date in the loyalty account |
| Enrollment/activation date | Starts a promotional membership or determines eligibility for its coupons | DashPass and Instacart+ |
| Calendar period | Fixed monthly, quarterly, half-year or yearly resets | Strata credits/passes; Chase delivery coupons; Summit lounge passes |
| Last reimbursed application date | Controls multi-year application-fee credit eligibility | Global Entry/TSA credits |
| Billing cycle | Controls spending allowances independently of calendar months | Custom Cash's $500 cap |

**A single “SUB posted” date is not a universal benefit anchor.** A points bonus can post separately from its certificates, and certificates can have different expiration dates. Record the actual issued awards and their expirations. Do not derive their deadlines from the annual fee date or presume that every welcome offer has the same terms.

Issuer nuance: [Bilt defines its account anniversary](https://support.biltrewards.com/hc/en-us/articles/42897766682381-Bilt-Card-2-0-Program-Overview) as the first day of the billing cycle following the opening-date anniversary. An opening-date-plus-one-year calculation alone cannot represent that accurately.

## Tracked-benefit date map

| Product / benefit | Governing date or period | Current tracker assessment |
| --- | --- | --- |
| Strata Elite hotel $300, Splurge $200, four Admirals passes | Calendar year | Calendar resets match published terms; qualification details need improvement below. |
| Strata Elite Blacklane $100 | January–June and July–December | Correct half-year schedule. |
| Strata Elite application credit | Reimbursed application / four-year eligibility | Generic interval uses latest usage; no opening or fee date needed. |
| Ink Unlimited Instacart $20 | Calendar month after activation, active Instacart+ required; published benefit ends December 31, 2027 | Monthly schedule is correct, but eligibility/end-date handling is absent. |
| Ink Preferred / Sapphire Preferred DoorDash $10 | Calendar month with applicable activated DashPass eligibility | Calendar reset fits; membership conditions and single-order coupon behavior are missing. |
| Freedom Flex DoorDash $10 | Calendar quarter with activated DashPass eligibility | Calendar reset fits; non-restaurant and single-redemption restrictions missing. |
| Venture X travel $300 | Account-open anniversary year; issuer specifies expiration the day before next anniversary at 11:59 p.m. ET | Uses explicit benefit expiry or fee-date fallback, not a reliable independent account-year anchor. |
| Venture X 10,000 anniversary miles | First anniversary and subsequent anniversaries | Reference highlight only, not a tracked perk. |
| Summit lounge passes, two | Calendar quarter | Correct reset schedule. |
| Summit Wi-Fi passes, two | Catalog says calendar quarter | Current primary page does not reconfirm this entitlement; review before changing/removing. |
| Summit annual 25K companion award | Account anniversary; actual issued award has its own expiration | Currently recurring anniversary logic can fall back to fee date and lacks Boundless's first-anniversary gate. A welcome-offer award is separate. |
| Summit earned 100K companion award | Earned under spending requirements, then manually recorded when issued; actual certificate expiry | Manual opt-in is appropriate without spending data. Does not auto-renew. |
| Atmos Ascent companion fare | Account anniversary after qualifying prior anniversary-year spending under current public terms | Currently auto-recurring, with no qualification confirmation. Existing grandfathered account terms may differ. |
| Sapphire Preferred hotel credit | Account anniversary year | Wrong amount in catalog; anchor can fall back to fee date. |
| Boundless annual 35K free night | First account anniversary onward; allow issuer deposit delay; actual issued expiry | Opening-date gate implemented. Recurring schedule is an eligibility forecast, not proof a certificate was deposited. Actual expiry must be supplied. |
| Marriott welcome free nights / nightly upgrades | Individual issuance and actual expiration | Manually recorded one-time certificates; grouping does not combine their usage or dates. |
| Bilt legacy hotel $200 | Calendar half-year while entitled to legacy benefit | Schedule fits legacy benefit, but upcoming transition is not modeled. |
| Bilt annual Bilt Cash | Account opening / issuer-defined anniversary, benefit election and transition rules | Not tracked; requires account-specific review. |
| GE/TSA credits on Venture X / Summit | Eligible application charge and published multi-year interval | Generic latest-usage interval; not linked to fee or SUB dates. |

For the six reference-only products, there is no recurring certificate/credit currently requiring an anniversary or fee date. Opening dates can still matter for first-year offers. Their spend caps and insurance terms remain reference information, consistent with the user's preference.

## Product-by-product findings

“No discrepancy found” below means the stated core rates and recurring perks checked against the linked public sources; it does not certify every targeted offer or account-specific insurance agreement.

| Catalog product | Findings for review | Primary sources |
| --- | --- | --- |
| Blue Business Plus | Core 2x first $50K/calendar year, then 1x, and eligible Amex Travel exception match. Reference omits secondary rental loss/damage coverage, which the current product page lists. Optional reference addition, not a new tracker. | [Amex product and benefits](https://www.americanexpress.com/us/credit-cards/business/business-credit-cards/american-express-blue-business-plus-credit-card-amex/) |
| Customized Cash Rewards | Standard 3% chosen category / 2% groceries and wholesale / 1% base with shared $2,500 quarterly cap matches. Extra 3% first-year offer and relationship boosts must remain account-specific; no automatic 6% assumption for existing accounts. | [Bank of America](https://www.bankofamerica.com/credit-cards/products/cash-back-credit-card/) |
| Savor | Current no-fee 3% bonus categories, 8% Capital One Entertainment and 5% eligible portal categories match. Legacy Savor account variants still require actual account terms. No new recurring credit identified. | [Capital One](https://www.capitalone.com/credit-cards/savor/) |
| Citi Custom Cash | Existing-account 5% top eligible category on $500 per billing cycle, then 1%, matches. Closed to new applications May 28, 2026; retaining as an existing-account catalog option is correct. | [Existing-account status](https://www.citi.com/credit-cards/citi-custom-cash-credit-card), [Citi rewards description](https://www.citi.com/usc/Multi/Featured/default.htm) |
| Discover it | Core activated quarterly 5% / 1% structure matches. Public page shows both a $200 signup offer and first-year Cashback Match language. Do not infer which applies to an existing account. Match is opening/first-year based, not SUB-posting based or annually recurring. | [Discover](https://www.discover.com/credit-cards/cash-back/it-card/) |
| Wells Fargo Autograph | Published 3x restaurants, travel, gas/EV, transit, streaming and phone plans / 1x other matches. Phone protection is conditional on bill payment, not an annually available $600 credit. No recurring certificate missing from tracker identified. | [Wells Fargo](https://creditcards.wellsfargo.com/autograph-visa-credit-card/), [Guide to benefits](https://www.wellsfargo.com/credit-cards/documents/autograph-visa-benefits/) |
| Strata Elite | Amounts/reset periods match. Hotel benefit requires eligible stays of at least two nights through Citi Travel, excluding taxes/fees; **remaining credit after a booking below $300 stays available for another qualifying booking in the same calendar year**. Splurge requires selecting up to two eligible brands. Banking relationship credits are conditional, not appropriate to enable for everyone. Core earning rates match. | [Citi product](https://www.citi.com/credit-cards/citi-strata-elite-credit-card), [Detailed terms](https://online.citi.com/US/nga/cards/displayterms?HKOP=81cde09446287772300bfcc08768da4bcb0372f9e66676fec62bbc0695a144fc&app=UNSOL) |
| Ink Business Unlimited | $20 monthly Instacart is an activated in-app benefit with active membership, ending **December 31, 2027**; tracker currently renews indefinitely. Membership trial is three months, then paid unless canceled. Published 1.5% base / temporary 5% Lyft match. Do not infer separate eligibility for duplicate accounts solely from owning two copies; verify partner enrollment. | [Chase](https://creditcards.chase.com/business-credit-cards/ink/unlimited) |
| Ink Business Preferred | Monthly $10 DoorDash is for grocery/retail, with DashPass conditions, rather than general restaurant reimbursement. Missing **5x Lyft through September 30, 2027** from earning table. Existing 3x $150K/account-year cap and 1x base match. | [Chase](https://creditcards.chase.com/business-credit-cards/ink/business-preferred) |
| Freedom Flex | Quarterly $10 DoorDash is a single non-restaurant-order discount; unused portion is forfeited. A divisible cash tracker can overstate remaining usable value after partial redemption. Missing **2% total Lyft through September 30, 2027**. Other listed core rates match. | [Chase offer details](https://creditcards.chase.com/cash-back-credit-cards/freedom/flex) |
| Venture X | $300 portal credit and 10K anniversary-mile reference are current. Account-year expiry must not use fee posting as its default. Lounge reference is too generic to explain current guest/authorized-user conditions; review before expanding wording. Listed portal/base earnings match public product information. | [Product](https://www.capitalone.com/credit-cards/venture-x/), [Current travel-card disclosures](https://www.capitalone.com/credit-cards/travel-and-miles/) |
| Atmos Summit | Annual 25K is anniversary-based; current public welcome offer includes a separate 25K award. 100K should remain manually issued. Lounge two/quarter, $120 application credit/four years, core 3x/1x rates match. **Wi-Fi entitlement not reconfirmed on current issuer page**; do not delete existing passes based on omission alone. Reference omits $50 qualifying instant delay/cancellation credit and 10K anniversary status points, plus several ongoing travel perks. | [Bank of America](https://www.bankofamerica.com/credit-cards/products/alaska-airlines-infinite-credit-card/) |
| Atmos Ascent | Companion fare currently lacks required $6K prior anniversary-year spend condition in tracker behavior. Current 3x/2x/1x rates match. Reference omits 20% inflight rebate and $100 Lounge+ annual-membership discount; purchase-triggered perks, not automatic yearly credit balances. | [Bank of America](https://www.bankofamerica.com/credit-cards/products/alaska-airlines-credit-card/) |
| Sapphire Preferred | **Definite stale data: $50 hotel credit should be $100/account anniversary year.** Missing up-to-$120 GE/TSA/NEXUS application credit every four years. Current core earning categories already reflect the refresh. Delivery coupon needs conditions as above. Optional temporary offers need separate eligibility/end-date metadata rather than permanent catalog benefits. | [Chase current benefits](https://www.chase.com/sapphire-cards/personal/preferred) |
| Marriott Bonvoy Boundless | 35K annual free night after first anniversary and listed core 6x/3x/2x rates match. Add reference detail: free night can now be topped up with **25K points**; 15 calendar-year elite-night credits, an extra elite night/$5K spend, Gold after $35K/calendar year. Welcome certificate count/cap/expiry must follow actual offer/account, not current marketing. | [Chase/Marriott benefits and terms](https://marriott.chase.com/boundless/benefits) |
| Bilt Palladium | **Account-dependent 2027 transition:** legacy $400 hotel credit + $200 annual Bilt Cash transitions to $600 annual Bilt Cash at the applicable anniversary unless legacy election applies. Current static hotel tracker cannot represent this. Hotel bookings require two nights via Bilt Travel. Product page also advertises up to 5x Bilt dining; current earning table omits that partner-based opportunity. Treat it as conditional partner earnings, not universal 5x dining. | [Product](https://www.bilt.com/card/palladium), [Dated offer terms](https://www.bilt.com/terms/bilt-card-offer-terms), [Transition and anniversary definition](https://support.biltrewards.com/hc/en-us/articles/42897766682381-Bilt-Card-2-0-Program-Overview) |

## Implementation gaps to review before changing saved data

1. Separate issuer-defined anniversary from fee posting. `openedOn` currently governs Boundless's first-year gate, but general anniversary calculations in `dateUtils.ts` still prefer a benefit expiry and then fall back to the fee date. Merely entering opening dates on every card would not fix those calculations.
2. Separate recurring eligibility from actual issued certificate inventory. Annual eligibility dates do not prove deposit, and each issued certificate needs its actual expiration. Preserve existing certificate IDs, usages, last four digits and manually confirmed dates.
3. Add eligibility, activation, offer end dates and single-use restrictions where needed. Current monthly/quarterly recurrence alone cannot enforce them.
4. Never migrate all saved amounts/dates silently from a template. Existing users can have legacy benefits and custom values. Present a proposed change and preserve historical entries.
5. No blanket SUB date is needed for the current feature. Optional per-award issuance dates and required actual expiration dates are more accurate. If bonus qualification is added later, it needs the original offer and opening-based spending deadline separately.

## Implementation status — December 30, 2026

- Opening date supplies the normal account anniversary, with an optional issuer-specific override in Edit card. Fee posting is not a benefit-date fallback. Confirmed benefit expiration dates remain intact; missing account dates produce “Date needed” and do not inflate available balances.
- Bilt's Edit card form offers legacy/refreshed benefit selection and an effective date. The hotel allowance stops at a confirmed transition; unselected accounts keep existing tracking. Bilt Cash already received is recorded separately with its actual amount/issuance/expiration, including overlapping grants. Hotel redemptions spend that cash balance rather than creating another hotel allowance. No plan is inferred from a fee date.
- DoorDash and Instacart eligibility is informational on each benefit and in wallet rules; there is no mandatory enrollment questionnaire. Single-use coupons consume the coupon while retaining actual savings. Instacart recurrence stops after December 31, 2027.
- Annual Boundless and Summit 25K schedules forecast eligibility only. Actual received certificates, including welcome awards, are recorded manually with their own expiration. Previously confirmed certificates are preserved as actual issued records. Ascent companion fares and Summit earned 100K awards remain manual.
- Published Sapphire hotel allowance is $100 and its application reimbursement is available in the catalog. Saved personal allowances are retained with an explicit “Use published allowance” review action. Published earning/reference changes are available without overwriting saved custom rates.
- Reference updates include Chase Lyft/Peloton promotions, Bilt partner dining, Summit/Ascent travel perks, Boundless top-up/status details, Blue Business Plus rental coverage and current Venture X lounge access rules. The existing Wi-Fi entitlement is retained with an uncertainty note rather than removed based on an omission from a public page.
- Application-fee reimbursement eligibility renews after the recorded multi-year interval without deleting old usage. Newly introduced catalog benefits can be edited/redeemed before their first explicit persistence; IDs remain stable across normalization.

Account-specific facts still require user input: Bilt plan/effective date, issuer anniversary override where applicable, actual issued certificates/cash, original welcome-offer terms and partner enrollment eligibility. These are account settings, not prerequisites to building the feature. Conditional insurance/spending/relationship perks remain reference information rather than automatic credit balances.
