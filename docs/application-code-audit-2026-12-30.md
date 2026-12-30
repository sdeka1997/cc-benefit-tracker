# Application engineering audit — December 30, 2026

Scope: application entry/routing, wallet management, benefit/certificate/cash accounting, calendar behavior, catalog reconciliation, local persistence, authentication/sync, transfer calculations/presentation, shared UI components, application styles/assets, regression coverage, and PR automation. The unrelated local `.claude/` and `functions/` directories are outside this PR and were not changed.

## Findings corrected

| Finding | Implementation |
| --- | --- |
| Lifetime Savings added pass/night quantities to dollar usage. | Dashboard savings now count monetary usage only. Invalid/future entries cannot inflate totals; historical records remain intact. |
| Cash balance and dashboard calculations used different usage sums. | `usageLedger.ts` provides current-period and lifetime accounting for metrics, cash balances, and savings. Currency results retain cents. |
| Hidden benefits still contributed dashboard availability/deadlines. | `getTrackedBenefits` supplies the same visibility rule to dashboard totals and all tracker groupings. Hidden historical monetary savings remain part of lifetime history. |
| Adding cards could replace a wallet using the picker's earlier snapshot. | The picker submits catalog quantities. The wallet hook appends independent accounts against its latest pending state, preserving intervening edits and remote additions. |
| Account edits could silently ignore unknown account IDs or accept malformed dates. | Shared account selection requires one matching account. Dates and optional last-four identifiers are validated before mutation. |
| A newly signed-in user could briefly see another owner's cached wallet. | `walletReady` gates private views, totals, transfers using saved cards, the picker, and device-copy export until ownership is known. Unscoped recovery copies retain the previous owner association. |
| Date-dependent memoized data could stay stale across midnight. | One `useCurrentDay` clock refreshes on day changes and returning to the app. Calendar queries accept an explicit date; the transfer explorer consumes the same clock. |
| Invalid fee dates became malformed urgent reminders; millisecond arithmetic could miscount DST days. | Invalid dates are excluded and reminder windows use calendar-day differences. |
| Sorting two unknown deadlines returned NaN and bypassed alphabetical ordering. | Equal infinite deadlines now reach the normal name tie-breaker. |
| Malformed saved dates could crash a cash or wallet view. | `formatSavedDate` validates before formatting and provides a reviewable fallback. Tracker, wallet, and transfer date labels share it. |
| Editing ordinary card details could silently classify unproven rate snapshots as custom. | Their source stays unselected until the user explicitly saves a published/custom rate choice. Saved rates remain unchanged. |
| Certificate grouping could infer a type from units or combine unknown point limits. | Grouping requires explicit certificate type/value metadata; unknown values remain separate. |
| Catalog matching used benefit IDs as its consumed-record set, which could discard a different record with a malformed duplicate ID. | Matching tracks the actual record objects, retains both histories, and raises the existing duplicate-ID review notice. |
| A permanently disabled custom-benefit form, flags, hook methods, and reset-picker data remained reachable in source. | Removed the disabled feature and its unused API surface; existing manually saved records and issued-certificate entry remain supported. |
| A name-keyed benefit configuration duplicated catalog fields while its presentation overrides were unused. | Removed the map, name-cleaning fallback, and dead display branches. Runtime behavior continues to use explicit benefit metadata. |
| A second structured earning-rule schema had no application consumer and duplicated displayed rates/caps. | Removed the speculative schema and duplicate arrays. Existing earning tables retain their published conditions. |
| Unused Firebase exports, formatting wrappers, obsolete closed-card helper, old styles, and duplicate Vite assets remained. | Removed unused code/assets. Application styles have one entry point. Small shared account-label and schema/frequency/category/batch-limit definitions replace repeated copies. |
| Some failed account/undo/date actions only produced uncaught UI events. | Relevant actions show their error without claiming success or clearing the draft. Closing/reopening also clears obsolete close-form state. |
| PRs had no automated application checks. | `.github/workflows/checks.yml` runs clean dependency installation, source lint, all tests, and a production build on pull requests and main pushes with read-only repository permissions. |

## Pre-release regression checks

- A missing device wallet with a surviving sync baseline could erase cloud cards. Sync now distinguishes a missing cache from a saved empty list. It also stops if an established cloud wallet disappears or returns an invalid card list.
- Switching accounts in another tab could associate stale cards with the incoming user. Startup now reads the cached wallet alongside its owner and baseline. Stale local edits are rejected, and signing out while waiting for an account cannot clear a different owner's cards.
- A listener acknowledgment arriving before the transaction promise could conflict with a newer edit. An exact acknowledgment now preserves subsequent edits. Independent changes still use the three-way merge.
- Confirming an annual certificate could leave the next renewal absent until another edit. A single read now restores the recurring schedule alongside the fixed award. Both Summit and Boundless have tests for overlapping expiration and renewal dates.
- A partial application reimbursement now consumes its eligibility interval. Savings count the amount actually reimbursed.
- Cash history and undo include all allocations in a redemption, even after one grant expires. Only eligible balances contribute to availability.
- Local edits and sync merges share usage validation. Expiration edits cannot invalidate a redemption. Duplicate usage IDs block ambiguous removals. New usage entries retain the chosen calendar day across time zones.
- Pages builds use the same Node 22 major version as the pull request checks.

## Deliberate boundaries

- Product-specific amounts, caps, eligibility, source URLs, program tiers, and calendar frequencies are legitimate domain data in catalog/reference tables. They are not removed merely because they contain constants. No new financial terms were researched or changed by this engineering pass.
- Stable product IDs and explicit metadata determine behavior. Editable display names do not determine financial rules. Presentation-only issuer abbreviations remain presentation logic.
- The bounded pre-schema-3 migration remains necessary for existing saved records. Exact historical labels are recognized only inside known products; unknown records and original histories are retained. It is compatibility code with regression coverage, not a general name-classification engine.
- Optional historical reset metadata is retained on older records but is no longer generated for new catalog benefits or certificates. Resets are calculated from the period model.
- Native disclosures, shared benefit tiles/account labels, and `IndependentCardGrid` remain shared components. Account editing and earning-rate editing remain separate user actions.
- This audit does not introduce a recommendation engine, transaction/spend tracking, automatic issuer deposits, or a bulk cloud-data migration.

## Verification

- **The initial 163 regression tests** cover existing functionality plus monetary/unit separation, invalid/future history, hidden-benefit totals, unknown-deadline sorting, fee-date/DST behavior, period rollover, malformed-date display, explicit grouping, stale picker additions, invalid account edits, midnight refresh, account isolation, sign-in errors, and duplicate-ID record preservation.
- Production build, source lint, and whitespace checks pass locally.
- Isolated real-browser smoke flows pass at desktop (1200 px) and mobile (600 px): independent tile expansion, wallet display, modal details, legacy rates, saved nickname edits, atomic catalog additions, and transfer rendering. These use fixture data and a controlled transport, with no production wallet writes.
- PR CI checks perform a fresh Linux/Node 22 install and run the same test/lint/build commands.

## Remaining limits

A code audit cannot prove the absence of every bug. Live two-browser disconnect/reconnect behavior against Firebase, deployed Firebase security rules, and real provider outages have not been exercised end to end. Sync lifecycle/failure behavior is covered with the real React hooks and local persistence through a controlled Firebase transport. The production build still reports a bundle-size advisory; route-level code splitting is a separate performance improvement, not a known correctness blocker.

## Follow-up review of the application

The review starting at `ae437b1` traced imports from the application entry point through all 68 TypeScript and TSX modules. It checked style references in four stylesheets, reviewed the main user flows and persistence boundaries, and inspected build and deployment configuration. This was a risk-based review with automated checks across the source tree. Manual inspection focused on behavior that can change account data, recorded usage, displayed balances or transfer calculations.

| Reproduced or observed | Change |
| --- | --- |
| A closed Bilt card with $123.45 of synthetic cash prompted the user to delete the card. | Show the remaining balance on closed cards and remove the deletion suggestion. Keep redemption controls in the tracker. |
| An account nicknamed Travel lost its shopping credit in By Card while the total still included it. | Use the group key for category and expiry behavior. Keep personal labels for display. |
| The transfer announcement repeated a specific date and conversion while its link selected a route from the catalog. | Derive the announcement and its link from the same earliest upcoming change. |
| Retired editor and transfer detail selectors were still bundled. | Remove unused rules after checking both literal and dynamically composed class names. |

The preceding sync review added ten tests for stale tabs, sign-out recovery, concurrent edits, account changes and malformed records. This pass adds three UI regressions and two catalog checks. The latter create two accounts for every product, reconcile all three tracker views against dashboard totals over 13 dates, and check the smallest legal transfer input against the forward calculator where the catalog gives a minimum and increment. These tests validate consistency with the saved catalog. They do not verify issuer terms or exercise live transfers.

The live Firebase and bundle-size limitations above still apply. The follow-up used synthetic data, a controlled cloud transport and a DOM test environment. It did not repeat the earlier browser smoke run.
