// Scrollbar activity: marks a scrolling panel with data-scrolling for a moment
// so its custom scrollbar (src/styles/index.css, "Scrollbars") can show a
// stronger thumb while it moves and fade back to faint when it stops.
// One passive, capturing listener for the whole app; it never changes layout
// or scrolling itself (mouse wheel, touch and keyboard work as usual).

const IDLE_MS = 900;
const timers = new WeakMap<Element, number>();

function onScroll(e: Event) {
  const el = e.target instanceof Element ? e.target : null; // the page itself (document) keeps the browser's scrollbar
  if (!el) return;
  if (!el.hasAttribute("data-scrolling")) el.setAttribute("data-scrolling", "");
  const prev = timers.get(el);
  if (prev) window.clearTimeout(prev);
  timers.set(
    el,
    window.setTimeout(() => {
      el.removeAttribute("data-scrolling");
      timers.delete(el);
    }, IDLE_MS)
  );
}

let started = false;
/** Start once (main.tsx). Returns a stop function for tests. */
export function startScrollActivity(): () => void {
  if (started || typeof document === "undefined") return () => {};
  started = true;
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  return () => {
    document.removeEventListener("scroll", onScroll, { capture: true });
    started = false;
  };
}
