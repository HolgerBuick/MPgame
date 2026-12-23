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
/** At most three toasts: the oldest plain one goes first, one with a button (undo, a question) only last. */
function trimToasts(box: HTMLElement) {
  while (box.children.length > 3) (Array.from(box.children).find((c) => !c.classList.contains("act")) ?? box.firstElementChild!).remove();
}
export function toast(text: string, ms = 3500) {
  const box = $("toasts");
  for (const old of Array.from(box.children)) if (old.textContent === text) old.remove();
  const d = el("div", "toast");
  d.textContent = text;
  box.append(d);
  trimToasts(box);
  setTimeout(() => { d.style.opacity = "0"; setTimeout(() => d.remove(), 400); }, ms);
}

/** A toast with a button (e.g. "↩ Undo"); it stays a little longer. Tapping the button closes it. */
export function toastAction(text: string, label: string, onTap: () => void, ms = 6000) {
  const box = $("toasts");
  const d = el("div", "toast act");
  d.textContent = text + " ";
  const b = el("button", "", label);
  b.onclick = (e) => { e.stopPropagation(); d.remove(); onTap(); };
  d.append(b);
  box.append(d);
  trimToasts(box);
  setTimeout(() => { d.style.opacity = "0"; setTimeout(() => d.remove(), 400); }, ms);
  return d;
}
