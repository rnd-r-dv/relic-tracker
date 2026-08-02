# Relicfighter Card Tracker

A manual battle tracker for the Relicfighter card game. It runs entirely in
the browser: pick characters for each side, then track HP, charge, stacks and
turn order by hand as you play the physical game. Every action is logged, the
full history is undoable/redoable, and battles are saved locally so you can
close the tab and pick a fight back up later.

The app is **local-first**: it stores all state in the browser's IndexedDB,
needs no account, no server and no internet connection to run, and never
syncs data anywhere. Everything you track stays on the device you're using.

## Getting started

Requires Node.js 22 or later.

```bash
npm install
npm run dev
```

Then open the printed local URL in your browser.

## Testing and building

```bash
npm test          # run the test suite (vitest)
npm run build     # type-check (tsc -b) and produce a production build in dist/
npm run preview   # serve the production build locally, for a final check
```

## Installing as an app

The tracker is a PWA (Progressive Web App): once built and served, it can be
installed like a native app and used fully offline (no network access is
made or required).

**Android (Chrome):** open the site in Chrome, tap the menu (⋮), then
**Install app**. The tracker is added to your home screen and launches in
its own window.

**Windows (Edge or Chrome):** open the site, click the install icon in the
address bar (or the menu → **Apps** → **Install this site as an app**), then
**Install**. The tracker appears in your Start menu and runs in its own
window.

After installing, the app keeps working with the device offline — turn the
network off and it still loads and tracks battles normally, since all
battle data lives in the browser's local storage on that device. There is no
sync between devices; a battle tracked on one device is not visible on
another.

## Project docs

- Spec: [`docs/superpowers/specs/2026-08-02-relicfighter-card-tracker-design.md`](docs/superpowers/specs/2026-08-02-relicfighter-card-tracker-design.md)
- Plan: [`docs/superpowers/plans/2026-08-02-core-manual-tracker.md`](docs/superpowers/plans/2026-08-02-core-manual-tracker.md)
- Task-by-task implementation ledger: [`.superpowers/sdd/2026-08-02-core-manual-tracker/`](.superpowers/sdd/2026-08-02-core-manual-tracker/)
