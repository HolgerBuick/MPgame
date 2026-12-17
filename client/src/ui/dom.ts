// Small DOM helpers and the toasts (short messages above the bottom bar).

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export const show = (id: string, on: boolean) => $(id).classList.toggle("hidden", !on);
export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", html = "") => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};

// ---- Toasts ----
/** Short messages above the bottom bar: a few at once, each fades after a while (the same one isn't repeated). */
export function toast(text: string) {
  const box = $("toasts");
  for (const old of Array.from(box.children)) if (old.textContent === text) old.remove();
  const d = el("div", "toast");
  d.textContent = text;
  box.append(d);
  while (box.children.length > 3) box.firstElementChild!.remove();
  setTimeout(() => { d.style.opacity = "0"; setTimeout(() => d.remove(), 400); }, 3500);
}
