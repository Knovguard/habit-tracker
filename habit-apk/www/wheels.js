/* A small scroll wheel: swipe up / down (or tap a value) to choose. */
const WHEEL_ROW = 40;
function makeWheel(el, onChange) {
  let values = [], value = null, timer = null;
  const mark = () => el.querySelectorAll("[data-v]").forEach((x) => {
    const on = x.dataset.v === String(value);
    x.classList.toggle("on", on); x.setAttribute("aria-selected", on);
  });
  const indexNow = () => Math.max(0, Math.min(values.length - 1, Math.round(el.scrollTop / WHEEL_ROW)));
  el.addEventListener("scroll", () => {
    clearTimeout(timer);
    if (!el.offsetParent || !values.length) return;
    const v = values[indexNow()].v;
    if (v !== value) { value = v; mark(); onChange(v); }
  }, { passive: true });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-v]");
    if (!b) return;
    const i = values.findIndex((x) => String(x.v) === b.dataset.v);
    value = values[i].v; mark();
    el.scrollTo({ top: i * WHEEL_ROW, behavior: "smooth" });
    onChange(value);
  });
  return {
    /** items = [{v, text}], v = the chosen one. Safe to call again with the same items. */
    set(items, v) {
      if (items.length !== values.length || items.some((x, i) => x.v !== values[i].v)) {
        values = items;
        el.innerHTML = items.map((x) => `<div role="option" data-v="${x.v}">${x.text}</div>`).join("");
      }
      const moved = value !== v || values[indexNow()].v !== v;
      value = v; mark();
      if (moved && el.offsetParent) el.scrollTop = values.findIndex((x) => x.v === v) * WHEEL_ROW;
    },
  };
}
