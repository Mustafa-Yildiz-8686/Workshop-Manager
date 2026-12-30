# Workshop Manager

A responsive PWA for tracking workshop equipment, physical storage locations, and team checkouts across devices in real time.

**Live app:** <https://mustafa-yildiz-8686.github.io/Workshop-Manager/> · **Project handoff (Turkish):** [HANDOFF.md](HANDOFF.md)

## Highlights

- **Responsive Desktop & Mobile UI** — Sticky desktop navigation + mobile bottom tab bar, native `<dialog>` modals, dark/light themes (`color-scheme` aware), and full **Turkish / English** localization.
- **Smart Inventory Search & Filtering** — Turkish-aware multi-word search across item name, storage location/description (e.g., `Krem şifonyer`, `4. siyah masa`), and category, with category filter chips, sorting, and automatic location badges.
- **Checkout & Return Guards** — Step-by-step wizard and 1-tap quick checkout from asset details, calendar-accurate due/overdue tracking, and active-checkout protection before deleting assets, categories, members, teams, or workshops.
- **Three Roles** — Members join with a room code and no password (view, check out, return), team leaders manage equipment and teams, and admins manage rooms, workshops, passwords, and activity logs.
- **Local or Cloud Room** — Use it fully offline in one browser, or share a cloud room between devices (rooms need an internet connection).
- **Conflict-Safe Real-Time Sync** — Per-item granular Firebase Realtime Database `update()` patches prevent concurrent multi-device edits from overwriting each other, paired with `.info/connected` socket monitoring and auth-ready listener lifecycle.
- **Easy Onboarding & Access** — Direct join links (`?room=A7X3K9`), 1-click room join from the Admin Panel, PWA home-screen shortcuts, and sanitized JSON backup import supporting both app backups and raw Firebase RTDB exports.

## Commands

```bash
npm install
npm run dev      # Start dev server at http://localhost:5173/Workshop-Manager/
npm test         # Run automated unit & integration tests (node:test)
npm run test:rules # Check database.rules.json in the Firebase emulator (needs Java)
npm run build    # Build code-split production bundle + PWA service worker
npm run deploy   # Build and publish the site to GitHub Pages (does not publish database rules)
```

## Firebase Security Rules

Database rules are versioned in `database.rules.json` (configured via `firebase.json`), requiring Firebase Authentication (`auth != null`) and validating roles, room codes, and entity schemas. Publish them separately whenever they change:

```bash
npx -y firebase-tools@14 login
npx -y firebase-tools@14 deploy --only database --project workshop-manager-b1e10 --non-interactive
```

## License

MIT
