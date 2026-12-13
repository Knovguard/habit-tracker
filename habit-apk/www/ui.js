/* Editor sheet, swipeable period pager, Progress + habit detail screens, navigation */

const KIND = { weeks: "week", months: "month", years: "year" };
const GCOL = { S: "#ffd84a", A: "#4ee38f", B: "#9be85a", C: "#ffc94a", D: "#ff9f4a", E: "#ff7152", F: "#ff5566" };
const MON3 = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const DOW3 = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* =====================================================================
   Add / edit habit
   ===================================================================== */
let editing = null;           // habit being edited, or null when adding
const EVERY_MAX = { day: 90, week: 52, month: 24 };
const CYCLE_MAX_TARGET = 15;
const form = { icon: DEFAULT_ICON, freq: "day", custom: false, every: 3, unit: "week", target: 1, notify: false, times: ["09:00"], items: { week: [], month: [] },
  endOpen: false, deadline: null, start: null, startLocked: false, open: null };
const WD_ORDER = [1, 2, 3, 4, 5, 6, 0];   // Monday first
const reminderCount = () => (form.custom || form.freq === "day" ? form.times.length : form.items[form.freq].length);

const habitIcons = makeIconPicker("f", "habit", (ic) => { form.icon = ic; });
const wheelN = makeWheel($("f-wn"), (v) => { form.every = v; syncForm(); });
const wheelU = makeWheel($("f-wu"), (v) => { form.unit = v; form.every = Math.min(form.every, EVERY_MAX[v]); syncForm(); });
function syncWheels() {
  wheelN.set(Array.from({ length: EVERY_MAX[form.unit] - 1 }, (_, i) => ({ v: i + 2, text: i + 2 })), form.every);
  wheelU.set(["day", "week", "month"].map((u) => ({ v: u, text: u + "s" })), form.unit);
}
/** The first day the "every X" count starts from: kept while X and the unit stay the same. */
function formAnchor() {
  const kept = editing && editing.created <= S.ymd(appNow()) && editing.every === form.every && editing.freq === form.unit && editing.anchor;
  return kept || form.start || S.ymd(appNow());
}
function everyHint() {
  const ref = form.start && form.start > S.ymd(appNow()) ? S.parse(form.start) : appNow();
  const [s, e] = S.roundAt({ freq: form.unit, every: form.every, anchor: formAnchor() }, ref);
  const day = (d) => `${d.getDate()} ${MON3[d.getMonth()]}`;
  const times = form.target === 1 ? "once" : form.target === 2 ? "twice" : `${form.target} times`;
  return `Do it ${times} between ${day(s)} and ${day(e)}, then again every ${form.every} ${form.unit}s.`;
}
function buildTimes() {
  const box = $("f-times");
  box.innerHTML = "";
  if (form.custom || form.freq === "day") {
    form.times.slice(0, form.custom ? 1 : 10).forEach((t, i) => {
      const l = document.createElement("label");
      l.innerHTML = `<span>${form.custom ? "Reminder" : `Reminder ${i + 1}`}</span><input type="time" value="${t}">`;
      l.querySelector("input").oninput = (e) => { if (e.target.value) form.times[i] = e.target.value; };
      box.appendChild(l);
    });
    return;
  }
  const items = form.items[form.freq];
  items.forEach((x, i) => {
    const row = document.createElement("div");
    row.className = "slot";
    const nth = form.freq === "month"
      ? `<select class="s-nth">${[1, 2, 3, 4, 5].map((n) => `<option value="${n}"${n === x.nth ? " selected" : ""}>${Notify.NTH_NAMES[n]}</option>`).join("")}</select>`
      : "";
    const wd = `<select class="s-wd">${WD_ORDER.map((d) => `<option value="${d}"${d === x.wd ? " selected" : ""}>${Notify.WD_NAMES[d]}</option>`).join("")}</select>`;
    row.innerHTML = `<span class="s-n">${i + 1}</span>${nth}${wd}<input class="s-time" type="time" value="${x.time}">`;
    const q = (c) => row.querySelector(c);
    if (nth) q(".s-nth").onchange = (e) => { x.nth = +e.target.value; };
    q(".s-wd").onchange = (e) => { x.wd = +e.target.value; };
    q(".s-time").oninput = (e) => { if (e.target.value) x.time = e.target.value; };
    box.appendChild(row);
  });
}
function ensureItems() {
  for (const f of ["week", "month"]) {
    if (!form.items[f].length) form.items[f] = Notify.defaultItems(f, 1);
  }
}
const NOTIF_TEXT = {
  day:   ["Notifications per day",   "At what time?",           "Reminders are sent by the Android app, every day at these times."],
  week:  ["Notifications per week",  "On which day and time?",  "Each reminder repeats every week, e.g. every Monday at 10:00."],
  month: ["Notifications per month", "On which day and time?",  "Pick e.g. the 2nd Monday at 10:00. The app schedules the next 12 months each time you open it."],
};
function syncForm() {
  const [lo, hi] = form.custom ? [1, CYCLE_MAX_TARGET] : LIMITS[form.freq];
  form.target = Math.max(lo, Math.min(hi, form.target));
  $("f-target").textContent = form.target;
  $("f-period").textContent = form.custom ? `Times every ${form.every} ${form.unit}s` : `Times per ${FREQ[form.freq].label}`;
  $("f-hint").textContent = form.custom ? everyHint() : FREQ[form.freq].hint;
  document.querySelectorAll("#f-freq button").forEach((b) => b.classList.toggle("on", b.dataset.freq === (form.custom ? "every" : form.freq)));
  $("f-wheels").hidden = !form.custom;
  if (form.custom) syncWheels();
  $("n-stepper").hidden = form.custom;
  $("n-label").hidden = form.custom;
  $("f-notify").checked = form.notify;
  $("f-notif-box").hidden = !form.notify;
  $("n-count").textContent = reminderCount();
  [$("n-label").textContent, $("n-when").textContent, $("n-hint").textContent] = form.custom
    ? ["", "At what time?", `One reminder on the first day of every ${form.every} ${form.unit}s.`]
    : NOTIF_TEXT[form.freq];
  buildTimes();
  if (typeof syncDates === "function") syncDates();
}
function openEditor(habit) {
  editing = habit || null;
  $("sheet-title").textContent = habit ? "Edit habit" : "New habit";
  $("f-name").value = habit ? habit.name : "";
  form.icon = habit ? habit.icon : DEFAULT_ICON;
  form.custom = !!habit && S.isCycle(habit);
  form.every = form.custom ? habit.every : 3;
  form.unit = form.custom ? habit.freq : "week";
  form.freq = habit && !form.custom ? habit.freq : "day";
  form.target = habit ? habit.target : 1;
  const n = habit && habit.notify;
  form.notify = !!(n && n.on);
  form.times = n && n.times && n.times.length ? n.times.slice(0, 6) : Notify.defaultTimes(1);
  form.items = { week: [], month: [] };
  if (n && !form.custom && habit.freq !== "day") form.items[habit.freq] = Notify.cleanItems(n.items, habit.freq);
  ensureItems();
  form.deadline = habit && habit.deadline ? habit.deadline : null;
  form.endOpen = !!form.deadline;
  form.start = habit ? habit.created : S.ymd(appNow());
  form.startLocked = !!habit && habit.created <= S.ymd(appNow());
  form.open = null;
  if (!habit && habitDraft && performance.now() - habitDraft.at < 60000) {
    Object.assign(form, habitDraft.form, { open: null }); $("f-name").value = habitDraft.name;
  }
  habitDraft = null;
  $("f-delete").hidden = !habit;
  $("sheet").hidden = false;
  habitIcons.open(form.icon);
  syncForm();
  $("sheet").querySelector(".sheet-card").scrollTop = 0;
  pushNav("hsheet", () => closeEditor());
  if (!habit) setTimeout(() => $("f-name").focus(), 50);
}
/* A new-habit sheet that was dismissed (not saved) is remembered for one minute, in memory only. */
let habitDraft = null;
function closeEditor(saved) {
  if (!editing && !saved && !$("sheet").hidden) habitDraft = { at: performance.now(), name: $("f-name").value, form: JSON.parse(JSON.stringify(form)) };
  if (saved) habitDraft = null;
  $("sheet").hidden = true; editing = null; dropNav("hsheet");
}

document.querySelectorAll("#f-freq button").forEach((b) => {
  b.onclick = () => {
    form.custom = b.dataset.freq === "every";
    if (form.custom && !form.times.length) form.times = Notify.defaultTimes(1);
    else form.freq = b.dataset.freq;
    ensureItems(); syncForm();
  };
});
$("f-minus").onclick = () => { form.target--; syncForm(); };
$("f-plus").onclick = () => { form.target++; syncForm(); };

$("f-notify").onchange = async (e) => {
  if (e.target.checked) {
    const ok = await Notify.ask();
    if (!ok) { e.target.checked = false; toast("Allow notifications for this app in Android settings"); return; }
    form.notify = true;
    if (!form.times.length) form.times = Notify.defaultTimes(1);
  } else form.notify = false;
  syncForm();
};
function setCount(n) {
  const max = Notify.MAX[form.freq];
  n = Math.max(1, Math.min(max, n));
  if (form.freq === "day") {
    const old = form.times.length;
    if (n === old) return;
    const untouched = JSON.stringify(form.times) === JSON.stringify(Notify.defaultTimes(old));
    if (untouched) form.times = Notify.defaultTimes(n);
    else if (n < old) form.times = form.times.slice(0, n);
    else {
      const spare = Notify.defaultTimes(n).find((t) => !form.times.includes(t));
      form.times.push(spare || "12:00");
    }
  } else {
    const items = form.items[form.freq];
    if (n < items.length) items.length = n;
    else {
      const fresh = Notify.defaultItems(form.freq, n);
      const key = (x) => `${x.nth || 0}-${x.wd}-${x.time}`;
      while (items.length < n) {
        items.push(fresh.find((x) => !items.some((y) => key(y) === key(x))) || fresh[items.length]);
      }
    }
  }
  syncForm();
}
$("n-minus").onclick = () => setCount(reminderCount() - 1);
$("n-plus").onclick = () => setCount(reminderCount() + 1);

$("f-cancel").onclick = closeEditor;
$("sheet").addEventListener("click", (e) => { if (e.target.id === "sheet") closeEditor(); });
$("fab").onclick = () => { $("addmenu").hidden = !$("addmenu").hidden; };
$("am-habit").onclick = () => { $("addmenu").hidden = true; showScreen("today"); openEditor(null); };
$("am-task").onclick = () => { $("addmenu").hidden = true; showScreen("today"); openTask(null); };
document.addEventListener("click", (ev) => { if (!ev.target.closest("#fab, #addmenu")) $("addmenu").hidden = true; });

$("f-save").onclick = () => {
  const name = $("f-name").value.trim();
  if (!name) { toast("Give your habit a name"); $("f-name").focus(); return; }
  if ((form.custom || form.freq !== "day") && (!form.notify || !reminderCount())) {   // weekly, monthly and "every X" habits need a reminder day: it is what puts them on Today
    ensureItems(); form.open = "rem";
    if (!form.notify) { $("f-notify").checked = true; $("f-notify").onchange({ target: $("f-notify") }); } else syncForm();
    toast("This habit needs a reminder day. Set one, then save.");
    setTimeout(() => $("dp-rem").scrollIntoView({ block: "nearest", behavior: "smooth" }), 60);
    return;
  }
  const freq = form.custom ? form.unit : form.freq;
  const notify = { on: form.notify, times: form.custom ? form.times.slice(0, 1) : form.times.slice(), items: form.custom || freq === "day" ? [] : form.items[freq].map((x) => ({ ...x })) };
  const cycle = form.custom ? { every: form.every, anchor: formAnchor() } : {};
  const todayKey = S.ymd(appNow());
  form.endOpen = !!form.deadline;
  const startKey = form.startLocked ? editing.created : (form.start && form.start > todayKey ? form.start : todayKey);
  if (form.endOpen) {
    if (form.deadline < todayKey) { toast("The last day can't be in the past"); return; }
    if (form.deadline < startKey) { toast("The last day can't be before the first day"); return; }
  }
  const end = form.endOpen ? { deadline: form.deadline, dlStart: editing && editing.deadline === form.deadline && editing.dlStart && startKey <= todayKey ? editing.dlStart : startKey } : {};
  if (editing) {
    delete editing.deadline; delete editing.dlStart; delete editing.every; delete editing.anchor;
    Object.assign(editing, { name, icon: form.icon, freq, target: form.target, notify, created: startKey }, cycle, end);
  } else {
    state.habits.push({ id: uid(), name, icon: form.icon, freq, target: form.target, notify, created: startKey, ...cycle, ...end });
  }
  save(); closeEditor(true); render(); Notify.sync(state.habits);
};
$("f-delete").onclick = () => {
  if (!editing) return;
  if (!confirm(`Delete "${editing.name}"? Its history will be removed too.`)) return;
  const id = editing.id;
  state.habits = state.habits.filter((h) => h.id !== id);
  for (const k of Object.keys(state.log)) {
    delete state.log[k][id];
    if (!Object.keys(state.log[k]).length) delete state.log[k];
  }
  save(); closeEditor();
  if (detailHabit && detailHabit.id === id) { detailHabit = null; showScreen("today"); }
  render(); Notify.sync(state.habits);
};

/* =====================================================================
   Shared helpers for the graphs
   ===================================================================== */
function firstDataDay() {
  let first = null;
  for (const h of state.habits) { const d = S.parse(h.created); if (!first || d < first) first = d; }
  for (const k of Object.keys(state.log)) { const d = S.parse(k); if (!first || d < first) first = d; }
  return first || appNow();
}
function periodLabel(kind, s) {
  if (kind === "year") return String(s.getFullYear());
  if (kind === "month") return s.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const w = S.isoWeek(s);
  return `Week ${w.week}, ${w.year}`;
}
/** idx = how many periods back from the current one (0 = the current one). */
function relativePeriod(kind, idx) {
  if (idx === 0) return "current";
  if (idx === 1) return "last " + kind;
  return `${idx} ${kind}s ago`;
}
function periodSub(kind, s, e) {
  const o = { day: "numeric", month: "short" };
  if (kind === "year") return "Jan 1 to Dec 31";
  return `${s.toLocaleDateString(undefined, o)} to ${e.toLocaleDateString(undefined, o)}`;
}

/** Shown while the period still contains today: today is not scored until it is over. */
function pendingNote(e, now) {
  const nowKey = S.ymd(now);
  return S.ymd(e) >= nowKey ? `<div class="pending"><span>🌙</span> Today isn't counted until the day is over. It joins your score tomorrow.</div>` : "";
}

/* ---------- colours: shades of the habit's type colour, gold = the maximum ---------- */
const GOLD = "#ffd84a";
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function mixHex(a, b, t) {
  const x = hexRgb(a), y = hexRgb(b);
  return "#" + x.map((v, i) => Math.round(v * t + y[i] * (1 - t)).toString(16).padStart(2, "0")).join("");
}
const MOON = "#efe6c6", PURPLE = "#b18cff";
/** The colour of what is being shown: its frequency colour for one habit, moon cream for all habits together. */
const typeColor = (habits) => (habits.length === 1 ? FREQ[habits[0].freq].color : MOON);
/** Bar colour for a consistency percentage: a stronger shade the higher it is, gold once it is (almost) all of it. */
function barFill(pct, base) {
  if (pct >= 95) return GOLD;
  const op = pct >= 85 ? .78 : pct >= 70 ? .64 : pct >= 55 ? .52 : pct >= 40 ? .40 : pct >= 25 ? .30 : .22;
  return mixHex(base, "#0c1233", op);
}

/** Bars of a period for one habit or all habits: [{label, v, sch, pct, future}]. Year bars are consistency per month. */
function timeBars(kind, s, e, today, habits) {
  const one = habits.length === 1 ? habits[0] : null;
  const bars = [];
  if (kind === "year") {
    for (let m = 0; m < 12; m++) {
      const ms = new Date(s.getFullYear(), m, 1), me = S.monthRange(ms)[1];
      if (ms > today) { bars.push({ label: MON3[m][0], future: true }); continue; }
      const ov = S.buildReport(habits, state.log, "month", ms, me, today).overall;
      bars.push({ label: MON3[m][0], v: ov ? ov.pct : 0, sch: 100, pct: ov ? ov.pct : 0 });
    }
    return { title: "Consistency per month", bars };
  }
  for (let d = new Date(s); d <= e; d = S.addDays(d, 1)) {
    const dd = new Date(d), key = S.ymd(dd), day = state.log[key] || {};
    const v = habits.reduce((a, h) => a + (day[h.id] || 0), 0);
    const label = kind === "week" ? DOW3[(dd.getDay() + 6) % 7][0] : String(dd.getDate());
    let pct;
    if (one) pct = S.isDaily(one) ? 100 * Math.min(v, one.target) / one.target : v > 0 ? 100 : 0;
    else { const sc = S.dayHeat(habits, state.log, key).score; pct = sc == null ? 0 : sc * 100; }
    bars.push({ label, v, sch: one && S.isDaily(one) ? one.target : 0, pct, future: dd > today });
  }
  return { title: "Battles won per day", bars };
}

/** The bar chart: thin rounded bars in shades of `base`, gold for the maximum, a dark bar behind = what was scheduled. */
function barSvg(bars, { kind, base, ghost }) {
  const W = 340, H = 128, pl = 6, pb = 18, pt = 8, n = bars.length, ch = H - pb - pt;
  const top = Math.max(1, ...bars.map((b) => Math.max(b.v || 0, b.sch || 0))) * 1.06;
  const bwt = (W - pl * 2) / n, bw = bwt * (n < 15 ? .62 : .6), rx = Math.min(5, bw / 2);
  const every = n <= 12 ? 1 : 5;
  let out = `<svg class="bars" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img"><defs><linearGradient id="gd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b8"/><stop offset="1" stop-color="#ffd84a"/></linearGradient></defs>`;
  bars.forEach((b, i) => {
    const x = pl + i * bwt + (bwt - bw) / 2;
    if (b.moved) {                                      // rescheduled: dashed grey bar, with the new day above it
      const hm = ch * .82, y = H - pb - hm;
      out += `<rect class="mvbar" x="${(x + .5).toFixed(1)}" y="${y.toFixed(1)}" width="${(bw - 1).toFixed(1)}" height="${hm.toFixed(1)}" rx="${rx.toFixed(1)}" fill="rgba(140,146,175,.18)" stroke="#8c92af" stroke-width="1.1" stroke-dasharray="3 3"/>`;
      if (kind !== "year") out += `<text x="${(x + bw / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" style="font-size:${n > 12 ? 7.5 : 10}px;font-weight:700;fill:#b9bed6">${n > 12 ? "" : "› "}${S.parse(b.moved).getDate()}</text>`;
    } else if (b.future) out += `<rect x="${x.toFixed(1)}" y="${H - pb - 3}" width="${bw.toFixed(1)}" height="3" rx="1.5" fill="#28326a" fill-opacity=".55"/>`;
    else {
      if (ghost && b.sch) { const hs = (b.sch / top) * ch; out += `<rect x="${x.toFixed(1)}" y="${(H - pb - hs).toFixed(1)}" width="${bw.toFixed(1)}" height="${hs.toFixed(1)}" rx="${rx.toFixed(1)}" fill="#242c63"/>`; }
      if (b.v > 0) {
        const hd = Math.max(3, (b.v / top) * ch), y = (H - pb - hd).toFixed(1);
        if (b.pct >= 95) out += `<rect class="gold" x="${x.toFixed(1)}" y="${y}" width="${bw.toFixed(1)}" height="${hd.toFixed(1)}" rx="${rx.toFixed(1)}" fill="url(#gd)"/>`;
        else out += `<rect x="${x.toFixed(1)}" y="${y}" width="${bw.toFixed(1)}" height="${hd.toFixed(1)}" rx="${rx.toFixed(1)}" fill="${base}" fill-opacity="${barOpacity(b.pct)}"/>`;
      } else if (!(ghost && b.sch)) out += `<rect x="${x.toFixed(1)}" y="${H - pb - 3}" width="${bw.toFixed(1)}" height="3" rx="1.5" fill="#28326a"/>`;
    }
    if (b.label && (i % every === 0 || (n > 12 && i === n - 1))) out += `<text x="${(x + bw / 2).toFixed(1)}" y="${H - 3}" font-size="9.5" fill="#6f79a8" text-anchor="middle">${b.label}</text>`;
  });
  return out + "</svg>";
}
/** How strong a bar's shade is for a consistency percentage (F ... A). Gold takes over from 95%. */
function barOpacity(pct) { return pct >= 85 ? .78 : pct >= 70 ? .64 : pct >= 55 ? .52 : pct >= 40 ? .40 : pct >= 25 ? .30 : .22; }

/** Bar chart with its title and a note (used on the Today habit screen). */
function timeChart(kind, s, e, today, habits) {
  const base = typeColor(habits), { title, bars } = timeBars(kind, s, e, today, habits);
  const note = `<div class="noteline" style="padding:4px 0 0">${kind === "year" ? "Shade = how consistent that month was. Gold = the maximum (S)." : "Shade = share of that day's goal you hit. Gold = all of it."}</div>`;
  return `<h4>${title}</h4>${barSvg(bars, { kind, base })}${note}`;
}

/* =====================================================================
   Swipeable period pager (used by Progress and by the habit screen)
   ===================================================================== */
function makePager(cfg) {
  let tab = "weeks", idx = 0;
  const el = (id) => document.getElementById(id);
  const periods = () => S.listPeriods(KIND[tab], cfg.first(), appNow());

  function draw(anim) {
    const slide = el(cfg.slide);
    const list = periods();
    if (!list.length) { slide.innerHTML = ""; return; }
    idx = Math.max(0, Math.min(idx, list.length - 1));
    // Today is still being logged, so scores only count days up to yesterday.
    const now = appNow(), today = S.addDays(now, -1), kind = KIND[tab], [s, e] = list[idx];
    const rep = S.buildReport(cfg.habits(), state.log, kind, s, e, today);

    document.querySelectorAll(`#${cfg.tabs} button`).forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
    if (cfg.name && el(cfg.name)) {
      el(cfg.name).textContent = periodLabel(kind, s) + "  (" + relativePeriod(kind, idx) + ")";
      el(cfg.range).textContent = periodSub(kind, s, e);
      el(cfg.prev).disabled = idx >= list.length - 1;
      el(cfg.next).disabled = idx <= 0;
    }
    if (cfg.onDraw) cfg.onDraw({ kind, s, e });

    slide.innerHTML = cfg.slideHtml({ kind, s, e, today, now, rep, idx, count: list.length });
    slide.classList.remove("enter-l", "enter-r");
    if (anim) { void slide.offsetWidth; slide.classList.add("enter-" + anim); }
  }
  function step(dir) {          // +1 = older period, -1 = newer
    const n = idx + dir;
    if (n < 0 || n >= periods().length) return;
    idx = n;
    draw(dir > 0 ? "l" : "r");
  }
  document.querySelectorAll(`#${cfg.tabs} button`).forEach((b) => {
    b.onclick = () => { tab = b.dataset.tab; idx = 0; draw(); };
  });
  if (cfg.prev && el(cfg.prev)) { el(cfg.prev).onclick = () => step(+1); el(cfg.next).onclick = () => step(-1); }

  const pane = el(cfg.pane), slide = el(cfg.slide);
  let x0 = 0, dx = 0, on = false;
  pane.addEventListener("pointerdown", (ev) => { on = true; x0 = ev.clientX; dx = 0; slide.style.transition = "none"; });
  pane.addEventListener("pointermove", (ev) => {
    if (!on) return;
    dx = ev.clientX - x0;
    slide.style.transform = `translateX(${dx * 0.5}px)`;
  });
  const end = () => {
    if (!on) return;
    on = false;
    slide.style.transition = "transform .18s";
    slide.style.transform = "";
    if (Math.abs(dx) > 55) step(dx > 0 ? +1 : -1);
    dx = 0;
  };
  pane.addEventListener("pointerup", end);
  pane.addEventListener("pointercancel", end);
  pane.addEventListener("pointerleave", end);

  return {
    draw, step,
    reset() { tab = "weeks"; idx = 0; },
    current() { const l = periods(); const i = Math.min(idx, l.length - 1); return { kind: KIND[tab], s: l[i][0], e: l[i][1] }; },
  };
}

/* =====================================================================
   Progress screen (all habits)
   ===================================================================== */
/** Why a habit has no score for a period. */
function skipText(row, h) {
  if (row.why === "long") return S.isCycle(h) ? "Scored in the Month and Year views." : "Monthly habits are scored in the Month and Year views.";
  if (row.why === "open") return `Still time left: ${h.target}× ${S.everyText(h)}.`;
  return "Not active in this period.";
}
function habitBars(rep) {
  if (!rep.rows.length) return `<div class="noteline">No habits yet.</div>`;
  return rep.rows.map((r) => {
    const h = r.habit, f = FREQ[h.freq];
    if (r.skipped) {
      const why = r.why === "long" ? "scored in month and year" : r.why === "open" ? "still time left" : "not active yet";
      return `<div class="hb skip pick" data-habit="${esc(h.id)}" role="button" tabindex="0"><div class="hn">${esc(h.icon)} ${esc(h.name)}</div><div class="hr">${why}</div><div class="ht"></div></div>`;
    }
    const pct = Math.round(r.pct);
    return `<div class="hb pick" data-habit="${esc(h.id)}" role="button" tabindex="0"><div class="hn">${esc(h.icon)} ${esc(h.name)} <span class="go">›</span></div>
      <div class="hr"><span>${r.done}/${Math.round(r.expected * 10) / 10}  ·  ${pct}%</span><span class="grade sm g-${r.grade}">${r.grade}</span></div>
      <div class="ht"><div class="hf" style="width:${Math.max(pct, 2)}%;background:${f.color}"></div></div></div>`;
  }).join("");
}

/* ---------- heat map (squares in the type colour; gold = a perfect day) ---------- */
const PANEL = "#0c1233";
/** missed, some, most, perfect (gold) */
const palette = (base) => [mixHex("#ffffff", PANEL, .07), mixHex(base, PANEL, .30), mixHex(base, PANEL, .62), GOLD];
let HEAT = palette(MOON);
const HEAT_NONE = "#10173c", HEAT_FUTURE = "#0e1438";
function heatLevel(score) {
  if (score == null) return -1;
  if (score <= 0) return 0;
  if (score <= .5) return 1;
  if (score < 1) return 2;
  return 3;
}
let progressHabitId = null;      // habit open in the Progress popup (null = all habits); never saved
function selHabit() { return progressHabitId ? state.habits.find((h) => h.id === progressHabitId) || null : null; }
/** Heat value of one day: all habits together, or just the picked habit. */
function heatFor(key) {
  const h = selHabit();
  if (!h) return S.dayHeat(state.habits, state.log, key);
  return S.habitHeat(h, state.log, key);
}
function describeDay(key) {
  const d = S.parse(key);
  const label = d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const nowKey = S.ymd(appNow());
  if (key > nowKey) return `${label}: not yet`;
  if (key === nowKey) return `${label}: today, counted once the day is over`;
  const h = heatFor(key);
  const sel = selHabit();
  if (sel && !S.isDaily(sel)) return h.score == null ? `${label}: nothing logged` : `${label}: done ${h.count}×`;
  if (h.score == null) return `${label}: no goals tracked`;
  if (sel) return `${label}: ${h.done} of ${h.due} (${Math.round(h.score * 100)}%)`;
  return `${label}: ${h.done} of ${h.due} goals (${Math.round(h.score * 100)}%)`;
}

/** One square. `fn(key)` gives {score}. */
function heatRect(x, y, sz, rx, key, todayKey, nowKey, fn) {
  let fill, cls = "";
  if (key <= nowKey && fn(key).moved) {          // a rescheduled task day: dashed grey
    const mark = sz >= 14 ? `<text x="${(x + sz / 2).toFixed(1)}" y="${(y + sz / 2 + 3.8).toFixed(1)}" text-anchor="middle" style="font:700 11px var(--sans);fill:#e6e8f5;pointer-events:none">›</text>` : "";
    return `<rect class="moved${key === nowKey ? " today" : ""}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${sz.toFixed(1)}" height="${sz.toFixed(1)}" rx="${rx}" fill="${sz >= 14 ? "rgba(140,146,175,.25)" : "#6b7192"}"${sz >= 14 ? ' stroke="#aab0cc" stroke-width="1.2" stroke-dasharray="3 2"' : ""} data-d="${key}"/>${mark}`;
  }
  if (key > todayKey) fill = HEAT_FUTURE;
  else { const l = heatLevel(fn(key).score); fill = l < 0 ? HEAT_NONE : HEAT[l]; if (l === 3) cls = "gold"; }
  if (key === nowKey) cls += " today";
  return `<rect${cls ? ` class="${cls.trim()}"` : ""} x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${sz.toFixed(1)}" height="${sz.toFixed(1)}" rx="${rx}" fill="${fill}" data-d="${key}"/>`;
}

/** Month: one square per day, a row per week. */
function heatGrid(s, e, today, todayKey, fn = heatFor) {
  const nowKey = S.ymd(appNow()), sz = 25, g = 5;
  const lead = (s.getDay() + 6) % 7, days = S.diffDays(s, e);
  const rows = Math.ceil((lead + days) / 7), W = 7 * sz + 6 * g, H = 14 + rows * sz + (rows - 1) * g;
  let svg = `<svg class="hm-svg" viewBox="0 0 ${W} ${H}" style="width:${W}px;height:${H}px" role="img" aria-label="Day by day heat map">`;
  DOW3.forEach((d, c) => { svg += `<text x="${c * (sz + g) + sz / 2}" y="9" font-size="9" fill="#6f79a8" text-anchor="middle">${d[0]}</text>`; });
  for (let i = 0; i < days; i++) {
    const date = S.addDays(s, i), c = (lead + i) % 7, r = Math.floor((lead + i) / 7);
    svg += heatRect(c * (sz + g), 14 + r * (sz + g), sz, 7, S.ymd(date), todayKey, nowKey, fn);
  }
  return svg + "</svg>";
}

/** Week: the chosen week and the seven before it, a column per week. */
function heatWeeks(s, today, todayKey, fn = heatFor) {
  const nowKey = S.ymd(appNow()), sz = 16, g = 4.5, lab = 14, cols = 8;
  const W = lab + cols * sz + (cols - 1) * g, H = 7 * sz + 6 * g;
  const first = S.addDays(s, -7 * (cols - 1));
  let svg = `<svg class="hm-svg" viewBox="0 0 ${W} ${H}" style="width:${W}px;height:${H}px" role="img" aria-label="Last 8 weeks heat map">`;
  DOW3.forEach((d, r) => { svg += `<text x="0" y="${(r * (sz + g) + sz * .74).toFixed(1)}" font-size="9" fill="#6f79a8">${d[0]}</text>`; });
  for (let c = 0; c < cols; c++) for (let r = 0; r < 7; r++) {
    const key = S.ymd(S.addDays(first, c * 7 + r));
    svg += heatRect(lab + c * (sz + g), r * (sz + g), sz, 4.5, key, todayKey, nowKey, fn);
  }
  return svg + `</svg><div class="mon" style="width:${W}px;margin:3px auto 0;padding-left:${lab}px"><span>8 weeks ago</span><span>${S.ymd(s) >= S.ymd(S.weekRange(appNow())[0]) ? "this week" : "that week"}</span></div>`;
}

/** Year: 53 thin columns. */
function heatYear(s, today, todayKey, fn = heatFor) {
  const nowKey = S.ymd(appNow());
  const y = s.getFullYear(), jan1 = new Date(y, 0, 1);
  const lead = (jan1.getDay() + 6) % 7, total = S.isLeap(y) ? 366 : 365;
  const cols = Math.ceil((lead + total) / 7), g = 1.3, W = 316, sz = (W - (cols - 1) * g) / cols, H = 7 * sz + 6 * g;
  let svg = `<svg class="hm-svg" viewBox="0 0 ${W} ${H.toFixed(1)}" style="width:100%;height:${H.toFixed(0)}px" role="img" aria-label="Year heat map">`;
  for (let i = 0; i < total; i++) {
    const date = S.addDays(jan1, i), c = Math.floor((lead + i) / 7), r = (date.getDay() + 6) % 7;
    svg += heatRect(c * (sz + g), r * (sz + g), sz, 1.2, S.ymd(date), todayKey, nowKey, fn);
  }
  return svg + `</svg><div class="mon">${MON3.map((m) => `<span>${m[0]}</span>`).join("")}</div>`;
}

const HEAT_TITLE = { week: "Last 8 weeks", month: "Day by day", year: "Whole year" };
/** The heat panel: title (with the tapped day on the right), squares and legend. */
function heatPanel(kind, s, e, today, fn, label) {
  const todayKey = S.ymd(today);
  const grid = kind === "year" ? heatYear(s, today, todayKey, fn) : kind === "month" ? heatGrid(s, e, today, todayKey, fn) : heatWeeks(s, today, todayKey, fn);
  const sq = `<i style="background:${HEAT[0]}"></i><i style="background:${HEAT[1]}"></i><i style="background:${HEAT[2]}"></i><i style="background:${GOLD};box-shadow:0 0 6px rgba(255,216,74,.6)"></i>`;
  return `<div class="pbox"><div class="pt"><b>${HEAT_TITLE[kind]}</b><span id="hm-readout" class="pr"></span></div>${grid}<div class="hl">Less ${sq} ${label}</div></div>`;
}

/** Counts for the notes in the details section. */
function heatNotes(kind, s, e, today) {
  const todayKey = S.ymd(today), one = selHabit();
  let tracked = 0, perfect = 0, sum = 0, total = 0;
  for (let d = new Date(s); d <= e && S.ymd(d) <= todayKey; d = S.addDays(d, 1)) {
    const h = heatFor(S.ymd(d));
    if (h.score == null) continue;
    tracked++; sum += h.score; if (h.score === 1) perfect++;
  }
  const day = (k) => state.log[k] || {};
  for (let d = new Date(s); d <= e && S.ymd(d) <= todayKey; d = S.addDays(d, 1)) { const r = day(S.ymd(d)); (one ? [one] : state.habits).forEach((h) => { total += r[h.id] || 0; }); }
  let line;
  if (one && !S.isDaily(one)) line = tracked ? `${tracked} day${tracked === 1 ? "" : "s"} done  ·  ${total} ${total === 1 ? "battle" : "battles"} won` : "No battles won in this period yet.";
  else line = tracked ? `${tracked} day${tracked === 1 ? "" : "s"} tracked  ·  ${perfect} perfect  ·  average ${Math.round((sum / tracked) * 100)}%` : "Nothing tracked in this period yet.";
  const note = !one ? "Shade = share of that day's goals you hit. Weekly and monthly sessions count when you do them and never count against the other days."
    : S.isDaily(one) ? "Shade = share of this habit's daily target you hit."
    : "Bright days are days you did this habit. Rest days stay dark.";
  return { line, note, tracked, perfect, total, avg: tracked ? sum / tracked : null };
}

/** Opens a habit (or All habits) in the Progress popup. Defined in progress.js. */
function pickHabit(id) { openHabitPop(id); }
/** A tap in the popup: a habit row of the "By habit" list, a day square, or a step to the previous / next period. */
document.addEventListener("click", (ev) => {
  const step = ev.target.closest && ev.target.closest("[data-step]");
  if (step && !step.disabled) {
    if (step.closest("#chart-pane")) progress.step(+step.dataset.step);
    else if (step.closest("#tp-pane") && typeof tpager !== "undefined") tpager.step(+step.dataset.step);
    return;
  }
  const row = ev.target.closest && ev.target.closest("#pop-sum [data-habit]");
  if (row) { pickHabit(row.dataset.habit); return; }
  const t = ev.target.closest && ev.target.closest("#chart-pane [data-d]");
  if (!t) return;
  document.querySelectorAll("#chart-slide .sel").forEach((x) => x.classList.remove("sel"));
  t.classList.add("sel");
  const r = $("hm-readout");
  if (r) r.textContent = describeDay(t.dataset.d);
});
$("pop-sum").addEventListener("keydown", (ev) => {
  if (ev.key !== "Enter" && ev.key !== " ") return;
  const row = ev.target.closest && ev.target.closest("[data-habit]");
  if (row) { ev.preventDefault(); pickHabit(row.dataset.habit); }
});

/** Title row of a chart panel: ‹ This month › on the left, what gold means on the right. */
function chartTitle(kind, s, idx, count, legend) {
  const name = idx === 0 ? "This " + kind : idx === 1 ? "Last " + kind : periodLabel(kind, s);
  const btn = (d, ch, off, label) => `<button type="button" class="stp" data-step="${d}" aria-label="${label}"${off ? " disabled" : ""}>${ch}</button>`;
  return `<div class="pt"><span class="pnav">${btn(1, "‹", idx >= count - 1, "Previous period")}<b>${name}</b>${btn(-1, "›", idx <= 0, "Next period")}</span>${legend}</div>`;
}
const statTiles = (arr) => `<div class="stats">${arr.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join("")}</div>`;

const progress = makePager({
  tabs: "out-tabs",
  pane: "chart-pane", slide: "chart-slide",
  habits: () => { const h = selHabit(); return h ? [h] : state.habits; },
  first: firstDataDay,
  onDraw: ({ kind, s }) => {
    $("btn-export-one").textContent = `Export ${periodLabel(kind, s)} to Excel`;
    const h = selHabit();
    HEAT = palette(typeColor(h ? [h] : []));
  },
  slideHtml: ({ kind, s, e, today, now, rep, idx, count }) => {
    const one = selHabit(), habits = one ? [one] : state.habits;
    const goal = one ? "Target reached" : "All goals done";
    const { bars } = timeBars(kind, s, e, today, habits);
    const legend = `<span class="lg2"><i></i>${goal}</span>`;
    const chart = `<div class="pbox">${chartTitle(kind, s, idx, count, legend)}<div class="chart">${barSvg(bars, { kind, base: typeColor(habits) })}</div></div>`;
    const heat = heatPanel(kind, s, e, today, heatFor, goal);
    const tally = heatNotes(kind, s, e, today);
    let stats, sum;
    const range = `<div class="prange">${periodLabel(kind, s)} · ${periodSub(kind, s, e)}</div>`;
    if (one) {
      const row = rep.rows[0], st = S.streak(one, state.log, now), life = S.lifeReport(one, state.log, now);
      const total = Object.values(state.log).reduce((a, d) => a + (d[one.id] || 0), 0);
      stats = statTiles([[st.best, "Best streak" + (st.unit === "day" || st.unit === "time" ? "" : ` (${st.unit}s)`)], [total, "Times done"], [life ? Math.round(life.pct) + "%" : "–", "Success rate"]]);
      sum = row.skipped
        ? `<div class="sum"><div class="grade big g-none">–</div><div><b>Not scored here</b><span>${skipText(row, one)}</span></div></div>`
        : `<div class="sum"><div class="grade big g-${row.grade}">${row.grade}</div><div><b>${Math.round(row.pct)}% consistency</b><span>${row.done} of ${Math.round(row.expected * 10) / 10} expected</span></div></div>`;
      $("pop-sum").innerHTML = range + sum + pendingNote(e, now) + `<div class="hm-line">${tally.line}</div><div class="hm-note">${tally.note}</div>`;
    } else {
      const ov = rep.overall, nScored = rep.rows.filter((r) => !r.skipped).length;
      stats = statTiles([[tally.total, "Battles won"], [tally.perfect, "Perfect days"], [ov ? Math.round(ov.pct) + "%" : "–", "Consistency"]]);
      sum = `<div class="sum"><div class="grade big g-${ov ? ov.grade : "none"}">${ov ? ov.grade : "–"}</div>
         <div><b>${ov ? Math.round(ov.pct) + "% consistency" : "Nothing to score yet"}</b>
         <span>${ov ? `across ${nScored} habit${nScored === 1 ? "" : "s"}` : "Check some habits first"}</span></div></div>`;
      $("pop-sum").innerHTML = range + sum + pendingNote(e, now) + `<div class="hm-line">${tally.line}</div><div class="hm-note">${tally.note}</div>`
        + `<h4>By habit</h4><div class="pickhint">Tap a habit to open it.</div>${habitBars(rep)}`;
    }
    return chart + heat + stats;
  },
});

async function exportPeriod(kind, s, e) {
  if (!state.habits.length) { toast("Add a habit first"); return; }
  try {
    toast("Building spreadsheet…");
    await Report.exportOne(kind, s, e, Report.habitsFor(state.habits, state.archive, s, e), state.log, appNow());
    toast("Report ready");
  } catch (err) { console.error(err); toast("Export failed"); }
}
$("btn-export-one").onclick = () => { const c = progress.current(); exportPeriod(c.kind, c.s, c.e); };
$("btn-export-all").onclick = async () => {
  if (!state.habits.length) { toast("Add a habit first"); return; }
  try {
    toast("Building workbook…");
    await Report.exportAll(state.habits, state.log, appNow(), firstDataDay(), state.archive);
    toast("Report ready");
  } catch (err) { console.error(err); toast("Export failed"); }
};

/* =====================================================================
   Habit screen (graphs for one habit)
   ===================================================================== */
let detailHabit = null;

const detail = makePager({
  tabs: "d-tabs", name: "d-pname", range: "d-prange", prev: "d-prev", next: "d-next",
  pane: "d-pane", slide: "d-slide",
  habits: () => [detailHabit],
  first: () => S.parse(detailHabit.created),
  slideHtml: ({ kind, s, e, today, now, rep }) => {
    const h = detailHabit, row = rep.rows[0];
    const st = S.streak(h, state.log, now);
    const total = Object.values(state.log).reduce((a, d) => a + (d[h.id] || 0), 0);
    let sum;
    if (row.skipped) {
      sum = `<div class="sum"><div class="grade big g-none">–</div><div><b>Not scored here</b><span>${skipText(row, h)}</span></div></div>`;
    } else {
      sum = `<div class="sum"><div class="grade big g-${row.grade}">${row.grade}</div>
        <div><b>${Math.round(row.pct)}% consistency</b><span>${row.done} of ${Math.round(row.expected * 10) / 10} expected</span></div></div>`;
    }
    const stats = `<div class="stats">
      <div><b>${st.cur}</b><span>${st.unit === "time" ? "in a row" : `${st.unit}${st.cur === 1 ? "" : "s"} streak`}</span></div>
      <div><b>${st.best}</b><span>${st.unit === "time" ? "best in a row" : `best (${st.unit}s)`}</span></div>
      <div><b>${total}</b><span>battles won</span></div></div>`;
    return sum + pendingNote(e, now) + stats + timeChart(kind, s, e, today, [h]);
  },
});

/** The "when" of a habit, spelled out: times for daily, weekdays for weekly, nth weekday for monthly. */
function reminderCard(h) {
  const rows = [];
  if (h.deadline) {
    const left = daysLeft(h, appNow());
    rows.push(`<div class="remrow"><span class="rl">Ends</span><div class="remchips"><span class="rc end">${esc(S.parse(h.deadline).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }))}  ·  ${leftText(left)}</span></div></div>`);
  }
  let chips;
  if (!h.notify || !h.notify.on || !Notify.count(h)) chips = `<span class="rc off">No reminders</span>`;
  else if (h.freq === "day" || S.isCycle(h)) {
    chips = h.notify.times.slice(0, S.isCycle(h) ? 1 : 10).sort().map((t) => `<span class="rc">${esc(t.padStart(5, "0"))}</span>`).join("");
  } else {
    const items = Notify.cleanItems(h.notify.items, h.freq).sort((a, b) => ((a.nth || 0) - (b.nth || 0)) || (((a.wd + 6) % 7) - ((b.wd + 6) % 7)) || a.time.localeCompare(b.time));
    chips = items.map((x) => `<span class="rc">${h.freq === "month" ? `${Notify.NTH_NAMES[x.nth]} ` : "Every "}${Notify.WD_NAMES[x.wd]}${h.freq === "month" ? " of the month" : ""}, ${esc(x.time)}</span>`).join("");
  }
  const lbl = S.isCycle(h) ? `Reminder on the first day of ${S.everyText(h)}, at` : h.freq === "day" ? "Reminders every day at" : h.freq === "week" ? "Reminders every week on" : "Reminders each month on";
  rows.push(`<div class="remrow"><span class="rl">${!h.notify || !h.notify.on ? "Reminders" : lbl}</span><div class="remchips">${chips}</div></div>`);
  return rows.join("");
}

function renderDetail() {
  if (!detailHabit || !$("screen-detail").classList.contains("active")) return;
  if (!state.habits.includes(detailHabit)) return;
  const h = detailHabit, f = FREQ[h.freq];
  $("d-badge").textContent = h.icon;
  $("d-badge").style.setProperty("--c", f.color);
  $("d-name").textContent = h.name;
  $("d-sub").textContent = (S.isCycle(h) ? `${h.target}× ${S.everyText(h)}` : `${h.target}× per ${f.label}`) + (Notify.count(h) ? `  ·  ${Notify.count(h)} reminder${Notify.count(h) === 1 ? "" : "s"}` : "");
  $("d-rem").innerHTML = reminderCard(h);
  detail.draw();
}
function openDetail(h) {
  detailHabit = h;
  detail.reset();
  showScreen("detail");
  renderDetail();
}
$("d-back").onclick = () => showScreen("today");
$("d-edit").onclick = () => { if (detailHabit) openEditor(detailHabit); };

/* =====================================================================
   Eject (save everything to a file) and Insert (restore from that file)
   ===================================================================== */
const BACKUP_APP = "habit-tracker";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function backupJson() {
  return JSON.stringify({ app: BACKUP_APP, version: 3, exportedAt: new Date().toISOString(), habits: state.habits, archive: state.archive || [], tasks: state.tasks || [], taskLinks: state.taskLinks || {}, log: state.log }, null, 1);
}
function textToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function eject() {
  const name = `Athena backup ${S.ymd(appNow())}.json`;
  const json = backupJson();
  if (Native.isNative()) {
    // Android: write the file, then open the share sheet so it can be saved outside the app (Files, Drive...)
    const saved = await Native.call("Filesystem", "writeFile", { path: name, data: textToBase64(json), directory: "CACHE" });
    await Native.call("Share", "share", { title: name, url: saved.uri, dialogTitle: "Save your backup somewhere safe" });
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Validate and clean a backup file's text. Throws an Error with a readable message. */
function parseBackup(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { throw new Error("That file is not an Athena backup."); }
  if (!d || d.app !== BACKUP_APP || !Array.isArray(d.habits) || !d.log || typeof d.log !== "object") {
    throw new Error("That file is not an Athena backup.");
  }
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const cleanList = (list) => list
    .filter((h) => h && typeof h.id === "string" && h.id && typeof h.name === "string" && h.name.trim() && FREQ[h.freq])
    .map((h) => {
      const times = h.notify && Array.isArray(h.notify.times) ? h.notify.times.filter((t) => /^\d{1,2}:\d{2}$/.test(t)).slice(0, 6) : [];
      const every = Math.round(Number(h.every));
      const cyc = every > 1 ? { every: Math.min(every, EVERY_MAX[h.freq]), anchor: DATE_RE.test(h.anchor) ? h.anchor : (DATE_RE.test(h.created) ? h.created : S.ymd(appNow())) } : null;
      return {
        id: h.id,
        name: h.name.trim().slice(0, 30),
        icon: typeof h.icon === "string" && h.icon ? h.icon : DEFAULT_ICON,
        freq: h.freq,
        target: clamp(Math.round(Number(h.target)) || 1, cyc ? 1 : LIMITS[h.freq][0], cyc ? CYCLE_MAX_TARGET : LIMITS[h.freq][1]),
        ...(cyc || {}),
        created: DATE_RE.test(h.created) ? h.created : S.ymd(appNow()),
        ...(DATE_RE.test(h.deadline) ? { deadline: h.deadline, dlStart: DATE_RE.test(h.dlStart) ? h.dlStart : (DATE_RE.test(h.created) ? h.created : S.ymd(appNow())) } : {}),
        notify: (() => {
          const timed = !!cyc || h.freq === "day";
          const items = timed ? [] : Notify.cleanItems(h.notify && h.notify.items, h.freq);
          const has = timed ? times.length > 0 : items.length > 0;
          return { on: !!(h.notify && h.notify.on) && has, times: times.length ? times : Notify.defaultTimes(1), items };
        })(),
      };
    });
  const habits = cleanList(d.habits);
  const archive = cleanList(Array.isArray(d.archive) ? d.archive : []).filter((h) => h.deadline);   // ended habits
  const ids = new Set(habits.concat(archive).map((h) => h.id));
  const log = {};
  let checkins = 0;
  for (const [day, rec] of Object.entries(d.log)) {
    if (!DATE_RE.test(day) || !rec || typeof rec !== "object") continue;
    const out = {};
    for (const [id, n] of Object.entries(rec)) {
      const v = Math.round(Number(n));
      if (ids.has(id) && v > 0) { out[id] = Math.min(v, 50); checkins += out[id]; }
    }
    if (Object.keys(out).length) log[day] = out;
  }
  const tasks = cleanTasks(d.tasks);
  const taskLinks = {};          // hand-made merges and splits of similar tasks (older backups have none)
  if (d.taskLinks && typeof d.taskLinks === "object") {
    for (const [k, v] of Object.entries(d.taskLinks)) if (typeof k === "string" && typeof v === "string" && k && v && k.length <= 80 && v.length <= 80) taskLinks[k] = v;
  }
  return { habits, archive, tasks, taskLinks, log, checkins, exportedAt: typeof d.exportedAt === "string" ? d.exportedAt.slice(0, 10) : null };
}

async function insertFile(file) {
  try {
    const b = parseBackup(await file.text());
    const when = b.exportedAt ? ` saved on ${b.exportedAt}` : "";
    if (!confirm(`Restore ${b.habits.length} habit${b.habits.length === 1 ? "" : "s"} and ${b.checkins} battles won${b.tasks.length ? ` and ${b.tasks.length} task${b.tasks.length === 1 ? "" : "s"}` : ""} from this backup${when}?\n\nThis replaces what is in the app right now.`)) return;
    state.habits = b.habits;
    state.archive = b.archive;
    state.tasks = b.tasks;
    state.taskLinks = b.taskLinks;
    state.log = b.log;
    save();
    detailHabit = null;
    showScreen("today");
    render();
    Notify.sync(state.habits);
    toast("Backup restored");
  } catch (err) {
    console.error(err);
    toast(err && err.message ? err.message : "Could not read that file");
  }
}

$("btn-eject").onclick = async () => {
  try { await eject(); toast("Backup ready: save it somewhere safe"); }
  catch (err) { console.error(err); toast("Eject failed"); }
};
$("btn-insert").onclick = () => $("f-insert").click();
$("f-insert").onchange = (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = "";                       // lets the same file be picked again later
  if (f) insertFile(f);
};

/* =====================================================================
   Navigation
   ===================================================================== */
function showScreen(name) {
  if (name === "today") dropNav("screen");
  else pushNav("screen", () => showScreen("today"));
  $("screen-today").classList.toggle("active", name === "today");
  $("screen-detail").classList.toggle("active", name === "detail");
  $("screen-output").classList.toggle("active", name === "output");
  $("nav-today").classList.toggle("on", name === "today" || name === "detail");
  $("nav-output").classList.toggle("on", name === "output");
  if (name !== "today" && ghost) { ghost = false; render(); }     // leaving Today always returns to the real today
  if (name === "output") renderOutput();
  window.scrollTo(0, 0);
}
$("nav-today").onclick = () => showScreen("today");
$("nav-output").onclick = () => showScreen("output");

render();
Notify.sync(state.habits);
