/**
 * The only module that knows which platform it is running on.
 *
 * Capacitor imports are dynamic and reached only after `isNativePlatform()`
 * is true, matching the pattern in src/ui/native/NativeBack.tsx: the browser
 * and PWA builds evaluate `@capacitor/core` and nothing further.
 */

const isNative = async (): Promise<boolean> => {
  const { Capacitor } = await import('@capacitor/core');
  return Capacitor.isNativePlatform();
};

async function exportViaShareSheet(filename: string, json: string): Promise<void> {
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
  const { Share } = await import('@capacitor/share');

  // Cache, not Documents: this file exists to be handed to the share sheet,
  // not to accumulate on the device.
  const { uri } = await Filesystem.writeFile({
    path: filename, data: json, directory: Directory.Cache, encoding: Encoding.UTF8,
  });
  await Share.share({ title: 'Relicfighter roster', url: uri });
}

function exportViaDownload(filename: string, json: string): void {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Some browsers need the URL alive until the download has actually started;
  // revoking synchronously after click() can drop the file.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportRosterFile(filename: string, json: string): Promise<void> {
  // `<a download>` does not reliably produce a file in an Android WebView, so
  // the share sheet does the job there — and is also the natural gesture for
  // sending the roster to someone.
  if (await isNative()) return exportViaShareSheet(filename, json);
  exportViaDownload(filename, json);
}

/**
 * A hidden file input, on every platform — it works in the Android WebView,
 * so there is no reason for a second implementation.
 *
 * Resolves null when the user cancels. Not every browser fires `cancel`, in
 * which case the promise simply never settles and the caller stays idle;
 * that is the same outcome as the user walking away from the picker.
 */
export function importRosterFile(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.style.display = 'none';

    // A browser can fire both 'cancel' and 'change' for one interaction;
    // settle once so the second callback cannot remove a newer input.
    let done = false;
    const finish = (value: string | null) => {
      if (done) return;
      done = true;
      input.remove();
      resolve(value);
    };

    input.addEventListener('cancel', () => finish(null));
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) { finish(null); return; }
      void file.text().then(finish, () => finish(null));
    });

    document.body.appendChild(input);
    input.click();
  });
}
