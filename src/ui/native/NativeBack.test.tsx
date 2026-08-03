import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { pushBackHandler, clearBackHandlers } from './backHandlers';

const addListener = vi.fn();
const exitApp = vi.fn();
const isNativePlatform = vi.fn();

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => isNativePlatform() } }));
vi.mock('@capacitor/app', () => ({ App: { addListener: (...a: unknown[]) => addListener(...a), exitApp: () => exitApp() } }));

const { NativeBack } = await import('./NativeBack');

/** Renders the bridge and returns the callback Capacitor was given. */
async function mountAndCaptureHandler() {
  render(<NativeBack />);
  await vi.waitFor(() => expect(addListener).toHaveBeenCalled());
  expect(addListener).toHaveBeenCalledWith('backButton', expect.any(Function));
  return addListener.mock.calls[0]![1] as () => void;
}

describe('NativeBack', () => {
  beforeEach(() => {
    clearBackHandlers();
    addListener.mockReset().mockResolvedValue({ remove: vi.fn() });
    exitApp.mockReset();
    isNativePlatform.mockReset().mockReturnValue(true);
  });

  afterEach(() => clearBackHandlers());

  it('registers no listener off-device', async () => {
    isNativePlatform.mockReturnValue(false);
    render(<NativeBack />);
    await new Promise((r) => setTimeout(r, 0));
    expect(addListener).not.toHaveBeenCalled();
  });

  it('exits the app when nothing consumes the press', async () => {
    const onBack = await mountAndCaptureHandler();
    onBack();
    expect(exitApp).toHaveBeenCalledTimes(1);
  });

  it('does not exit when a handler consumes the press', async () => {
    pushBackHandler(() => true);
    const onBack = await mountAndCaptureHandler();
    onBack();
    expect(exitApp).not.toHaveBeenCalled();
  });
});
