# Local and preview Google sign-in

The app uses the same Firebase Auth project and Google sign-in flow in production, local development, and authorized previews. A successful sign-in with the same Google account loads the same Firestore data. Local changes therefore sync to your real account.

Firebase authorizes hostnames individually. `localhost` and `127.0.0.1` are separate entries, independent of the port or Vite base path. Both were verified in the project's authorized domains on December 29, 2026.

## Vercel setup and cutover

1. Import this repository into your Vercel account. Use the repository root, the Vite preset, and Node.js 22.x to match GitHub CI.
2. Deploy the migration branch as a preview. Add its exact hostname and the intended production hostname to Firebase Auth's authorized domains using the commands below. Keep preview access limited to trusted users because the app uses the production Firebase project.
3. Open the preview at the root URL and at `/#transfers`. Verify Google sign-in with your existing account and confirm My Wallet loads your synced data. Reload and verify that sign-in and the wallet still work. Confirm the old site has synced any pending changes before switching. Offline-only records in browser storage belong to the old origin.
4. Merge the migration PR to `main` and verify the production Vercel deployment on its final hostname. Once the production URL works, retire the old GitHub Pages site in the repository settings. The migration removes the Pages deployment workflow. GitHub Actions still runs lint, tests, and the build independently.

[Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite) · [Firebase sign-in troubleshooting](https://firebase.google.com/docs/auth/faq-and-troubleshooting)

## Check or register hosts

Using an installed Firebase CLI authenticated with project administration access:

```sh
firebase login
node scripts/authorize-auth-domains.mjs
node scripts/authorize-auth-domains.mjs --apply
```

With no host arguments, these commands check or add `localhost` and `127.0.0.1`. Check mode is read-only. Apply mode preserves the existing domain list, patches only `authorizedDomains`, and reads the configuration back to verify it. The script uses the existing Firebase CLI login without printing credentials. `GOOGLE_ACCESS_TOKEN` is also supported for environments using short-lived administrative tokens.

To authorize a deployed preview, pass its exact trusted hostname explicitly:

```sh
node scripts/authorize-auth-domains.mjs your-exact-preview.example.com
node scripts/authorize-auth-domains.mjs your-exact-preview.example.com --apply
```

Only authorize preview hosts you control. Supply hostnames without schemes, ports, paths, or wildcards. Authorize each trusted preview hostname that needs sign-in.

If sign-in fails with `auth/unauthorized-domain`, check the hostname in the address bar against the list. A blocked popup or a canceled Google dialog has a different cause. After changing Firebase's domains, reload the page and retry sign-in.

Reference: [Firebase Authentication FAQ](https://firebase.google.com/docs/auth/faq-and-troubleshooting).
