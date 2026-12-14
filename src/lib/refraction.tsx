/** Załamany brzeg szkła jest tylko w wersji webowej (`refraction.web.tsx`, WebGL); w aplikacji natywnej szkło zostaje jak było. */
export function setRefractBackdrop(_: ((ctx: CanvasRenderingContext2D, w: number, h: number) => void) | null) {}

export function RefractRim() {
  return null;
}
