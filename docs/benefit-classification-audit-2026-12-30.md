# Benefit classification audit — December 30, 2026

Scope: all 16 catalog products, all 21 catalog tracker benefits, and the manually added certificate/cash types. This checks tracker classification and date dependencies; it supplements the earlier catalog/rate audit. Personal dates, balances, usages, and account identifiers are preserved.

## Corrections implemented

- Summit's annual 25K award and Boundless's annual 35K free night were both permanently excluded by `scheduleOnly`, even after eligibility. They now appear as recurring anniversary benefits after the first anniversary. First-year welcome awards remain separate manual records.
- A recurring annual benefit is not presented as an already-issued certificate. An actual recorded annual certificate replaces only the matching anniversary-year placeholder, using an explicit `annualAwardPeriodStart` and `awardSource`, and retains its expiration/history. Neither welcome awards nor prior annual awards suppress a later renewal. No anniversary year is inferred from expiration. Welcome 50K nights do not suppress a different 35K annual benefit.
- First-anniversary eligibility respects the saved account-anniversary override. The fee posting date never establishes eligibility.
- Ascent's spend-qualified fare and Summit's spend-qualified 100K award remain manual because the app cannot establish qualifying spend. Closed accounts generate no future recurring awards, but existing issued awards survive until their actual expirations.
- Delivery benefits for non-restaurant shopping are categorized as Shopping, not Dining. Freedom Flex's coupon has a December 31, 2027 offer end date; membership activation deadlines on other cards are not treated as coupon expiration dates.
- Summit Wi-Fi was previously flagged as uncertain. The current issuer disclosure explicitly confirms two single-flight passes per calendar quarter, expiring that quarter. The uncertainty note is corrected.
- One shared award-title formatter, tile shell, and disclosure component now cover the corresponding repeated UI. Stored benefit names/IDs are not renamed for presentation changes.

## Tracker/date map

| Product / benefit | Classification | Date dependency |
| --- | --- | --- |
| Strata Elite hotel $300 | Divisible credit | Calendar year; qualifying portal hotel booking |
| Strata Elite Splurge $200 | Divisible credit, brand selection required | Calendar year |
| Strata Elite Blacklane $100 | Divisible credit | Calendar half-year |
| Strata Elite Admirals passes, four | Recurring pass allowance | Calendar year |
| Strata Elite application credit $120 | Reimbursement eligibility | Four years after prior reimbursed application |
| Ink Unlimited Instacart $20 | Single-order coupon, active membership required | Calendar month; offer ends Dec 31, 2027 |
| Ink Preferred DoorDash $10 | Single-order non-restaurant coupon | Calendar month; eligible activated DashPass |
| Freedom Flex DoorDash $10 | Single-order non-restaurant coupon | Calendar quarter; eligible membership; ends Dec 31, 2027 |
| Venture X travel $300 | Divisible portal balance; available in first year | Account year, not fee date; explicit saved benefit expiry takes precedence |
| Venture X application credit $120 | Reimbursement eligibility | Four years after prior reimbursed application |
| Summit lounge passes, two | Recurring pass allowance | Calendar quarter |
| Summit Wi-Fi passes, two | Recurring pass allowance | Calendar quarter |
| Summit companion award, 25K | Unconditional recurring annual benefit | First account anniversary onward; actual certificate deadline should be saved when available |
| Summit companion award, 100K | Spend-qualified issued award; manual entry | Actual issuance/expiration, not an automatically available anniversary balance |
| Summit application credit $120 | Reimbursement eligibility | Four years after prior reimbursed application |
| Ascent companion fare | Spend-qualified annual benefit; manually record actual receipt | Prior anniversary-year spend under current terms; actual issued fare expiration |
| Sapphire Preferred hotel $100 | Divisible portal credit; available in first year | Account anniversary year |
| Sapphire Preferred DoorDash $10 | Single-order non-restaurant coupon | Calendar month; eligible activated DashPass |
| Sapphire Preferred application credit $120 | Reimbursement eligibility | Four years after prior reimbursed GE/TSA/NEXUS application |
| Boundless annual free night, 35K | Unconditional recurring annual benefit | First anniversary onward; deposit can lag eligibility; actual certificate expiration governs once recorded |
| Palladium legacy hotel $200 | Divisible portal credit | Calendar half-year; stops on an elected plan transition's effective date |

Manual records: Marriott welcome free nights and nightly upgrades, Summit welcome 25K and earned 100K awards, Ascent issued fares, and Bilt Cash all use their own saved expiration dates. Cash records do not manufacture a new hotel allowance. Monthly Bilt earnings retain their separate expiration at the end of the same month the following year.

The six reference-only products—Blue Business Plus, Customized Cash Rewards, Savor, Custom Cash, Discover it, and Autograph—remain reference-only. Spending/category caps, insurance limits, merchant offers, status, purchase-triggered rebates and first-year Cashback Match are not invented as recurring spendable balances. Venture X anniversary miles and Summit status points remain reference information rather than certificates.

## Flags for review

1. **Deposit timing versus entitlement:** Annual benefits can appear when eligible, but the app cannot verify a loyalty-account deposit. Summit can take up to two billing cycles; Boundless can take up to eight weeks. Eligible annual certificate benefits now show a date-needed alert rather than displaying a calculated expiration. They are excluded from available balances/deadline countdowns until the actual expiration is saved.
2. **Partner eligibility is described, not verified:** DashPass/Instacart activation, paid membership after a trial, and duplicate-card partner-account eligibility are not connected. Owning two Ink accounts does not prove both receive independently usable coupons.
3. **Ascent legacy terms:** Current public terms require $6,000 prior anniversary-year spend; the user's older account may differ. Keep manual issuance rather than infer qualification from elapsed time.
4. **Bilt plan/account dates:** Current detailed offer terms put the legacy $200 award at opening and subsequent card anniversaries. Short marketing copy still says January 1. The actual cash received is authoritative; no annual cash is added automatically or counted twice. The selected legacy plan remains intact.
5. **Cash window totals — corrected:** Cash grants now split into disjoint expiration windows; each tile and section subtotal includes only that window. By Card/Category retain the full balance and management controls. My Wallet no longer shows the cash balance. Certificate groups still remain grouped by account/type/point limit.
6. **Account-specific exclusions:** Splurge merchant selection, Citi banking relationship credits, original welcome offers, and legacy product variants cannot be inferred from catalog membership. Conditional banking credits and purchase-triggered perks remain reference information.

## Sources checked

- [Summit issuer disclosure](https://www.bankofamerica.com/salesservices/getDisclosurePDFInline?cId=4081112&isMobile=true&locale=en_US&poCd=S2), [Ascent issuer disclosure](https://www.bankofamerica.com/salesservices/getDisclosurePDFInline?cId=4081060&isMobile=true&locale=en_US&poCd=RS).
- [Boundless issuer terms](https://marriott.chase.com/boundless), [Sapphire Preferred benefits](https://www.chase.com/sapphire-cards/personal/preferred), [Ink Preferred](https://creditcards.chase.com/business-credit-cards/ink/business-preferred), [Flex terms](https://creditcards.chase.com/cash-back-credit-cards/freedom/flex?tid=wpb), [Instacart partner terms](https://www.instacart.com/p/chase-ink).
- [Strata Elite](https://www.citi.com/credit-cards/citi-strata-elite-credit-card), [Citi detailed hotel terms](https://online.citi.com/US/nga/cards/displayterms?HKOP=81cde09446287772300bfcc08768da4bcb0372f9e66676fec62bbc0695a144fc&app=UNSOL), [Venture X](https://www.capitalone.com/credit-cards/venture-x/), [Capital One detailed travel terms](https://www.capitalone.com/credit-cards/travel-and-miles/).
- [Bilt detailed offer terms](https://www.bilt.com/terms/bilt-card-offer-terms), [Bilt Cash terms](https://www.bilt.com/terms/bilt-cash), [Bilt program overview](https://support.biltrewards.com/hc/en-us/articles/42897766682381-Bilt-Card-2-0-Program-Overview).
- [Blue Business Plus benefits](https://www.americanexpress.com/us/credit-cards/business/business-credit-cards/american-express-blue-business-plus-credit-card-amex/), [Customized Cash Rewards](https://www.bankofamerica.com/credit-cards/products/cash-back-credit-card/), [Savor](https://www.capitalone.com/credit-cards/savor/), [Custom Cash existing accounts](https://www.citi.com/credit-cards/citi-custom-cash-credit-card), [Discover rewards](https://www.discover.com/credit-cards/cash-back/cashback-bonus.html), [Autograph](https://creditcards.wellsfargo.com/autograph-visa-credit-card/).


## Final tracker distinction

- Automatic anniversary prompts: Summit 25K and Boundless annual 35K. Eligibility creates a pending benefit; confirming the issuer expiration associates that certificate with the current anniversary year. A later year always gets its own pending benefit.
- Manual issuance: Ascent companion fare, Summit 100K, Marriott welcome free nights/upgrades. None automatically creates usable awards at an anniversary. Ascent's issuer benefit is annual and spend-qualified, but its tracker handling remains manual.
- Welcome and earned awards never replace an annual prompt. Historical records with unknown origins are not assigned to the current anniversary year merely by loading them.
