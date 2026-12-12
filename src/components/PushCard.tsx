import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from './Button';
import { GlassCard } from './GlassCard';
import { T } from './Text';
import { ErrorText } from './ui';
import { api, toNexoError } from '../lib/api';
import { androidInBrowser, disablePush, enablePush, pushEnabled, pushSupport, registration, samsungBrowser, waitForPush, type PushStep } from '../lib/webPush';

/** Czat testerów i panel; konto randkowe ma własną kartę (`WebPushCard`). */
type PushPlace = 'tester' | 'admin';
import type { PushTestResult } from '../lib/api';
import { usePalette } from '../theme/palette';
import { space } from '../theme/tokens';

const ABOUT: Record<PushPlace, string> = {
  tester: 'Dostaniesz powiadomienie, gdy zespół Nexo napisze na czacie testerów.',
  admin: 'Na tym telefonie: wiadomości testerów, nowe zapisy, zgłoszenia błędów, zgłoszone osoby i selfie do weryfikacji.',
};

/** Co dzieje się w trakcie włączania (6.12.2026) – żeby samo kółko nie wyglądało na zawieszenie. */
const STEP: Record<PushStep, string> = {
  permission: 'Zezwól na powiadomienia w okienku przeglądarki. Nie widać okienka? Dotknij kłódki albo dzwonka obok adresu strony.',
  worker: 'Przygotowuję powiadomienia…',
  subscribe: 'Łączę z usługą powiadomień telefonu…',
  save: 'Zapisuję to urządzenie…',
};

const TEST = { tester: () => api.testerPushTest(), admin: () => api.admin.pushTest() };

/** Wynik próbnego powiadomienia po ludzku (z kodem usługi przy błędzie – do diagnozy). */
function testInfo(r: PushTestResult): string {
  if (!r.results.length) return 'Nie ma zapisanego urządzenia – wyłącz i włącz powiadomienia jeszcze raz.';
  if (r.sent === r.results.length) return r.sent === 1 ? 'Wysłane – powiadomienie powinno pojawić się za chwilę.' : `Wysłane na ${r.sent} urządzenia – powinny pojawić się za chwilę.`;
  return r.results.filter((x) => x.status < 200 || x.status >= 300).map((x) => `${x.service}: ${x.status || 'brak połączenia'} ${x.info}`).join('\n');
}

/** Gdzie Android chowa powiadomienia przeglądarki (7.12.2026, Samsung S24 z Samsung Internet – wysłane, ale niewidoczne). */
function hiddenHint(): string {
  const app = samsungBrowser() ? 'Samsung Internet' : 'Chrome';
  return `Sprawdź w ustawieniach telefonu: Aplikacje → ${app} → Powiadomienia – muszą być włączone, także kategoria powiadomień stron (nexo-1sr.pages.dev). Sprawdź też tryb „Nie przeszkadzać”.`;
}
function lostHint(): string {
  const app = samsungBrowser() ? 'Samsung Internet' : 'Chrome';
  return `Telefon go nie odebrał w 25 s. Najczęściej usypia go oszczędzanie baterii: Ustawienia → Bateria → Limity użycia w tle – ${app} nie może być na liście aplikacji uśpionych ani głęboko uśpionych. Potem wyłącz i włącz powiadomienia tutaj i wyślij próbne jeszcze raz.${samsungBrowser() ? ' Jeśli dalej nic, otwórz tę stronę w Chrome – tam powiadomienia działają najpewniej.' : ''}`;
}

const SAVE = {
  tester: (sub: PushSubscriptionJSON | null, endpoint?: string) => api.testerPush(sub, endpoint),
  admin: (sub: PushSubscriptionJSON | null, endpoint?: string) => api.admin.push(sub, endpoint),
};

/** „Powiadomienia na telefon” (Web Push, 5.12.2026) – w czacie testerów (/testy) i w panelu (/admin). Tylko po polsku jak te ekrany. */
/** bare: bez własnej szklanej karty (w okienku „Konto testera”, 5.12.2026). */
export function PushCard({ place, bare = false }: { place: PushPlace; bare?: boolean }) {
  const p = usePalette();
  const save = SAVE[place];
  const support = pushSupport();
  const [key, setKey] = useState<string | null | undefined>(undefined);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [step, setStep] = useState<PushStep | null>(null);
  useEffect(() => {
    if (support !== 'ok') return;
    void registration().catch(() => undefined);
    // klucz pobrany wcześniej, żeby dotknięcie „Włącz” od razu pytało o zgodę (Safari wymaga tego w samym dotknięciu)
    api.pushKey().then(setKey, () => setKey(null));
    pushEnabled(place, save).then(setOn, () => undefined);
  }, [place, save, support]);

  if (support === 'unsupported' || key === null) return null;
  const test = async () => {
    setError(null);
    setTestMsg(null);
    // Nasłuch od razu – powiadomienie może dotrzeć, zanim serwer odpowie.
    const arrived = waitForPush();
    try {
      const r = await TEST[place]();
      setTestMsg(testInfo(r));
      if (!r.sent) return;
      const got = await arrived;
      if (!got) setTestMsg(`Wysłane, ale nie dotarło do tego telefonu. ${lostHint()}`);
      else if (!got.shown) setTestMsg(`Dotarło do telefonu, ale przeglądarka nie pozwoliła go pokazać (${got.error ?? 'błąd'}). ${hiddenHint()}`);
      else setTestMsg(`Dotarło do telefonu ✓ Nie widzisz go na górze ekranu? ${hiddenHint()}`);
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };
  const toggle = async () => {
    setError(null);
    setTestMsg(null);
    setBusy(true);
    try {
      if (on) {
        await disablePush(place, save);
        setOn(false);
      } else if (key) {
        const err = await enablePush(place, key, save, setStep);
        if (err) setError(err);
        else setOn(true);
      }
    } catch (e) {
      setError(e instanceof Error && /NEXO_/.test(e.message) ? toNexoError(e).message : 'Nie udało się włączyć powiadomień na tym urządzeniu.');
    } finally {
      setBusy(false);
      setStep(null);
    }
  };
  const Wrap = bare ? View : GlassCard;
  return (
    <Wrap style={{ gap: space.sm }}>
      <T variant="label">Powiadomienia na telefon</T>
      <T variant="small">{ABOUT[place]}</T>
      {support === 'ios-install' ? (
        <T variant="small">{`Na iPhonie powiadomienia działają ze strony dodanej do ekranu początkowego: w Safari dotknij „Udostępnij” → „Do ekranu początkowego”, otwórz ikonę ${place === 'tester' ? '„Nexo Testy”' : '„Nexo Panel”'} i włącz je tutaj.`}</T>
      ) : (
        <>
          {androidInBrowser() ? (
            samsungBrowser() ? (
              <T variant="small">{`Samsung Internet: powiadomienia działają, gdy w ustawieniach telefonu Samsung Internet może wysyłać powiadomienia i nie jest usypiany przez oszczędzanie baterii. Ikona jak aplikacja: menu ≡ (na dole) → „Dodaj stronę do” → „Ekran startowy”. Pewniej działa Chrome.`}</T>
            ) : (
              <T variant="small">{`Android: powiadomienia działają od razu w Chrome. Żeby mieć ikonę jak aplikację, w Chrome dotknij menu ⋮ (prawy górny róg) → „Dodaj do ekranu głównego” albo „Zainstaluj aplikację”, potem „Zainstaluj”. Ikona ${place === 'tester' ? '„Nexo Testy”' : '„Nexo Panel”'} otworzy od razu tę stronę.`}</T>
            )
          ) : null}
          {on ? <T variant="small" style={{ color: p.success }}>Włączone na tym urządzeniu.</T> : null}
          {on ? <Button title="Wyślij próbne powiadomienie" variant="secondary" onPress={test} /> : null}
          {testMsg ? <T variant="small">{testMsg}</T> : null}
          {busy && step ? <T variant="small">{STEP[step]}</T> : null}
          <Button title={on ? 'Wyłącz powiadomienia' : 'Włącz powiadomienia'} variant={on ? 'ghost' : 'secondary'} loading={busy} disabled={key === undefined} onPress={toggle} />
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </Wrap>
  );
}
