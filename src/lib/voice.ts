import { Platform } from 'react-native';

/**
 * Wiadomości głosowe (8.12.2026): nagrywanie w przeglądarce (MediaRecorder). Safari na iPhonie nagrywa MP4/AAC,
 * Chrome i Samsung Internet WebM/Opus – serwer przyjmuje oba. W aplikacji natywnej przycisku nie ma.
 */
export const VOICE_MAX_MS = 120_000;

type Rec = { start(ms?: number): void; stop(): void; state: string; mimeType: string; ondataavailable: ((e: { data: Blob }) => void) | null; onstop: (() => void) | null };
type RecCtor = { new (s: MediaStream, o?: { mimeType?: string; audioBitsPerSecond?: number }): Rec; isTypeSupported?(t: string): boolean };

const Recorder = (): RecCtor | null => (Platform.OS === 'web' ? ((globalThis as { MediaRecorder?: RecCtor }).MediaRecorder ?? null) : null);

export function canRecordVoice(): boolean {
  return !!Recorder() && !!(globalThis as { navigator?: Navigator }).navigator?.mediaDevices?.getUserMedia;
}

export interface Recording {
  /** Kończy nagranie: plik i długość. */
  stop(): Promise<{ blob: Blob; ms: number }>;
  cancel(): void;
  startedAt: number;
}

/** Zaczyna nagranie (pyta o mikrofon). Po VOICE_MAX_MS zatrzymuje się samo – onLimit. */
export async function startRecording(onLimit: () => void): Promise<Recording> {
  const R = Recorder();
  if (!R) throw new Error('NEXO_VOICE_UNSUPPORTED');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'].find((t) => R.isTypeSupported?.(t));
  const rec = new R(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 48000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const startedAt = Date.now();
  const release = () => stream.getTracks().forEach((t) => t.stop());
  const limit = setTimeout(onLimit, VOICE_MAX_MS);
  rec.start(250);
  return {
    startedAt,
    stop: () => new Promise((resolve) => {
      clearTimeout(limit);
      const ms = Math.min(Date.now() - startedAt, VOICE_MAX_MS);
      rec.onstop = () => {
        release();
        resolve({ blob: new Blob(chunks, { type: (rec.mimeType || type || 'audio/webm').split(';')[0] }), ms });
      };
      if (rec.state !== 'inactive') rec.stop(); else rec.onstop?.();
    }),
    cancel: () => {
      clearTimeout(limit);
      rec.onstop = release;
      if (rec.state !== 'inactive') rec.stop(); else release();
    },
  };
}

export const formatMs = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
