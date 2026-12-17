// "Less motion": no confetti, no falling trees or flying crumbs, no pulsing buttons. For people who get dizzy or
// are bothered by it. Switched on in the menu, or by the phone's own setting (prefers-reduced-motion).

const KEY = "calm";
const system = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Less motion wanted: chosen in the menu ("1"/"0"), otherwise the phone's setting. */
export function calm(): boolean {
  const v = localStorage.getItem(KEY);
  return v === null ? system() : v === "1";
}
export function setCalm(on: boolean) {
  localStorage.setItem(KEY, on ? "1" : "0");
  applyCalm();
}
/** The page's CSS animations follow the setting (class "calm" on <body>). */
export function applyCalm() {
  document.body.classList.toggle("calm", calm());
}
