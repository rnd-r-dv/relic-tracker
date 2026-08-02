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
