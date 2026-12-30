# Data integrity and behavior review — December 30, 2026

This implementation review follows the catalog and benefit-classification audits. It addresses data preservation, renewal identity, dates, redemption validation, and sync. It does not claim that every issuer term or every possible runtime failure has been independently proven correct.

## Implemented changes

| Finding | Resulting behavior |
| --- | --- |
| Financial rules inferred from display names | Benefits now have stable catalog keys and explicit award type, point limit, cash price, and issuance metadata. Renaming a benefit does not change its financial behavior. |
| Catalog refresh overwrote personal settings or hid unmatched records | A stored catalog baseline identifies fields that still follow published settings. Overrides and unmatched/discontinued records remain intact, with review notices. Normalization is a read model and does not automatically write the wallet. |
| Missing dates replaced with today, inferred issuance, or a far-future deadline | Unknown dates stay unknown. A fee date does not establish card age. A new application reimbursement has no invented expiration. |
| Usage history could be applied to the wrong renewal | Automatic annual certificates use an explicit anniversary-year identity. An older used award and a welcome award cannot suppress a later annual renewal. Confirming the current renewal rejects an expiration before that renewal's anniversary. |
| Spend-qualified benefits looked automatically earned | Ascent fares and Summit 100K awards both require manual issuance. The legacy Ascent automatic placeholder is disabled. Existing issued certificates keep their IDs, dates, and history. |
| Earning-rate ownership guessed from text | Explicit published/custom selection controls updates. Unclassified saved snapshots are preserved and flagged. Plan-specific rates live in reference metadata. |
| Transfer eligibility guessed from a card name | Stable product identity or an explicit program/tier selects transfer rules. Unknown products remain unknown. |
| Redemption paths had different checks | A shared validator checks dates, positive amounts, whole certificate units, currency precision, available balance, coupon use, known issuance/year boundaries, closure, offer end, and reimbursement intervals. Invalid historical records are retained for review. |
| Cash allocation could save some grants before another failed | Multi-grant redemption and undo validate and persist as one account update. FIFO allocation retains the original grant records and cents. |
| Storage failures could silently discard edits | Local writes happen before reporting success. An unreadable stored wallet is not overwritten on mount; its original bytes are backed up before replacement. |
| An old device could overwrite another device's changes | Firestore transactions use a three-way merge against a fresh remote read. Independent changes merge. Conflicts, concurrent overspending, and ambiguous IDs stop the write and preserve recovery copies. Deletions are treated as changes rather than resurrected records. |
| Header implied syncing always succeeded | Status distinguishes syncing, server-confirmed sync, offline device storage, and errors. Signing out and clearing the local view is not treated as deleting the cloud wallet on the next login. |

## Anniversary versus issuance

- Summit 25K and Boundless annual 35K create a pending benefit at their eligible anniversary. The user supplies the real certificate expiration. No calculated date is represented as a confirmed expiration.
- Confirmation assigns `awardSource: annual` and `annualAwardPeriodStart`. Only a confirmed certificate for that year replaces that year's pending benefit.
- Actual issued records have fixed expirations and their own usage histories, including after card closure. Different renewal years may overlap.
- Manual welcome, spend-qualified, and other issued awards require manual entry and expiration. Optional issuance dates remain optional; they are never inferred backwards from expiration.
- Calendar allowances use calendar periods. Account-year allowances use the account anniversary. Fee dates remain independent reminders. Interval reimbursements use the prior reimbursement and the configured interval.

## Compatibility with earlier saved records

Before schema version 3, a bounded migration recognizes exact labels emitted by earlier app versions only within the corresponding known product. It attaches missing Bilt Cash / Marriott / Atmos award metadata and disables the obsolete automatic Ascent placeholder. It does not invent award sources, anniversary years, issue dates, or usage records. Unknown custom labels are not classified by resemblance.

Optional false-valued catalog flags and omitted flags have the same inactive meaning; they do not generate false review notices. Unconfirmed old placeholder expirations are not used to accuse legitimate calendar-credit usage of being outside availability.

## Existing-data verification

Normalization was checked against existing saved records. Each existing benefit's usage history was retained unchanged. Monthly cash grants preserved their total and individual deadlines; welcome certificates remained separate from annual renewals. An already-used welcome award did not suppress the current annual award.

A previously selected legacy Bilt plan had an old earning-rate snapshot containing housing-only rules. The account-specific correction changed only the rate-source selection, using a backup, optimistic concurrency precondition, and read-back verification. This was a separate account operation, not a migration included in this PR.

Saved rate lists without published/custom provenance remain intact and receive a review notice. Users may select **Customize rates → Use published rates → Save rates** to follow catalog updates, or keep their saved lists.

No bulk cloud migration or replacement of usage history was performed. Personal snapshots, balances, dates, recovery files, and diagnostic scripts are excluded from the repository.

## Verification and limits

All **151 regression tests pass**. The suite covers catalog overrides, exact legacy compatibility, annual-year separation, manual issuance, invalid/duplicate redemptions, interval boundaries, concurrent edits/deletions, concurrent overspending, unreadable storage, atomic cash allocation/undo, and existing wallet/tracker UI behavior. The production build and source lint are also checked.

The sync hook is now exercised with a controlled Firebase transport, covering preference restoration, offline preference edits, local-save and baseline-cache failures, transaction acknowledgments, edits during an in-flight save, conflict resolution failures, and failed account switches. These tests use the real wallet persistence and React hook lifecycle without accessing live account data.

A fresh hook restores user-scoped settings (or its last acknowledged settings for older devices) before merging; its default display preference is never treated as an intentional edit. Every snapshot, transaction acknowledgment, and conflict-resolution path saves the merged device wallet and settings before advancing the stored or in-memory baseline. Local persistence failures pause uploads until a successful retry. Transaction acknowledgments also preserve newer local edits and adopt concurrent remote records before acknowledging them.

A live multi-device browser session, offline reconnection against Firebase, and actual Firebase service failures have not been exercised end to end. Issuer deposits, spend qualification, and partner activation are still not connected services; the app cannot verify them.

The subsequent [application engineering audit](application-code-audit-2026-12-30.md) records the broader modularity/dead-code review and its fixes.
