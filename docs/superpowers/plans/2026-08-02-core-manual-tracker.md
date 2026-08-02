# Relicfighter Core Manual Tracker — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a working offline battle tracker for Relicfighter — six built-in characters, sixteen built-in effects, HP/stack/cooldown/charge tracking, fixed slot turn order, undo/redo, battle log, autosave — as an installable PWA styled in the approved gilded-relic theme.

**Architecture:** A pure TypeScript domain layer (no React import anywhere inside it) owns all rules and state transitions through a single `reduce(state, action, registry)` function. The recorded action list *is* the undo history and *is* the battle log. A thin React shell renders that state and dispatches actions; IndexedDB persistence is a subscriber, not a participant.

**Tech Stack:** React 19, TypeScript 6 (strict), Vite 8, Vitest 4, @testing-library/react 16, `idb` 8, `fake-indexeddb` 6 (tests only). These are the current majors as of 2026-08-02 and what `npm create vite@latest` installs; the plan originally guessed older majors and was corrected after Task 1.

## Global Constraints

- Node 22+. The dev toolchain's transitive dependencies declare `"node": "^22.13.0 || >=24.0.0"`, so Node 20 is not actually supported. `package.json` carries an `engines` field saying so.
- TypeScript `strict: true`. No `any` in `src/domain/`.
- Nothing in `src/domain/` may import React, browser APIs, or `src/ui/`.
- The app must work fully offline: no external fonts, no CDN, no network calls at runtime.
- Spec source of truth: `docs/superpowers/specs/2026-08-02-relicfighter-card-tracker-design.md`.
- Approved visual reference: `.superpowers/brainstorm/38500-1785632006/content/relic-hybrid.html` (gilded relic skin, corner vines, per-character accents).
- Commits use the repo's own git identity — never pass `-c user.name` / `-c user.email`.
- Designer rulings, settled 2026-08-02 — implement these exactly, and still surface them in the confirm sheet so players can override a single turn:
  - Turn start resolves **Purify → stack decay → Disease**. Purify reads pre-decay stacks; a debuff Purify strips never decays or ticks that turn.
  - Disease deals **5% of max HP per stack**, from post-decay stacks.
  - Damage multipliers stack **additively**.
  - Factory New and Resonance are the two character-specific effects that **do not decay** (`decaysOnTurnStart: false`). Factory New also cannot be dispelled; Resonance can, caps at 5 stacks, and drops when Kai dies. Everything else decays one stack per turn.
  - Every ultimate costs **100** charge (`ultMax: 100` for all six characters).
  - Charge scales with damage **actually dealt** — overkill past 0 HP grants nothing.
  - Accuracy bypasses Dodge; Camouflage is a dodge source, not a separate bypass category.
  - Slippery and Electrified are intentionally identical. Ship both.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/domain/types.ts` | All domain types. No logic. |
| `src/domain/registry.ts` | Lookup of effect and character definitions by id. |
| `src/domain/turnOrder.ts` | Slot interleaving, next-living-combatant, round wrap. |
| `src/domain/effects.ts` | Stack add/remove/clamp, caster scoping, caster-death cleanup. |
| `src/domain/charge.ts` | Ultimate charge accrual and clamping. |
| `src/domain/turnStart.ts` | Builds the editable turn-start proposal. |
| `src/domain/reducer.ts` | `reduce(state, action, registry)` — every state transition. |
| `src/domain/session.ts` | Action log, replay, undo/redo, derived battle log lines. |
| `src/domain/setup.ts` | Builds a fresh `BattleState` from chosen characters. |
| `src/data/builtins/effects.ts` | The sixteen wiki effects. |
| `src/data/builtins/characters.ts` | The six wiki characters. |
| `src/data/storage.ts` | IndexedDB save/load/list/delete of sessions. |
| `src/ui/state/BattleProvider.tsx` | React binding: session state, dispatch, autosave. |
| `src/ui/theme/*.css` | Relic theme tokens and primitives. |
| `src/ui/components/*` | UnitPlate, Bars, EffectChip, AbilityButton, Vines. |
| `src/ui/screens/*` | SetupScreen, BattleScreen, DetailSheet, TurnStartSheet, LogScreen, SavesScreen. |

---

### Task 1: Project scaffold and test harness

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/ui/App.tsx`
- Create: `src/domain/version.ts`
- Test: `src/domain/version.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `SCHEMA_VERSION: number` from `src/domain/version.ts`; working `npm test`, `npm run dev`, `npm run build`.

- [ ] **Step 1: Scaffold the Vite project**

Run in the repo root:

```bash
npm create vite@latest . -- --template react-ts
npm install
npm install idb
npm install -D vitest @vitest/coverage-v8 jsdom @testing-library/react @testing-library/jest-dom fake-indexeddb
```

Answer "Ignore files and continue" if prompted about existing files.

- [ ] **Step 2: Configure Vitest**

Replace `vite.config.ts`:

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    globals: true,
  },
});
```

Create `src/test-setup.ts`:

```ts
import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
```

Add to `package.json` scripts: `"test": "vitest run"`, `"test:watch": "vitest"`.

Set `"strict": true` in `tsconfig.app.json` if not already set.

- [ ] **Step 3: Write the failing test**

Create `src/domain/version.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { SCHEMA_VERSION } from './version';

describe('schema version', () => {
  it('is a positive integer', () => {
    expect(Number.isInteger(SCHEMA_VERSION)).toBe(true);
    expect(SCHEMA_VERSION).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 4: Run it and confirm it fails**

Run: `npm test`
Expected: FAIL — cannot resolve `./version`.

- [ ] **Step 5: Implement**

Create `src/domain/version.ts`:

```ts
/** Bumped whenever persisted battle or roster shapes change. */
export const SCHEMA_VERSION = 1;
```

- [ ] **Step 6: Confirm green and the app builds**

Run: `npm test && npm run build`
Expected: 1 test passes; build succeeds.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: scaffold vite react-ts app with vitest"
```

---

### Task 2: Domain types and the sixteen built-in effects

**Files:**
- Create: `src/domain/types.ts`, `src/data/builtins/effects.ts`
- Test: `src/data/builtins/effects.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: types `EffectKind`, `EffectDef`, `AppliedEffect`, `AbilityDef`, `CharacterDef`, `TeamId`, `ActiveEffect`, `Combatant`, `BattleState`; constant `BUILTIN_EFFECTS: EffectDef[]`.

- [ ] **Step 1: Write the failing test**

Create `src/data/builtins/effects.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { BUILTIN_EFFECTS } from './effects';

const byId = (id: string) => BUILTIN_EFFECTS.find((e) => e.id === id);

describe('built-in effects', () => {
  it('ships all sixteen wiki effects with unique ids', () => {
    expect(BUILTIN_EFFECTS).toHaveLength(16);
    expect(new Set(BUILTIN_EFFECTS.map((e) => e.id)).size).toBe(16);
  });

  it('caps Resonance at five stacks and drops it when its caster dies', () => {
    const resonance = byId('resonance');
    expect(resonance?.maxStacks).toBe(5);
    expect(resonance?.removedWhenCasterDies).toBe(true);
    expect(resonance?.casterScoped).toBe(true);
  });

  it('exempts the two character-specific effects from stack decay', () => {
    expect(byId('resonance')?.decaysOnTurnStart).toBe(false);
    expect(byId('factory-new')?.decaysOnTurnStart).toBe(false);
    expect(byId('block')?.decaysOnTurnStart).toBe(true);
  });

  it('makes Factory New undispellable', () => {
    expect(byId('factory-new')?.dispellable).toBe(false);
  });

  it('scopes Marked to the caster who applied it', () => {
    expect(byId('marked')?.casterScoped).toBe(true);
  });

  it('classifies buffs and debuffs', () => {
    expect(byId('block')?.kind).toBe('buff');
    expect(byId('tired')?.kind).toBe('debuff');
    expect(byId('disease')?.kind).toBe('debuff');
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test src/data/builtins/effects.test.ts`
Expected: FAIL — cannot resolve `./effects`.

- [ ] **Step 3: Write the types**

Create `src/domain/types.ts`:

```ts
export type EffectKind = 'buff' | 'debuff';

export interface EffectDef {
  id: string;
  name: string;
  kind: EffectKind;
  /** Human text for one stack, shown in the UI. */
  perStackText: string;
  maxStacks: number | null;
  dispellable: boolean;
  decaysOnTurnStart: boolean;
  /** Tracked per applying combatant (Marked, Frenzy, Resonance). */
  casterScoped: boolean;
  removedWhenCasterDies: boolean;
}

export type EffectTarget = 'self' | 'target' | 'allEnemies' | 'allAllies';

export interface AppliedEffect {
  effectId: string;
  stacks: number;
  target: EffectTarget;
}

export type AbilityKind = 'm1' | 'ability' | 'ult';

export interface AbilityDef {
  id: string;
  name: string;
  kind: AbilityKind;
  damage: number | null;
  /** Turns until reusable. Always 0 for m1 and ult. */
  cooldown: number;
  description: string;
  unblockablePct: number;
  undodgablePct: number;
  appliesEffects: AppliedEffect[];
}

export interface CharacterDef {
  id: string;
  name: string;
  role: string;
  maxHp: number;
  ultMax: number;
  ultStart: number;
  accentColor: string;
  abilities: AbilityDef[];
  passiveText: string;
  deploymentText: string | null;
}

export type TeamId = 'player' | 'enemy';

export interface ActiveEffect {
  effectId: string;
  stacks: number;
  /** Combatant id for caster-scoped effects, otherwise null. */
  casterId: string | null;
}

export interface Combatant {
  id: string;
  characterId: string;
  team: TeamId;
  /** 1-based within its own team. */
  slot: number;
  hp: number;
  maxHp: number;
  ultCharge: number;
  ultMax: number;
  effects: ActiveEffect[];
  /** abilityId -> turns remaining. Absent means ready. */
  cooldowns: Record<string, number>;
  alive: boolean;
  /** Once-per-battle passives, e.g. { ancientRebirth: true }. */
  passiveFlags: Record<string, boolean>;
}

export interface BattleState {
  id: string;
  name: string;
  combatants: Combatant[];
  activeId: string;
  round: number;
  createdAt: number;
  updatedAt: number;
}
```

- [ ] **Step 4: Write the effects data**

Create `src/data/builtins/effects.ts`:

```ts
import type { EffectDef } from '../../domain/types';

const base = {
  maxStacks: null,
  dispellable: true,
  decaysOnTurnStart: true,
  casterScoped: false,
  removedWhenCasterDies: false,
} as const;

export const BUILTIN_EFFECTS: EffectDef[] = [
  { ...base, id: 'camouflage', name: 'Camouflage', kind: 'buff',
    perStackText: '25% chance to dodge the next attack.' },
  { ...base, id: 'block', name: 'Block', kind: 'buff',
    perStackText: 'Increases block chance by 25%.' },
  { ...base, id: 'accuracy', name: 'Accuracy', kind: 'buff',
    perStackText: '25% chance to bypass Block and Dodge.' },
  { ...base, id: 'slippery', name: 'Slippery', kind: 'debuff',
    perStackText: '10% chance to miss your turn.' },
  { ...base, id: 'invisible', name: 'Invisible', kind: 'buff',
    perStackText: '50% chance to dodge the next attack.' },
  { ...base, id: 'terrified', name: 'Terrified', kind: 'debuff',
    perStackText: '25% chance to miss your next attack.' },
  { ...base, id: 'electrified', name: 'Electrified', kind: 'debuff',
    perStackText: '10% chance to miss your turn.' },
  { ...base, id: 'purify', name: 'Purify', kind: 'buff',
    perStackText: 'Removes 2 debuffs at the start of your turn.' },
  { ...base, id: 'tired', name: 'Tired', kind: 'debuff',
    perStackText: 'Decreases attack damage by 25%.' },
  { ...base, id: 'factory-new', name: 'Factory New', kind: 'buff',
    perStackText: 'Increases damage by 10%. Does not decay and cannot be dispelled.',
    dispellable: false, decaysOnTurnStart: false },
  { ...base, id: 'power-up', name: 'Power Up', kind: 'buff',
    perStackText: 'Increases damage by 25%.' },
  { ...base, id: 'tanky', name: 'Tanky', kind: 'buff',
    perStackText: 'Gives 15% more max HP.' },
  { ...base, id: 'disease', name: 'Disease', kind: 'debuff',
    perStackText: 'Deals 5% of max HP as damage every turn.' },
  { ...base, id: 'marked', name: 'Marked', kind: 'debuff',
    perStackText: 'Target takes 10% increased damage from the caster.',
    casterScoped: true },
  { ...base, id: 'frenzy', name: 'Frenzy', kind: 'buff',
    perStackText: 'Increases damage dealt by 5%.',
    casterScoped: true, removedWhenCasterDies: true },
  { ...base, id: 'resonance', name: 'Resonance', kind: 'buff',
    perStackText: 'Increases damage dealt by 10%. Maximum 5 stacks. Does not decay.',
    maxStacks: 5, casterScoped: true, removedWhenCasterDies: true, decaysOnTurnStart: false },
];
```

- [ ] **Step 5: Confirm green**

Run: `npm test src/data/builtins/effects.test.ts`
Expected: 6 tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/domain/types.ts src/data/builtins/effects.ts src/data/builtins/effects.test.ts
git commit -m "feat: add domain types and the sixteen built-in effects"
```

---

### Task 3: The six built-in characters and the registry

**Files:**
- Create: `src/data/builtins/characters.ts`, `src/domain/registry.ts`
- Test: `src/data/builtins/characters.test.ts`

**Interfaces:**
- Consumes: `CharacterDef`, `AbilityDef`, `EffectDef` from Task 2.
- Produces: `BUILTIN_CHARACTERS: CharacterDef[]`; `createRegistry(characters, effects): Registry` where `Registry = { character(id): CharacterDef; effect(id): EffectDef; ability(characterId, abilityId): AbilityDef }`. Each lookup throws on an unknown id.

- [ ] **Step 1: Write the failing test**

Create `src/data/builtins/characters.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { BUILTIN_CHARACTERS } from './characters';
import { BUILTIN_EFFECTS } from './effects';
import { createRegistry } from '../../domain/registry';

const registry = createRegistry(BUILTIN_CHARACTERS, BUILTIN_EFFECTS);

describe('built-in characters', () => {
  it('ships the six wiki characters', () => {
    expect(BUILTIN_CHARACTERS.map((c) => c.id).sort()).toEqual(
      ['ember-dragon', 'invisileech', 'kai', 'monkey', 'tek-sniper', 'void-reaper'],
    );
  });

  it('gives every character an m1, an ult, and at least three abilities', () => {
    for (const c of BUILTIN_CHARACTERS) {
      expect(c.abilities.filter((a) => a.kind === 'm1')).toHaveLength(1);
      expect(c.abilities.filter((a) => a.kind === 'ult')).toHaveLength(1);
      expect(c.abilities.filter((a) => a.kind === 'ability').length).toBeGreaterThanOrEqual(3);
    }
  });

  it('uses the documented HP values', () => {
    const hp = Object.fromEntries(BUILTIN_CHARACTERS.map((c) => [c.id, c.maxHp]));
    expect(hp).toEqual({
      'tek-sniper': 100, monkey: 120, invisileech: 100,
      'void-reaper': 90, kai: 110, 'ember-dragon': 130,
    });
  });

  it('starts every character at 25 of 100 charge', () => {
    for (const c of BUILTIN_CHARACTERS) {
      expect(c.ultMax).toBe(100);
      expect(c.ultStart).toBe(25);
    }
  });

  it('only references effect ids that exist', () => {
    for (const c of BUILTIN_CHARACTERS) {
      for (const a of c.abilities) {
        for (const e of a.appliesEffects) {
          expect(() => registry.effect(e.effectId)).not.toThrow();
        }
      }
    }
  });

  it('resolves abilities through the registry and rejects unknown ids', () => {
    expect(registry.ability('monkey', 'banana-throw').damage).toBe(20);
    expect(() => registry.character('nobody')).toThrow(/nobody/);
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test src/data/builtins/characters.test.ts`
Expected: FAIL — cannot resolve `./characters`.

- [ ] **Step 3: Write the registry**

Create `src/domain/registry.ts`:

```ts
import type { AbilityDef, CharacterDef, EffectDef } from './types';

export interface Registry {
  characters: CharacterDef[];
  effects: EffectDef[];
  character(id: string): CharacterDef;
  effect(id: string): EffectDef;
  ability(characterId: string, abilityId: string): AbilityDef;
}

export function createRegistry(characters: CharacterDef[], effects: EffectDef[]): Registry {
  const charMap = new Map(characters.map((c) => [c.id, c]));
  const effectMap = new Map(effects.map((e) => [e.id, e]));

  const character = (id: string): CharacterDef => {
    const found = charMap.get(id);
    if (!found) throw new Error(`Unknown character: ${id}`);
    return found;
  };

  return {
    characters,
    effects,
    character,
    effect(id) {
      const found = effectMap.get(id);
      if (!found) throw new Error(`Unknown effect: ${id}`);
      return found;
    },
    ability(characterId, abilityId) {
      const found = character(characterId).abilities.find((a) => a.id === abilityId);
      if (!found) throw new Error(`Unknown ability ${abilityId} on ${characterId}`);
      return found;
    },
  };
}
```

- [ ] **Step 4: Write the character data**

Create `src/data/builtins/characters.ts`:

```ts
import type { AbilityDef, CharacterDef } from '../../domain/types';

const ab = (a: Partial<AbilityDef> & Pick<AbilityDef, 'id' | 'name' | 'kind' | 'description'>): AbilityDef => ({
  damage: null,
  cooldown: 0,
  unblockablePct: 0,
  undodgablePct: 0,
  appliesEffects: [],
  ...a,
});

export const BUILTIN_CHARACTERS: CharacterDef[] = [
  {
    id: 'tek-sniper', name: 'Tek Sniper', role: 'Ranged DPS',
    maxHp: 100, ultMax: 100, ultStart: 25, accentColor: '#5fd0e6',
    deploymentText: null,
    passiveText: 'Factory New — every time a shot successfully hits a target, gain Factory New x1. Each stack gives +10% damage. It cannot be dispelled and does not decay; it is removed only when Tek Sniper dies.',
    abilities: [
      ab({ id: 'beam-shot', name: 'Beam Shot', kind: 'm1', damage: 15, description: 'Deals 15 damage.' }),
      ab({ id: 'tek-drone', name: 'Tek Drone', kind: 'ability', cooldown: 2,
        description: 'Gives the caster Accuracy x2.',
        appliesEffects: [{ effectId: 'accuracy', stacks: 2, target: 'self' }] }),
      ab({ id: 'photon-shot', name: 'Photon Shot', kind: 'ability', damage: 30, cooldown: 3,
        unblockablePct: 50, undodgablePct: 50,
        description: 'Shoots a photon beam dealing 30 damage. 50% unblockable, 50% undodgable.' }),
      ab({ id: 'camo-shot', name: 'Camo Shot', kind: 'ability', damage: 20, cooldown: 3,
        unblockablePct: 20, undodgablePct: 20,
        description: 'Shoots a laser dealing 20 damage. Gives the caster Camouflage x3.',
        appliesEffects: [{ effectId: 'camouflage', stacks: 3, target: 'self' }] }),
      ab({ id: 'super-tek-beam', name: 'Super Tek Beam', kind: 'ult', damage: 90,
        unblockablePct: 100, undodgablePct: 100,
        description: 'Deals 90 damage. Applies Tired x2 to the caster. 50% chance to deal 25 true damage to the enemy’s next card.',
        appliesEffects: [{ effectId: 'tired', stacks: 2, target: 'self' }] }),
    ],
  },
  {
    id: 'monkey', name: 'Monkey', role: 'Bruiser / Control',
    maxHp: 120, ultMax: 100, ultStart: 25, accentColor: '#e2c384',
    deploymentText: null,
    passiveText: 'Camouflage Instinct — every time Monkey gets hit, 50% chance to gain Camouflage x1.',
    abilities: [
      ab({ id: 'punch', name: 'Punch', kind: 'm1', damage: 10, description: 'Deals 10 damage.' }),
      ab({ id: 'banana-throw', name: 'Banana Throw', kind: 'ability', damage: 20, cooldown: 2,
        description: 'Throws a banana dealing 20 damage. Applies Slippery x2.',
        appliesEffects: [{ effectId: 'slippery', stacks: 2, target: 'target' }] }),
      ab({ id: 'tail-throw', name: 'Tail Throw', kind: 'ability', damage: 40, cooldown: 3,
        description: 'Throws the target with its tail dealing 40 damage. Applies Slippery x2.',
        appliesEffects: [{ effectId: 'slippery', stacks: 2, target: 'target' }] }),
      ab({ id: 'empower', name: 'Empower', kind: 'ability', cooldown: 4,
        description: 'Pounds its chest gaining Power Up x3.',
        appliesEffects: [{ effectId: 'power-up', stacks: 3, target: 'self' }] }),
      ab({ id: 'banana-minigun', name: 'Banana Minigun', kind: 'ult', damage: 70,
        description: 'Shoots bananas from a minigun dealing 70 damage. Applies Slippery x6.',
        appliesEffects: [{ effectId: 'slippery', stacks: 6, target: 'target' }] }),
    ],
  },
  {
    id: 'invisileech', name: 'Invisileech', role: 'Sustain / AOE Damage',
    maxHp: 100, ultMax: 100, ultStart: 25, accentColor: '#c0392b',
    deploymentText: null,
    passiveText: 'Execution Predator — if an enemy is below 10% of their max HP, any attack from Invisileech instantly defeats them.',
    abilities: [
      ab({ id: 'fist-strike', name: 'Fist Strike', kind: 'm1', damage: 10, description: 'Deals 10 damage.' }),
      ab({ id: 'leach', name: 'Leach', kind: 'ability', damage: 25, cooldown: 4,
        unblockablePct: 100, undodgablePct: 100,
        description: 'Hits all enemies for 25 damage and heals 20 HP. Cannot be blocked or dodged.' }),
      ab({ id: 'invisibility', name: 'Invisibility', kind: 'ability', cooldown: 4,
        description: 'Becomes transparent, gaining Invisible x3.',
        appliesEffects: [{ effectId: 'invisible', stacks: 3, target: 'self' }] }),
      ab({ id: 'monstrous', name: 'Monstrous', kind: 'ability', damage: 30, cooldown: 4,
        description: 'Hits all enemies for 30 damage. Applies Disease x3.',
        appliesEffects: [{ effectId: 'disease', stacks: 3, target: 'allEnemies' }] }),
      ab({ id: 'life-giver', name: 'Life Giver', kind: 'ult',
        description: 'Costs 50% of current HP. Gives allies 30% more max HP and heals them for 30% of current HP.',
        appliesEffects: [{ effectId: 'tanky', stacks: 2, target: 'allAllies' }] }),
    ],
  },
  {
    id: 'void-reaper', name: 'Void Reaper', role: 'Assassin / Burst Damage',
    maxHp: 90, ultMax: 100, ultStart: 25, accentColor: '#9b6bd6',
    deploymentText: null,
    passiveText: 'Blood Frenzy — every time Void Reaper deals damage, gain Frenzy x1.',
    abilities: [
      ab({ id: 'void-blade', name: 'Void Blade', kind: 'm1', damage: 15,
        description: 'Deals 15 damage. 25% chance to apply Disease x2.' }),
      ab({ id: 'shadow-strike', name: 'Shadow Strike', kind: 'ability', damage: 35, cooldown: 3,
        unblockablePct: 25, undodgablePct: 25,
        description: 'Teleports behind the enemy for 35 damage. On a successful hit, gain Frenzy x2.',
        appliesEffects: [{ effectId: 'frenzy', stacks: 2, target: 'self' }] }),
      ab({ id: 'rift-barrage', name: 'Rift Barrage', kind: 'ability', damage: 50, cooldown: 4,
        unblockablePct: 100, undodgablePct: 100,
        description: 'Fires void blades for 50 damage. 25% chance to hit again for 10 damage.' }),
      ab({ id: 'execution-mark', name: 'Execution Mark', kind: 'ability', cooldown: 3,
        description: 'Marks the enemy’s soul, applying Marked x3.',
        appliesEffects: [{ effectId: 'marked', stacks: 3, target: 'target' }] }),
      ab({ id: 'obliteration', name: 'Obliteration', kind: 'ult', damage: 100,
        unblockablePct: 50, undodgablePct: 50,
        description: 'A void explosion dealing 100 damage to one enemy. Void Reaper dies after using it.' }),
    ],
  },
  {
    id: 'kai', name: 'Kai, The Dual Edge', role: 'Solo Assassin / Burst DPS',
    maxHp: 110, ultMax: 100, ultStart: 25, accentColor: '#d8d3c6',
    deploymentText: 'Fighting alone: +10% damage and +10% max HP. Fighting with allies: −10% damage and −10% max HP.',
    passiveText: 'Sword Resonance — every successful damaging attack gives Resonance x1. Each stack gives +10% damage, up to 5 stacks. Resonance does not decay, can be dispelled, and is removed when Kai dies.',
    abilities: [
      ab({ id: 'twin-slash', name: 'Twin Slash', kind: 'm1', damage: 20,
        description: 'Deals 20 damage. 25% chance to gain Resonance x2.' }),
      ab({ id: 'phantom-step', name: 'Phantom Step', kind: 'ability', damage: 35, cooldown: 3,
        unblockablePct: 25, undodgablePct: 50,
        description: 'Strikes from behind for 35 damage. A successful hit gives Resonance x2.',
        appliesEffects: [{ effectId: 'resonance', stacks: 2, target: 'self' }] }),
      ab({ id: 'blade-counter', name: 'Blade Counter', kind: 'ability', cooldown: 4,
        description: 'Defensive stance granting Block x3. If Kai blocks an attack, counterattacks for 35 damage.',
        appliesEffects: [{ effectId: 'block', stacks: 3, target: 'self' }] }),
      ab({ id: 'dual-blade-assault', name: 'Dual Blade Assault', kind: 'ability', damage: 65, cooldown: 5,
        unblockablePct: 25, undodgablePct: 25,
        description: 'A three-hit combo dealing 65 damage. If all hits land, gain Resonance x3.',
        appliesEffects: [{ effectId: 'resonance', stacks: 3, target: 'self' }] }),
      ab({ id: 'final-sword-dance', name: 'Final Sword Dance', kind: 'ult', damage: 100,
        unblockablePct: 75, undodgablePct: 75,
        description: 'Deals 100 damage, plus 40 true damage at Resonance x5. Applies Tired x2 afterwards.',
        appliesEffects: [{ effectId: 'tired', stacks: 2, target: 'self' }] }),
    ],
  },
  {
    id: 'ember-dragon', name: 'Ember Dragon', role: 'Support / Bruiser',
    maxHp: 130, ultMax: 100, ultStart: 25, accentColor: '#d97b34',
    deploymentText: null,
    passiveText: 'Ancient Rebirth — the first time Ember Dragon reaches 0 HP, it revives with 35% max HP, gains Block x3 and loses all debuffs. Once per battle.',
    abilities: [
      ab({ id: 'ember-claw', name: 'Ember Claw', kind: 'm1', damage: 20,
        description: 'Deals 20 damage. 25% chance to apply Disease x2.' }),
      ab({ id: 'healing-flame', name: 'Healing Flame', kind: 'ability', cooldown: 3,
        description: 'Heals an ally for 20 HP and removes 1 debuff from them.' }),
      ab({ id: 'phoenix-scales', name: 'Phoenix Scales', kind: 'ability', cooldown: 4,
        description: 'Gains Block x3 and Purify x2.',
        appliesEffects: [
          { effectId: 'block', stacks: 3, target: 'self' },
          { effectId: 'purify', stacks: 2, target: 'self' },
        ] }),
      ab({ id: 'burning-revival', name: 'Burning Revival', kind: 'ability', cooldown: 5,
        description: 'Heals an ally for 25% of their missing HP. Applies Tired x3 to Ember Dragon.',
        appliesEffects: [{ effectId: 'tired', stacks: 3, target: 'self' }] }),
      ab({ id: 'eternal-dragon-rebirth', name: 'Eternal Dragon Rebirth', kind: 'ult',
        description: 'Revives one defeated ally at 40% max HP, heals living allies for 25% max HP, removes 2 debuffs from all allies. Ember Dragon dies afterwards.' }),
    ],
  },
];
```

- [ ] **Step 5: Confirm green**

Run: `npm test src/data/builtins/characters.test.ts`
Expected: 6 tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/data/builtins/characters.ts src/data/builtins/characters.test.ts src/domain/registry.ts
git commit -m "feat: add the six built-in characters and definition registry"
```

---

### Task 4: Turn order

**Files:**
- Create: `src/domain/turnOrder.ts`
- Test: `src/domain/turnOrder.test.ts`

**Interfaces:**
- Consumes: `Combatant`, `BattleState`, `TeamId` from Task 2.
- Produces:
  - `turnSequence(combatants: Combatant[]): string[]` — full slot-interleaved order, dead included.
  - `nextTurn(combatants: Combatant[], currentId: string): { id: string | null; wrapped: boolean }` — next living combatant; `wrapped` is true when the order passed the end and a new round begins; `id` is null when nobody is alive.

- [ ] **Step 1: Write the failing test**

Create `src/domain/turnOrder.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { turnSequence, nextTurn } from './turnOrder';
import type { Combatant, TeamId } from './types';

const unit = (id: string, team: TeamId, slot: number, alive = true): Combatant => ({
  id, characterId: 'x', team, slot, hp: alive ? 10 : 0, maxHp: 10,
  ultCharge: 0, ultMax: 100, effects: [], cooldowns: {}, alive, passiveFlags: {},
});

const twoVsTwo = [
  unit('p1', 'player', 1), unit('p2', 'player', 2),
  unit('e1', 'enemy', 1), unit('e2', 'enemy', 2),
];

describe('turnSequence', () => {
  it('interleaves slots across teams — the documented 1, 3, 2, 4', () => {
    expect(turnSequence(twoVsTwo)).toEqual(['p1', 'e1', 'p2', 'e2']);
  });

  it('handles 1v1', () => {
    expect(turnSequence([unit('p1', 'player', 1), unit('e1', 'enemy', 1)]))
      .toEqual(['p1', 'e1']);
  });

  it('handles 3v3', () => {
    const six = [1, 2, 3].flatMap((s) => [unit(`p${s}`, 'player', s), unit(`e${s}`, 'enemy', s)]);
    expect(turnSequence(six)).toEqual(['p1', 'e1', 'p2', 'e2', 'p3', 'e3']);
  });

  it('skips missing slots on uneven teams', () => {
    const uneven = [
      unit('p1', 'player', 1), unit('p2', 'player', 2),
      unit('e1', 'enemy', 1), unit('e2', 'enemy', 2), unit('e3', 'enemy', 3),
    ];
    expect(turnSequence(uneven)).toEqual(['p1', 'e1', 'p2', 'e2', 'e3']);
  });
});

describe('nextTurn', () => {
  it('advances to the next combatant without wrapping', () => {
    expect(nextTurn(twoVsTwo, 'p1')).toEqual({ id: 'e1', wrapped: false });
  });

  it('wraps to the start and reports a new round', () => {
    expect(nextTurn(twoVsTwo, 'e2')).toEqual({ id: 'p1', wrapped: true });
  });

  it('skips defeated combatants', () => {
    const withDead = [
      unit('p1', 'player', 1), unit('p2', 'player', 2),
      unit('e1', 'enemy', 1, false), unit('e2', 'enemy', 2),
    ];
    expect(nextTurn(withDead, 'p1')).toEqual({ id: 'p2', wrapped: false });
  });

  it('wraps past trailing dead combatants', () => {
    const withDead = [
      unit('p1', 'player', 1), unit('p2', 'player', 2, false),
      unit('e1', 'enemy', 1), unit('e2', 'enemy', 2, false),
    ];
    expect(nextTurn(withDead, 'e1')).toEqual({ id: 'p1', wrapped: true });
  });

  it('returns null when everyone is defeated', () => {
    const allDead = twoVsTwo.map((c) => ({ ...c, alive: false }));
    expect(nextTurn(allDead, 'p1')).toEqual({ id: null, wrapped: false });
  });

  it('finds the next living combatant even if the current one has died', () => {
    const withDead = [
      unit('p1', 'player', 1, false), unit('p2', 'player', 2),
      unit('e1', 'enemy', 1), unit('e2', 'enemy', 2),
    ];
    expect(nextTurn(withDead, 'p1')).toEqual({ id: 'e1', wrapped: false });
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test src/domain/turnOrder.test.ts`
Expected: FAIL — cannot resolve `./turnOrder`.

- [ ] **Step 3: Implement**

Create `src/domain/turnOrder.ts`:

```ts
import type { Combatant, TeamId } from './types';

const TEAM_ORDER: TeamId[] = ['player', 'enemy'];

/** Slot-interleaved order across both teams: player 1, enemy 1, player 2, enemy 2, … */
export function turnSequence(combatants: Combatant[]): string[] {
  const maxSlot = combatants.reduce((max, c) => Math.max(max, c.slot), 0);
  const sequence: string[] = [];
  for (let slot = 1; slot <= maxSlot; slot++) {
    for (const team of TEAM_ORDER) {
      const found = combatants.find((c) => c.team === team && c.slot === slot);
      if (found) sequence.push(found.id);
    }
  }
  return sequence;
}

export function nextTurn(
  combatants: Combatant[],
  currentId: string,
): { id: string | null; wrapped: boolean } {
  const sequence = turnSequence(combatants);
  const alive = new Map(combatants.map((c) => [c.id, c.alive]));
  if (!sequence.some((id) => alive.get(id))) return { id: null, wrapped: false };

  const start = sequence.indexOf(currentId);
  for (let step = 1; step <= sequence.length; step++) {
    const index = (start + step) % sequence.length;
    const id = sequence[index];
    if (alive.get(id)) return { id, wrapped: index <= start };
  }
  return { id: null, wrapped: false };
}
```

- [ ] **Step 4: Confirm green**

Run: `npm test src/domain/turnOrder.test.ts`
Expected: 11 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/domain/turnOrder.ts src/domain/turnOrder.test.ts
git commit -m "feat: add slot-interleaved turn order with dead-unit skipping"
```

---

### Task 5: Effect stack operations

**Files:**
- Create: `src/domain/effects.ts`
- Test: `src/domain/effects.test.ts`

**Interfaces:**
- Consumes: `Combatant`, `ActiveEffect`, `EffectDef` from Task 2; `Registry` from Task 3.
- Produces, all pure and returning new `Combatant` values:
  - `addEffect(c, effectId, stacks, casterId, registry): Combatant` — merges into a matching entry, clamps to `maxStacks`.
  - `setEffectStacks(c, effectId, casterId, stacks, registry): Combatant` — removes the entry at 0 or below.
  - `removeEffect(c, effectId, casterId): Combatant`
  - `decayEffect(c, effectId, casterId, by): Combatant`
  - `removeDebuffs(c, count, registry): Combatant` — removes whole dispellable debuff entries, oldest first.
  - `dropEffectsFromDeadCaster(c, deadCasterId, registry): Combatant`
  - `stacksOf(c, effectId): number` — total across casters.

- [ ] **Step 1: Write the failing test**

Create `src/domain/effects.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import {
  addEffect, setEffectStacks, removeEffect, decayEffect,
  removeDebuffs, dropEffectsFromDeadCaster, stacksOf,
} from './effects';
import { createRegistry } from './registry';
import { BUILTIN_CHARACTERS } from '../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../data/builtins/effects';
import type { Combatant } from './types';

const registry = createRegistry(BUILTIN_CHARACTERS, BUILTIN_EFFECTS);

const blank = (): Combatant => ({
  id: 'p1', characterId: 'monkey', team: 'player', slot: 1,
  hp: 120, maxHp: 120, ultCharge: 25, ultMax: 100,
  effects: [], cooldowns: {}, alive: true, passiveFlags: {},
});

describe('addEffect', () => {
  it('adds a new entry', () => {
    const c = addEffect(blank(), 'block', 2, null, registry);
    expect(c.effects).toEqual([{ effectId: 'block', stacks: 2, casterId: null }]);
  });

  it('merges into an existing entry', () => {
    const c = addEffect(addEffect(blank(), 'block', 2, null, registry), 'block', 1, null, registry);
    expect(stacksOf(c, 'block')).toBe(3);
  });

  it('clamps to maxStacks', () => {
    const c = addEffect(blank(), 'resonance', 9, 'p1', registry);
    expect(stacksOf(c, 'resonance')).toBe(5);
  });

  it('keeps caster-scoped effects from different casters apart', () => {
    let c = addEffect(blank(), 'marked', 2, 'e1', registry);
    c = addEffect(c, 'marked', 1, 'e2', registry);
    expect(c.effects).toHaveLength(2);
    expect(stacksOf(c, 'marked')).toBe(3);
  });

  it('does not leave a zero-stack entry behind', () => {
    const c = addEffect(blank(), 'block', 0, null, registry);
    expect(c.effects).toEqual([]);
  });
});

describe('decayEffect and setEffectStacks', () => {
  it('decays by one and keeps the remainder', () => {
    const c = decayEffect(addEffect(blank(), 'power-up', 2, null, registry), 'power-up', null, 1);
    expect(stacksOf(c, 'power-up')).toBe(1);
  });

  it('removes the entry once it hits zero', () => {
    const c = decayEffect(addEffect(blank(), 'power-up', 1, null, registry), 'power-up', null, 1);
    expect(c.effects).toEqual([]);
  });

  it('sets an exact stack count', () => {
    const c = setEffectStacks(addEffect(blank(), 'block', 1, null, registry), 'block', null, 3, registry);
    expect(stacksOf(c, 'block')).toBe(3);
  });
});

describe('removeEffect', () => {
  it('removes every stack of one effect from one caster', () => {
    let c = addEffect(blank(), 'marked', 2, 'e1', registry);
    c = addEffect(c, 'marked', 2, 'e2', registry);
    c = removeEffect(c, 'marked', 'e1');
    expect(stacksOf(c, 'marked')).toBe(2);
  });
});

describe('removeDebuffs', () => {
  it('removes whole debuff entries, oldest first, and never touches buffs', () => {
    let c = addEffect(blank(), 'power-up', 2, null, registry);
    c = addEffect(c, 'slippery', 1, null, registry);
    c = addEffect(c, 'tired', 1, null, registry);
    c = addEffect(c, 'disease', 3, null, registry);
    const purged = removeDebuffs(c, 2, registry);
    expect(purged.effects.map((e) => e.effectId)).toEqual(['power-up', 'disease']);
  });

  it('stops cleanly when there are fewer debuffs than requested', () => {
    const c = removeDebuffs(addEffect(blank(), 'slippery', 1, null, registry), 5, registry);
    expect(c.effects).toEqual([]);
  });
});

describe('dropEffectsFromDeadCaster', () => {
  it('removes Frenzy and Resonance from the dead caster only', () => {
    let c = addEffect(blank(), 'frenzy', 2, 'e1', registry);
    c = addEffect(c, 'resonance', 3, 'e1', registry);
    c = addEffect(c, 'marked', 1, 'e1', registry);
    c = addEffect(c, 'frenzy', 1, 'e2', registry);
    const after = dropEffectsFromDeadCaster(c, 'e1', registry);
    expect(after.effects).toEqual([
      { effectId: 'marked', stacks: 1, casterId: 'e1' },
      { effectId: 'frenzy', stacks: 1, casterId: 'e2' },
    ]);
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test src/domain/effects.test.ts`
Expected: FAIL — cannot resolve `./effects`.

- [ ] **Step 3: Implement**

Create `src/domain/effects.ts`:

```ts
import type { ActiveEffect, Combatant } from './types';
import type { Registry } from './registry';

const scopedCaster = (registry: Registry, effectId: string, casterId: string | null) =>
  registry.effect(effectId).casterScoped ? casterId : null;

const matches = (e: ActiveEffect, effectId: string, casterId: string | null) =>
  e.effectId === effectId && e.casterId === casterId;

const withEffects = (c: Combatant, effects: ActiveEffect[]): Combatant => ({ ...c, effects });

export function stacksOf(c: Combatant, effectId: string): number {
  return c.effects
    .filter((e) => e.effectId === effectId)
    .reduce((total, e) => total + e.stacks, 0);
}

export function addEffect(
  c: Combatant, effectId: string, stacks: number,
  casterId: string | null, registry: Registry,
): Combatant {
  const def = registry.effect(effectId);
  const scoped = scopedCaster(registry, effectId, casterId);
  const existing = c.effects.find((e) => matches(e, effectId, scoped));
  const target = (existing?.stacks ?? 0) + stacks;
  return setEffectStacks(c, effectId, scoped, def.maxStacks === null ? target : Math.min(target, def.maxStacks), registry);
}

export function setEffectStacks(
  c: Combatant, effectId: string, casterId: string | null,
  stacks: number, registry: Registry,
): Combatant {
  const scoped = scopedCaster(registry, effectId, casterId);
  const without = c.effects.filter((e) => !matches(e, effectId, scoped));
  if (stacks <= 0) return withEffects(c, without);

  const index = c.effects.findIndex((e) => matches(e, effectId, scoped));
  const entry: ActiveEffect = { effectId, stacks, casterId: scoped };
  if (index === -1) return withEffects(c, [...c.effects, entry]);
  return withEffects(c, c.effects.map((e, i) => (i === index ? entry : e)));
}

export function removeEffect(c: Combatant, effectId: string, casterId: string | null): Combatant {
  return withEffects(c, c.effects.filter((e) => !matches(e, effectId, casterId)));
}

export function decayEffect(
  c: Combatant, effectId: string, casterId: string | null, by: number,
): Combatant {
  return withEffects(
    c,
    c.effects.flatMap((e) => {
      if (!matches(e, effectId, casterId)) return [e];
      const stacks = e.stacks - by;
      return stacks > 0 ? [{ ...e, stacks }] : [];
    }),
  );
}

/** Removes whole debuff entries, oldest first. Undispellable effects are untouched. */
export function removeDebuffs(c: Combatant, count: number, registry: Registry): Combatant {
  let remaining = count;
  return withEffects(
    c,
    c.effects.filter((e) => {
      const def = registry.effect(e.effectId);
      if (remaining <= 0 || def.kind !== 'debuff' || !def.dispellable) return true;
      remaining -= 1;
      return false;
    }),
  );
}

export function dropEffectsFromDeadCaster(
  c: Combatant, deadCasterId: string, registry: Registry,
): Combatant {
  return withEffects(
    c,
    c.effects.filter(
      (e) => !(e.casterId === deadCasterId && registry.effect(e.effectId).removedWhenCasterDies),
    ),
  );
}
```

- [ ] **Step 4: Confirm green**

Run: `npm test src/domain/effects.test.ts`
Expected: 12 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/domain/effects.ts src/domain/effects.test.ts
git commit -m "feat: add effect stack operations with caster scoping"
```

---

### Task 6: Ultimate charge accrual

**Files:**
- Create: `src/domain/charge.ts`
- Test: `src/domain/charge.test.ts`

**Interfaces:**
- Consumes: `Combatant` from Task 2.
- Produces:
  - `CHARGE_RULES` — the documented constants.
  - `chargeForDamage(amount: number): number` — +2 per full 10 damage. Callers pass damage **actually dealt**, never the requested amount; the reducer is what clips overkill.
  - `addCharge(c: Combatant, amount: number): Combatant` — clamped to `[0, ultMax]`.
  - `resetCharge(c: Combatant): Combatant`
  - `isUltReady(c: Combatant): boolean`

- [ ] **Step 1: Write the failing test**

Create `src/domain/charge.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { CHARGE_RULES, chargeForDamage, addCharge, resetCharge, isUltReady } from './charge';
import type { Combatant } from './types';

const unit = (ultCharge: number): Combatant => ({
  id: 'p1', characterId: 'monkey', team: 'player', slot: 1,
  hp: 120, maxHp: 120, ultCharge, ultMax: 100,
  effects: [], cooldowns: {}, alive: true, passiveFlags: {},
});

describe('charge rules', () => {
  it('uses the documented gains', () => {
    expect(CHARGE_RULES).toEqual({
      ability: 15, m1Hit: 10, perTenDamage: 2, heal: 10, revive: 25,
    });
  });

  it('gives 2 charge per full 10 damage', () => {
    expect(chargeForDamage(0)).toBe(0);
    expect(chargeForDamage(9)).toBe(0);
    expect(chargeForDamage(10)).toBe(2);
    expect(chargeForDamage(35)).toBe(6);
    expect(chargeForDamage(100)).toBe(20);
  });
});

describe('addCharge', () => {
  it('accumulates', () => {
    expect(addCharge(unit(25), CHARGE_RULES.ability).ultCharge).toBe(40);
  });

  it('clamps at the maximum', () => {
    expect(addCharge(unit(95), 20).ultCharge).toBe(100);
  });

  it('never drops below zero', () => {
    expect(addCharge(unit(5), -20).ultCharge).toBe(0);
  });
});

describe('ult readiness', () => {
  it('is ready only at full charge', () => {
    expect(isUltReady(unit(99))).toBe(false);
    expect(isUltReady(unit(100))).toBe(true);
  });

  it('resets to zero after use', () => {
    expect(resetCharge(unit(100)).ultCharge).toBe(0);
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test src/domain/charge.test.ts`
Expected: FAIL — cannot resolve `./charge`.

- [ ] **Step 3: Implement**

Create `src/domain/charge.ts`:

```ts
import type { Combatant } from './types';

export const CHARGE_RULES = {
  ability: 15,
  m1Hit: 10,
  perTenDamage: 2,
  heal: 10,
  revive: 25,
} as const;

export function chargeForDamage(amount: number): number {
  return Math.floor(Math.max(0, amount) / 10) * CHARGE_RULES.perTenDamage;
}

export function addCharge(c: Combatant, amount: number): Combatant {
  const ultCharge = Math.max(0, Math.min(c.ultMax, c.ultCharge + amount));
  return { ...c, ultCharge };
}

export function resetCharge(c: Combatant): Combatant {
  return { ...c, ultCharge: 0 };
}

export function isUltReady(c: Combatant): boolean {
  return c.ultCharge >= c.ultMax;
}
```

- [ ] **Step 4: Confirm green**

Run: `npm test src/domain/charge.test.ts`
Expected: 7 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/domain/charge.ts src/domain/charge.test.ts
git commit -m "feat: add ultimate charge accrual rules"
```

---

### Task 7: Turn-start proposal

The app never silently applies turn-start rules. It proposes an editable list of steps; the player accepts or edits it. This task builds the proposal only — applying it is Task 8.

**Files:**
- Create: `src/domain/turnStart.ts`
- Test: `src/domain/turnStart.test.ts`

**Interfaces:**
- Consumes: `BattleState`, `Combatant` from Task 2; `Registry` from Task 3; `stacksOf` and `removeDebuffs` from Task 5.
- Produces:
  - `type TurnStartStep` — a discriminated union of `decay`, `cooldown`, `damage`, `removeDebuffs`, each carrying a `label` for display.
  - `proposeTurnStart(state: BattleState, combatantId: string, registry: Registry): TurnStartStep[]`
  - `DISEASE_MAX_HP_PCT_PER_STACK = 0.05`, `PURIFY_DEBUFFS_PER_STACK = 2`.

Ordering is the designer's ruling: **Purify first, then stack decay, then Disease damage.** Purify therefore reads pre-decay stack counts, and the debuffs it strips are gone before decay runs — a Purify that removes Disease means Disease neither decays nor ticks that turn. Disease damage is computed from post-decay stacks. Cooldown steps are independent of all three and sit between decay and damage.

- [ ] **Step 1: Write the failing test**

Create `src/domain/turnStart.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { proposeTurnStart } from './turnStart';
import { createRegistry } from './registry';
import { BUILTIN_CHARACTERS } from '../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../data/builtins/effects';
import type { ActiveEffect, BattleState, Combatant } from './types';

const registry = createRegistry(BUILTIN_CHARACTERS, BUILTIN_EFFECTS);

const unit = (over: Partial<Combatant> = {}): Combatant => ({
  id: 'p1', characterId: 'monkey', team: 'player', slot: 1,
  hp: 120, maxHp: 120, ultCharge: 25, ultMax: 100,
  effects: [], cooldowns: {}, alive: true, passiveFlags: {}, ...over,
});

const state = (c: Combatant): BattleState => ({
  id: 'b1', name: 'test', combatants: [c], activeId: c.id,
  round: 1, createdAt: 0, updatedAt: 0,
});

const eff = (effectId: string, stacks: number): ActiveEffect => ({ effectId, stacks, casterId: null });

describe('proposeTurnStart', () => {
  it('proposes one decay step per decaying effect', () => {
    const steps = proposeTurnStart(state(unit({ effects: [eff('power-up', 2), eff('slippery', 1)] })), 'p1', registry);
    expect(steps.filter((s) => s.kind === 'decay')).toEqual([
      { kind: 'decay', combatantId: 'p1', effectId: 'power-up', casterId: null, by: 1, label: 'Power Up ×2 → ×1' },
      { kind: 'decay', combatantId: 'p1', effectId: 'slippery', casterId: null, by: 1, label: 'Slippery ×1 → removed' },
    ]);
  });

  it('proposes one cooldown step per ability still cooling down', () => {
    const steps = proposeTurnStart(state(unit({ cooldowns: { 'tail-throw': 2, empower: 0 } })), 'p1', registry);
    expect(steps.filter((s) => s.kind === 'cooldown')).toEqual([
      { kind: 'cooldown', combatantId: 'p1', abilityId: 'tail-throw', by: 1, label: 'Tail Throw ready in 1' },
    ]);
  });

  it('computes Disease damage from post-decay stacks at 5% of max HP', () => {
    const steps = proposeTurnStart(state(unit({ effects: [eff('disease', 2)] })), 'p1', registry);
    expect(steps.find((s) => s.kind === 'damage')).toEqual({
      kind: 'damage', combatantId: 'p1', amount: 6, label: 'Disease ×1 → 6 damage',
    });
  });

  it('omits Disease damage when the last stack decays away', () => {
    const steps = proposeTurnStart(state(unit({ effects: [eff('disease', 1)] })), 'p1', registry);
    expect(steps.some((s) => s.kind === 'damage')).toBe(false);
  });

  it('resolves Purify on pre-decay stacks, two debuffs per stack', () => {
    const steps = proposeTurnStart(state(unit({ effects: [eff('purify', 2), eff('tired', 3)] })), 'p1', registry);
    expect(steps[0]).toEqual({
      kind: 'removeDebuffs', combatantId: 'p1', count: 4, label: 'Purify ×2 → removes 4 debuffs',
    });
  });

  it('lets Purify strip a debuff before it decays', () => {
    const steps = proposeTurnStart(state(unit({ effects: [eff('purify', 1), eff('tired', 3)] })), 'p1', registry);
    expect(steps.map((s) => s.label)).toEqual([
      'Purify ×1 → removes 2 debuffs',
      'Purify ×1 → removed',
    ]);
  });

  it('lets Purify strip Disease before it ticks', () => {
    const steps = proposeTurnStart(state(unit({ effects: [eff('disease', 3), eff('purify', 2)] })), 'p1', registry);
    expect(steps.some((s) => s.kind === 'damage')).toBe(false);
  });

  it('orders steps debuff removal, decay, cooldown, then damage', () => {
    const steps = proposeTurnStart(
      state(unit({
        effects: [eff('tired', 1), eff('slippery', 1), eff('purify', 1), eff('disease', 3)],
        cooldowns: { 'tail-throw': 2 },
      })),
      'p1', registry,
    );
    expect(steps.map((s) => s.kind)).toEqual(['removeDebuffs', 'decay', 'decay', 'cooldown', 'damage']);
    expect(steps.at(-1)).toEqual({
      kind: 'damage', combatantId: 'p1', amount: 12, label: 'Disease ×2 → 12 damage',
    });
  });

  it('returns nothing for a clean combatant', () => {
    expect(proposeTurnStart(state(unit()), 'p1', registry)).toEqual([]);
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test src/domain/turnStart.test.ts`
Expected: FAIL — cannot resolve `./turnStart`.

- [ ] **Step 3: Implement**

Create `src/domain/turnStart.ts`:

```ts
import type { BattleState } from './types';
import type { Registry } from './registry';
import { removeDebuffs, stacksOf } from './effects';

export const DISEASE_MAX_HP_PCT_PER_STACK = 0.05;
export const PURIFY_DEBUFFS_PER_STACK = 2;

export type TurnStartStep =
  | { kind: 'decay'; combatantId: string; effectId: string; casterId: string | null; by: number; label: string }
  | { kind: 'cooldown'; combatantId: string; abilityId: string; by: number; label: string }
  | { kind: 'damage'; combatantId: string; amount: number; label: string }
  | { kind: 'removeDebuffs'; combatantId: string; count: number; label: string };

/**
 * Builds the editable list of things that should happen as this combatant's turn
 * begins. Designer ruling: Purify resolves first, then stack decay, then Disease.
 * Purify reads pre-decay stacks; the debuffs it strips never decay or tick.
 */
export function proposeTurnStart(
  state: BattleState, combatantId: string, registry: Registry,
): TurnStartStep[] {
  const c = state.combatants.find((x) => x.id === combatantId);
  if (!c || !c.alive) return [];

  const steps: TurnStartStep[] = [];

  // Purify first, on pre-decay stacks.
  const purify = stacksOf(c, 'purify');
  let survivors = c.effects;
  if (purify > 0) {
    const count = purify * PURIFY_DEBUFFS_PER_STACK;
    steps.push({
      kind: 'removeDebuffs', combatantId: c.id, count,
      label: `Purify ×${purify} → removes ${count} debuffs`,
    });
    survivors = removeDebuffs(c, count, registry).effects;
  }

  const afterDecay = new Map<string, number>();

  for (const active of survivors) {
    const def = registry.effect(active.effectId);
    const remaining = def.decaysOnTurnStart ? active.stacks - 1 : active.stacks;
    afterDecay.set(active.effectId, (afterDecay.get(active.effectId) ?? 0) + Math.max(0, remaining));
    if (!def.decaysOnTurnStart) continue;
    steps.push({
      kind: 'decay',
      combatantId: c.id,
      effectId: active.effectId,
      casterId: active.casterId,
      by: 1,
      label: `${def.name} ×${active.stacks} → ${remaining > 0 ? `×${remaining}` : 'removed'}`,
    });
  }

  for (const [abilityId, turns] of Object.entries(c.cooldowns)) {
    if (turns <= 0) continue;
    const ability = registry.ability(c.characterId, abilityId);
    steps.push({
      kind: 'cooldown',
      combatantId: c.id,
      abilityId,
      by: 1,
      label: `${ability.name} ${turns - 1 > 0 ? `ready in ${turns - 1}` : 'ready'}`,
    });
  }

  const disease = afterDecay.get('disease') ?? 0;
  if (disease > 0) {
    const amount = Math.round(c.maxHp * DISEASE_MAX_HP_PCT_PER_STACK) * disease;
    steps.push({
      kind: 'damage', combatantId: c.id, amount,
      label: `Disease ×${disease} → ${amount} damage`,
    });
  }

  return steps;
}
```

- [ ] **Step 4: Confirm green**

Run: `npm test src/domain/turnStart.test.ts`
Expected: 8 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/domain/turnStart.ts src/domain/turnStart.test.ts
git commit -m "feat: propose editable turn-start steps instead of applying rules silently"
```

---

### Task 8: The reducer

**Files:**
- Create: `src/domain/reducer.ts`
- Test: `src/domain/reducer.test.ts`

**Interfaces:**
- Consumes: everything from Tasks 2–7.
- Produces:
  - `type BattleAction` — the union below.
  - `reduce(state: BattleState, action: BattleAction, registry: Registry): BattleState` — pure; never mutates its input.

```ts
export type BattleAction =
  | { type: 'damage'; combatantId: string; amount: number; sourceId?: string | null }
  | { type: 'heal'; combatantId: string; amount: number; healerId?: string | null }
  | { type: 'setHp'; combatantId: string; hp: number }
  | { type: 'addEffect'; combatantId: string; effectId: string; stacks: number; casterId: string | null }
  | { type: 'setEffectStacks'; combatantId: string; effectId: string; casterId: string | null; stacks: number }
  | { type: 'removeEffect'; combatantId: string; effectId: string; casterId: string | null }
  | { type: 'addCharge'; combatantId: string; amount: number }
  | { type: 'setCharge'; combatantId: string; charge: number }
  | { type: 'useAbility'; combatantId: string; abilityId: string }
  | { type: 'setAlive'; combatantId: string; alive: boolean; hp?: number }
  | { type: 'setPassiveFlag'; combatantId: string; flag: string; value: boolean }
  | { type: 'endTurn'; steps: TurnStartStep[] };
```

Behaviour the tests pin down:

- `damage` clamps HP at 0 and marks the combatant dead there. Charge for both the victim and `sourceId` is computed from the HP **actually removed**, not the amount requested — overkill past 0 grants nothing.
- Death cleans caster-scoped effects it owned (Frenzy, Resonance) off every combatant.
- `heal` clamps at `maxHp`, grants the healer `CHARGE_RULES.heal`, and never revives a dead combatant.
- `setAlive` back to true is a revive: it grants the reviver nothing (the UI dispatches `addCharge` for that) and restores the given HP, defaulting to 1.
- `useAbility` puts the ability on cooldown and grants charge — `CHARGE_RULES.m1Hit` for an m1, `CHARGE_RULES.ability` for an ability. An ult instead resets charge to 0 and takes no cooldown.
- `endTurn` applies each step in order, then advances `activeId` via `nextTurn`, incrementing `round` on wrap.

- [ ] **Step 1: Write the failing test**

Create `src/domain/reducer.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { reduce, type BattleAction } from './reducer';
import { createRegistry } from './registry';
import { stacksOf } from './effects';
import { BUILTIN_CHARACTERS } from '../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../data/builtins/effects';
import type { BattleState, Combatant } from './types';

const registry = createRegistry(BUILTIN_CHARACTERS, BUILTIN_EFFECTS);

const unit = (id: string, characterId: string, team: 'player' | 'enemy', slot: number, over: Partial<Combatant> = {}): Combatant => {
  const def = registry.character(characterId);
  return {
    id, characterId, team, slot,
    hp: def.maxHp, maxHp: def.maxHp, ultCharge: def.ultStart, ultMax: def.ultMax,
    effects: [], cooldowns: {}, alive: true, passiveFlags: {}, ...over,
  };
};

const base = (): BattleState => ({
  id: 'b1', name: 'test', round: 1, createdAt: 0, updatedAt: 0, activeId: 'p1',
  combatants: [
    unit('p1', 'monkey', 'player', 1),
    unit('p2', 'tek-sniper', 'player', 2),
    unit('e1', 'void-reaper', 'enemy', 1),
    unit('e2', 'ember-dragon', 'enemy', 2),
  ],
});

const at = (s: BattleState, id: string) => s.combatants.find((c) => c.id === id)!;
const run = (s: BattleState, ...actions: BattleAction[]) =>
  actions.reduce((acc, a) => reduce(acc, a, registry), s);

describe('damage', () => {
  it('subtracts HP and grants charge to both sides', () => {
    const after = reduce(base(), { type: 'damage', combatantId: 'e1', amount: 35, sourceId: 'p1' }, registry);
    expect(at(after, 'e1').hp).toBe(55);
    expect(at(after, 'e1').ultCharge).toBe(31);
    expect(at(after, 'p1').ultCharge).toBe(31);
  });

  it('clamps at zero and marks the combatant defeated', () => {
    const after = reduce(base(), { type: 'damage', combatantId: 'e1', amount: 999 }, registry);
    expect(at(after, 'e1').hp).toBe(0);
    expect(at(after, 'e1').alive).toBe(false);
  });

  it('charges from damage dealt, not overkill', () => {
    const low = reduce(base(), { type: 'setHp', combatantId: 'e1', hp: 6 }, registry);
    const after = reduce(low, { type: 'damage', combatantId: 'e1', amount: 15, sourceId: 'p1' }, registry);
    expect(at(after, 'e1').hp).toBe(0);
    expect(at(after, 'p1').ultCharge).toBe(25);
  });

  it('strips the dead combatant’s Frenzy and Resonance from everyone', () => {
    const seeded = run(base(),
      { type: 'addEffect', combatantId: 'p1', effectId: 'frenzy', stacks: 2, casterId: 'e1' },
      { type: 'addEffect', combatantId: 'p1', effectId: 'marked', stacks: 1, casterId: 'e1' },
    );
    const after = reduce(seeded, { type: 'damage', combatantId: 'e1', amount: 999 }, registry);
    expect(stacksOf(at(after, 'p1'), 'frenzy')).toBe(0);
    expect(stacksOf(at(after, 'p1'), 'marked')).toBe(1);
  });

  it('does not mutate the input state', () => {
    const before = base();
    reduce(before, { type: 'damage', combatantId: 'e1', amount: 10 }, registry);
    expect(at(before, 'e1').hp).toBe(90);
  });
});

describe('heal and revive', () => {
  it('clamps at max HP and charges the healer', () => {
    const hurt = reduce(base(), { type: 'damage', combatantId: 'p1', amount: 30 }, registry);
    const after = reduce(hurt, { type: 'heal', combatantId: 'p1', amount: 100, healerId: 'p2' }, registry);
    expect(at(after, 'p1').hp).toBe(120);
    expect(at(after, 'p2').ultCharge).toBe(35);
  });

  it('will not heal a defeated combatant', () => {
    const dead = reduce(base(), { type: 'damage', combatantId: 'p1', amount: 999 }, registry);
    const after = reduce(dead, { type: 'heal', combatantId: 'p1', amount: 50 }, registry);
    expect(at(after, 'p1').hp).toBe(0);
    expect(at(after, 'p1').alive).toBe(false);
  });

  it('revives with the given HP', () => {
    const dead = reduce(base(), { type: 'damage', combatantId: 'p1', amount: 999 }, registry);
    const after = reduce(dead, { type: 'setAlive', combatantId: 'p1', alive: true, hp: 48 }, registry);
    expect(at(after, 'p1')).toMatchObject({ alive: true, hp: 48 });
  });
});

describe('useAbility', () => {
  it('puts an ability on cooldown and grants 15 charge', () => {
    const after = reduce(base(), { type: 'useAbility', combatantId: 'p1', abilityId: 'tail-throw' }, registry);
    expect(at(after, 'p1').cooldowns['tail-throw']).toBe(3);
    expect(at(after, 'p1').ultCharge).toBe(40);
  });

  it('grants 10 charge for an m1 and no cooldown', () => {
    const after = reduce(base(), { type: 'useAbility', combatantId: 'p1', abilityId: 'punch' }, registry);
    expect(at(after, 'p1').cooldowns).toEqual({});
    expect(at(after, 'p1').ultCharge).toBe(35);
  });

  it('spends the whole charge bar on an ult', () => {
    const charged = reduce(base(), { type: 'setCharge', combatantId: 'p1', charge: 100 }, registry);
    const after = reduce(charged, { type: 'useAbility', combatantId: 'p1', abilityId: 'banana-minigun' }, registry);
    expect(at(after, 'p1').ultCharge).toBe(0);
  });
});

describe('endTurn', () => {
  it('applies every step then hands over to the next combatant', () => {
    const seeded = run(base(),
      { type: 'addEffect', combatantId: 'p1', effectId: 'power-up', stacks: 2, casterId: null },
      { type: 'useAbility', combatantId: 'p1', abilityId: 'tail-throw' },
    );
    const after = reduce(seeded, {
      type: 'endTurn',
      steps: [
        { kind: 'decay', combatantId: 'p1', effectId: 'power-up', casterId: null, by: 1, label: '' },
        { kind: 'cooldown', combatantId: 'p1', abilityId: 'tail-throw', by: 1, label: '' },
        { kind: 'damage', combatantId: 'p1', amount: 6, label: '' },
        { kind: 'removeDebuffs', combatantId: 'p1', count: 1, label: '' },
      ],
    }, registry);

    expect(stacksOf(at(after, 'p1'), 'power-up')).toBe(1);
    expect(at(after, 'p1').cooldowns['tail-throw']).toBe(2);
    expect(at(after, 'p1').hp).toBe(114);
    expect(after.activeId).toBe('e1');
    expect(after.round).toBe(1);
  });

  it('increments the round when the order wraps', () => {
    const onLast = { ...base(), activeId: 'e2' };
    const after = reduce(onLast, { type: 'endTurn', steps: [] }, registry);
    expect(after.activeId).toBe('p1');
    expect(after.round).toBe(2);
  });

  it('skips defeated combatants when handing over', () => {
    const dead = reduce(base(), { type: 'damage', combatantId: 'e1', amount: 999 }, registry);
    const after = reduce(dead, { type: 'endTurn', steps: [] }, registry);
    expect(after.activeId).toBe('p2');
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test src/domain/reducer.test.ts`
Expected: FAIL — cannot resolve `./reducer`.

- [ ] **Step 3: Implement**

Create `src/domain/reducer.ts`:

```ts
import type { BattleState, Combatant } from './types';
import type { Registry } from './registry';
import type { TurnStartStep } from './turnStart';
import { nextTurn } from './turnOrder';
import { CHARGE_RULES, addCharge, chargeForDamage, resetCharge } from './charge';
import {
  addEffect, decayEffect, dropEffectsFromDeadCaster,
  removeDebuffs, removeEffect, setEffectStacks,
} from './effects';

export type BattleAction =
  | { type: 'damage'; combatantId: string; amount: number; sourceId?: string | null }
  | { type: 'heal'; combatantId: string; amount: number; healerId?: string | null }
  | { type: 'setHp'; combatantId: string; hp: number }
  | { type: 'addEffect'; combatantId: string; effectId: string; stacks: number; casterId: string | null }
  | { type: 'setEffectStacks'; combatantId: string; effectId: string; casterId: string | null; stacks: number }
  | { type: 'removeEffect'; combatantId: string; effectId: string; casterId: string | null }
  | { type: 'addCharge'; combatantId: string; amount: number }
  | { type: 'setCharge'; combatantId: string; charge: number }
  | { type: 'useAbility'; combatantId: string; abilityId: string }
  | { type: 'setAlive'; combatantId: string; alive: boolean; hp?: number }
  | { type: 'setPassiveFlag'; combatantId: string; flag: string; value: boolean }
  | { type: 'endTurn'; steps: TurnStartStep[] };

const mapUnit = (s: BattleState, id: string, fn: (c: Combatant) => Combatant): BattleState => ({
  ...s,
  combatants: s.combatants.map((c) => (c.id === id ? fn(c) : c)),
});

const mapAll = (s: BattleState, fn: (c: Combatant) => Combatant): BattleState => ({
  ...s,
  combatants: s.combatants.map(fn),
});

/** Applies death consequences: caster-scoped effects owned by the dead unit fall off everyone. */
const settleDeath = (s: BattleState, deadId: string, registry: Registry): BattleState =>
  mapAll(s, (c) => dropEffectsFromDeadCaster(c, deadId, registry));

function applyDamage(s: BattleState, id: string, amount: number, sourceId: string | null | undefined, registry: Registry): BattleState {
  const target = s.combatants.find((c) => c.id === id);
  if (!target || !target.alive || amount <= 0) return s;

  const hp = Math.max(0, target.hp - amount);
  const died = hp === 0;
  // Charge scales with damage actually dealt — overkill past 0 HP grants nothing.
  const dealt = chargeForDamage(target.hp - hp);
  let next = mapUnit(s, id, (c) => addCharge({ ...c, hp, alive: !died }, dealt));
  if (sourceId) next = mapUnit(next, sourceId, (c) => addCharge(c, dealt));
  return died ? settleDeath(next, id, registry) : next;
}

function applyStep(s: BattleState, step: TurnStartStep, registry: Registry): BattleState {
  switch (step.kind) {
    case 'decay':
      return mapUnit(s, step.combatantId, (c) => decayEffect(c, step.effectId, step.casterId, step.by));
    case 'cooldown':
      return mapUnit(s, step.combatantId, (c) => ({
        ...c,
        cooldowns: { ...c.cooldowns, [step.abilityId]: Math.max(0, (c.cooldowns[step.abilityId] ?? 0) - step.by) },
      }));
    case 'damage':
      return applyDamage(s, step.combatantId, step.amount, null, registry);
    case 'removeDebuffs':
      return mapUnit(s, step.combatantId, (c) => removeDebuffs(c, step.count, registry));
  }
}

export function reduce(state: BattleState, action: BattleAction, registry: Registry): BattleState {
  const stamped = (s: BattleState): BattleState => ({ ...s, updatedAt: s.updatedAt });

  switch (action.type) {
    case 'damage':
      return stamped(applyDamage(state, action.combatantId, action.amount, action.sourceId, registry));

    case 'heal': {
      const target = state.combatants.find((c) => c.id === action.combatantId);
      if (!target || !target.alive) return state;
      let next = mapUnit(state, action.combatantId, (c) => ({ ...c, hp: Math.min(c.maxHp, c.hp + action.amount) }));
      if (action.healerId) next = mapUnit(next, action.healerId, (c) => addCharge(c, CHARGE_RULES.heal));
      return stamped(next);
    }

    case 'setHp': {
      const hp = Math.max(0, action.hp);
      const next = mapUnit(state, action.combatantId, (c) => ({
        ...c, hp: Math.min(c.maxHp, hp), alive: hp > 0 ? c.alive : false,
      }));
      return stamped(hp === 0 ? settleDeath(next, action.combatantId, registry) : next);
    }

    case 'addEffect':
      return stamped(mapUnit(state, action.combatantId, (c) =>
        addEffect(c, action.effectId, action.stacks, action.casterId, registry)));

    case 'setEffectStacks':
      return stamped(mapUnit(state, action.combatantId, (c) =>
        setEffectStacks(c, action.effectId, action.casterId, action.stacks, registry)));

    case 'removeEffect':
      return stamped(mapUnit(state, action.combatantId, (c) =>
        removeEffect(c, action.effectId, action.casterId)));

    case 'addCharge':
      return stamped(mapUnit(state, action.combatantId, (c) => addCharge(c, action.amount)));

    case 'setCharge':
      return stamped(mapUnit(state, action.combatantId, (c) =>
        addCharge({ ...c, ultCharge: 0 }, action.charge)));

    case 'useAbility': {
      const actor = state.combatants.find((c) => c.id === action.combatantId);
      if (!actor) return state;
      const ability = registry.ability(actor.characterId, action.abilityId);
      return stamped(mapUnit(state, action.combatantId, (c) => {
        if (ability.kind === 'ult') return resetCharge(c);
        const charged = addCharge(c, ability.kind === 'm1' ? CHARGE_RULES.m1Hit : CHARGE_RULES.ability);
        if (ability.cooldown <= 0) return charged;
        return { ...charged, cooldowns: { ...charged.cooldowns, [ability.id]: ability.cooldown } };
      }));
    }

    case 'setAlive': {
      const next = mapUnit(state, action.combatantId, (c) => ({
        ...c,
        alive: action.alive,
        hp: action.alive ? Math.min(c.maxHp, action.hp ?? Math.max(1, c.hp)) : 0,
      }));
      return stamped(action.alive ? next : settleDeath(next, action.combatantId, registry));
    }

    case 'setPassiveFlag':
      return stamped(mapUnit(state, action.combatantId, (c) => ({
        ...c, passiveFlags: { ...c.passiveFlags, [action.flag]: action.value },
      })));

    case 'endTurn': {
      const applied = action.steps.reduce((s, step) => applyStep(s, step, registry), state);
      const { id, wrapped } = nextTurn(applied.combatants, applied.activeId);
      return stamped({
        ...applied,
        activeId: id ?? applied.activeId,
        round: wrapped ? applied.round + 1 : applied.round,
      });
    }
  }
}
```

- [ ] **Step 4: Confirm green**

Run: `npm test src/domain/reducer.test.ts`
Expected: 14 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/domain/reducer.ts src/domain/reducer.test.ts
git commit -m "feat: add the battle reducer covering damage, effects, charge and turn handover"
```

---

### Task 9: Battle setup

**Files:**
- Create: `src/domain/setup.ts`
- Test: `src/domain/setup.test.ts`

**Interfaces:**
- Consumes: `BattleState`, `Combatant`, `TeamId` from Task 2; `Registry` from Task 3; `turnSequence` from Task 4.
- Produces:
  - `interface CombatantPick { characterId: string; team: TeamId; slot: number }`
  - `createBattle(opts: { id: string; name: string; picks: CombatantPick[] }, registry: Registry, now?: number): BattleState`

Combatant ids are `p1`, `p2`, … and `e1`, `e2`, … derived from team and slot. Kai's deployment rule is applied automatically at creation — the documented default — by adjusting max HP ±10% and recording `passiveFlags.soloBonus`.

- [ ] **Step 1: Write the failing test**

Create `src/domain/setup.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { createBattle } from './setup';
import { createRegistry } from './registry';
import { BUILTIN_CHARACTERS } from '../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../data/builtins/effects';

const registry = createRegistry(BUILTIN_CHARACTERS, BUILTIN_EFFECTS);

const twoVsTwo = () => createBattle({
  id: 'b1', name: 'Skirmish',
  picks: [
    { characterId: 'monkey', team: 'player', slot: 1 },
    { characterId: 'tek-sniper', team: 'player', slot: 2 },
    { characterId: 'void-reaper', team: 'enemy', slot: 1 },
    { characterId: 'ember-dragon', team: 'enemy', slot: 2 },
  ],
}, registry, 1000);

describe('createBattle', () => {
  it('builds combatants with slot-derived ids', () => {
    expect(twoVsTwo().combatants.map((c) => c.id)).toEqual(['p1', 'p2', 'e1', 'e2']);
  });

  it('seeds HP and starting charge from the character definitions', () => {
    const monkey = twoVsTwo().combatants[0];
    expect(monkey).toMatchObject({ hp: 120, maxHp: 120, ultCharge: 25, ultMax: 100, alive: true });
    expect(monkey.effects).toEqual([]);
    expect(monkey.cooldowns).toEqual({});
  });

  it('starts at round 1 with the first slot acting', () => {
    const battle = twoVsTwo();
    expect(battle.round).toBe(1);
    expect(battle.activeId).toBe('p1');
    expect(battle.createdAt).toBe(1000);
  });

  it('gives Kai the solo bonus when fighting alone', () => {
    const solo = createBattle({
      id: 'b2', name: 'Duel',
      picks: [
        { characterId: 'kai', team: 'player', slot: 1 },
        { characterId: 'void-reaper', team: 'enemy', slot: 1 },
      ],
    }, registry, 0);
    expect(solo.combatants[0]).toMatchObject({ maxHp: 121, hp: 121, passiveFlags: { soloBonus: true } });
  });

  it('gives Kai the allied penalty when fighting with a partner', () => {
    const paired = createBattle({
      id: 'b3', name: 'Pair',
      picks: [
        { characterId: 'kai', team: 'player', slot: 1 },
        { characterId: 'monkey', team: 'player', slot: 2 },
        { characterId: 'void-reaper', team: 'enemy', slot: 1 },
      ],
    }, registry, 0);
    expect(paired.combatants[0]).toMatchObject({ maxHp: 99, hp: 99, passiveFlags: { soloBonus: false } });
  });

  it('rejects duplicate slots on the same team', () => {
    expect(() => createBattle({
      id: 'b4', name: 'Bad',
      picks: [
        { characterId: 'monkey', team: 'player', slot: 1 },
        { characterId: 'kai', team: 'player', slot: 1 },
      ],
    }, registry, 0)).toThrow(/slot/i);
  });

  it('rejects an empty team', () => {
    expect(() => createBattle({
      id: 'b5', name: 'Bad',
      picks: [{ characterId: 'monkey', team: 'player', slot: 1 }],
    }, registry, 0)).toThrow(/team/i);
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test src/domain/setup.test.ts`
Expected: FAIL — cannot resolve `./setup`.

- [ ] **Step 3: Implement**

Create `src/domain/setup.ts`:

```ts
import type { BattleState, Combatant, TeamId } from './types';
import type { Registry } from './registry';
import { turnSequence } from './turnOrder';

export interface CombatantPick {
  characterId: string;
  team: TeamId;
  slot: number;
}

const KAI_SOLO_MODIFIER = 1.1;
const KAI_ALLIED_MODIFIER = 0.9;

export function createBattle(
  opts: { id: string; name: string; picks: CombatantPick[] },
  registry: Registry,
  now: number = Date.now(),
): BattleState {
  for (const team of ['player', 'enemy'] as TeamId[]) {
    const slots = opts.picks.filter((p) => p.team === team).map((p) => p.slot);
    if (slots.length === 0) throw new Error(`Team ${team} has no combatants`);
    if (new Set(slots).size !== slots.length) throw new Error(`Duplicate slot on team ${team}`);
  }

  const combatants: Combatant[] = opts.picks.map((pick) => {
    const def = registry.character(pick.characterId);
    const allies = opts.picks.filter((p) => p.team === pick.team).length;
    const solo = allies === 1;
    const modifier = def.deploymentText === null ? 1 : solo ? KAI_SOLO_MODIFIER : KAI_ALLIED_MODIFIER;
    const maxHp = Math.round(def.maxHp * modifier);

    return {
      id: `${pick.team === 'player' ? 'p' : 'e'}${pick.slot}`,
      characterId: def.id,
      team: pick.team,
      slot: pick.slot,
      hp: maxHp,
      maxHp,
      ultCharge: def.ultStart,
      ultMax: def.ultMax,
      effects: [],
      cooldowns: {},
      alive: true,
      passiveFlags: def.deploymentText === null ? {} : { soloBonus: solo },
    };
  });

  return {
    id: opts.id,
    name: opts.name,
    combatants,
    activeId: turnSequence(combatants)[0],
    round: 1,
    createdAt: now,
    updatedAt: now,
  };
}
```

- [ ] **Step 4: Confirm green**

Run: `npm test src/domain/setup.test.ts`
Expected: 7 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/domain/setup.ts src/domain/setup.test.ts
git commit -m "feat: build battles from character picks with Kai's deployment rule"
```

---

### Task 10: Session — undo, redo and the battle log

The recorded action list is both the undo history and the log. State is derived by replaying it.

**Files:**
- Create: `src/domain/session.ts`
- Test: `src/domain/session.test.ts`

**Interfaces:**
- Consumes: `BattleState` from Task 2; `Registry` from Task 3; `reduce`, `BattleAction` from Task 8.
- Produces:
  - `interface BattleSession { initial: BattleState; actions: BattleAction[]; undone: BattleAction[] }`
  - `interface LogEntry { index: number; round: number; text: string }`
  - `createSession(initial): BattleSession`
  - `apply(session, action): BattleSession` — appends and clears the redo stack.
  - `undo(session): BattleSession`, `redo(session): BattleSession`, `canUndo(session): boolean`, `canRedo(session): boolean`
  - `replay(session, registry): { state: BattleState; log: LogEntry[] }`
  - `currentState(session, registry): BattleState`
  - `describeAction(action, state, registry): string`

- [ ] **Step 1: Write the failing test**

Create `src/domain/session.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import {
  createSession, apply, undo, redo, canUndo, canRedo, replay, currentState,
} from './session';
import { createBattle } from './setup';
import { createRegistry } from './registry';
import { BUILTIN_CHARACTERS } from '../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../data/builtins/effects';

const registry = createRegistry(BUILTIN_CHARACTERS, BUILTIN_EFFECTS);

const start = () => createSession(createBattle({
  id: 'b1', name: 'Skirmish',
  picks: [
    { characterId: 'monkey', team: 'player', slot: 1 },
    { characterId: 'tek-sniper', team: 'player', slot: 2 },
    { characterId: 'void-reaper', team: 'enemy', slot: 1 },
    { characterId: 'ember-dragon', team: 'enemy', slot: 2 },
  ],
}, registry, 0));

const hpOf = (session: ReturnType<typeof start>, id: string) =>
  currentState(session, registry).combatants.find((c) => c.id === id)!.hp;

describe('undo and redo', () => {
  it('derives state by replaying recorded actions', () => {
    const s = apply(start(), { type: 'damage', combatantId: 'e1', amount: 35, sourceId: 'p1' });
    expect(hpOf(s, 'e1')).toBe(55);
  });

  it('steps back and forward through history', () => {
    let s = apply(start(), { type: 'damage', combatantId: 'e1', amount: 35 });
    s = apply(s, { type: 'damage', combatantId: 'e1', amount: 20 });
    expect(hpOf(s, 'e1')).toBe(35);

    s = undo(s);
    expect(hpOf(s, 'e1')).toBe(55);
    expect(canRedo(s)).toBe(true);

    s = redo(s);
    expect(hpOf(s, 'e1')).toBe(35);
  });

  it('reproduces state exactly after a full undo cycle', () => {
    let s = start();
    const before = currentState(s, registry);
    s = apply(s, { type: 'useAbility', combatantId: 'p1', abilityId: 'tail-throw' });
    s = apply(s, { type: 'endTurn', steps: [] });
    s = undo(undo(s));
    expect(currentState(s, registry)).toEqual(before);
  });

  it('drops the redo stack once a new action is recorded', () => {
    let s = apply(start(), { type: 'damage', combatantId: 'e1', amount: 35 });
    s = undo(s);
    s = apply(s, { type: 'damage', combatantId: 'e1', amount: 10 });
    expect(canRedo(s)).toBe(false);
    expect(hpOf(s, 'e1')).toBe(80);
  });

  it('is a no-op at the ends of the history', () => {
    const s = start();
    expect(canUndo(s)).toBe(false);
    expect(undo(s)).toEqual(s);
    expect(redo(s)).toEqual(s);
  });
});

describe('battle log', () => {
  it('describes actions in plain language with the round they happened in', () => {
    let s = apply(start(), { type: 'useAbility', combatantId: 'p1', abilityId: 'banana-throw' });
    s = apply(s, { type: 'damage', combatantId: 'e1', amount: 20, sourceId: 'p1' });
    s = apply(s, { type: 'addEffect', combatantId: 'e1', effectId: 'slippery', stacks: 1, casterId: 'p1' });
    s = apply(s, { type: 'endTurn', steps: [] });

    expect(replay(s, registry).log).toEqual([
      { index: 0, round: 1, text: 'Monkey uses Banana Throw' },
      { index: 1, round: 1, text: 'Monkey deals 20 damage to Void Reaper' },
      { index: 2, round: 1, text: 'Void Reaper suffers Slippery ×1' },
      { index: 3, round: 1, text: 'Monkey ends their turn' },
    ]);
  });

  it('describes defeats and revivals', () => {
    let s = apply(start(), { type: 'damage', combatantId: 'e1', amount: 999 });
    s = apply(s, { type: 'setAlive', combatantId: 'e1', alive: true, hp: 36 });
    const texts = replay(s, registry).log.map((l) => l.text);
    expect(texts).toEqual(['Void Reaper takes 999 damage', 'Void Reaper is revived at 36 HP']);
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test src/domain/session.test.ts`
Expected: FAIL — cannot resolve `./session`.

- [ ] **Step 3: Implement**

Create `src/domain/session.ts`:

```ts
import type { BattleState } from './types';
import type { Registry } from './registry';
import { reduce, type BattleAction } from './reducer';

export interface BattleSession {
  initial: BattleState;
  actions: BattleAction[];
  undone: BattleAction[];
}

export interface LogEntry {
  index: number;
  round: number;
  text: string;
}

export function createSession(initial: BattleState): BattleSession {
  return { initial, actions: [], undone: [] };
}

export function apply(session: BattleSession, action: BattleAction): BattleSession {
  return { ...session, actions: [...session.actions, action], undone: [] };
}

export const canUndo = (s: BattleSession): boolean => s.actions.length > 0;
export const canRedo = (s: BattleSession): boolean => s.undone.length > 0;

export function undo(session: BattleSession): BattleSession {
  if (!canUndo(session)) return session;
  const actions = session.actions.slice(0, -1);
  const last = session.actions[session.actions.length - 1];
  return { ...session, actions, undone: [...session.undone, last] };
}

export function redo(session: BattleSession): BattleSession {
  if (!canRedo(session)) return session;
  const undone = session.undone.slice(0, -1);
  const next = session.undone[session.undone.length - 1];
  return { ...session, actions: [...session.actions, next], undone };
}

export function replay(session: BattleSession, registry: Registry): { state: BattleState; log: LogEntry[] } {
  const log: LogEntry[] = [];
  let state = session.initial;
  session.actions.forEach((action, index) => {
    log.push({ index, round: state.round, text: describeAction(action, state, registry) });
    state = reduce(state, action, registry);
  });
  return { state, log };
}

export function currentState(session: BattleSession, registry: Registry): BattleState {
  return replay(session, registry).state;
}

const nameOf = (state: BattleState, id: string | null | undefined, registry: Registry): string => {
  const combatant = state.combatants.find((c) => c.id === id);
  return combatant ? registry.character(combatant.characterId).name : 'Someone';
};

export function describeAction(action: BattleAction, state: BattleState, registry: Registry): string {
  const who = (id: string | null | undefined) => nameOf(state, id, registry);

  switch (action.type) {
    case 'damage':
      return action.sourceId
        ? `${who(action.sourceId)} deals ${action.amount} damage to ${who(action.combatantId)}`
        : `${who(action.combatantId)} takes ${action.amount} damage`;
    case 'heal':
      return action.healerId
        ? `${who(action.healerId)} heals ${who(action.combatantId)} for ${action.amount}`
        : `${who(action.combatantId)} heals ${action.amount}`;
    case 'setHp':
      return `${who(action.combatantId)} HP set to ${action.hp}`;
    case 'addEffect': {
      const def = registry.effect(action.effectId);
      const verb = def.kind === 'debuff' ? 'suffers' : 'gains';
      return `${who(action.combatantId)} ${verb} ${def.name} ×${action.stacks}`;
    }
    case 'setEffectStacks':
      return `${who(action.combatantId)} set to ${registry.effect(action.effectId).name} ×${action.stacks}`;
    case 'removeEffect':
      return `${who(action.combatantId)} loses ${registry.effect(action.effectId).name}`;
    case 'addCharge':
      return `${who(action.combatantId)} gains ${action.amount} charge`;
    case 'setCharge':
      return `${who(action.combatantId)} charge set to ${action.charge}`;
    case 'useAbility': {
      const combatant = state.combatants.find((c) => c.id === action.combatantId);
      const ability = combatant ? registry.ability(combatant.characterId, action.abilityId) : null;
      return `${who(action.combatantId)} uses ${ability?.name ?? action.abilityId}`;
    }
    case 'setAlive':
      return action.alive
        ? `${who(action.combatantId)} is revived at ${action.hp ?? 1} HP`
        : `${who(action.combatantId)} is defeated`;
    case 'setPassiveFlag':
      return `${who(action.combatantId)} passive ${action.flag} ${action.value ? 'used' : 'reset'}`;
    case 'endTurn':
      return `${who(state.activeId)} ends their turn`;
  }
}
```

- [ ] **Step 4: Confirm green**

Run: `npm test src/domain/session.test.ts`
Expected: 7 tests pass.

- [ ] **Step 5: Run the whole domain suite**

Run: `npm test`
Expected: every test from Tasks 1–10 passes.

- [ ] **Step 6: Commit**

```bash
git add src/domain/session.ts src/domain/session.test.ts
git commit -m "feat: derive state, undo/redo and the battle log from one action list"
```

---

### Task 11: Persistence with quarantine

**Files:**
- Create: `src/data/storage.ts`
- Test: `src/data/storage.test.ts`

**Interfaces:**
- Consumes: `SCHEMA_VERSION` from Task 1; `BattleSession` from Task 10.
- Produces:
  - `interface SaveSummary { id: string; name: string; updatedAt: number; round: number }`
  - `saveSession(session: BattleSession, meta: { round: number }, now?: number): Promise<void>` — keyed on `session.initial.id`.
  - `loadSession(id: string): Promise<BattleSession | null>` — a record that fails validation is moved to quarantine and `null` is returned.
  - `listSaves(): Promise<SaveSummary[]>` — newest first.
  - `deleteSave(id: string): Promise<void>`
  - `setLastOpened(id: string): Promise<void>` / `getLastOpened(): Promise<string | null>`
  - `listQuarantine(): Promise<{ id: string; payload: unknown }[]>`

- [ ] **Step 1: Write the failing test**

Create `src/data/storage.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { deleteDB } from 'idb';
import {
  DB_NAME, saveSession, loadSession, listSaves, deleteSave,
  setLastOpened, getLastOpened, listQuarantine, _writeRawForTests,
} from './storage';
import { createSession } from '../domain/session';
import { createBattle } from '../domain/setup';
import { createRegistry } from '../domain/registry';
import { BUILTIN_CHARACTERS } from './builtins/characters';
import { BUILTIN_EFFECTS } from './builtins/effects';

const registry = createRegistry(BUILTIN_CHARACTERS, BUILTIN_EFFECTS);

const session = (id: string, name: string) => createSession(createBattle({
  id, name,
  picks: [
    { characterId: 'monkey', team: 'player', slot: 1 },
    { characterId: 'void-reaper', team: 'enemy', slot: 1 },
  ],
}, registry, 0));

beforeEach(async () => {
  await deleteDB(DB_NAME);
});

describe('saving and loading', () => {
  it('round-trips a session', async () => {
    const original = session('b1', 'Skirmish');
    await saveSession(original, { round: 1 }, 100);
    expect(await loadSession('b1')).toEqual(original);
  });

  it('returns null for an unknown id', async () => {
    expect(await loadSession('nope')).toBeNull();
  });

  it('lists saves newest first', async () => {
    await saveSession(session('b1', 'First'), { round: 1 }, 100);
    await saveSession(session('b2', 'Second'), { round: 3 }, 200);
    expect(await listSaves()).toEqual([
      { id: 'b2', name: 'Second', updatedAt: 200, round: 3 },
      { id: 'b1', name: 'First', updatedAt: 100, round: 1 },
    ]);
  });

  it('deletes a save', async () => {
    await saveSession(session('b1', 'First'), { round: 1 }, 100);
    await deleteSave('b1');
    expect(await listSaves()).toEqual([]);
  });

  it('remembers the last opened battle', async () => {
    expect(await getLastOpened()).toBeNull();
    await setLastOpened('b1');
    expect(await getLastOpened()).toBe('b1');
  });
});

describe('quarantine', () => {
  it('quarantines a record from a newer schema instead of loading it', async () => {
    await _writeRawForTests('b9', { id: 'b9', name: 'Future', schemaVersion: 999, initial: {}, actions: [] });
    expect(await loadSession('b9')).toBeNull();
    expect(await listQuarantine()).toEqual([
      { id: 'b9', payload: { id: 'b9', name: 'Future', schemaVersion: 999, initial: {}, actions: [] } },
    ]);
  });

  it('quarantines a structurally broken record', async () => {
    await _writeRawForTests('b8', { id: 'b8', schemaVersion: 1, actions: 'not-an-array' });
    expect(await loadSession('b8')).toBeNull();
    expect((await listQuarantine()).map((q) => q.id)).toEqual(['b8']);
  });

  it('removes the broken record from the save list', async () => {
    await _writeRawForTests('b7', { id: 'b7', schemaVersion: 999 });
    await loadSession('b7');
    expect(await listSaves()).toEqual([]);
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test src/data/storage.test.ts`
Expected: FAIL — cannot resolve `./storage`.

- [ ] **Step 3: Implement**

Create `src/data/storage.ts`:

```ts
import { openDB, type IDBPDatabase } from 'idb';
import { SCHEMA_VERSION } from '../domain/version';
import type { BattleSession } from '../domain/session';

export const DB_NAME = 'relicfighter';
const DB_VERSION = 1;
const BATTLES = 'battles';
const QUARANTINE = 'quarantine';
const META = 'meta';

interface BattleRecord {
  id: string;
  name: string;
  updatedAt: number;
  round: number;
  schemaVersion: number;
  initial: BattleSession['initial'];
  actions: BattleSession['actions'];
}

export interface SaveSummary {
  id: string;
  name: string;
  updatedAt: number;
  round: number;
}

function db(): Promise<IDBPDatabase> {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(database) {
      if (!database.objectStoreNames.contains(BATTLES)) database.createObjectStore(BATTLES, { keyPath: 'id' });
      if (!database.objectStoreNames.contains(QUARANTINE)) database.createObjectStore(QUARANTINE, { keyPath: 'id' });
      if (!database.objectStoreNames.contains(META)) database.createObjectStore(META);
    },
  });
}

export async function saveSession(
  session: BattleSession, meta: { round: number }, now: number = Date.now(),
): Promise<void> {
  const record: BattleRecord = {
    id: session.initial.id,
    name: session.initial.name,
    updatedAt: now,
    round: meta.round,
    schemaVersion: SCHEMA_VERSION,
    initial: session.initial,
    actions: session.actions,
  };
  await (await db()).put(BATTLES, record);
}

function isValid(record: unknown): record is BattleRecord {
  if (typeof record !== 'object' || record === null) return false;
  const r = record as Partial<BattleRecord>;
  return (
    r.schemaVersion === SCHEMA_VERSION &&
    typeof r.id === 'string' &&
    typeof r.name === 'string' &&
    Array.isArray(r.actions) &&
    typeof r.initial === 'object' && r.initial !== null &&
    Array.isArray((r.initial as { combatants?: unknown }).combatants)
  );
}

export async function loadSession(id: string): Promise<BattleSession | null> {
  const database = await db();
  const record = await database.get(BATTLES, id);
  if (record === undefined) return null;

  if (!isValid(record)) {
    await database.put(QUARANTINE, { id, payload: record });
    await database.delete(BATTLES, id);
    return null;
  }

  return { initial: record.initial, actions: record.actions, undone: [] };
}

export async function listSaves(): Promise<SaveSummary[]> {
  const records: BattleRecord[] = await (await db()).getAll(BATTLES);
  return records
    .filter(isValid)
    .map(({ id, name, updatedAt, round }) => ({ id, name, updatedAt, round }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteSave(id: string): Promise<void> {
  await (await db()).delete(BATTLES, id);
}

export async function setLastOpened(id: string): Promise<void> {
  await (await db()).put(META, id, 'lastOpened');
}

export async function getLastOpened(): Promise<string | null> {
  return (await (await db()).get(META, 'lastOpened')) ?? null;
}

export async function listQuarantine(): Promise<{ id: string; payload: unknown }[]> {
  return (await db()).getAll(QUARANTINE);
}

/** Test seam: writes an unvalidated record so quarantine behaviour can be exercised. */
export async function _writeRawForTests(id: string, payload: unknown): Promise<void> {
  await (await db()).put(BATTLES, { ...(payload as object), id });
}
```

- [ ] **Step 4: Confirm green**

Run: `npm test src/data/storage.test.ts`
Expected: 8 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/data/storage.ts src/data/storage.test.ts
git commit -m "feat: persist sessions to IndexedDB and quarantine unreadable records"
```

---

### Task 12: React binding

**Files:**
- Create: `src/ui/state/BattleProvider.tsx`
- Test: `src/ui/state/BattleProvider.test.tsx`

**Interfaces:**
- Consumes: everything from Tasks 3–11.
- Produces: `BattleProvider` component and `useBattle(): BattleContextValue` where

```ts
interface BattleContextValue {
  session: BattleSession | null;
  state: BattleState | null;
  log: LogEntry[];
  registry: Registry;
  dispatch(action: BattleAction): void;
  startBattle(name: string, picks: CombatantPick[]): void;
  loadBattle(id: string): Promise<void>;
  undo(): void;
  redo(): void;
  canUndo: boolean;
  canRedo: boolean;
  active: Combatant | null;
}
```

Autosave runs on every session change, after the render commits. `useBattle` throws outside a provider.

- [ ] **Step 1: Write the failing test**

Create `src/ui/state/BattleProvider.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import { deleteDB } from 'idb';
import { BattleProvider, useBattle } from './BattleProvider';
import { DB_NAME, listSaves } from '../../data/storage';
import type { BattleAction } from '../../domain/reducer';

beforeEach(async () => {
  await deleteDB(DB_NAME);
});

let control: ReturnType<typeof useBattle>;

function Probe() {
  control = useBattle();
  const monkey = control.state?.combatants.find((c) => c.id === 'p1');
  return (
    <div>
      <span data-testid="hp">{monkey ? monkey.hp : 'none'}</span>
      <span data-testid="active">{control.active?.id ?? 'none'}</span>
      <span data-testid="log">{control.log.length}</span>
    </div>
  );
}

const startBattle = () =>
  act(() => {
    control.startBattle('Skirmish', [
      { characterId: 'monkey', team: 'player', slot: 1 },
      { characterId: 'void-reaper', team: 'enemy', slot: 1 },
    ]);
  });

const send = (action: BattleAction) => act(() => control.dispatch(action));

describe('BattleProvider', () => {
  it('starts with no battle', () => {
    render(<BattleProvider><Probe /></BattleProvider>);
    expect(screen.getByTestId('hp')).toHaveTextContent('none');
  });

  it('starts a battle and exposes the active combatant', () => {
    render(<BattleProvider><Probe /></BattleProvider>);
    startBattle();
    expect(screen.getByTestId('hp')).toHaveTextContent('120');
    expect(screen.getByTestId('active')).toHaveTextContent('p1');
  });

  it('applies dispatched actions and records them in the log', () => {
    render(<BattleProvider><Probe /></BattleProvider>);
    startBattle();
    send({ type: 'damage', combatantId: 'p1', amount: 20 });
    expect(screen.getByTestId('hp')).toHaveTextContent('100');
    expect(screen.getByTestId('log')).toHaveTextContent('1');
  });

  it('undoes and redoes', () => {
    render(<BattleProvider><Probe /></BattleProvider>);
    startBattle();
    send({ type: 'damage', combatantId: 'p1', amount: 20 });
    act(() => control.undo());
    expect(screen.getByTestId('hp')).toHaveTextContent('120');
    act(() => control.redo());
    expect(screen.getByTestId('hp')).toHaveTextContent('100');
  });

  it('autosaves the session', async () => {
    render(<BattleProvider><Probe /></BattleProvider>);
    startBattle();
    send({ type: 'damage', combatantId: 'p1', amount: 20 });
    await waitFor(async () => expect((await listSaves()).map((s) => s.name)).toEqual(['Skirmish']));
  });

  it('reloads a saved battle', async () => {
    render(<BattleProvider><Probe /></BattleProvider>);
    startBattle();
    send({ type: 'damage', combatantId: 'p1', amount: 20 });
    const id = control.state!.id;
    await waitFor(async () => expect(await listSaves()).toHaveLength(1));

    await act(async () => { await control.loadBattle(id); });
    expect(screen.getByTestId('hp')).toHaveTextContent('100');
  });

  it('throws when used outside a provider', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow(/BattleProvider/);
    quiet.mockRestore();
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test src/ui/state/BattleProvider.test.tsx`
Expected: FAIL — cannot resolve `./BattleProvider`.

- [ ] **Step 3: Implement**

Create `src/ui/state/BattleProvider.tsx`:

```tsx
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from 'react';
import { createRegistry, type Registry } from '../../domain/registry';
import { BUILTIN_CHARACTERS } from '../../data/builtins/characters';
import { BUILTIN_EFFECTS } from '../../data/builtins/effects';
import { createBattle, type CombatantPick } from '../../domain/setup';
import {
  apply, canRedo, canUndo, createSession, redo as redoSession,
  replay, undo as undoSession, type BattleSession, type LogEntry,
} from '../../domain/session';
import type { BattleAction } from '../../domain/reducer';
import type { BattleState, Combatant } from '../../domain/types';
import { getLastOpened, loadSession, saveSession, setLastOpened } from '../../data/storage';

interface BattleContextValue {
  session: BattleSession | null;
  state: BattleState | null;
  log: LogEntry[];
  registry: Registry;
  dispatch(action: BattleAction): void;
  startBattle(name: string, picks: CombatantPick[]): void;
  loadBattle(id: string): Promise<void>;
  undo(): void;
  redo(): void;
  canUndo: boolean;
  canRedo: boolean;
  active: Combatant | null;
}

const BattleContext = createContext<BattleContextValue | null>(null);

export function useBattle(): BattleContextValue {
  const value = useContext(BattleContext);
  if (!value) throw new Error('useBattle must be used inside a BattleProvider');
  return value;
}

export function BattleProvider({ children }: { children: ReactNode }) {
  const registry = useMemo(() => createRegistry(BUILTIN_CHARACTERS, BUILTIN_EFFECTS), []);
  const [session, setSession] = useState<BattleSession | null>(null);
  const resumed = useRef(false);

  const derived = useMemo(
    () => (session ? replay(session, registry) : null),
    [session, registry],
  );

  useEffect(() => {
    if (resumed.current) return;
    resumed.current = true;
    void (async () => {
      const id = await getLastOpened();
      if (!id) return;
      const restored = await loadSession(id);
      if (restored) setSession(restored);
    })();
  }, []);

  useEffect(() => {
    if (!session || !derived) return;
    void saveSession(session, { round: derived.state.round });
  }, [session, derived]);

  const startBattle = useCallback((name: string, picks: CombatantPick[]) => {
    const battle = createBattle({ id: `b-${Date.now()}`, name, picks }, registry);
    setSession(createSession(battle));
    void setLastOpened(battle.id);
  }, [registry]);

  const loadBattle = useCallback(async (id: string) => {
    const restored = await loadSession(id);
    if (!restored) return;
    setSession(restored);
    await setLastOpened(id);
  }, []);

  const value: BattleContextValue = {
    session,
    state: derived?.state ?? null,
    log: derived?.log ?? [],
    registry,
    dispatch: (action) => setSession((s) => (s ? apply(s, action) : s)),
    startBattle,
    loadBattle,
    undo: () => setSession((s) => (s ? undoSession(s) : s)),
    redo: () => setSession((s) => (s ? redoSession(s) : s)),
    canUndo: session ? canUndo(session) : false,
    canRedo: session ? canRedo(session) : false,
    active: derived
      ? derived.state.combatants.find((c) => c.id === derived.state.activeId) ?? null
      : null,
  };

  return <BattleContext.Provider value={value}>{children}</BattleContext.Provider>;
}
```

- [ ] **Step 4: Confirm green**

Run: `npm test src/ui/state/BattleProvider.test.tsx`
Expected: 7 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/ui/state/BattleProvider.tsx src/ui/state/BattleProvider.test.tsx
git commit -m "feat: bind the domain session to React with autosave and auto-resume"
```

---

### Task 13: Relic theme and shared primitives

Ports the approved mockup's visual language into reusable pieces. Reference: `.superpowers/brainstorm/38500-1785632006/content/relic-hybrid.html`.

**Files:**
- Create: `src/ui/theme/tokens.css`, `src/ui/theme/base.css`
- Create: `src/ui/components/Vine.tsx`, `src/ui/components/StatBar.tsx`, `src/ui/components/EffectChip.tsx`, `src/ui/components/EffectChip.css`
- Modify: `src/main.tsx` (import the two stylesheets, drop the Vite template CSS)
- Delete: `src/App.css`, `src/index.css`
- Test: `src/ui/components/EffectChip.test.tsx`, `src/ui/components/StatBar.test.tsx`

**Interfaces:**
- Consumes: `EffectDef` from Task 2.
- Produces:
  - `<Vine corner="tl" | "br" />` — decorative SVG growth, `aria-hidden`.
  - `<StatBar kind="hp" | "charge" value={n} max={n} label?: string />` — renders `role="meter"` with `aria-valuenow` / `aria-valuemax`, and a `low` modifier under 40% HP.
  - `<EffectChip def={EffectDef} stacks={number} onClick?={() => void} />` — shows `Name ×N`, class `chip--buff` or `chip--debuff`.

- [ ] **Step 1: Write the failing tests**

Create `src/ui/components/StatBar.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatBar } from './StatBar';

describe('StatBar', () => {
  it('exposes its value to assistive tech', () => {
    render(<StatBar kind="hp" value={45} max={100} label="Vitality" />);
    const meter = screen.getByRole('meter', { name: 'Vitality' });
    expect(meter).toHaveAttribute('aria-valuenow', '45');
    expect(meter).toHaveAttribute('aria-valuemax', '100');
  });

  it('marks HP below 40% as low', () => {
    const { container } = render(<StatBar kind="hp" value={30} max={100} label="Vitality" />);
    expect(container.querySelector('.bar--low')).not.toBeNull();
  });

  it('does not mark a healthy bar as low', () => {
    const { container } = render(<StatBar kind="hp" value={90} max={100} label="Vitality" />);
    expect(container.querySelector('.bar--low')).toBeNull();
  });

  it('clamps overfilled values to the maximum width', () => {
    const { container } = render(<StatBar kind="charge" value={150} max={100} label="Charge" />);
    expect(container.querySelector<HTMLElement>('.bar__fill')!.style.width).toBe('100%');
  });
});
```

Create `src/ui/components/EffectChip.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EffectChip } from './EffectChip';
import { BUILTIN_EFFECTS } from '../../data/builtins/effects';

const def = (id: string) => BUILTIN_EFFECTS.find((e) => e.id === id)!;

describe('EffectChip', () => {
  it('shows the effect name and stack count', () => {
    render(<EffectChip def={def('power-up')} stacks={2} />);
    expect(screen.getByText('Power Up ×2')).toBeInTheDocument();
  });

  it('styles buffs and debuffs differently', () => {
    const { container: buff } = render(<EffectChip def={def('block')} stacks={1} />);
    const { container: debuff } = render(<EffectChip def={def('tired')} stacks={1} />);
    expect(buff.querySelector('.chip--buff')).not.toBeNull();
    expect(debuff.querySelector('.chip--debuff')).not.toBeNull();
  });

  it('describes the per-stack rule in its title', () => {
    render(<EffectChip def={def('block')} stacks={1} />);
    expect(screen.getByTitle(/increases block chance by 25%/i)).toBeInTheDocument();
  });

  it('is a button only when it can be clicked', async () => {
    const onClick = vi.fn();
    const { rerender } = render(<EffectChip def={def('block')} stacks={1} onClick={onClick} />);
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledOnce();

    rerender(<EffectChip def={def('block')} stacks={1} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
```

Install the interaction helper: `npm install -D @testing-library/user-event`.

- [ ] **Step 2: Run them and confirm they fail**

Run: `npm test src/ui/components`
Expected: FAIL — cannot resolve `./StatBar` and `./EffectChip`.

- [ ] **Step 3: Write the theme tokens**

Create `src/ui/theme/tokens.css`:

```css
:root {
  --ink: #0f0b07;
  --plate: linear-gradient(180deg, #221a12, #171009);
  --plate-active: linear-gradient(180deg, #302514, #18120a);
  --edge: #4e3d21;
  --edge-bright: #8a6a2f;
  --gold: #c8a45a;
  --gold-bright: #e9c877;
  --gold-pale: #f7e6ae;
  --parchment: #e8dcc0;
  --muted: #8a7852;
  --faint: #7d6d50;
  --leaf: #6b8f3e;
  --leaf-deep: #4d6d2c;
  --blood: #96453c;
  --hp: linear-gradient(180deg, #84ab55, #4d6d2c);
  --hp-low: linear-gradient(180deg, #c46a3a, #8a3f22);
  --charge: linear-gradient(90deg, #c8a45a, #f7e6ae);
  --serif: Georgia, 'Iowan Old Style', 'Times New Roman', serif;
  --track: #0b0806;
}
```

Create `src/ui/theme/base.css`:

```css
@import './tokens.css';

* { box-sizing: border-box; }

html, body, #root { height: 100%; }

body {
  margin: 0;
  font-family: var(--serif);
  color: var(--parchment);
  background:
    radial-gradient(120% 80% at 50% 0%, #1d1710 0%, #100c08 60%, #0a0705 100%) fixed,
    var(--ink);
  -webkit-text-size-adjust: 100%;
}

button {
  font: inherit;
  color: inherit;
  cursor: pointer;
  border: 1px solid var(--edge-bright);
  background: linear-gradient(180deg, #241b12, #191108);
  letter-spacing: 0.05em;
}

button:disabled { opacity: 0.32; cursor: default; }

.screen {
  max-width: 460px;
  margin: 0 auto;
  padding: 14px 12px 28px;
  position: relative;
}

.screen__title {
  font-size: 12px;
  letter-spacing: 0.28em;
  text-transform: uppercase;
  color: var(--gold);
  text-align: center;
}

.screen__subtitle {
  font-size: 10px;
  font-style: italic;
  letter-spacing: 0.14em;
  color: var(--faint);
  text-align: center;
  margin-top: 3px;
}

.section-label {
  font-size: 8px;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--muted);
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 14px 0 6px;
}

.section-label::after {
  content: '';
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, var(--edge), transparent);
}

.bar {
  height: 9px;
  background: var(--track);
  border: 1px solid #3e3119;
  position: relative;
}

.bar--charge { height: 4px; margin-top: 3px; }
.bar__fill { display: block; height: 100%; background: var(--hp); }
.bar--charge .bar__fill { background: var(--charge); }
.bar--low .bar__fill { background: var(--hp-low); }

.vine { position: absolute; pointer-events: none; opacity: 0.55; }
.vine--tl { top: -6px; left: -6px; }
.vine--br { bottom: -6px; right: -6px; transform: rotate(180deg); }

@media (min-width: 900px) {
  .screen { max-width: 920px; }
}
```

Replace the contents of `src/main.tsx` with:

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/theme/base.css';
import App from './ui/App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

Delete `src/App.css`, `src/index.css` and `src/App.tsx` from the Vite template, and create a placeholder `src/ui/App.tsx` so the build resolves — Task 14 replaces it:

```tsx
export default function App() {
  return <div className="screen"><h1 className="screen__title">Relicfighter</h1></div>;
}
```

- [ ] **Step 4: Write the primitives**

Create `src/ui/components/Vine.tsx`:

```tsx
export function Vine({ corner }: { corner: 'tl' | 'br' }) {
  return (
    <svg className={`vine vine--${corner}`} width="86" height="86" viewBox="0 0 86 86" aria-hidden="true">
      <path d="M2 40 C6 20 20 6 40 2" fill="none" stroke="var(--gold)" strokeWidth="1.4" opacity=".85" />
      <path d="M4 30 C14 26 22 16 26 6" fill="none" stroke="var(--edge-bright)" strokeWidth="1" opacity=".7" />
      <ellipse cx="14" cy="19" rx="6" ry="3.2" transform="rotate(-42 14 19)" fill="var(--leaf)" opacity=".7" />
      <ellipse cx="26" cy="10" rx="5.4" ry="2.9" transform="rotate(-28 26 10)" fill="#84ab55" opacity=".6" />
      <ellipse cx="9" cy="31" rx="5" ry="2.7" transform="rotate(-58 9 31)" fill="var(--leaf-deep)" opacity=".65" />
      <circle cx="34" cy="4" r="1.8" fill="var(--gold)" opacity=".8" />
    </svg>
  );
}
```

Create `src/ui/components/StatBar.tsx`:

```tsx
export function StatBar({
  kind, value, max, label,
}: { kind: 'hp' | 'charge'; value: number; max: number; label: string }) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const low = kind === 'hp' && ratio < 0.4;
  const classes = ['bar', kind === 'charge' ? 'bar--charge' : '', low ? 'bar--low' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={classes}
      role="meter"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
    >
      <span className="bar__fill" style={{ width: `${ratio * 100}%` }} />
    </div>
  );
}
```

Create `src/ui/components/EffectChip.css`:

```css
.chip {
  font-size: 8.5px;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  padding: 2px 6px;
  border: 1px solid var(--leaf);
  color: #c3dc95;
  background: rgba(107, 143, 62, 0.13);
  white-space: nowrap;
}

.chip--debuff {
  border-color: var(--blood);
  color: #e6ab9f;
  background: rgba(150, 69, 60, 0.14);
}

.chip--add {
  border-style: dashed;
  border-color: var(--edge);
  color: var(--muted);
  background: none;
}

.chip-row {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  margin-top: 6px;
}
```

Create `src/ui/components/EffectChip.tsx`:

```tsx
import type { EffectDef } from '../../domain/types';
import './EffectChip.css';

export function EffectChip({
  def, stacks, onClick,
}: { def: EffectDef; stacks: number; onClick?: () => void }) {
  const className = `chip chip--${def.kind}`;
  const text = `${def.name} ×${stacks}`;

  if (!onClick) {
    return <span className={className} title={def.perStackText}>{text}</span>;
  }
  return (
    <button type="button" className={className} title={def.perStackText} onClick={onClick}>
      {text}
    </button>
  );
}
```

- [ ] **Step 5: Confirm green**

Run: `npm test src/ui/components && npm run build`
Expected: 8 tests pass; build succeeds.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: add relic theme tokens and shared UI primitives"
```

---

### Task 14: Battle overview screen

**Files:**
- Create: `src/ui/components/UnitPlate.tsx`, `src/ui/components/UnitPlate.css`
- Create: `src/ui/screens/BattleScreen.tsx`, `src/ui/screens/BattleScreen.css`
- Create: `src/ui/App.tsx`
- Test: `src/ui/screens/BattleScreen.test.tsx`

**Interfaces:**
- Consumes: `useBattle` from Task 12; `StatBar`, `EffectChip`, `Vine` from Task 13; `isUltReady` from Task 6.
- Produces:
  - `<UnitPlate combatant onSelect showActions />` — plate with name, role, slot, HP, charge, chips; renders the ability bar when `showActions`.
  - `<BattleScreen />` — both teams, active unit lit, End turn control.
  - `<App />` — renders `BattleProvider` and, for now, `BattleScreen` with a start-battle fallback.

An ability button is disabled while cooling down and shows `ready in N`. The ult button is disabled until charge is full.

- [ ] **Step 1: Write the failing test**

Create `src/ui/screens/BattleScreen.test.tsx`:

```tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteDB } from 'idb';
import { BattleProvider, useBattle } from '../state/BattleProvider';
import { BattleScreen } from './BattleScreen';
import { DB_NAME } from '../../data/storage';

beforeEach(async () => { await deleteDB(DB_NAME); });

function AutoStart() {
  const { state, startBattle } = useBattle();
  if (!state) {
    startBattle('Skirmish', [
      { characterId: 'monkey', team: 'player', slot: 1 },
      { characterId: 'tek-sniper', team: 'player', slot: 2 },
      { characterId: 'void-reaper', team: 'enemy', slot: 1 },
      { characterId: 'ember-dragon', team: 'enemy', slot: 2 },
    ]);
    return null;
  }
  return <BattleScreen />;
}

const renderBattle = () => render(<BattleProvider><AutoStart /></BattleProvider>);

describe('BattleScreen', () => {
  it('lists both teams under their headings', () => {
    renderBattle();
    expect(screen.getByText('Adversaries')).toBeInTheDocument();
    expect(screen.getByText('Your band')).toBeInTheDocument();
    for (const name of ['Monkey', 'Tek Sniper', 'Void Reaper', 'Ember Dragon']) {
      expect(screen.getByRole('button', { name: new RegExp(name) })).toBeInTheDocument();
    }
  });

  it('shows the round and whose turn it is', () => {
    renderBattle();
    expect(screen.getByText('Round 1')).toBeInTheDocument();
    expect(screen.getByText('Monkey moves')).toBeInTheDocument();
  });

  it('shows an ability bar only for the acting unit', () => {
    renderBattle();
    const monkey = screen.getByRole('group', { name: /Monkey/ });
    expect(within(monkey).getByRole('button', { name: /Banana Throw/ })).toBeInTheDocument();
    const sniper = screen.getByRole('group', { name: /Tek Sniper/ });
    expect(within(sniper).queryByRole('button', { name: /Photon Shot/ })).toBeNull();
  });

  it('disables the ult until charge is full', () => {
    renderBattle();
    const monkey = screen.getByRole('group', { name: /Monkey/ });
    expect(within(monkey).getByRole('button', { name: /Banana Minigun/ })).toBeDisabled();
  });

  it('puts an ability on cooldown when used', async () => {
    renderBattle();
    const monkey = screen.getByRole('group', { name: /Monkey/ });
    await userEvent.click(within(monkey).getByRole('button', { name: /Banana Throw/ }));
    expect(within(monkey).getByRole('button', { name: /Banana Throw.*ready in 2/i })).toBeDisabled();
  });

  it('names the next combatant on the end turn control', () => {
    renderBattle();
    expect(screen.getByRole('button', { name: /End turn.*Void Reaper/ })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test src/ui/screens/BattleScreen.test.tsx`
Expected: FAIL — cannot resolve `./BattleScreen`.

- [ ] **Step 3: Implement the plate**

Create `src/ui/components/UnitPlate.css`:

```css
.plate {
  border: 1px solid var(--edge);
  background: var(--plate);
  padding: 7px 8px;
  margin-bottom: 6px;
  position: relative;
  width: 100%;
  text-align: left;
  display: block;
}

.plate::before {
  content: '';
  position: absolute;
  left: 0; top: 0; bottom: 0;
  width: 2px;
  background: var(--accent, var(--edge-bright));
}

.plate--dim { opacity: 0.62; }
.plate--dead { opacity: 0.4; filter: grayscale(0.7); }

.plate--active {
  border-color: var(--gold-bright);
  background: var(--plate-active);
  box-shadow: 0 0 0 1px rgba(233, 200, 119, 0.25), 0 0 20px rgba(233, 200, 119, 0.12);
}

.plate__open {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  text-align: left;
}

.plate__top { display: flex; justify-content: space-between; align-items: baseline; }
.plate__name { font-size: 12.5px; letter-spacing: 0.09em; text-transform: uppercase; color: var(--accent, var(--gold-bright)); }
.plate__hp { font-size: 10px; color: #b5a684; font-variant-numeric: tabular-nums; }
.plate__role { font-size: 8.5px; font-style: italic; color: var(--faint); margin-top: 1px; }

.plate__actions { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-top: 8px; }
.plate__action { font-size: 9.5px; padding: 7px 3px; text-align: center; color: #dccba0; }
.plate__action--ult {
  grid-column: 1 / -1;
  border-color: var(--gold-bright);
  color: #1a1208;
  background: linear-gradient(180deg, var(--gold-pale), var(--gold));
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}
```

Create `src/ui/components/UnitPlate.tsx`:

```tsx
import type { CSSProperties } from 'react';
import type { Combatant } from '../../domain/types';
import { useBattle } from '../state/BattleProvider';
import { isUltReady } from '../../domain/charge';
import { StatBar } from './StatBar';
import { EffectChip } from './EffectChip';
import './UnitPlate.css';

export function UnitPlate({
  combatant, active, showActions, onSelect,
}: {
  combatant: Combatant;
  active: boolean;
  showActions: boolean;
  onSelect: (id: string) => void;
}) {
  const { registry, dispatch } = useBattle();
  const character = registry.character(combatant.characterId);

  const classes = [
    'plate',
    active ? 'plate--active' : 'plate--dim',
    combatant.alive ? '' : 'plate--dead',
  ].filter(Boolean).join(' ');

  return (
    <div
      className={classes}
      role="group"
      aria-label={`${character.name}, ${combatant.hp} of ${combatant.maxHp} HP`}
      style={{ '--accent': character.accentColor } as CSSProperties}
    >
      <button type="button" className="plate__open" onClick={() => onSelect(combatant.id)}>
        <span className="plate__top">
          <span className="plate__name">{active ? '◆ ' : ''}{character.name}</span>
          <span className="plate__hp">{combatant.hp} / {combatant.maxHp}</span>
        </span>
        <span className="plate__role">{character.role} · slot {combatant.slot}</span>
      </button>

      <StatBar kind="hp" value={combatant.hp} max={combatant.maxHp} label={`${character.name} vitality`} />
      <StatBar kind="charge" value={combatant.ultCharge} max={combatant.ultMax} label={`${character.name} charge`} />

      <div className="chip-row">
        {combatant.effects.map((e) => (
          <EffectChip
            key={`${e.effectId}-${e.casterId ?? 'none'}`}
            def={registry.effect(e.effectId)}
            stacks={e.stacks}
          />
        ))}
      </div>

      {showActions && (
        <div className="plate__actions">
          {character.abilities.map((ability) => {
            const cooling = (combatant.cooldowns[ability.id] ?? 0) > 0;
            const ult = ability.kind === 'ult';
            const disabled = cooling || (ult && !isUltReady(combatant));
            const suffix = cooling
              ? ` · ready in ${combatant.cooldowns[ability.id]}`
              : ability.damage !== null ? ` · ${ability.damage}` : '';

            return (
              <button
                key={ability.id}
                type="button"
                className={`plate__action${ult ? ' plate__action--ult' : ''}`}
                disabled={disabled}
                onClick={() => dispatch({ type: 'useAbility', combatantId: combatant.id, abilityId: ability.id })}
              >
                {ability.name}{suffix}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Implement the screen and app shell**

Create `src/ui/screens/BattleScreen.css`:

```css
.battle__end-turn {
  width: 100%;
  margin-top: 10px;
  padding: 10px;
  font-size: 10px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--gold-bright);
  border-color: var(--edge-bright);
  background: linear-gradient(180deg, rgba(233, 200, 119, 0.14), rgba(233, 200, 119, 0.04));
}

.battle__history { display: flex; gap: 6px; margin-top: 8px; }
.battle__history button { flex: 1; padding: 7px; font-size: 9px; letter-spacing: 0.14em; text-transform: uppercase; }
```

Create `src/ui/screens/BattleScreen.tsx`:

```tsx
import { useState } from 'react';
import { useBattle } from '../state/BattleProvider';
import { UnitPlate } from '../components/UnitPlate';
import { Vine } from '../components/Vine';
import { nextTurn } from '../../domain/turnOrder';
import type { TeamId } from '../../domain/types';
import './BattleScreen.css';

export function BattleScreen() {
  const { state, registry, active, dispatch, undo, redo, canUndo, canRedo } = useBattle();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (!state || !active) return null;

  const activeName = registry.character(active.characterId).name;
  const upNext = nextTurn(state.combatants, state.activeId).id;
  const upNextName = upNext
    ? registry.character(state.combatants.find((c) => c.id === upNext)!.characterId).name
    : '—';

  const team = (id: TeamId) =>
    state.combatants.filter((c) => c.team === id).sort((a, b) => a.slot - b.slot);

  const plates = (id: TeamId) =>
    team(id).map((c) => (
      <UnitPlate
        key={c.id}
        combatant={c}
        active={c.id === state.activeId}
        showActions={c.id === state.activeId}
        onSelect={setSelectedId}
      />
    ));

  return (
    <div className="screen">
      <Vine corner="tl" />
      <h1 className="screen__title">Round {state.round}</h1>
      <p className="screen__subtitle">{activeName} moves</p>

      <p className="section-label">Adversaries</p>
      {plates('enemy')}

      <p className="section-label">Your band</p>
      {plates('player')}

      <button
        type="button"
        className="battle__end-turn"
        onClick={() => dispatch({ type: 'endTurn', steps: [] })}
      >
        End turn ▸ {upNextName}
      </button>

      <div className="battle__history">
        <button type="button" onClick={undo} disabled={!canUndo}>Undo</button>
        <button type="button" onClick={redo} disabled={!canRedo}>Redo</button>
      </div>

      {selectedId && <p className="screen__subtitle">Selected: {selectedId}</p>}
    </div>
  );
}
```

Create `src/ui/App.tsx`:

```tsx
import { BattleProvider, useBattle } from './state/BattleProvider';
import { BattleScreen } from './screens/BattleScreen';

function Shell() {
  const { state } = useBattle();
  if (!state) return <div className="screen"><p className="screen__subtitle">No battle in progress.</p></div>;
  return <BattleScreen />;
}

export default function App() {
  return (
    <BattleProvider>
      <Shell />
    </BattleProvider>
  );
}
```

- [ ] **Step 5: Confirm green**

Run: `npm test src/ui/screens/BattleScreen.test.tsx && npm run build`
Expected: 6 tests pass; build succeeds.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: add the battle overview screen with unit plates and ability bar"
```

---

### Task 15: Unit detail sheet

**Files:**
- Create: `src/ui/screens/DetailSheet.tsx`, `src/ui/screens/DetailSheet.css`
- Modify: `src/ui/screens/BattleScreen.tsx` (replace the `selectedId` placeholder paragraph with the sheet)
- Test: `src/ui/screens/DetailSheet.test.tsx`

**Interfaces:**
- Consumes: `useBattle` from Task 12; `StatBar`, `EffectChip` from Task 13.
- Produces: `<DetailSheet combatantId onClose />`.

Behaviour: HP stepper dispatches `damage` or `heal` (never `setHp`, so the log reads naturally); tapping an active effect chip decays one stack; the add control appends the chosen effect at one stack; a defeated unit shows a Revive control that dispatches `setAlive` at 1 HP.

- [ ] **Step 1: Write the failing test**

Create `src/ui/screens/DetailSheet.test.tsx`:

```tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteDB } from 'idb';
import { BattleProvider, useBattle } from '../state/BattleProvider';
import { DetailSheet } from './DetailSheet';
import { DB_NAME } from '../../data/storage';

beforeEach(async () => { await deleteDB(DB_NAME); });

function Harness({ id = 'p1' }: { id?: string }) {
  const { state, startBattle } = useBattle();
  if (!state) {
    startBattle('Skirmish', [
      { characterId: 'monkey', team: 'player', slot: 1 },
      { characterId: 'void-reaper', team: 'enemy', slot: 1 },
    ]);
    return null;
  }
  return <DetailSheet combatantId={id} onClose={() => {}} />;
}

const renderSheet = (id?: string) => render(<BattleProvider><Harness id={id} /></BattleProvider>);

describe('DetailSheet', () => {
  it('shows the character crest, HP and charge', () => {
    renderSheet();
    expect(screen.getByRole('heading', { name: 'Monkey' })).toBeInTheDocument();
    expect(screen.getByText('120 / 120')).toBeInTheDocument();
    expect(screen.getByText('25 / 100')).toBeInTheDocument();
  });

  it('subtracts HP with the stepper', async () => {
    renderSheet();
    await userEvent.click(screen.getByRole('button', { name: 'Damage 5' }));
    expect(screen.getByText('115 / 120')).toBeInTheDocument();
  });

  it('heals with the stepper and never exceeds max HP', async () => {
    renderSheet();
    await userEvent.click(screen.getByRole('button', { name: 'Heal 5' }));
    expect(screen.getByText('120 / 120')).toBeInTheDocument();
  });

  it('adds an effect at one stack', async () => {
    renderSheet();
    await userEvent.selectOptions(screen.getByLabelText('Add effect'), 'block');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Block ×1')).toBeInTheDocument();
  });

  it('decays a stack when its chip is tapped', async () => {
    renderSheet();
    await userEvent.selectOptions(screen.getByLabelText('Add effect'), 'block');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Block ×2')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Block ×2' }));
    expect(screen.getByText('Block ×1')).toBeInTheDocument();
  });

  it('lists abilities with their descriptions and the passive', () => {
    renderSheet();
    expect(screen.getByText('Banana Throw')).toBeInTheDocument();
    expect(screen.getByText(/Applies Slippery x2\. Cooldown 2\./)).toBeInTheDocument();
    expect(screen.getByText(/Camouflage Instinct/)).toBeInTheDocument();
  });

  it('offers a revive control only for a defeated unit', async () => {
    renderSheet();
    expect(screen.queryByRole('button', { name: 'Revive' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Damage 5' }));
    for (let i = 0; i < 23; i++) {
      await userEvent.click(screen.getByRole('button', { name: 'Damage 5' }));
    }
    expect(screen.getByText('0 / 120')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Revive' })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test src/ui/screens/DetailSheet.test.tsx`
Expected: FAIL — cannot resolve `./DetailSheet`.

- [ ] **Step 3: Implement**

Create `src/ui/screens/DetailSheet.css`:

```css
.sheet {
  position: fixed;
  left: 0; right: 0; bottom: 0;
  max-height: 88vh;
  overflow-y: auto;
  border-top: 2px solid var(--edge-bright);
  background: radial-gradient(120% 60% at 50% 0%, #221a10 0%, #120d08 70%);
  padding: 0 14px 18px;
  z-index: 10;
}

.sheet__grip { width: 44px; height: 3px; background: var(--edge); margin: 8px auto 10px; }
.sheet__crest { text-align: center; padding-bottom: 10px; border-bottom: 1px solid var(--edge); }
.sheet__name { font-size: 17px; letter-spacing: 0.13em; text-transform: uppercase; color: var(--gold-bright); margin: 0; }
.sheet__role { font-size: 9px; font-style: italic; color: var(--muted); margin-top: 3px; }

.sheet__stat {
  display: flex; justify-content: space-between;
  font-size: 9px; letter-spacing: 0.1em; text-transform: uppercase;
  color: var(--muted); margin-top: 12px;
}

.sheet__stepper { display: flex; align-items: center; gap: 7px; margin-top: 6px; }
.sheet__stepper button { width: 34px; height: 30px; font-size: 11px; }
.sheet__stepper-value { flex: 1; text-align: center; font-size: 16px; font-variant-numeric: tabular-nums; }

.sheet__add { display: flex; gap: 6px; margin-top: 6px; }
.sheet__add select { flex: 1; background: #1c1510; color: var(--parchment); border: 1px solid var(--edge); font: inherit; font-size: 11px; padding: 5px; }

.sheet__ability { border: 1px solid var(--edge); padding: 7px 8px; margin-top: 5px; background: rgba(28, 21, 14, 0.7); }
.sheet__ability--ult { border-color: var(--gold-bright); }
.sheet__ability-top { display: flex; justify-content: space-between; font-size: 10.5px; letter-spacing: 0.07em; text-transform: uppercase; color: #dccba0; }
.sheet__ability-text { font-size: 9px; color: var(--muted); font-style: italic; margin-top: 3px; line-height: 1.45; }
.sheet__passive { font-size: 9px; color: var(--faint); font-style: italic; line-height: 1.5; margin-top: 10px; border-top: 1px solid #3a2e18; padding-top: 8px; }
.sheet__close { width: 100%; margin-top: 12px; padding: 9px; font-size: 10px; letter-spacing: 0.2em; text-transform: uppercase; }
```

Create `src/ui/screens/DetailSheet.tsx`:

```tsx
import { useState } from 'react';
import { useBattle } from '../state/BattleProvider';
import { StatBar } from '../components/StatBar';
import { EffectChip } from '../components/EffectChip';
import './DetailSheet.css';

export function DetailSheet({ combatantId, onClose }: { combatantId: string; onClose: () => void }) {
  const { state, registry, dispatch } = useBattle();
  const [pendingEffect, setPendingEffect] = useState(registry.effects[0]!.id);

  const combatant = state?.combatants.find((c) => c.id === combatantId);
  if (!combatant) return null;
  const character = registry.character(combatant.characterId);

  const nudge = (amount: number) =>
    dispatch(amount < 0
      ? { type: 'damage', combatantId, amount: -amount }
      : { type: 'heal', combatantId, amount });

  return (
    <aside className="sheet" aria-label={`${character.name} detail`}>
      <div className="sheet__grip" />
      <div className="sheet__crest">
        <h2 className="sheet__name">{character.name}</h2>
        <p className="sheet__role">{character.role} · slot {combatant.slot}</p>
      </div>

      <div className="sheet__stat"><span>Vitality</span><span>{combatant.hp} / {combatant.maxHp}</span></div>
      <StatBar kind="hp" value={combatant.hp} max={combatant.maxHp} label="Vitality" />
      <div className="sheet__stepper">
        <button type="button" aria-label="Damage 5" onClick={() => nudge(-5)}>−5</button>
        <button type="button" aria-label="Damage 1" onClick={() => nudge(-1)}>−1</button>
        <span className="sheet__stepper-value">{combatant.hp}</span>
        <button type="button" aria-label="Heal 1" onClick={() => nudge(1)}>+1</button>
        <button type="button" aria-label="Heal 5" onClick={() => nudge(5)}>+5</button>
      </div>

      {!combatant.alive && (
        <button
          type="button"
          onClick={() => dispatch({ type: 'setAlive', combatantId, alive: true, hp: 1 })}
        >
          Revive
        </button>
      )}

      <div className="sheet__stat">
        <span>Relic charge</span>
        <span>{combatant.ultCharge} / {combatant.ultMax}</span>
      </div>
      <StatBar kind="charge" value={combatant.ultCharge} max={combatant.ultMax} label="Relic charge" />

      <div className="sheet__stat"><span>Marks &amp; boons</span><span>tap a chip to remove one stack</span></div>
      <div className="chip-row">
        {combatant.effects.map((e) => (
          <EffectChip
            key={`${e.effectId}-${e.casterId ?? 'none'}`}
            def={registry.effect(e.effectId)}
            stacks={e.stacks}
            onClick={() => dispatch({
              type: 'setEffectStacks',
              combatantId,
              effectId: e.effectId,
              casterId: e.casterId,
              stacks: e.stacks - 1,
            })}
          />
        ))}
      </div>

      <div className="sheet__add">
        <label className="sheet__stat" htmlFor="add-effect">Add effect</label>
        <select id="add-effect" value={pendingEffect} onChange={(e) => setPendingEffect(e.target.value)}>
          {registry.effects.map((def) => (
            <option key={def.id} value={def.id}>{def.name}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => dispatch({
            type: 'addEffect', combatantId, effectId: pendingEffect, stacks: 1, casterId: state!.activeId,
          })}
        >
          Add
        </button>
      </div>

      <div className="sheet__stat"><span>Actions</span><span /></div>
      {character.abilities.map((ability) => {
        const cooling = combatant.cooldowns[ability.id] ?? 0;
        return (
          <div key={ability.id} className={`sheet__ability${ability.kind === 'ult' ? ' sheet__ability--ult' : ''}`}>
            <div className="sheet__ability-top">
              <span>{ability.name}</span>
              <span>{cooling > 0 ? `ready in ${cooling}` : ability.damage !== null ? `${ability.damage} dmg` : '—'}</span>
            </div>
            <p className="sheet__ability-text">{ability.description}</p>
          </div>
        );
      })}

      <p className="sheet__passive">Passive · {character.passiveText}</p>
      {character.deploymentText && <p className="sheet__passive">Deployment · {character.deploymentText}</p>}

      <button type="button" className="sheet__close" onClick={onClose}>Close</button>
    </aside>
  );
}
```

- [ ] **Step 4: Wire it into the battle screen**

In `src/ui/screens/BattleScreen.tsx`, import `DetailSheet` and replace

```tsx
      {selectedId && <p className="screen__subtitle">Selected: {selectedId}</p>}
```

with

```tsx
      {selectedId && <DetailSheet combatantId={selectedId} onClose={() => setSelectedId(null)} />}
```

- [ ] **Step 5: Confirm green**

Run: `npm test src/ui && npm run build`
Expected: all UI tests pass; build succeeds.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: add the unit detail sheet with HP stepper and effect editing"
```

---

### Task 16: Turn-start confirm sheet

**Files:**
- Create: `src/ui/screens/TurnStartSheet.tsx`
- Modify: `src/ui/screens/BattleScreen.tsx` (End turn opens the sheet rather than dispatching immediately)
- Test: `src/ui/screens/TurnStartSheet.test.tsx`

**Interfaces:**
- Consumes: `proposeTurnStart`, `TurnStartStep` from Task 7; `useBattle` from Task 12.
- Produces: `<TurnStartSheet onDone />` — proposes steps for the combatant whose turn is beginning (the one *after* the current actor), each with a checkbox, and dispatches `endTurn` with only the checked steps.

- [ ] **Step 1: Write the failing test**

Create `src/ui/screens/TurnStartSheet.test.tsx`:

```tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteDB } from 'idb';
import { BattleProvider, useBattle } from '../state/BattleProvider';
import { BattleScreen } from './BattleScreen';
import { DB_NAME } from '../../data/storage';

beforeEach(async () => { await deleteDB(DB_NAME); });

function Harness() {
  const { state, startBattle, dispatch } = useBattle();
  if (!state) {
    startBattle('Skirmish', [
      { characterId: 'monkey', team: 'player', slot: 1 },
      { characterId: 'void-reaper', team: 'enemy', slot: 1 },
    ]);
    return null;
  }
  return (
    <>
      <button type="button" onClick={() => dispatch({
        type: 'addEffect', combatantId: 'e1', effectId: 'slippery', stacks: 2, casterId: 'p1',
      })}>
        seed
      </button>
      <BattleScreen />
    </>
  );
}

const renderBattle = () => render(<BattleProvider><Harness /></BattleProvider>);

describe('TurnStartSheet', () => {
  it('proposes decay for the combatant whose turn is beginning', async () => {
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: 'seed' }));
    await userEvent.click(screen.getByRole('button', { name: /End turn/ }));

    expect(screen.getByRole('dialog', { name: /turn begins/i })).toBeInTheDocument();
    expect(screen.getByLabelText('Slippery ×2 → ×1')).toBeChecked();
  });

  it('applies only the checked steps', async () => {
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: 'seed' }));
    await userEvent.click(screen.getByRole('button', { name: /End turn/ }));
    await userEvent.click(screen.getByLabelText('Slippery ×2 → ×1'));
    await userEvent.click(screen.getByRole('button', { name: 'Begin turn' }));

    expect(screen.getByText('Slippery ×2')).toBeInTheDocument();
    expect(screen.getByText('Void Reaper moves')).toBeInTheDocument();
  });

  it('applies every step when confirmed untouched', async () => {
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: 'seed' }));
    await userEvent.click(screen.getByRole('button', { name: /End turn/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Begin turn' }));

    expect(screen.getByText('Slippery ×1')).toBeInTheDocument();
  });

  it('hands over with nothing to confirm when there is nothing pending', async () => {
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: /End turn/ }));
    expect(screen.getByText(/Nothing to resolve/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Begin turn' }));
    expect(screen.getByText('Void Reaper moves')).toBeInTheDocument();
  });

  it('can be dismissed without ending the turn', async () => {
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: /End turn/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Monkey moves')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test src/ui/screens/TurnStartSheet.test.tsx`
Expected: FAIL — cannot resolve `./TurnStartSheet`.

- [ ] **Step 3: Implement**

Create `src/ui/screens/TurnStartSheet.tsx`:

```tsx
import { useMemo, useState } from 'react';
import { useBattle } from '../state/BattleProvider';
import { proposeTurnStart } from '../../domain/turnStart';
import { nextTurn } from '../../domain/turnOrder';
import './DetailSheet.css';

export function TurnStartSheet({ onDone }: { onDone: () => void }) {
  const { state, registry, dispatch } = useBattle();

  const upNextId = state ? nextTurn(state.combatants, state.activeId).id : null;
  const steps = useMemo(
    () => (state && upNextId ? proposeTurnStart(state, upNextId, registry) : []),
    [state, upNextId, registry],
  );
  const [skipped, setSkipped] = useState<Set<number>>(new Set());

  if (!state) return null;

  const upNextName = upNextId
    ? registry.character(state.combatants.find((c) => c.id === upNextId)!.characterId).name
    : '—';

  const toggle = (index: number) =>
    setSkipped((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index); else next.add(index);
      return next;
    });

  const confirm = () => {
    dispatch({ type: 'endTurn', steps: steps.filter((_, i) => !skipped.has(i)) });
    onDone();
  };

  return (
    <aside className="sheet" role="dialog" aria-label={`${upNextName}'s turn begins`}>
      <div className="sheet__grip" />
      <div className="sheet__crest">
        <h2 className="sheet__name">{upNextName}</h2>
        <p className="sheet__role">Turn begins — confirm what resolves</p>
      </div>

      {steps.length === 0 ? (
        <p className="sheet__passive">Nothing to resolve.</p>
      ) : (
        <ul className="sheet__steps">
          {steps.map((step, index) => (
            <li key={`${step.kind}-${index}`} className="sheet__ability">
              <label className="sheet__ability-top">
                <input
                  type="checkbox"
                  checked={!skipped.has(index)}
                  onChange={() => toggle(index)}
                />
                {step.label}
              </label>
            </li>
          ))}
        </ul>
      )}

      <button type="button" className="sheet__close" onClick={confirm}>Begin turn</button>
      <button type="button" className="sheet__close" onClick={onDone}>Cancel</button>
    </aside>
  );
}
```

- [ ] **Step 4: Wire it into the battle screen**

In `src/ui/screens/BattleScreen.tsx`: import `TurnStartSheet`, add `const [endingTurn, setEndingTurn] = useState(false);`, change the End turn handler from `onClick={() => dispatch({ type: 'endTurn', steps: [] })}` to `onClick={() => setEndingTurn(true)}`, and render below the sheet:

```tsx
      {endingTurn && <TurnStartSheet onDone={() => setEndingTurn(false)} />}
```

`BattleScreen` no longer dispatches directly, so drop `dispatch` from its `useBattle()` destructure — the plates and sheets each call `useBattle()` themselves, and an unused local fails the build under `noUnusedLocals`.

- [ ] **Step 5: Confirm green**

Run: `npm test src/ui && npm run build`
Expected: all UI tests pass; build succeeds.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: confirm turn-start effects before handing over the turn"
```

---

### Task 17: Setup, log and saves screens

**Files:**
- Create: `src/ui/screens/SetupScreen.tsx`, `src/ui/screens/LogScreen.tsx`, `src/ui/screens/SavesScreen.tsx`, `src/ui/screens/Nav.css`
- Modify: `src/ui/App.tsx` (view switching), `src/ui/screens/BattleScreen.tsx` (no change needed beyond existing exports)
- Test: `src/ui/screens/SetupScreen.test.tsx`, `src/ui/App.test.tsx`

**Interfaces:**
- Consumes: `useBattle` from Task 12; `listSaves`, `deleteSave` from Task 11.
- Produces:
  - `<SetupScreen onStarted />` — team sizes 1–3 a side, a character select per slot, a battle name, Begin.
  - `<LogScreen />` — entries newest first, each showing round and text.
  - `<SavesScreen onOpened />` — saved battles with Load and Delete (Delete confirms first).
  - `<App />` — nav across Battle / Log / Saves, falling back to `SetupScreen` when no battle exists.

- [ ] **Step 1: Write the failing tests**

Create `src/ui/screens/SetupScreen.test.tsx`:

```tsx
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteDB } from 'idb';
import { BattleProvider } from '../state/BattleProvider';
import { SetupScreen } from './SetupScreen';
import { DB_NAME } from '../../data/storage';

beforeEach(async () => { await deleteDB(DB_NAME); });

const renderSetup = (onStarted = vi.fn()) => {
  render(<BattleProvider><SetupScreen onStarted={onStarted} /></BattleProvider>);
  return onStarted;
};

describe('SetupScreen', () => {
  it('defaults to two combatants a side', () => {
    renderSetup();
    expect(screen.getAllByLabelText(/Your band slot/)).toHaveLength(2);
    expect(screen.getAllByLabelText(/Adversaries slot/)).toHaveLength(2);
  });

  it('adds and removes slots', async () => {
    renderSetup();
    await userEvent.click(screen.getByRole('button', { name: 'Add ally' }));
    expect(screen.getAllByLabelText(/Your band slot/)).toHaveLength(3);
    await userEvent.click(screen.getByRole('button', { name: 'Remove ally' }));
    expect(screen.getAllByLabelText(/Your band slot/)).toHaveLength(2);
  });

  it('will not go below one combatant a side', async () => {
    renderSetup();
    await userEvent.click(screen.getByRole('button', { name: 'Remove ally' }));
    expect(screen.getByRole('button', { name: 'Remove ally' })).toBeDisabled();
  });

  it('starts a battle with the chosen characters', async () => {
    const onStarted = renderSetup();
    await userEvent.selectOptions(screen.getByLabelText('Your band slot 1'), 'kai');
    await userEvent.clear(screen.getByLabelText('Battle name'));
    await userEvent.type(screen.getByLabelText('Battle name'), 'Ruins duel');
    await userEvent.click(screen.getByRole('button', { name: 'Begin battle' }));
    expect(onStarted).toHaveBeenCalledOnce();
  });
});
```

Create `src/ui/App.test.tsx`:

```tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteDB } from 'idb';
import App from './App';
import { DB_NAME } from '../data/storage';

beforeEach(async () => { await deleteDB(DB_NAME); });

const beginBattle = async () => {
  render(<App />);
  await userEvent.click(await screen.findByRole('button', { name: 'Begin battle' }));
};

describe('App', () => {
  it('opens on setup when there is no battle', async () => {
    render(<App />);
    expect(await screen.findByRole('button', { name: 'Begin battle' })).toBeInTheDocument();
  });

  it('shows the battle after setup', async () => {
    await beginBattle();
    expect(screen.getByText('Round 1')).toBeInTheDocument();
  });

  it('switches to the log and back', async () => {
    await beginBattle();
    await userEvent.click(screen.getByRole('button', { name: 'Log' }));
    expect(screen.getByText(/No entries yet/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Battle' }));
    expect(screen.getByText('Round 1')).toBeInTheDocument();
  });

  it('records actions in the log newest first', async () => {
    await beginBattle();
    await userEvent.click(screen.getByRole('button', { name: /Banana Throw/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Log' }));
    expect(screen.getByText('Monkey uses Banana Throw')).toBeInTheDocument();
  });

  it('lists the battle under saves', async () => {
    await beginBattle();
    await userEvent.click(screen.getByRole('button', { name: 'Saves' }));
    expect(await screen.findByText(/Skirmish/)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run them and confirm they fail**

Run: `npm test src/ui/screens/SetupScreen.test.tsx src/ui/App.test.tsx`
Expected: FAIL — cannot resolve `./SetupScreen`.

- [ ] **Step 3: Implement the setup screen**

Create `src/ui/screens/SetupScreen.tsx`:

```tsx
import { useState } from 'react';
import { useBattle } from '../state/BattleProvider';
import { Vine } from '../components/Vine';
import type { TeamId } from '../../domain/types';
import type { CombatantPick } from '../../domain/setup';

const DEFAULTS: Record<TeamId, string[]> = {
  player: ['monkey', 'tek-sniper'],
  enemy: ['void-reaper', 'ember-dragon'],
};

const TEAM_LABEL: Record<TeamId, string> = { player: 'Your band', enemy: 'Adversaries' };

export function SetupScreen({ onStarted }: { onStarted: () => void }) {
  const { registry, startBattle } = useBattle();
  const [name, setName] = useState('Skirmish');
  const [roster, setRoster] = useState<Record<TeamId, string[]>>(DEFAULTS);

  const resize = (team: TeamId, delta: number) =>
    setRoster((current) => {
      const next = [...current[team]];
      if (delta > 0 && next.length < 3) next.push(registry.characters[next.length % registry.characters.length]!.id);
      if (delta < 0 && next.length > 1) next.pop();
      return { ...current, [team]: next };
    });

  const choose = (team: TeamId, index: number, characterId: string) =>
    setRoster((current) => ({
      ...current,
      [team]: current[team].map((existing, i) => (i === index ? characterId : existing)),
    }));

  const begin = () => {
    const picks: CombatantPick[] = (['player', 'enemy'] as TeamId[]).flatMap((team) =>
      roster[team].map((characterId, index) => ({ characterId, team, slot: index + 1 })));
    startBattle(name.trim() || 'Skirmish', picks);
    onStarted();
  };

  return (
    <div className="screen">
      <Vine corner="tl" />
      <h1 className="screen__title">New battle</h1>
      <p className="screen__subtitle">Choose the combatants and their slots</p>

      <p className="section-label">Battle</p>
      <label className="sheet__stat" htmlFor="battle-name">Battle name</label>
      <input
        id="battle-name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        style={{ width: '100%', background: '#1c1510', color: 'var(--parchment)', border: '1px solid var(--edge)', font: 'inherit', padding: '6px' }}
      />

      {(['player', 'enemy'] as TeamId[]).map((team) => (
        <div key={team}>
          <p className="section-label">{TEAM_LABEL[team]}</p>
          {roster[team].map((characterId, index) => (
            <div key={index} className="sheet__add">
              <label className="sheet__stat" htmlFor={`${team}-${index}`}>
                {TEAM_LABEL[team]} slot {index + 1}
              </label>
              <select
                id={`${team}-${index}`}
                value={characterId}
                onChange={(e) => choose(team, index, e.target.value)}
              >
                {registry.characters.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          ))}
          <div className="battle__history">
            <button type="button" disabled={roster[team].length >= 3} onClick={() => resize(team, 1)}>
              {team === 'player' ? 'Add ally' : 'Add adversary'}
            </button>
            <button type="button" disabled={roster[team].length <= 1} onClick={() => resize(team, -1)}>
              {team === 'player' ? 'Remove ally' : 'Remove adversary'}
            </button>
          </div>
        </div>
      ))}

      <button type="button" className="battle__end-turn" onClick={begin}>Begin battle</button>
    </div>
  );
}
```

- [ ] **Step 4: Implement the log and saves screens**

Create `src/ui/screens/LogScreen.tsx`:

```tsx
import { useBattle } from '../state/BattleProvider';

export function LogScreen() {
  const { log } = useBattle();

  return (
    <div className="screen">
      <h1 className="screen__title">Battle log</h1>
      <p className="screen__subtitle">Newest first</p>
      {log.length === 0 ? (
        <p className="sheet__passive">No entries yet.</p>
      ) : (
        <ol className="log">
          {[...log].reverse().map((entry) => (
            <li key={entry.index} className="sheet__ability">
              <div className="sheet__ability-top">
                <span>{entry.text}</span>
                <span>Round {entry.round}</span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
```

Create `src/ui/screens/SavesScreen.tsx`:

```tsx
import { useCallback, useEffect, useState } from 'react';
import { useBattle } from '../state/BattleProvider';
import { deleteSave, listSaves, type SaveSummary } from '../../data/storage';

export function SavesScreen({ onOpened }: { onOpened: () => void }) {
  const { loadBattle } = useBattle();
  const [saves, setSaves] = useState<SaveSummary[]>([]);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const refresh = useCallback(async () => setSaves(await listSaves()), []);
  useEffect(() => { void refresh(); }, [refresh]);

  return (
    <div className="screen">
      <h1 className="screen__title">Saved battles</h1>
      <p className="screen__subtitle">Stored on this device only</p>

      {saves.length === 0 && <p className="sheet__passive">Nothing saved yet.</p>}

      {saves.map((save) => (
        <div key={save.id} className="sheet__ability">
          <div className="sheet__ability-top">
            <span>{save.name}</span>
            <span>Round {save.round}</span>
          </div>
          <div className="battle__history">
            <button type="button" onClick={() => { void loadBattle(save.id).then(onOpened); }}>Load</button>
            {confirmingId === save.id ? (
              <button
                type="button"
                onClick={() => { void deleteSave(save.id).then(refresh); setConfirmingId(null); }}
              >
                Confirm delete
              </button>
            ) : (
              <button type="button" onClick={() => setConfirmingId(save.id)}>Delete</button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
```

Create `src/ui/screens/Nav.css`:

```css
.nav {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  gap: 4px;
  padding: 6px;
  background: rgba(10, 7, 5, 0.92);
  border-bottom: 1px solid var(--edge);
}

.nav button {
  flex: 1;
  padding: 7px;
  font-size: 9px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.nav button[aria-current='page'] {
  border-color: var(--gold-bright);
  color: var(--gold-bright);
}
```

- [ ] **Step 5: Wire up the app shell**

Replace `src/ui/App.tsx`:

```tsx
import { useState } from 'react';
import { BattleProvider, useBattle } from './state/BattleProvider';
import { BattleScreen } from './screens/BattleScreen';
import { SetupScreen } from './screens/SetupScreen';
import { LogScreen } from './screens/LogScreen';
import { SavesScreen } from './screens/SavesScreen';
import './screens/Nav.css';

type View = 'battle' | 'log' | 'saves';

function Shell() {
  const { state } = useBattle();
  const [view, setView] = useState<View>('battle');

  if (!state) return <SetupScreen onStarted={() => setView('battle')} />;

  return (
    <>
      <nav className="nav">
        {(['battle', 'log', 'saves'] as View[]).map((target) => (
          <button
            key={target}
            type="button"
            aria-current={view === target ? 'page' : undefined}
            onClick={() => setView(target)}
          >
            {target === 'battle' ? 'Battle' : target === 'log' ? 'Log' : 'Saves'}
          </button>
        ))}
      </nav>

      {view === 'battle' && <BattleScreen />}
      {view === 'log' && <LogScreen />}
      {view === 'saves' && <SavesScreen onOpened={() => setView('battle')} />}
    </>
  );
}

export default function App() {
  return (
    <BattleProvider>
      <Shell />
    </BattleProvider>
  );
}
```

- [ ] **Step 6: Confirm green**

Run: `npm test && npm run build`
Expected: every test passes; build succeeds.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: add setup, log and saves screens with app navigation"
```

---

### Task 18: Installable offline app

**Files:**
- Create: `public/icon.svg`, `README.md`
- Modify: `vite.config.ts`, `index.html`
- Test: `src/ui/offline.test.ts`

**Interfaces:**
- Consumes: the finished app.
- Produces: a service worker and web manifest via `vite-plugin-pwa`, so the app installs on Android and Windows and runs with no network.

- [ ] **Step 1: Write the failing test**

Create `src/ui/offline.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

describe('offline readiness', () => {
  it('registers the PWA plugin with a manifest', () => {
    const config = readFileSync('vite.config.ts', 'utf8');
    expect(config).toContain('vite-plugin-pwa');
    expect(config).toContain('Relicfighter');
  });

  it('loads no external resources', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).not.toMatch(/https?:\/\//);
  });

  it('ships an app icon', () => {
    expect(readFileSync('public/icon.svg', 'utf8')).toContain('<svg');
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test src/ui/offline.test.ts`
Expected: FAIL — `vite.config.ts` has no PWA plugin.

- [ ] **Step 3: Install and configure the plugin**

Run: `npm install -D vite-plugin-pwa`

Replace `vite.config.ts`:

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Relicfighter Card Tracker',
        short_name: 'Relicfighter',
        description: 'Battle tracker for the Relicfighter card game.',
        theme_color: '#14100c',
        background_color: '#0a0705',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    globals: true,
  },
});
```

- [ ] **Step 4: Add the icon and clean the HTML**

Create `public/icon.svg`:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#14100c"/>
  <rect x="34" y="34" width="444" height="444" fill="none" stroke="#8a6a2f" stroke-width="10"/>
  <rect x="52" y="52" width="408" height="408" fill="none" stroke="#c8a45a" stroke-width="4"/>
  <path d="M120 400 C120 300 180 220 256 190 C332 220 392 300 392 400" fill="none" stroke="#c8a45a" stroke-width="14"/>
  <ellipse cx="180" cy="286" rx="44" ry="22" transform="rotate(-40 180 286)" fill="#6b8f3e"/>
  <ellipse cx="332" cy="286" rx="44" ry="22" transform="rotate(40 332 286)" fill="#4d6d2c"/>
  <circle cx="256" cy="150" r="34" fill="none" stroke="#e9c877" stroke-width="12"/>
  <circle cx="256" cy="150" r="10" fill="#f7e6ae"/>
</svg>
```

In `index.html`, set `<title>Relicfighter Card Tracker</title>`, point the favicon at `/icon.svg`, add `<meta name="theme-color" content="#14100c" />` and `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />`, and remove any external URL.

- [ ] **Step 5: Confirm green**

Run: `npm test && npm run build`
Expected: all tests pass; `dist/sw.js` and `dist/manifest.webmanifest` exist.

- [ ] **Step 6: Verify by hand**

Run: `npm run build && npm run preview`

Walk the checklist in the browser, then again with the network disabled in devtools:

1. Begin a 2v2 — plates show 120/120 Monkey, 90/90 Void Reaper, charge bars at 25.
2. Tap Banana Throw — it disables and reads `ready in 2`; Monkey's charge rises to 40.
3. Open Void Reaper's sheet, damage him 20 — HP 70, both charge bars move.
4. Add Slippery ×1 to him, tap the chip — it disappears.
5. End turn — the confirm sheet names Void Reaper; accept it; the header reads "Void Reaper moves".
6. Undo twice — the state walks backwards; Redo returns it.
7. Reload the page — the battle is exactly where you left it.
8. Log tab lists every action newest first; Saves tab lists the battle.
9. Resize the window past 900px — the layout widens without horizontal scrolling.

- [ ] **Step 7: Write the README**

Create `README.md` covering: what the app is, `npm install`, `npm run dev`, `npm test`, `npm run build`, how to install it as an app on Android (Chrome → Install app) and Windows (Edge/Chrome → Install), the note that data is local to each device with no sync, and a pointer to the spec and this plan.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: make the tracker installable and fully offline"
```

---

## Follow-on plans

Written after this plan lands, against real code:

1. **Assist mode** — hit resolution, damage multipliers and charge maths behind a toggle, with rolls stored in the action payload so replay stays deterministic.
2. **Roster editor** — in-app creation and editing of characters, abilities and effects, plus JSON export and import with schema migration.
3. **Native packaging** — Capacitor for the Android APK, Tauri for the Windows executable, and a GitHub Actions Windows runner to build it.

