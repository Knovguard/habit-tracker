/* The three keys in the habit editor: starting day (green), end date (red), reminder (orange).
   Each key opens its panel inside the same sheet (never a pop-up). Depends on `form` from ui.js. */
const DT_LONG_MON = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DT_LONG_DAY = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const dtNice = (k, long) => { const d = S.parse(k); return `${long ? DT_LONG_DAY[d.getDay()] : DOW3[(d.getDay() + 6) % 7]} ${d.getDate()} ${long ? DT_LONG_MON[d.getMonth()] : MON3[d.getMonth()]}`; };
const dtTodayKey = () => S.ymd(appNow());
const dtShown = { start: null, end: null };              // month being looked at in each panel (first of month)

function dtCalendar(kind, value, min) {
  let m = dtShown[kind];
  if (!m) { const b = S.parse(value || min); m = new Date(b.getFullYear(), b.getMonth(), 1); dtShown[kind] = m; }
  const y = m.getFullYear(), mo = m.getMonth(), lead = (new Date(y, mo, 1).getDay() + 6) % 7, n = S.daysInMonth(y, mo), today = dtTodayKey();
  let cells = "MTWTFSS".split("").map((c) => `<span class="w">${c}</span>`).join("") + "<span></span>".repeat(lead);
  for (let d = 1; d <= n; d++) {
    const k = S.ymd(new Date(y, mo, d));
    const cls = (k < min ? "z" : "") + (k === today ? " t" : "") + (k === value ? " s" : "");
    cells += k < min ? `<span class="${cls}">${d}</span>` : `<button type="button" class="${cls}" data-d="${k}">${d}</button>`;
  }
  return `<div class="dmh"><button type="button" data-nav="-1" aria-label="Previous month">‹</button><span>${DT_LONG_MON[mo]} ${y}</span><button type="button" data-nav="1" aria-label="Next month">›</button></div><div class="dmg">${cells}</div>`;
}
function dtChips(list, value) {
  return `<div class="dqs">${list.map(([lab, key]) => `<button type="button" class="${key === value ? "on" : ""}" data-d="${key}">${lab}</button>`).join("")}</div>`;
}
function dtStartPanel() {
  const t = S.parse(dtTodayKey()), k = (d) => S.ymd(d);
  const nextMon = S.addDays(t, ((8 - t.getDay()) % 7) || 7);
  const nextMonth = new Date(t.getFullYear(), t.getMonth() + 1, 1);
  const tomorrow = S.addDays(t, 1);
  const chips = dtChips([["Today", k(t)], ["Tomorrow", k(tomorrow)], [dtNice(k(nextMon)).replace(/^(\w+) (\d+).*/, "$1 $2"), k(nextMon)], [`1 ${MON3[nextMonth.getMonth()]}`, k(nextMonth)]], form.start);
  if (form.startLocked) return `<div class="dtt">Starting day</div><div class="dht">This habit started on <b>${dtNice(form.start, true)}</b>. The starting day can only be changed before it begins.</div>`;
  const hint = form.start === dtTodayKey() ? "Starts <b>today</b>." : `Starts <b>${dtNice(form.start, true)}</b>. It stays on Today as "coming up" and nothing is counted before that day.`;
  return `<div class="dtt">Starting day</div>${chips}${dtCalendar("start", form.start, dtTodayKey())}<div class="dht">${hint}</div>`;
}
function dtEndPanel() {
  const from = form.start || dtTodayKey(), min = from > dtTodayKey() ? from : dtTodayKey();
  const at = (n) => S.ymd(S.addDays(S.parse(from), n - 1));
  const chips = dtChips([["1 week", at(7)], ["2 weeks", at(14)], ["1 month", at(30)], ["3 months", at(90)]], form.deadline);
  let hint = "No end date. Pick a day if this habit should stop.";
  if (form.deadline) {
    const total = Math.round((S.parse(form.deadline) - S.parse(from)) / DAY_MS) + 1;
    hint = `<b>${total} day${total === 1 ? "" : "s"}</b> in total, ending <b>${dtNice(form.deadline, true)}</b>. It counts down on Today, then leaves the list.`;
  }
  const clear = form.deadline ? '<button type="button" class="dclr" data-clear="1">Remove the end date</button>' : "";
  return `<div class="dtt">End date</div>${chips}${dtCalendar("end", form.deadline, min)}<div class="dht">${hint}</div>${clear}`;
}
function syncDates() {
  const open = form.open;
  const keys = { start: $("dk-start"), end: $("dk-end"), rem: $("dk-rem") };
  for (const id of Object.keys(keys)) keys[id].classList.toggle("on", open === id);
  keys.start.classList.toggle("set", form.start > dtTodayKey());
  keys.start.classList.toggle("locked", !!form.startLocked);
  keys.end.classList.toggle("set", !!form.deadline);
  keys.rem.classList.toggle("set", !!form.notify);
  $("dp-start").hidden = open !== "start"; $("dp-end").hidden = open !== "end"; $("dp-rem").hidden = open !== "rem";
  if (open === "start") $("dp-start").innerHTML = dtStartPanel();
  if (open === "end") $("dp-end").innerHTML = dtEndPanel();
}
function dtPick(key, kind) {
  if (kind === "start") {
    form.start = key; dtShown.start = null;
    if (form.deadline && form.deadline < key) form.deadline = null;      // an end date before the new start makes no sense
  } else form.deadline = key;
  dtShown[kind] = null; syncForm();
}
for (const id of ["start", "end", "rem"]) {
  $("dk-" + id).onclick = () => {
    form.open = form.open === id ? null : id;
    if (id === "start") dtShown.start = null;
    if (id === "end") dtShown.end = null;
    syncForm();
    const p = $("dp-" + id); if (!p.hidden) setTimeout(() => p.scrollIntoView({ block: "nearest", behavior: "smooth" }), 30);
  };
}
for (const kind of ["start", "end"]) {
  $("dp-" + kind).addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.nav) { const m = dtShown[kind]; dtShown[kind] = new Date(m.getFullYear(), m.getMonth() + +b.dataset.nav, 1); syncForm(); return; }
    if (b.dataset.clear) { form.deadline = null; dtShown.end = null; syncForm(); return; }
    if (b.dataset.d) dtPick(b.dataset.d, kind);
  });
}

/* ---------- update 44: sheets stop moving the page behind them; drag down from the top to close ---------- */
function sheetDrag(sheet, close) {
  const card = sheet.querySelector(".sheet-card");
  let y0 = null, x0 = 0, drag = false, dy = 0;
  sheet.addEventListener("touchstart", (e) => {
    const t = e.touches[0]; y0 = t.clientY; x0 = t.clientX; drag = false; dy = 0;
    if (e.target.closest(".ibox,.wheel,textarea,.dpan .cal")) y0 = null;
  }, { passive: true });
  sheet.addEventListener("touchmove", (e) => {
    const t = e.touches[0];
    if (!card.contains(e.target)) { e.preventDefault(); return; }                      // backdrop: nothing scrolls
    if (y0 === null) return;
    const d = t.clientY - y0;
    if (!drag) {
      if (d > 8 && card.scrollTop <= 0 && Math.abs(d) > Math.abs(t.clientX - x0)) { drag = true; card.style.animation = "none"; card.style.transition = "none"; }
      else { if (d > 0 && card.scrollTop <= 0) e.preventDefault(); return; }
    }
    e.preventDefault(); dy = Math.max(0, d); card.style.transform = `translateY(${dy}px)`;
  }, { passive: false });
  const end = () => {
    if (!drag) { y0 = null; return; }
    drag = false; y0 = null;
    card.style.transition = "transform .18s ease-out";
    if (dy > 90) { card.style.transform = "translateY(100%)"; setTimeout(() => { close(); card.style.transform = ""; card.style.transition = ""; card.style.animation = ""; }, 160); }
    else { card.style.transform = ""; setTimeout(() => { card.style.transition = ""; card.style.animation = ""; }, 200); }
  };
  sheet.addEventListener("touchend", end); sheet.addEventListener("touchcancel", end);
}
sheetDrag($("sheet"), () => closeEditor());
sheetDrag($("tsheet"), () => closeTask());
