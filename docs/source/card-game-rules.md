> Converted from `Card game rules NEW.odt` (2026-08-02). That file remains the
> source of truth. It supersedes `Card game rules.odt`, kept only as history.

# Card Battle Game Rules

## Turn Order

There is no Speed stat. There is no Turn Meter.
Turn order is decided by team slots.

### 2v2 Turn Order

1 → 3 → 2 → 4

Example:
Player Team:
1. Character 1
2. Character 2
Enemy Team:
3. Character 3
4. Character 4

Battle Order: Character 1, Character 3, Character 2, Character 4. Then repeats.

## Combat Rules

Every character has HP.
Characters take actions on their turn.
Abilities have cooldowns.
Ultimate abilities require Ultimate Charge.
Buffs and debuffs use stacks.
Effects with stacks follow their specific effect rules.

## Stack Rules

At the start of a character's turn:
Remove 1 stack from every buff and debuff that character currently has.

Example:
Character has Block x3, Tired x2, Disease x1.
At the start of their turn:
- Block x3 → Block x2
- Tired x2 → Tired x1
- Disease x1 → Removed

### Special Effect Rule

Some character-specific effects do not decay.
These effects remain until their special removal condition is met.

Examples:

#### Factory New

- Does not lose stacks each turn.
- Cannot be dispelled.
- Removed when Tek Sniper dies.

#### Resonance

- Does not lose stacks each turn.
- Can be dispelled.
- Removed when Kai dies.
- Maximum 5 stacks.

Special effect rules override normal stack rules.

## Defense Rules

### Default Block

Every character starts with 25% Block Chance.

### Block

Each Block stack gives +25% Block Chance.

Examples:
- No Block stacks: 25% Block
- Block x1: 50% Block
- Block x2: 75% Block
- Block x3: 100% Block

## Unblockable Rules

Unblockable reduces the target's Block chance.
To calculate: Current Block % − Unblockable % = Final Block %

Example:
Enemy uses an ability with 75% Unblockable. You have 100% Block.
100% − 75% = 25%. The attack has a 25% chance to be blocked.

Example 2:
Enemy uses 100% Unblockable. You have 100% Block.
100% − 100% = 0%. The attack cannot be blocked. All Block stacks are removed.

## Dodge Rules

Dodge is active.
Some abilities and effects give Dodge chances.

### Undodgable

Undodgable attacks reduce Dodge chance.
Calculation: Current Dodge % − Undodgable % = Final Dodge %

Example:
You have 75% Dodge. Enemy attack has 50% Undodgable.
75% − 50% = 25%. You have a 25% chance to dodge.

## Accuracy Rules

Accuracy helps attacks bypass defense.
Each Accuracy stack gives +25% chance to bypass Block and Dodge.
Accuracy can counter Block, Camouflage and Invisible.
Accuracy is calculated separately from damage.

## Ultimate Rules

Every character has an Ultimate Charge requirement.
Starting Charge: 25 Charge

### Gaining Ultimate Charge

- Using an ability: +15 Charge
- Successful M1 attack: +10 Charge
- Dealing damage: +2 Charge per 10 damage dealt
- Taking damage: +2 Charge per 10 damage taken
- Healing: +10 Charge
- Reviving: +25 Charge

## Ultimate Usage

When a character reaches their required Ultimate Charge, they may use their
Ultimate. After using an Ultimate, Ultimate Charge resets to 0.

## Battle Rules Summary

- Fixed turn order.
- No Speed system.
- No Turn Meter.
- Every character starts with 25% Block.
- Dodge is active.
- Accuracy counters Block and Dodge.
- Buffs and debuffs use stacks.
- Remove 1 stack of every normal buff/debuff at the start of a character's turn.
- Character-specific effects override normal stack rules.
- Block and Dodge percentages are added and subtracted.
- Unblockable and Undodgable do not automatically remove effects; they reduce
  the chance.
