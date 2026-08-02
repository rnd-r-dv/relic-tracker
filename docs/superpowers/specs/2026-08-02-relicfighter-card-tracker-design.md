# Relicfighter Card Tracker — Design

**Date:** 2026-08-02
**Status:** Approved for planning

## Purpose

A battle tracker for Relicfighter, a custom card game. It holds the state a paper
scoresheet would hold — HP, buff and debuff stacks, ability cooldowns, ultimate
charge, turn order — and keeps it correct across a long battle without players
having to remember what decays when.

It is a tracker, not a referee. The players decide what happened; the app
remembers it. An optional assist mode will do the arithmetic and roll the dice,
but every number it produces stays editable.

## Scope

**In scope**

- Track a full battle: all combatants on both teams, from one device
- Manual entry of damage, healing, effects, cooldowns, charge
- Optional assist mode that computes hit resolution, damage and charge
- Editable roster: add, edit and clone characters and effects in-app
- Team sizes from 1v1 upward, including uneven teams
- Undo/redo, battle log, auto-resume, named save/load
- Windows and Android

**Out of scope**

- Any networking, account, or multi-device sync
- Deck building, collection management, matchmaking
- Rules enforcement that overrides the players

## Users and context

Two players at a table. Either one device is shared, or each player runs their
own copy and tracks the whole battle independently — the app makes no
distinction, because it always models both teams. There is no sync, so if two
copies drift, the players reconcile it by hand.

The game is still being designed. New characters and effects arrive faster than
app releases would, so the roster is editable from inside the app and shareable
as a file.

## Technical approach

React + TypeScript + Vite, local-first, no server.

One codebase ships three ways:

| Target | Mechanism |
| --- | --- |
| Any browser, installable | PWA |
| Android APK | Capacitor |
| Windows `.exe` | Tauri |

The PWA works immediately and remains the fallback if native builds are never
set up. Windows binaries cannot be produced on the macOS development machine;
they will come from a GitHub Actions Windows runner. No application code changes
between targets.

## Architecture

A pure TypeScript domain layer with no React import anywhere in it, and a UI
that is a thin shell over it.

```
src/
  domain/
    types.ts        Character, EffectDef, Combatant, Battle, Action
    turnOrder.ts    slot interleaving, dead-unit skipping
    effects.ts      stack decay, Disease tick, Purify, caster-death cleanup
    damage.ts       block / dodge / accuracy resolution, damage multipliers
    charge.ts       ultimate charge accrual
    reducer.ts      (state, action) => state — single source of truth
  data/
    builtins/       characters.json, effects.json (the six + sixteen from the wiki)
    storage.ts      IndexedDB persistence
    roster.ts       CRUD, JSON export/import, schema versioning
  ui/
    screens/        SetupScreen, BattleScreen, LogScreen, RosterScreen
    components/     UnitPlate, DetailSheet, EffectChip, AbilityButton, Bars
  app/
```

All state changes flow through `reducer(state, action)`. The action list **is**
the undo history and **is** the battle log — one structure, three uses.

Assist-mode dice are rolled *before* dispatch and stored inside the action
payload. The reducer therefore stays pure and replay is deterministic, which is
what makes undo/redo trustworthy.

Every dispatch debounce-writes the battle to IndexedDB. Auto-resume and
save/load fall out of that for free.

## Data model

**Character** (template) — `name, role, maxHp, ultMax` (default 100), `ultStart`
(default 25), `accentColor`, `m1 {name, damage, description}`,
`abilities[] {name, damage, cooldown, description, appliesEffects[], unblockablePct, undodgablePct}`,
`ult {name, damage, description, chargeCost, appliesEffects[], …}`,
`passiveText`, optional `deploymentText`.

**EffectDef** — `name, kind (buff|debuff), perStackText, maxStacks?, dispellable,
decaysOnTurnStart, casterScoped, removedWhenCasterDies`. The sixteen effects from
the wiki ship as built-ins; Resonance carries `maxStacks: 5`, Factory New
`dispellable: false`, Marked/Frenzy/Resonance `casterScoped: true`, and
Frenzy/Resonance `removedWhenCasterDies: true`.

**Combatant** (in battle) — `characterId, team, slot, hp, maxHp, ultCharge,
effects[] {effectId, stacks, casterId?}, cooldowns{}, alive, passiveFlags{}`.
`passiveFlags` covers once-per-battle passives such as Ember Dragon's Ancient
Rebirth.

**Battle** — `id, name, format, combatants[], turnIndex, round, actions[]`.

## Turn order

Slots interleave across teams: A1, B1, A2, B2, … For 2v2 this yields exactly the
documented 1 → 3 → 2 → 4. The same rule covers 1v1, 3v3 and uneven teams;
missing slots and defeated combatants are skipped.

## Turn-start automation — proposed, never forced

On **End turn**, the app presents a confirm sheet listing what it believes should
happen, each line individually editable or dismissible:

```
−1 stack:  Slippery, Power Up ×2 → ×1
Cooldowns: Tail Throw 2 → 1
Disease ×2 → 10 damage
Purify ×1 → removes 2 debuffs
```

The player accepts or edits, then the turn advances. This is deliberate: several
rule interactions in the source documents are ambiguous, and the app must not
silently invent a ruling. It also means the open questions below never block
development.

## Assist mode (optional, off by default)

Tapping an ability produces a resolution card that the player confirms or edits
before it commits:

```
Banana Throw → Void Reaper
Block 50% vs 0% unblockable → rolled 71 → hit
20 base × 1.50 (Power Up ×2) = 30 damage
Slippery ×1 applied
Monkey +15 (ability) +6 (damage dealt) · Void Reaper +6 (damage taken)
```

Hit resolution follows the documented rules:

- Block chance = 25% base + 25% per Block stack, reduced by the attack's unblockable %
- 100% unblockable against 100% block sets block to 0% **and removes all Block stacks**
- Dodge from Camouflage (25%/stack) and Invisible (50%/stack), reduced by undodgable %
- Accuracy grants 25% per stack to bypass Block and Camouflage/Invisible

Charge accrual: +15 using an ability, +10 on a successful M1, +2 per 10 damage
dealt, +2 per 10 damage taken, +10 healing, +25 reviving. Ult resets charge to 0.

## Roster editor

Form-based creation and editing of characters, abilities and effects. The six
built-in characters and sixteen built-in effects are seeded, editable, cloneable
and resettable to their shipped values. A roster exports to a single JSON file
for sharing, and imports with schema-version migration.

## Visual design

**Direction: gilded relic.** Dark obsidian ground, gold leaf frames, engraved
plate borders, serif small-caps for names, botanical vines as sparing ornament —
one asymmetric growth at the frame's top-left corner, a vine-and-seal flourish
under the round header, and vines overgrowing a unit when it is defeated. Vines
appear nowhere else: not on buttons, bars, chips, or inside the detail sheet.

Gold reads as relic metal and ultimate charge; green as living growth. Each
character carries an element accent used on their plate's left edge and name —
Tek Sniper cyan, Void Reaper violet, Ember Dragon ember-orange, Invisileech
blood-red, Kai steel-white, Monkey jungle-gold. This keeps six tonally different
characters coherent without flattening them.

**Layout: overview plus detail.**

*Overview* — all combatants stacked, adversaries above, your band below. Each
plate shows name, role, slot, HP bar with numbers, gold charge bar, and effect
chips with stack counts. The acting unit is lit gold and carries an inline action
bar (M1, abilities with cooldown state, ult). A prominent End turn control names
whoever acts next.

*Detail* — tapping any unit opens a sheet: crest header, HP stepper
(− / −5 / +5 / +), charge bar, tappable effect chips with an add control, the
full ability list with descriptions and cooldowns, and passive text.

On Windows the same two panels sit side by side instead of the sheet sliding up.

The reference mockup is `.superpowers/brainstorm/38500-1785632006/content/relic-hybrid.html`.

## Error handling

- Every battle action is undoable; undo/redo is unlimited within a battle
- Destructive operations (delete character, reset battle, import over roster) confirm first
- Corrupt or version-incompatible saved data is quarantined rather than discarded:
  the app boots to a fresh battle and offers the broken payload for export
- Roster and battle schemas carry version numbers with migrations

## Testing

Vitest against the pure domain layer:

- Turn order for 2v2, 1v1, 3v3 and uneven teams, with defeated units skipped
- Block/dodge/accuracy resolution, including 100% unblockable vs 100% block stripping Block stacks
- Stack decay at turn start, `maxStacks` clamping, non-dispellable effects, caster-death cleanup
- Disease damage, Purify removal
- Charge accrual from all six sources, and reset on ult
- Undo/redo replay equality — replaying the action list reproduces state exactly

UI receives light smoke tests only: the app renders, a battle starts, an action commits.

## Open rules questions

Recorded as rulings needed from the game's designer. None block implementation —
the turn-start confirm sheet and editable assist output absorb all of them.

1. Monkey's ultimate is documented as both "Ult: 100 Charge" and "Ult has 75 charge"
2. Damage multipliers — Power Up 25%, Frenzy 5%, Resonance 10%, Marked 10%, Tired −25% — do they stack additively or multiplicatively?
3. Ordering at turn start between stack decay, Disease damage and Purify
4. Factory New grants "10% damage on the next turn" — does it decay like a normal stack?
5. Kai's deployment bonus — should it apply automatically from team size, or be toggled manually?

Until answered, the app defaults to: additive multipliers, decay before Disease
before Purify, Factory New decaying normally, Kai's bonus applied automatically
from team size — each surfaced in the confirm sheet so it can be overridden.
