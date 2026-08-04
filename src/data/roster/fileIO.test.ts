import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { exportRosterFile, importRosterFile } from './fileIO';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));

describe('exportRosterFile on the web', () => {
  let clicked: HTMLAnchorElement | null = null;

  beforeEach(() => {
    clicked = null;
    URL.createObjectURL = vi.fn(() => 'blob:fake');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked = this;
    });
  });

  afterEach(() => { vi.restoreAllMocks(); });

  test('downloads a blob under the given filename', async () => {
    await exportRosterFile('roster.json', '{"a":1}');
    expect(clicked).not.toBeNull();
    expect(clicked!.download).toBe('roster.json');
    expect(URL.createObjectURL).toHaveBeenCalled();
  });

  test('releases the object URL rather than leaking it', async () => {
    vi.useFakeTimers();
    try {
      await exportRosterFile('roster.json', '{"a":1}');
      expect(URL.revokeObjectURL).not.toHaveBeenCalled(); // deferred on purpose
      vi.advanceTimersByTime(1000);
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake');
    } finally {
      vi.useRealTimers();
    }
  });

  test('leaves no input or anchor behind in the document', async () => {
    await exportRosterFile('roster.json', '{"a":1}');
    expect(document.querySelectorAll('a, input')).toHaveLength(0);
  });
});

describe('importRosterFile', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  test('resolves with the file text once a file is chosen', async () => {
    const pending = importRosterFile();
    const input = document.querySelector('input[type=file]') as HTMLInputElement;
    expect(input).not.toBeNull();

    const file = new File(['{"a":1}'], 'r.json', { type: 'application/json' });
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));

    expect(await pending).toBe('{"a":1}');
  });

  test('resolves null when the picker is cancelled', async () => {
    const pending = importRosterFile();
    const input = document.querySelector('input[type=file]') as HTMLInputElement;
    input.dispatchEvent(new Event('cancel'));
    expect(await pending).toBeNull();
  });
});
