# Local and preview Google sign-in

The app uses the same Firebase Auth project and Google sign-in flow in production, local development, and authorized previews. A successful sign-in with the same Google account loads the same Firestore data. Local changes therefore sync to your real account.

Firebase authorizes hostnames individually. `localhost` and `127.0.0.1` are separate entries, independent of the port or Vite base path. Both were verified in the project's authorized domains on December 29, 2026.

This project deploys to GitHub Pages and has no Vercel preview project configured. Preview hostname authorization remains an explicit administrative operation.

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

Only authorize preview hosts you control. Supply hostnames without schemes, ports, paths, or wildcards. Preview authorization is manual until a preview deployment provider is configured; no automatic preview registration workflow is installed.

If sign-in fails with `auth/unauthorized-domain`, check the hostname in the address bar against the list. A blocked popup or a canceled Google dialog has a different cause. After changing Firebase's domains, reload the page and retry sign-in.

Reference: [Firebase Authentication FAQ](https://firebase.google.com/docs/auth/faq-and-troubleshooting).
