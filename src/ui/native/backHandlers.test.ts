import { describe, it, expect, beforeEach } from 'vitest';
import { pushBackHandler, runBackHandlers, clearBackHandlers } from './backHandlers';

describe('back handler stack', () => {
  beforeEach(() => clearBackHandlers());

  it('reports nothing consumed when empty', () => {
    expect(runBackHandlers()).toBe(false);
  });

  it('runs the most recently registered handler first', () => {
    const calls: string[] = [];
    pushBackHandler(() => { calls.push('outer'); return false; });
    pushBackHandler(() => { calls.push('inner'); return false; });

    runBackHandlers();

    expect(calls).toEqual(['inner', 'outer']);
  });

  it('stops at the first handler that consumes the press', () => {
    const calls: string[] = [];
    pushBackHandler(() => { calls.push('outer'); return false; });
    pushBackHandler(() => { calls.push('inner'); return true; });

    expect(runBackHandlers()).toBe(true);
    expect(calls).toEqual(['inner']);
  });

  it('reports not consumed when every handler declines', () => {
    pushBackHandler(() => false);
    pushBackHandler(() => false);

    expect(runBackHandlers()).toBe(false);
  });

  it('stops running a handler once it unregisters', () => {
    const calls: string[] = [];
    const remove = pushBackHandler(() => { calls.push('gone'); return false; });
    pushBackHandler(() => { calls.push('stays'); return false; });

    remove();
    runBackHandlers();

    expect(calls).toEqual(['stays']);
  });

  it('removes only the instance that unregistered, not an equal one', () => {
    let count = 0;
    const handler = () => { count += 1; return false; };
    const removeFirst = pushBackHandler(handler);
    pushBackHandler(handler);

    removeFirst();
    runBackHandlers();

    expect(count).toBe(1);
  });
});
