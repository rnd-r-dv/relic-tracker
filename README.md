# Relicfighter Card Tracker

A manual battle tracker for the Relicfighter card game. It runs entirely in
the browser: pick characters for each side, then track HP, charge, stacks and
turn order by hand as you play the physical game. Every action is logged, the
full history is undoable/redoable, and battles are saved locally so you can
close the tab and pick a fight back up later.

The app is **local-first**: it stores all state in the browser's IndexedDB,
needs no account, no server and no internet connection to run, and never
syncs data anywhere. Everything you track stays on the device you're using.

## Install

Downloads are on the [Releases page](../../releases). Each release carries two
files, named after that release's version number.

### Android

1. Download the APK on the phone — named `relicfighter-<version>.apk`, e.g.
   `relicfighter-0.2.0.apk` for release v0.2.0.
2. Open it. Android will say the file came from an unknown source — choose
   **Settings**, enable installing from this source, then go back and tap
   **Install**.
3. The app appears as **Relicfighter**.

Updates install straight over the top; saved battles are kept.

### Windows

1. Download the installer — named `Relicfighter_<version>_x64-setup.exe`,
   e.g. `Relicfighter_0.2.0_x64-setup.exe` for release v0.2.0.
2. Run it. Windows will show **"Windows protected your PC"** because the
   installer is not code-signed — a certificate costs a few hundred dollars a
   year and is not worth it here. Click **More info**, then **Run anyway**.
3. Follow the installer. The app appears in the Start Menu as **Relicfighter**.

### A note on saved battles

Each install keeps its own battles. The website, the Android app and the
Windows app do not share data, and there is no account or sync — a battle
started on the phone is not visible on the PC. This is deliberate: the tracker
works with no network at all.

## Editing the cards

The **Roster** tab is where the game itself lives. Characters, their abilities
and the effects those abilities apply are all editable in the app — no code
change and no new release.

**Export** writes the whole roster to one JSON file; **Import** replaces the
roster with the contents of a file. That is how a roster moves from one device
to another. On Android, Export opens the share sheet, so the file can go
straight into a chat.

Saved battles are unaffected by any of this. Each battle stores a copy of the
cards it was played with, so editing or deleting a character never changes or
breaks a battle already in progress.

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
