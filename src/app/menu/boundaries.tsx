import { Redirect } from 'expo-router';

/**
 * Ekran „Granice i zgoda” usunięty 30.11.2026 (prośba właściciela): „Kogo szukam” jest w „Twój gust”,
 * zgody i zasady w „Ustawieniach”. Stary adres (np. zapamiętany ostatni ekran) prowadzi do Ustawień.
 */
export default function Boundaries() {
  return <Redirect href="/menu/settings" />;
}
