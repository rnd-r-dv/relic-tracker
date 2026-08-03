/** Returns true if this handler consumed the back press. */
export type BackHandler = () => boolean;

const stack: BackHandler[] = [];

/**
 * Registers a handler and returns its unregister function. A component that
 * mounts later is nested deeper, so registration order is nesting order and
 * running the stack top-down gives the innermost component first refusal.
 */
export function pushBackHandler(handler: BackHandler): () => void {
  stack.push(handler);
  return () => {
    // lastIndexOf, not indexOf: the same function value may be registered
    // twice, and this unregister owns the later one.
    const index = stack.lastIndexOf(handler);
    if (index !== -1) stack.splice(index, 1);
  };
}

/** Runs handlers innermost-first, stopping at the first that consumes. */
export function runBackHandlers(): boolean {
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    if (stack[i]!()) return true;
  }
  return false;
}

/** Test-only. Resets module state between cases. */
export function clearBackHandlers(): void {
  stack.length = 0;
}
