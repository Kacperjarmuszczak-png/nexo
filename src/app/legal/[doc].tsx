import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../../components/Button';
import { GlassCard } from '../../components/GlassCard';
import { T } from '../../components/Text';
import { Footer, Screen } from '../../components/ui';
import { LEGAL_SUMMARIES } from '../../content/copy';
import { t } from '../../i18n';

export default function Legal() {
  const { doc } = useLocalSearchParams<{ doc: keyof typeof LEGAL_SUMMARIES }>();
  const router = useRouter();
  const d = LEGAL_SUMMARIES[doc] ?? LEGAL_SUMMARIES.regulamin;
  return (
    <Screen header="Dokumenty" menu={false} footer={<Button title={t('Zamknij')} variant="secondary" onPress={() => router.back()} />}>
      <T variant="title" accessibilityRole="header">{t(d.title)}</T>
      <GlassCard style={{ gap: 12 }}>
        {d.paragraphs.map((p, i) => (
          <T key={i} variant={i === 0 && p.startsWith('SZKIC') ? 'label' : 'body'}>{t(p)}</T>
        ))}
      </GlassCard>
      <Footer />
    </Screen>
  );
}
