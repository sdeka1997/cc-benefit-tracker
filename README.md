# Credit Card Benefit Tracker

Premium credit cards carry recurring credits — travel, dining, hotel, Global Entry — that quietly
expire if you don't use them. This tracks what's left on each one and how long you have.

The hard part isn't the tracking, it's the calendar: credits reset on different schedules, and
some reset on your **account anniversary** rather than the calendar year. A card you opened in
March has a different clock than one you opened in September.

## What it does

- **Every benefit has its own reset clock** — monthly, quarterly, semi-annual, or annual, on
  either a calendar period or an anniversary-anchored one, with custom intervals where a card
  needs them.
- **Grouped the way you'd actually ask about it** — by what expires soonest, by category, or by
  card.
- **Partial usage**, so a $300 travel credit drawn down $85 at a time shows what's actually left.
- **Prepopulated card library** so adding a card doesn't mean entering fifteen benefits by hand.
- **Annual fee reminders** use the saved fee date, independently of the account anniversary.
- **Lifetime savings** — what you've actually pulled out of the cards you carry.
- **Transfer partner explorer** — compare six US rewards programs, calculate transfer amounts,
  choose card-specific rates, and inspect source links and scheduled changes. Available without
  signing in; saved cards can filter the guide after sign-in.

## Built with

React + TypeScript + Vite · Firebase Auth (Google) · Firestore · Vercel hosting

See [Vercel setup and cutover](docs/local-preview-auth.md#vercel-setup-and-cutover) for deployment and sign-in setup.

Signing in with Google persists your cards to Firestore and keeps them live across devices via
snapshot listeners. The device keeps a copy of each pending upload so that an undo during
a save can survive a reload. If sync is interrupted, use **Retry sync** to finish the device save
before making more edits. An older wallet without an owner stays separate. When a card's
unique account ID matches the cloud wallet, **Download earlier records** lets you compare
the old copy and re-enter any missing edits. Unmatched cards remain on the device.

Open **My Wallet → View details → Edit card** to review a personal annual fee or adopt
the catalog amount. The tracker preserves existing fees when the catalog changes.

To correct an expiration date after a certificate leaves the tracker, open **My Wallet →
View details → Expired certificates → Edit date**. This updates the original certificate
and preserves its redemption history and anniversary year.

## Running it

```bash
npm install
npm run dev
```

Open `http://localhost:5173/#transfers` for the transfer explorer.
`npm test` runs the transfer calculation and data checks (Node 22.18+).

Transfer research, evidence, and design notes are in [docs/transfer-partners-research.md](docs/transfer-partners-research.md).
The catalog is maintained in `src/data/transferPartners.ts`. Its verification date is independent
of the date used to preview scheduled rates; it is not a live feed. Partner-specific increments
that have not been verified are left unknown instead of being guessed by the reverse calculator.

The Firebase web config is checked in. Google sign-in also requires your hostname in Firebase Authentication's authorized-domain list; see [local and preview sign-in](docs/local-preview-auth.md).
