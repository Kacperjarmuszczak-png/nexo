/**
 * @jest-environment node
 */
type Dirent = { name: string; isDirectory(): boolean };
const builtin = (process as unknown as { getBuiltinModule(n: string): unknown }).getBuiltinModule;
const fs = builtin('node:fs') as { readdirSync(p: string, o: { withFileTypes: true }): Dirent[]; readFileSync(p: string, e: 'utf8'): string };
const path = builtin('node:path') as { join(...p: string[]): string; relative(a: string, b: string): string; sep: string };
const ROOT = process.cwd();
import { ES } from '../src/i18n/es';
import { LOOK_TRAITS, QUIZ, TAGS, TRAINING_PROFILES } from '../shared/matching/index.ts';
import { GENDER_LABELS, HOW_IT_WORKS, LEGAL_SUMMARIES, REPORT_REASONS, SEEKING_LABELS, describeSeeking, messagesLabel } from '../src/content/copy';
import { setLang, t } from '../src/i18n';
import { PAIR_QUESTIONS } from '../shared/pairQuestions.ts';
import { SCAM_TEXTS } from '../src/components/chat/ScamNotice';
import { TYPE_TRAITS } from '../shared/matching/type.ts';
import { PROFILE_PROMPTS } from '../shared/profilePrompts';
import { GOODBYES } from '../shared/goodbye';
import { WEEKDAYS } from '../src/lib/liveIsland';
import { DATE_IDEA_TEXTS } from '../shared/dateIdeas';
import { SHAPE_LABELS, TYPE_SHIFT_TEXTS } from '../shared/matching/index.ts';

/** Wszystkie pliki .ts/.tsx w src (bez samego słownika). */
function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e: Dirent) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return p.includes(`${path.sep}i18n`) ? [] : sources(p);
    return /\.tsx?$/.test(e.name) ? [p] : [];
  });
}

/** Teksty wpisane wprost w t('…') – każdy musi mieć tłumaczenie. */
function literalKeys(): { file: string; key: string }[] {
  const out: { file: string; key: string }[] = [];
  for (const file of sources(path.join(ROOT, 'src'))) {
    const src = fs.readFileSync(file, 'utf8');
    for (const m of src.matchAll(/(?<![\w.])t\('((?:[^'\\]|\\.)*)'/g)) out.push({ file: path.relative(ROOT, file), key: m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\') });
  }
  return out;
}

describe('język hiszpański', () => {
  afterEach(() => setLang('pl'));

  test('każdy tekst z t(…) ma tłumaczenie', () => {
    const missing = literalKeys().filter(({ key }) => !(key in ES)).map(({ file, key }) => `${file}: ${key}`);
    expect(missing).toEqual([]);
  });

  test('teksty z danych (quiz, zainteresowania, gust, profile, płeć, powody, dokumenty) mają tłumaczenie', () => {
    const keys = [
      ...QUIZ.flatMap((q) => [q.question, ...q.options]),
      ...TAGS,
      ...LOOK_TRAITS.flatMap((tr) => [tr.label, tr.own, tr.likes, ...tr.options.map((o) => o.label)]),
      ...new Set(TRAINING_PROFILES.map((p) => p.bio)),
      ...Object.values(GENDER_LABELS), ...Object.values(SEEKING_LABELS),
      ...HOW_IT_WORKS.flatMap((s) => [s.title, s.body]),
      ...REPORT_REASONS.map((r) => r.label),
      ...Object.values(LEGAL_SUMMARIES).flatMap((d) => [d.title, ...d.paragraphs]),
      ...PAIR_QUESTIONS.flatMap((q) => [q.question, ...q.options]),
      ...Object.values(SCAM_TEXTS),
      ...TYPE_TRAITS,
      ...PROFILE_PROMPTS,
      ...GOODBYES,
      ...WEEKDAYS,
      ...DATE_IDEA_TEXTS,
      ...Object.values(SHAPE_LABELS),
      ...Object.values(TYPE_SHIFT_TEXTS).flatMap((x) => [x.up, x.down]),
    ];
    expect(keys.filter((k) => !(k in ES))).toEqual([]);
  });

  test('zmienne w tłumaczeniach są te same co w polskim tekście', () => {
    const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
    expect(Object.entries(ES).filter(([pl, es]) => vars(pl) !== vars(es)).map(([pl]) => pl)).toEqual([]);
  });

  test('t(): polski domyślnie, hiszpański po zmianie, zmienne i brak tłumaczenia', () => {
    setLang('pl');
    expect(t('Ty i {name}', { name: 'Ola' })).toBe('Ty i Ola');
    setLang('es');
    expect(t('Ty i {name}', { name: 'Ola' })).toBe('Tú y Ola');
    expect(t('Odkrywaj')).toBe('Descubrir');
    expect(t('Tekst bez tłumaczenia')).toBe('Tekst bez tłumaczenia');
  });

  test('odmiany i opis typu po hiszpańsku', () => {
    setLang('es');
    expect(messagesLabel(1)).toBe('1 mensaje');
    expect(messagesLabel(3)).toBe('3 mensajes');
    expect(describeSeeking({ seeking: ['kobieta', 'mezczyzna'], minAge: 20, maxAge: 30, lookPrefs: { oczy: ['niebieskie', 'zielone'], palenie: ['nie'] } }))
      .toBe('Buscas mujeres y hombres de entre 20 y 30 años. Te gustan las personas con ojos azules o verdes. Mejor si son personas que no fumen.');
  });
});
