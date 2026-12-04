import { NexoError } from './types';
import { t } from '../../i18n';

const MESSAGES: Record<string, string> = {
  NEXO_UNDERAGE: 'Nexo jest tylko dla osób pełnoletnich (18+).',
  NEXO_TOO_OLD: 'Nexo jest dla osób w wieku 18–35 lat.',
  NEXO_INVALID_BIRTHDATE: 'Sprawdź datę urodzenia.',
  NEXO_CONSENT_REQUIRED: 'Bez tej zgody nie możemy dobierać osób – zaznacz wymagane zgody.',
  NEXO_INVALID_GENDER: 'Wybierz, kim jesteś.',
  NEXO_INVALID_SEEKING: 'Wybierz, kogo szukasz.',
  NEXO_INVALID_AGE_RANGE: 'Przedział wieku musi mieścić się w 18–35 lat.',
  NEXO_TRAINING_REQUIRED: 'Dokończ trening – 15 przesunięć.',
  NEXO_ACCOUNT_NOT_ACTIVE: 'Twoje konto nie jest teraz aktywne.',
  NEXO_NOT_SUGGESTED: 'Ta osoba nie jest już dostępna.',
  NEXO_CHAT_CLOSED: 'Ta rozmowa jest zamknięta.',
  NEXO_UNDO_NONE: 'Można cofnąć tylko ostatnią decyzję.',
  NEXO_UNDO_MATCHED: 'Tej decyzji nie da się cofnąć – między Wami już jest dopasowanie.',
  NEXO_BLOCKED: 'Ta rozmowa jest zamknięta.',
  NEXO_REPORT_LIMIT: 'Osiągnięto limit zgłoszeń. Jeśli dzieje się coś złego, napisz do nas.',
  NEXO_INVALID_REPORT: 'Nie można wysłać tego zgłoszenia.',
  NEXO_NOT_MEMBER: 'Nie masz dostępu do tej rozmowy.',
  NEXO_FEEDBACK_LIMIT: 'Wysłano już dużo zgłoszeń – spróbuj ponownie później.',
  NEXO_FEEDBACK_EMPTY: 'Opisz, co się stało (co najmniej 10 znaków).',
  NEXO_FEEDBACK_MEDIA: 'Dołącz co najmniej jedno zdjęcie albo nagranie ekranu.',
  NEXO_INVALID_MEDIA: 'Nie udało się wysłać pliku – zdjęcie (JPEG/PNG, do 3 MB) albo nagranie (MP4/MOV/WebM, do 50 MB).',
  NEXO_TOO_MANY_FILES: 'Do zgłoszenia można dołączyć najwyżej 3 pliki.',
  NEXO_INVALID_EMAIL: 'Sprawdź adres e-mail.',
  NEXO_SIGNUP_LIMIT: 'Dużo zapisów naraz – spróbuj ponownie za kilka minut.',
  NEXO_NOT_MODERATOR: 'Ten panel jest tylko dla moderatorów.',
  NEXO_NOT_FOUND: 'Nie znaleziono tego wpisu – odśwież listę.',
  NEXO_INVALID_CODE: 'Nie znamy takiego kodu. Sprawdź, czy przepisujesz go dokładnie (np. NEXO-ABCD-EFGH-JKMN).',
  NEXO_LIMIT: 'Za dużo prób. Odczekaj 15 minut i spróbuj ponownie.',
  NEXO_AUTH_REQUIRED: 'Zaloguj się ponownie.',
  NEXO_ADMIN_PASSWORD: 'Nieprawidłowe hasło panelu.',
  NEXO_PANEL_OFF: 'Panel nie ma jeszcze ustawionego hasła (ADMIN_KEY w Cloudflare).',
  NEXO_OFFLINE: 'Nexo jest chwilowo wyłączone przez programistę. Zajrzyj tu za jakiś czas.',
  NEXO_BACKEND_OFF: 'Serwer Nexo nie jest jeszcze skonfigurowany. Spróbuj później.',
  NEXO_INVALID_PHOTO: 'Nie udało się wysłać zdjęcia – wybierz inne (JPEG, do 3 MB).',
  NEXO_PHOTOS_OFF: 'Zdjęcia są chwilowo niedostępne.',
  NEXO_INVALID_NAME: 'Podaj imię (do 40 znaków).',
  NEXO_SUSPENDED: 'Wiadomość została zatrzymana, a konto zawieszone do czasu weryfikacji przez moderatora.',
  NEXO_NETWORK: 'Brak połączenia z serwerem. Sprawdź internet.',
  NEXO_CONFIRM_REQUIRED: 'Przepisz dokładnie zdanie potwierdzające.',
  NEXO_ACCESS_REQUIRED: 'Nexo jest teraz w zamkniętych testach – konto założysz z kodem dostępu.',
  NEXO_ACCESS_INVALID: 'Ten kod dostępu nie działa (zły, już użyty albo unieważniony).',
  NEXO_DEVICE_REQUIRED: 'Podaj model telefonu albo nazwę przeglądarki.',
  NEXO_NAME_REQUIRED: 'Podaj nick.',
  NEXO_NICK_FORMAT: 'Nick to imię, pierwsza litera nazwiska i wiek (18–35), np. WiktoriaN20.',
  NEXO_TOO_MANY_PHOTOS: 'Do zgłoszenia można dołączyć najwyżej 3 zdjęcia.',
  NEXO_TESTER_UNKNOWN: 'Nie znamy tego zapisu na tym urządzeniu. Zapisz się do testów jeszcze raz.',
  NEXO_TESTER_REQUIRED: 'Zgłoszenia przyjmujemy od testerów. Zapisz się do testów, a potem wyślij zgłoszenie.',
  NEXO_PASSWORD_SHORT: 'Hasło musi mieć co najmniej 6 znaków.',
  NEXO_TESTER_EXISTS: 'Ktoś o tym imieniu ma już takie hasło – jeśli to Ty, wejdź imieniem i hasłem.',
  NEXO_TESTER_MUTED: 'Moderator wyłączył Ci pisanie na czacie testerów. Nadal możesz czytać i wysyłać zgłoszenia.',
  NEXO_TESTER_LOGIN: 'Nie pasuje imię albo hasło.',
  NEXO_QUEUE_ITEM_NOT_OPEN: 'Ta sprawa została już rozpatrzona.',
};

export function toNexoError(e: unknown): NexoError {
  if (e instanceof NexoError) return e;
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  const code = /NEXO_[A-Z_]+/.exec(msg)?.[0] ?? 'UNKNOWN';
  return new NexoError(code, t(MESSAGES[code] ?? 'Coś poszło nie tak. Spróbuj ponownie za chwilę.'));
}
