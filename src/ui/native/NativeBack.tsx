import { useEffect } from 'react';
import { runBackHandlers } from './backHandlers';

/**
 * The single point where Capacitor touches this app. Renders nothing.
 *
 * Capacitor's default back-button behaviour is to exit, which would discard
 * an in-progress turn handover without warning. Here the registered handlers
 * get first refusal and the app exits only when every one of them declines.
 *
 * Both imports are dynamic, but that only keeps the chunks separate — it does
 * not stop them loading. `@capacitor/core` is fetched and evaluated on every
 * platform, including the browser and PWA builds; it stays inert there
 * because `isNativePlatform()` is false, so `@capacitor/app` is never
 * fetched. Its chunk is still precached by the service worker (it is a
 * reachable import in the module graph), but it is never executed off-device.
 */
export function NativeBack() {
  useEffect(() => {
    let remove: (() => void) | undefined;
    let cancelled = false;

    void (async () => {
      const { Capacitor } = await import('@capacitor/core');
      if (!Capacitor.isNativePlatform()) return;

      const { App } = await import('@capacitor/app');
      const handle = await App.addListener('backButton', () => {
        if (!runBackHandlers()) void App.exitApp();
      });

      // The component can unmount while the two awaits above are in flight.
      if (cancelled) { void handle.remove(); return; }
      remove = () => void handle.remove();
    })();

    return () => { cancelled = true; remove?.(); };
  }, []);

  return null;
}
