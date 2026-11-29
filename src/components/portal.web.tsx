import type { ReactNode } from 'react';
// react-dom jest częścią wersji web (react-native-web); typów nie dodajemy – używamy tylko createPortal.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createPortal } = require('react-dom') as { createPortal: (node: ReactNode, el: Element) => ReactNode };

/** Web: renderuje treść bezpośrednio w <body> (nad całą stroną), w tej samej klatce co reszta zmiany. */
export function BodyPortal({ children }: { children: ReactNode }) {
  return typeof document === 'undefined' ? <>{children}</> : <>{createPortal(children, document.body)}</>;
}
