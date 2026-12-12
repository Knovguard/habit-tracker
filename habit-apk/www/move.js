/* Rescheduling a task: swipe right = push to tomordrow, swipe left = pick a day. Plus the "Undo" bar. */
const SWIPE_ARM = 122, SWIPE_MAX = 170;
const niceDay = (key) => { const d = S.parse(key); return `${WDN[d.getDay()]} ${d.getDate()} ${MON3[d.getMonth()]}`; };
const nextDay = (n) => S.ymd(S.addDays(new Date(), n));
/** Tasks still to do on a day. */
const openTasksOn = (key) => tasksOf().filter((t) => taskOccurs(t, key) && !(t.doneOn || {})[key]);

function undoToast(msg, undo) {
  const box = $("undo");
  box.querySelector("span").textContent = msg;
  box.querySelector("button").onclick = () => { box.hidden = true; undo(); if (!$("cal").hidden) drawCal(); };
  box.hidden = false;
  clearTimeout(undoToast._t);
  undoToast._t = setTimeout(() => (box.hidden = true), 5000);
}

function moveTask(t, from, to) {
  const before = t.moved ? { ...t.moved } : null;
  t.moved = { ...(t.moved || {}) };
  delete t.moved[to];
  t.moved[from] = to;
  save(); render(); if (!$("cal").hidden) drawCal();
  undoToast(`Moved to ${niceDay(to)}`, () => { if (before) t.moved = before; else delete t.moved; save(); render(); });
}

/* ---------- the swipe ---------- */
let swallowUntil = 0;                       // the tap that can follow a swipe must not open anything
document.addEventListener("click", (e) => { if (performance.now() < swallowUntil) { e.stopPropagation(); e.preventDefault(); } }, true);

function attachSwipe(row, t, from) {
  row.addEventListener("pointerdown", (ev) => {
    if (ev.button > 0 || pushing) return;
    const x0 = ev.clientX, y0 = ev.clientY, id = ev.pointerId;
    let track = null, dx = 0, armed = false;
    const start = () => {
      track = document.createElement("div");
      track.className = "swtrack " + (dx > 0 ? "r" : "l");
      track.innerHTML = `<span>${dx > 0 ? "Push to tomordrow ›" : "‹ Reschedule to…"}</span>`;
      Object.assign(track.style, { top: row.offsetTop + "px", left: row.offsetLeft + "px", width: row.offsetWidth + "px", height: row.offsetHeight + "px" });
      row.parentNode.appendChild(track);
      row.classList.add("swiping");
    };
    const place = () => {
      const x = Math.max(-SWIPE_MAX, Math.min(SWIPE_MAX, dx));
      row.style.transform = `translateX(${x}px)`;
      // whatever slides past the capsule's own outline is cut off
      row.style.clipPath = x > 0 ? `inset(0 ${x}px 0 0 round 0 99px 99px 0)` : `inset(0 0 0 ${-x}px round 99px 0 0 99px)`;
      track.className = "swtrack " + (x > 0 ? "r" : "l") + (armed ? " armed" : "");
      track.firstChild.textContent = x > 0 ? "Push to tomordrow ›" : "‹ Reschedule to…";
    };
    const move = (e) => {
      if (e.pointerId !== id) return;
      if (row.classList.contains("drag")) { stop(); return; }          // it became a press-and-hold reorder
      dx = e.clientX - x0;
      const dy = e.clientY - y0;
      if (!track) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { stop(); return; }
        if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
        start();
      }
      const now = Math.abs(dx) >= SWIPE_ARM;
      if (now && !armed && navigator.vibrate) navigator.vibrate(15);
      armed = now;
      place();
    };
    const stop = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", cancel);
    };
    const settle = () => {
      const tr = track;
      row.classList.remove("swiping");
      row.style.transform = ""; row.style.clipPath = "";
      setTimeout(() => tr.remove(), 170);
    };
    const finish = (commit) => {
      stop();
      if (!track) return;
      swallowUntil = performance.now() + 350;
      const dir = dx > 0 ? 1 : -1;
      settle();
      if (!commit || !armed) return;
      if (dir > 0) pushTomordrow(row, t, from); else openResched(t, from);
    };
    const up = (e) => { if (e.pointerId === id) finish(true); };
    const cancel = (e) => { if (e.pointerId === id) finish(false); };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", cancel);
  });
}

/* ---------- push to tomordrow: if tomordrow has tasks, show them under the swiped one first ---------- */
let pushing = null;                          // { panel, row }
const miniTask = (t, key) => `<div class="mini"><span class="mt"><b>${esc(t.name)}</b>${!isOnce(t) && t.repeat && t.repeat !== "none" ? `<small>${REPEAT_TEXT[t.repeat]}</small>` : ""}</span><span class="rhm"><span>${esc(t.icon)}</span></span></div>`;

function pushTomordrow(row, t, from) {
  const to = nextDay(1), there = openTasksOn(to);
  if (!there.length) { moveTask(t, from, to); return; }
  const panel = document.createElement("div");
  panel.className = "pushpanel";
  panel.innerHTML = `<h3>Tomordrow already has</h3><div class="pplist">${there.map((x) => miniTask(x, to)).join("")}</div>
    <div class="rbtns"><button type="button" data-no>Cancel</button><button type="button" class="pri" data-yes>Push</button></div>`;
  row.after(panel);
  row.classList.add("pushsrc");
  document.body.classList.add("pushmode");
  pushing = { panel, row };
  panel.querySelector("[data-no]").onclick = () => closePush();
  panel.querySelector("[data-yes]").onclick = () => { closePush(); moveTask(t, from, to); };
  pushNav("push", () => closePush());
  panel.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
function closePush() {
  if (!pushing) return;
  pushing.panel.remove();
  pushing.row.classList.remove("pushsrc");
  document.body.classList.remove("pushmode");
  pushing = null;
  dropNav("push");
}
// a tap anywhere else only closes the panel
document.addEventListener("click", (e) => {
  if (!pushing || pushing.panel.contains(e.target)) return;
  e.stopPropagation(); e.preventDefault();
  closePush();
}, true);

/* ---------- reschedule: a list of days; press and hold one to see its tasks ---------- */
let rs = null;                               // { t, from, sel, open, extra }
const LONG_DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function drawResched() {
  const days = [1, 2, 3, 4, 5, 6].map(nextDay);
  if (rs.extra && !days.includes(rs.extra)) days.push(rs.extra);
  $("r-days").innerHTML = days.map((k) => {
    const d = S.parse(k), there = openTasksOn(k), open = rs.open === k;
    const marks = open ? "" : "◆".repeat(Math.min(4, there.length)) + (there.length > 4 ? "+" : "");
    return `<div class="rday${rs.sel === k ? " on" : ""}${open ? " open" : ""}" data-k="${k}">
      <button type="button" class="rdrow" aria-pressed="${rs.sel === k}"><span class="wn">${LONG_DAY[d.getDay()]}</span><span class="dn2">${d.getDate()} ${MON3[d.getMonth()]}</span><span class="dm">${marks}</span></button>
      ${open ? `<div class="rtasks">${there.length ? there.map((x) => miniTask(x, k)).join("") : '<div class="rnone">Nothing planned.</div>'}</div>` : ""}</div>`;
  }).join("");
  const ok = $("r-ok");
  ok.disabled = !rs.sel;
  ok.textContent = rs.sel ? `Move to ${WDN[S.parse(rs.sel).getDay()]} ${S.parse(rs.sel).getDate()}` : "Move to…";
}
function openResched(t, from) {
  rs = { t, from, sel: null, open: null, extra: null };
  $("r-sub").textContent = `${t.icon} ${t.name} · from ${niceDay(from)}`;
  $("r-date").value = "";
  $("r-date").min = nextDay(1);
  drawResched();
  $("rsheet").hidden = false;
  $("rsheet").querySelector(".rcard").scrollTop = 0;
  pushNav("rsheet", () => closeResched());
}
function closeResched() { $("rsheet").hidden = true; rs = null; dropNav("rsheet"); }

(() => {
  let timer = null, held = false, x0 = 0, y0 = 0;
  const box = $("r-days"), clear = () => { clearTimeout(timer); timer = null; };
  box.addEventListener("pointerdown", (e) => {
    const day = e.target.closest(".rday");
    held = false; clear();
    if (!day || !e.target.closest(".rdrow")) return;
    x0 = e.clientX; y0 = e.clientY;
    timer = setTimeout(() => {
      held = true; rs.open = day.dataset.k;
      if (navigator.vibrate) navigator.vibrate(25);
      drawResched();
      const now = box.querySelector(".rday.open");
      if (now) now.scrollIntoView({ block: "nearest" });
    }, 450);
  });
  box.addEventListener("pointermove", (e) => { if (timer && (Math.abs(e.clientX - x0) > 10 || Math.abs(e.clientY - y0) > 10)) clear(); });
  ["pointerup", "pointercancel", "pointerleave"].forEach((n) => box.addEventListener(n, clear));
  box.addEventListener("contextmenu", (e) => e.preventDefault());
  $("rsheet").addEventListener("click", (e) => {
    if (held) { held = false; return; }                    // the finger lifting after a long press
    if (!rs) return;
    const day = e.target.closest(".rday");
    let redraw = false;
    if (rs.open && !(day && day.dataset.k === rs.open)) { rs.open = null; redraw = true; }   // tap outside folds it back
    if (day && e.target.closest(".rdrow")) { rs.sel = day.dataset.k; redraw = true; }
    if (redraw) drawResched();
    else if (e.target.id === "rsheet") closeResched();
  });
})();
$("r-date").addEventListener("click", () => { try { $("r-date").showPicker(); } catch (e) {} });
$("r-date").addEventListener("change", () => {
  const v = $("r-date").value;
  if (!rs || !D_RE.test(v)) return;
  if (v < nextDay(1)) { toast("Pick a day after today"); return; }
  rs.extra = v; rs.sel = v; rs.open = null;
  drawResched();
});
$("r-cancel").onclick = closeResched;
$("r-ok").onclick = () => {
  if (!rs || !rs.sel) return;
  const { t, from, sel } = rs;
  closeResched();
  moveTask(t, from, sel);
};
