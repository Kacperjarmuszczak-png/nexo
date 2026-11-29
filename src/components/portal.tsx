import type { ReactNode } from 'react';

/** Na urządzeniu bez portalu – treść renderuje się w miejscu (HeaderPill używa tam okna modalnego). */
export function BodyPortal({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
