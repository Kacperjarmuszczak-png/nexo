import { GlassCard } from './GlassCard';
import { T } from './Text';
import type { ProfilePrompt } from '../lib/api';
import { PROFILE_PROMPTS } from '../../shared/profilePrompts';
import { colors, font, space } from '../theme/tokens';
import { t } from '../i18n';

/** Pytania w profilu (10.12.2026) – pytanie akcentem, odpowiedź osoby pod spodem; w Odkrywaj i w profilu osoby. */
export function PromptCards({ prompts }: { prompts?: ProfilePrompt[] }) {
  if (!prompts?.length) return null;
  return (
    <>
      {prompts.filter((p) => PROFILE_PROMPTS[p.q] && p.a).map((p) => (
        <GlassCard key={p.q} style={{ gap: space.xs }}>
          <T variant="small" style={{ color: colors.accent, fontFamily: font.semibold }}>{t(PROFILE_PROMPTS[p.q])}</T>
          <T style={{ fontSize: 17, lineHeight: 24, fontFamily: font.semibold }} selectable>{p.a}</T>
        </GlassCard>
      ))}
    </>
  );
}
