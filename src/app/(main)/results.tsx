import { Redirect } from 'expo-router';

/**
 * Ekran „Podobieństwo” usunięty 7.12.2026 (prośba właściciela): procent dopasowania widać w Czatach przy każdej osobie,
 * w rozmowie i w profilu osoby. Stary adres (np. zapamiętany ostatni ekran) prowadzi do Czatów.
 */
export default function Results() {
  return <Redirect href="/sparks" />;
}
