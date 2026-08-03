import { useEffect, useRef } from 'react';
import { pushBackHandler, type BackHandler } from './backHandlers';

/**
 * Registers a back-press handler for this component's lifetime.
 *
 * The handler is held in a ref and the effect has an empty dependency list,
 * so the registration happens exactly once per mount while the handler still
 * reads current props and state on every press. Depending on the handler
 * directly would re-register on every render — the same churn flagged as a
 * deferred minor on the Escape listener in Task 16 of the previous plan.
 */
export function useBackHandler(handler: BackHandler): void {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => pushBackHandler(() => ref.current()), []);
}
