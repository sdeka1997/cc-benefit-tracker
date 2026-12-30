# Card management

My Wallet shows compact account summaries and annual fee totals. View details expands earning categories, requirements, protections, and benefit controls. Search matches card names, nicknames, issuers, rewards programs, and earning categories. Use the status filter to view closed accounts.

## Multiple accounts of one card

Choose **Add cards**, find the card, and use the quantity controls to add the number of additional accounts you own. Existing accounts are preserved. Each copy gets its own account ID, benefit IDs, usage history, and fee date. Use **Edit card** to give each account a nickname, such as “Ink · Consulting” or “Ink · Design.” Optional last-four digits can identify each account alongside its nickname. These labels also appear in benefit groups and annual fee reminders. Only the last four digits are collected.

Marriott Bonvoy Boundless is included with its anniversary free night benefit. Card references link to issuer terms; the earning table shows card earnings separately from hotel loyalty earnings.

## Published and personal details

Published reference data and issuer links live in `src/data/cardDetails.ts`, reviewed December 29, 2026. Annual fee defaults and tracked benefit configurations live in `src/data/prepopulatedCards.ts`. Reference data is a dated summary, not a live feed or exhaustive benefits guide. Promotions and account-specific elections may differ; follow each card’s issuer link for complete terms.

Editing a card saves a personal snapshot of its rewards program, earning rules, nickname, and notes through the existing local storage and cloud sync. Template normalization preserves this snapshot. **Use published rates** replaces the draft program and earning rules with the current catalog; nickname and notes stay intact. Save to apply or cancel to discard.

Closed card behavior and benefit visibility still use the existing benefit availability rules. Adding accounts never changes or deletes existing accounts. Card removal remains an explicit action on the account.

## Validation

`npm test` includes independent account creation, storage round trips, usage isolation, existing-account preservation, and quantity validation. `npm run build` checks the production TypeScript and Vite build.

## Wallet reference cards

The six additional products in `src/data/walletOnlyCards.ts` have empty tracked-benefit lists by design. Earning caps, activation requirements, and insurance descriptions are reference information, not usage tasks. The catalog supports multiple copies of a product without adding accounts to a saved wallet automatically.

See [wallet reference research](wallet-reference-research.md) for sources and the future spending-analysis boundary.

## Alphabetical display and fee dates

My Wallet displays cards alphabetically by displayed product name or nickname. Identical names keep their saved relative order; editing a date or last four does not re-sort them. Sorting is a view transformation and does not rewrite the saved account array. Wallet and tracker tiles share `IndependentCardGrid`. Desktop tiles flow independently in two columns while preserving DOM/keyboard order; mobile displays the same alphabetical sequence in one column. Expanding the right column does not move cards in the left column. Each account has one Edit card form for its nickname, last four, opening date, annual fee date, and notes, with explicit Save and Cancel actions. Clearing a date removes it. These fields save together atomically. Unconfirmed template dates do not prefill the editor. Rate customizations use a separate form and preserve account dates and identifiers. Regression tests exercise separate Strata Elite and Palladium edits, cancellation, persistence, stored-order preservation, invalid dates and timezone round trips.

Annual fee dates now save as calendar strings (`YYYY-MM-DD`), not UTC timestamps. The wallet summary, date editor and annual fee reminder grouping parse these consistently as local calendar dates. Existing timestamp values remain unchanged because their original intended day cannot always be inferred; verify and re-save a known incorrect date to store the corrected calendar day. Historical versions encoded date inputs at midnight UTC, which displayed as the previous day west of UTC.

## Boundless annual and welcome certificates

Set the card opening date under Boundless → Edit card. The annual schedule forecasts eligibility from the first account anniversary; annual fee dates do not establish card age. The schedule does not manufacture a deposited certificate. If the opening date is unknown, the app requests it in wallet details. The issuer may deposit the award up to eight weeks after the anniversary; record the actual certificate and expiration once available.

“Add certificates” under Tracked perks records separate certificates already deposited in Marriott. Enter the quantity, point limit per certificate, and expiration. Each certificate has an independent ID and redemption history. These one-time awards keep their actual expiration and never renew automatically. Existing account identifiers and notes are preserved.

Issuer timing: [Chase Boundless benefits](https://marriott.chase.com/boundless/benefits).

Certificate groups in benefit views use the saved card account ID and numeric point limit. Names, award origin, batch and expiration date do not split a group. Existing records without numeric metadata use their original point-limit labels as a compatibility fallback. Certificates remain separate stored records with their own dates, usage and undo actions; grouping never merges their data.

The collapsed wallet summary exposes View details. Edit card appears only inside those expanded details. Marriott’s Add certificates form supports Free Night Awards and Nightly Upgrade Awards. Summit’s 100K Companion Award is manually added through the same form and never replenishes automatically. Previously recorded Summit awards retain their IDs, expirations and redemption history.

## Benefit dates, elections and redemption rules

Edit card stores opening date and fee posting date separately. Opening date normally defines the account anniversary; “Different account anniversary?” exposes an optional override for issuer-specific timing such as Bilt's billing-cycle-based anniversary. Missing account dates do not borrow the fee date and do not count toward dashboard availability. A confirmed benefit-specific expiration remains authoritative.

Edit card on Palladium also exposes the legacy/refreshed Bilt benefit selection. A refreshed effective date ends hotel allowances at the transition while preserving history; an unselected account keeps existing tracking. Record Bilt Cash actually received using the wallet action. Each grant has a separate balance and expiration; the form suggests month-end 12 months after receipt. Hotel use is a redemption of that cash, not a second free allowance.

Single-use delivery coupons show Redeem and become used after one positive redemption, retaining the actual dollars saved. Deleting the usage restores the coupon. Strata and Bilt hotel benefits both remain dollar balances: Citi's detailed terms preserve a partially used hotel balance for another qualifying booking. Benefit rules and offer deadlines appear in expandable details; no mandatory membership setup blocks current tracking.

Ascent companion fares are recorded manually once issued, as are Summit 25K/100K awards. Boundless and Summit annual eligibility schedules do not create actual inventory. Issued certificates preserve their individual IDs, expirations and usage when the catalog changes.

Ascent also has an annual eligibility schedule, like Summit 25K. On closed cards the schedule is suppressed; an already issued fare keeps its actual expiration and never auto-renews. The label “Annual · Issued certificate” distinguishes the annual benefit from its single-use certificate without calling the benefit a one-time promotion.

Benefit rules are inside Benefits & protections, rather than a second disclosure under Tracked perks. Its neutral disclosure control has a pointer, hover treatment and keyboard focus. The optional anniversary override remains collapsible, directly beneath opening date. Card-specific help flags Bilt's billing-cycle anniversary and Ink Preferred's statement-based spending-cap year; Boundless and Venture X have opening-anniversary guidance. It never infers these dates from annual fee posting. Annual schedules show only one missing-opening-date prompt.

Opening and fee inputs share an aligned date row; the expanded anniversary override uses a compact full-width row beneath them. The free-night start caption appears only before its first eligible anniversary and disappears thereafter. Summit has no extra renewal caption. Its first-year welcome 25K award can be recorded independently of the anniversary renewal, and received 25K awards are labeled Issued certificate without assuming whether they came from a welcome offer or a renewal.

Published allowance changes are offered for review on existing accounts rather than silently replacing saved values. New accounts use current catalog defaults. Personal rate snapshots remain unchanged until saved through Customize rates; the wallet flags differences from current published rates.

Bilt published earning rates follow the selected plan. Legacy Flexible Bilt Cash displays 4% Bilt Cash in addition to eligible card points, with housing points unlocked through cash redemption up to 1x. Refreshed displays housing-only tiers up to 1.25x and no 4% Bilt Cash. A future refreshed effective date is explicitly labeled. Former known published snapshots are recognized by field values even when Firestore reorders object keys; deliberate custom rules remain intact. Use published rates restores the selected plan's table and resumes following that plan.

See the [catalog audit](catalog-benefit-audit-2026-12-29.md) for all 16 product checks, source links and the corrected Strata hotel terms.

## Bilt Cash monthly balances

Bilt Cash is one displayed perk per card account. My Wallet shows only a standard perk badge with its available balance and the same visibility toggle as other perks. Cash redemption, monthly balances, expiration editing, redemption history and recording received cash live in benefit views only. A cash-entry card is available there even before the first grant or after all visible grants expire. The tracker summary shows unexpired cash remaining and the amount/expiration of the next balance due to expire. Expanding Monthly balances shows each earning month, remaining amount and editable expiration. When only a monthly earning total is known, `earnedMonth` records YYYY-MM without inventing an issuance day.

Stored grants remain independent so expiration and usage are accurate. Redeeming from the combined balance allocates cents to the earliest-expiring available grants first. The resulting usage records share a redemption ID; one Undo restores all allocations for that redemption. Expired/not-yet-issued grants cannot fund a redemption. Grouping does not merge grants across accounts or rewrite their IDs or history.
