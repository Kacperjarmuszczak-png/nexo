import { Platform, Share } from 'react-native';

/**
 * Udostępnianie (8.12.2026): systemowe okno „Udostępnij” (iPhone, Android, przeglądarki z navigator.share),
 * a gdy go nie ma – kopiowanie do schowka albo pobranie pliku.
 */
export type ShareResult = 'shared' | 'copied' | 'downloaded' | 'cancelled' | 'failed';

type Nav = Navigator & { share?: (d: ShareData) => Promise<void>; canShare?: (d: ShareData) => boolean };
const nav = (): Nav | null => (Platform.OS === 'web' ? ((globalThis as { navigator?: Nav }).navigator ?? null) : null);
const aborted = (e: unknown) => (e as { name?: string })?.name === 'AbortError';

export async function shareText(text: string): Promise<ShareResult> {
  if (Platform.OS !== 'web') {
    try {
      const r = await Share.share({ message: text });
      return r.action === Share.dismissedAction ? 'cancelled' : 'shared';
    } catch {
      return 'failed';
    }
  }
  const n = nav();
  if (n?.share) {
    try {
      await n.share({ text });
      return 'shared';
    } catch (e) {
      if (aborted(e)) return 'cancelled';
    }
  }
  try {
    await n?.clipboard?.writeText(text);
    return n?.clipboard ? 'copied' : 'failed';
  } catch {
    return 'failed';
  }
}

/** Obraz (np. grafika na Instagram): udostępnienie pliku, a bez tego – pobranie. */
export async function shareImage(blob: Blob, name: string, text?: string): Promise<ShareResult> {
  const n = nav();
  if (!n) return 'failed';
  const file = new File([blob], name, { type: blob.type || 'image/png' });
  if (n.share && n.canShare?.({ files: [file] })) {
    try {
      await n.share({ files: [file], ...(text ? { text } : {}) });
      return 'shared';
    } catch (e) {
      if (aborted(e)) return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}

/** Plik z danymi (np. „Pobierz moje dane”): na webie pobranie, w aplikacji systemowe „Udostępnij” z treścią. */
export async function saveTextFile(text: string, name: string, type = 'application/json'): Promise<ShareResult> {
  if (Platform.OS !== 'web') {
    try {
      const r = await Share.share({ message: text, title: name });
      return r.action === Share.dismissedAction ? 'cancelled' : 'shared';
    } catch {
      return 'failed';
    }
  }
  try {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}
