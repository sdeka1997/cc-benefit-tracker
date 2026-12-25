# Transfer value guide

Reviewed December 24, 2026. No rating or preference comes from the supplied PDF.

## What the colors mean

- **Strong value:** compelling transfer economics for realistic, stated uses, supported by independent redemption evidence and the actual conversion rate. It does not mean every booking is good value.
- **Situational value:** worthwhile for particular bookings, with meaningful limitations or weaker conversion economics.
- **Usually poor value:** generally weak against the originating bank points’ alternatives. A small top-up or verified exceptional booking can still work.
- **Not assessed:** redemption-value research is insufficient for a recommendation. This is not a negative verdict and does not mean the partner is useless.

These are editorial recommendations supported by program rules and independent reporting, not a ranking copied from one publisher, a success-rate measurement, or a mechanically applied cents threshold. There is no quota for green cells.

For each assessed connection, consider the intended trip, actual transfer ratio, taxes and carrier charges, inventory restrictions, booking/servicing friction, and the originating card's alternatives. Search convenience and partner breadth alone do not earn green; the final decision requires the actual cash fare or room price, mandatory award charges, bank points required, and the user's alternative redemptions. Do not justify an expensive premium award using a cash ticket the traveler would never buy.

## Coverage and decisions

Value guidance covers 27 of the 40 partners. Each assessed partner has an explicit use case, constraints, ratio-sensitive treatment and source links in `src/data/transferGuidance.ts`. The remaining 13 are gray: Aer Lingus, Aeromexico, Copa, Etihad, EVA, Finnair, Lufthansa, Qantas, TAP, Thai, Virgin Red, I Prefer and Leaders Club. Their transfer facts remain available; insufficient value review is not a reason to assign them a poor rating. Flying Club guidance is not automatically applied to every Virgin Red redemption, nor is one Avios program's recommendation copied to another.

The audited green assignments are American at 1:1, Atmos at 1:1, Hyatt at 1:1 and Choice at 1:2. Each has an explicit economic case stored as `strongValueCase`, separate from booking constraints. Independent redemption benchmarks support American and Atmos flight redemptions at the full ratio; hotel comparisons support Hyatt at 1:1. Choice's doubled conversion is the basis for its green assignment, rather than Choice points being inherently as valuable as bank points.

Aeroplan moves from green to situational: useful partner access and convenient searching do not establish broadly strong redemption economics. Selected partner/premium awards can offer excellent value, while ordinary redemptions are less compelling. Its published economy and blended-booking estimates also disagree. That supports a booking-dependent judgment, not a universal downgrade of its awards.

Hyatt at 4:3, reduced Citi→American and Choice below 1:2 remain situational. Flying Blue promotions, Iberia off-peak flights, Qatar premium awards and Virgin Saver rewards have valuable but constrained opportunities. United, Southwest and JetBlue can be practical for ordinary trips without being broadly superior to the originating points' alternatives.

Marriott and IHG at 1:1 generally do not justify a full transfer, given their redemption benchmarks and the loss of bank-point flexibility. Hilton at 1:2 can work for a particular stay; Hilton at 1:1 and JetBlue below 0.8 partner points per bank point generally warrant preserving the bank points. Emirates at a reduced ratio adds a points haircut to potentially substantial cash charges. These are disclosed editorial judgments, not program-established value guarantees. Cash-like Accor discounts and Amtrak trips get situational value guidance after accounting for the conversion.

Reduced-rate cutoffs are stored per partner as recommendation rules. They are not statistical findings. The selected card tier and dated transfer rate determine which explanation is used. A lower rate may change the explanation without changing its category. Scheduled transfer changes are separate from the underlying award-program rules: selecting an earlier date adjusts transfer rates, but does not reconstruct historical award availability or redemption rules.

## Sources and limitations

The per-partner links in `src/data/transferGuidance.ts` distinguish receiving-program rules from independent commentary. They include Air Canada, American, Hyatt, Choice, Flying Blue, ANA, British Airways, Cathay, Delta, JAL, Emirates, Singapore, Turkish, Qatar, Iberia, Virgin Atlantic, United, Southwest, JetBlue, Accor, Wyndham, Amtrak, Hilton, IHG and Marriott; independent reporting comes from NerdWallet, Frequent Miler, One Mile at a Time and Upgraded Points.

The Atmos review relies on independent booking guidance and separately reported fee changes with quoted program language; direct primary-page retrieval was not obtained for its practical rules. Some Frequent Miler hotel comparisons were available only through indexed excerpts. The Chase ranking article contains incorrect partner-list entries; it is used only for corroborated redemption observations, never to establish transfer connections. ANA's current one-way awards supersede older round-trip-only advice. LifeMiles servicing limitations do not establish that all refunds require a telephone call. Current transfer connections remain sourced separately in `transferPartners.ts`.

This review used published rules, comparisons and booking reports. It did not perform controlled live award searches, test actual bank transfers, or estimate how frequently a traveler will find an award. Program access, dates, cabin, hotel and personal flexibility can reverse a recommendation. A future review should revisit gray partners with primary rules and practical booking evidence before assigning recommendations.

## Secondary monetary benchmarks

Published monetary estimates inform the economic review and remain in a separate disclosure. No single cents threshold mechanically determines the color. `src/data/transferValues.ts` records:

- [NerdWallet](https://www.nerdwallet.com/travel/learn/airline-miles-and-hotel-points-valuations), updated November 16, 2026: median cash-versus-award comparisons; airlines use main-cabin economy, hotels use Gondola data.
- [AwardWallet](https://awardwallet.com/point-mile-values), December 1, 2026 snapshot: observed member bookings averaged across cabins and trip types. Point and mile values are calculated and managed by AwardWallet.
- [The Points Guy](https://thepointsguy.com/credit-cards/credit-card-transfer-partners), October 2026: editorial estimates.
- [Frequent Miler](https://frequentmiler.com/reasonable-redemption-values-rrvs/): Reasonable Redemption Values. Lufthansa's figure was available in indexed text; direct retrieval failed.

For connections with at least two independent monetary observations, multiply each partner-point estimate by the actual partner points received per bank point. Display the minimum and maximum without averaging away disagreements. Different populations and methods produce a spread, not a statistical confidence interval or an individual booking quote. A value judgment can be supported by program economics and booking evidence without two published cents estimates; published cents estimates alone also do not require a rating for an otherwise unassessed partner.

The exported PDF is a factual transfer reference without these ratings.

## Card selection in the interface

Where Chase or Citi card groups have different transfer rates, both appear directly in the same cell with a short card-group label and independent value shading. Identical rates share one entry. Selecting either rate opens the details with that card group selected; full card names are available by hovering the short label and in the modal. General rate buttons have no native text tooltip; explanations remain in the details. Calculator outputs use each row's own ratio. The same comparisons appear on mobile without additional controls. With My cards enabled, only the strongest recognized eligible active tier appears. The separate Dated changes filter was removed; dated badges, the upcoming-change notice and per-connection history remain.

The calculator opens in a button-anchored popover on desktop and a bottom sheet on mobile. Opening it does not insert controls above the table. Editing is staged: opening or changing fields does not update the grid. Apply (or submitting with Enter) commits the amount, direction and Bilt status and closes the editor. Dismissal discards unsubmitted edits. Calculated amounts remain visible after dismissal; Clear calculation restores ratios only. Escape, outside click and the close control dismiss the editor. The compact trigger shows the applied amount, and Bilt status appears only when the Bilt column is selected.
