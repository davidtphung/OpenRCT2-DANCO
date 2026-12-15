# Desktop app (macOS)

A thin Electron shell around the same web build. It exists so the game can be
downloaded and played as an ordinary Mac app.

```bash
# from the repository root
npm ci && npm run build
cd desktop && npm install
npm start            # run the desktop app from source
npm run dist:mac     # on a Mac: builds desktop/release/Powered-Land-Tycoon-<version>-<arch>.dmg
```

The `.dmg` is built by `.github/workflows/mac-app.yml` on a macOS runner whenever
a `v*` tag is pushed, and attached to a GitHub Release.

## Honest status

- The `.dmg` files are built on GitHub's macOS runner by the workflow and
  published at https://github.com/davidtphung/OpenRCT2-DANCO/releases (Apple
  Silicon and Intel).
- **Nobody has opened the built app on a Mac yet.** The shell itself was run on
  Linux under a virtual display (`npm run smoke`: the page loads from the private
  `app://` origin and the sign-in screen renders), and the packaging succeeded on
  a Mac runner, but launch on macOS is unverified.
- The app is **not signed with an Apple Developer ID and not notarized** (ad-hoc
  signature only). macOS will warn the first time: open it once with right-click,
  Open, or allow it under System Settings, Privacy & Security. Proper signing
  needs a paid Apple Developer account and its certificate in the repository
  secrets.
- No backend runs inside the desktop app, so market data is always the bundled
  seed data, labelled OFFLINE (simulated). Sign-in is demo mode unless Supabase
  keys were present when the web build was made.
