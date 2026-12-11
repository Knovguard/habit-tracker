/* Progress screen: a grid of your habits (or of your task groups), live search, and the centred popups.
   Tap a habit / "All" / a task group to open its popup. Hold a task group to merge or split it by hand. */

/* ---------- text helpers ---------- */
const pgFold1 = (c) => c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const pgFold = (s) => Array.from(String(s)).map(pgFold1).join("");
const pgKey = (s) => pgFold(s).trim().replace(/\s+/g, " ");

/** Escapes a name and underlines the part that matches the search (ignores capitals and accents). */
function pgMark(name, q) {
  const qf = pgFold(q).trim();
  if (!qf) return esc(name);
  const ch = Array.from(String(name)), f = ch.map(pgFold1);
  let acc = 0;
  const start = f.map((x) => { const a = acc; acc += x.length; return a; });
  const qi = f.join("").indexOf(qf);
  if (qi < 0) return esc(name);
  const qe = qi + qf.length;
  let a = -1, b = -1;
  for (let i = 0; i < ch.length; i++) { if (a < 0 && start[i] + f[i].length > qi) a = i; if (start[i] < qe) b = i; }
  if (a < 0) return esc(name);
  return esc(ch.slice(0, a).join("")) + "<b>" + esc(ch.slice(a, b + 1).join("")) + "</b>" + esc(ch.slice(b + 1).join(""));
}

/* ---------- overlays (same feel as the calendar) ---------- */
function ovOpen(el, id) {
  el.hidden = false;
  void el.offsetWidth;
  el.classList.add("on");
  pushNav(id, () => ovClose(el, id));
}
function ovClose(el, id) {
  dropNav(id);
  if (el.hidden || !el.classList.contains("on")) return;
  el.classList.remove("on");
  setTimeout(() => { if (!el.classList.contains("on")) el.hidden = true; }, 320);
}
const popOpen = () => !$("pop").hidden && $("pop").classList.contains("on");
const closePop = () => ovClose($("pop"), "pop");
$("pop").addEventListener("click", (e) => { if (e.target.id === "pop") closePop(); });
$("pop-close").onclick = closePop;
$("outsheet").addEventListener("click", (e) => { if (e.target.id === "outsheet") ovClose($("outsheet"), "outsheet"); });
$("out-close").onclick = () => ovClose($("outsheet"), "outsheet");
$("pg-docs").onclick = () => ovOpen($("outsheet"), "outsheet");
$("gsheet").addEventListener("click", (e) => { if (e.target.id === "gsheet") ovClose($("gsheet"), "gsheet"); });
$("gs-close").onclick = () => ovClose($("gsheet"), "gsheet");

/* ---------- grade on each habit tile: the last two months ---------- */
/** Grade over the 60 finished days up to yesterday (or to the habit's last day). "X" while the habit is younger than that. */
function pgGrade(h, now) {
  const yest = S.addDays(now, -1);
  let end = yest;
  if (h.deadline) { const dl = S.parse(h.deadline); if (dl < end) end = dl; }
  const start = S.addDays(end, -59);
  if (!h.created || S.parse(h.created) > start) return "X";
  const row = S.buildReport([h], state.log, "year", start, end, end).rows[0];
  return row && !row.skipped ? row.grade : "X";
}

/* ---------- English "same meaning" matching for tasks (all on the phone, no internet) ---------- */
const PG_STOP = new Set(("a an the to for of on in at by with my me our your his her their its this that these those and or from into up out off over " +
  "some any it is be are was were am do does did will would can could should please just also another more new again back about as if so than then them they we you i e").split(" "));
const PG_LIGHT = new Set("buy get purchase grab order pick need remember make take go bring have shop throw".split(" "));   // verbs that say little about *what* the task is
const PG_SYN = { present: "gift", telephone: "call", phone: "call", ring: "call", email: "mail", invoice: "bill", supermarket: "grocery", market: "grocery",
  revise: "study", revision: "study", exercise: "workout", gym: "workout", training: "workout", train: "workout", tidy: "clean", cleanup: "clean",
  doctor: "doc", dr: "doc", medicine: "med", medication: "med", rubbish: "garbage", trash: "garbage", assignment: "homework", payment: "pay", fee: "pay" };
function pgStem(w) {
  w = w.replace(/'s$/, "");
  if (w.length > 4 && w.endsWith("ies")) w = w.slice(0, -3) + "y";
  else if (w.length > 4 && /(ches|shes|sses|xes|zes)$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith("ing")) { w = w.slice(0, -3); if (/([bdgmnprt])\1$/.test(w)) w = w.slice(0, -1); }
  else if (w.length > 4 && w.endsWith("ed")) { w = w.slice(0, -2); if (/([bdgmnprt])\1$/.test(w)) w = w.slice(0, -1); }
  return PG_SYN[w] || w;
}
function pgTokens(key) {
  const words = key.replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean);
  const stems = words.map(pgStem);
  let t = stems.filter((w) => !PG_STOP.has(w) && !PG_LIGHT.has(w) && w.length > 0);
  if (!t.length) t = stems.filter((w) => !PG_STOP.has(w));
  if (!t.length) t = stems.length ? stems : [key];
  return [...new Set(t)];
}
function pgLev(a, b) {
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
const pgSame = (a, b) => a === b || (Math.min(a.length, b.length) >= 5 && pgLev(a, b) <= 1);
function pgSim(A, B) {
  if (!A.length || !B.length) return 0;
  const used = new Set();
  let c = 0;
  for (const a of A) {
    const j = B.findIndex((b, i) => !used.has(i) && pgSame(a, b));
    if (j >= 0) { used.add(j); c++; }
  }
  return c / (A.length + B.length - c);
}
const PG_THRESHOLD = 0.6;

const PG_LEAD = new Set("buy get purchase grab order pick make".split(" "));
/** Tile name: no "a / the", and for merged groups no leading "buy / get ..." ("Buy Luna a gift" -> "Luna gift"). */
function pgShort(w, merged) {
  let a = w.trim().split(/\s+/).filter((x) => !/^(a|an|the)$/i.test(x));
  if (merged) while (a.length > 1 && PG_LEAD.has(a[0].toLowerCase())) a.shift();
  const r = a.join(" ");
  return r ? r.charAt(0).toUpperCase() + r.slice(1) : w;
}

/** Task groups: tasks whose names mean the same thing, plus the merges and splits made by hand (state.taskLinks). */
function pgGroups() {
  const links = state.taskLinks || {};
  const tasks = tasksOf();
  const byKey = new Map();
  for (const t of tasks) {
    const k = pgKey(t.name);
    if (!k) continue;
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(t);
  }
  const pinned = new Set(Object.keys(links).concat(Object.values(links)));
  const groups = new Map();                                    // id -> array of keys
  const add = (id, k) => { if (!groups.has(id)) groups.set(id, []); groups.get(id).push(k); };
  const free = [];
  for (const k of byKey.keys()) { if (pinned.has(k)) add("l:" + (links[k] || k), k); else free.push(k); }
  free.sort((a, b) => byKey.get(b).length - byKey.get(a).length || a.localeCompare(b));
  const clusters = [];
  for (const k of free) {
    const tk = pgTokens(k);
    const c = clusters.find((x) => pgSim(tk, x.tok) >= PG_THRESHOLD);
    if (c) c.keys.push(k); else clusters.push({ tok: tk, keys: [k] });
  }
  clusters.forEach((c) => groups.set("a:" + c.keys[0], c.keys));
  const out = [];
  for (const [id, keys] of groups) {
    const ts = keys.flatMap((k) => byKey.get(k));
    const wording = new Map();                                 // original wording -> how many tasks use it
    ts.forEach((t) => { const w = t.name.trim(); wording.set(w, (wording.get(w) || 0) + 1); });
    const words = [...wording.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length).map((x) => x[0]);
    const iconCount = new Map();
    ts.forEach((t) => iconCount.set(t.icon, (iconCount.get(t.icon) || 0) + 1));
    const icon = [...iconCount.entries()].sort((a, b) => b[1] - a[1])[0][0];
    let done = 0, last = "";
    ts.forEach((t) => { const d = Object.keys(t.doneOn || {}); done += d.length; d.concat([t.date]).forEach((x) => { if (x > last) last = x; }); });
    const name = pgShort(words[0], words.length > 1);
    out.push({ id, keys, tasks: ts, words, name, icon, done, last });
  }
  out.sort((a, b) => b.last.localeCompare(a.last) || a.name.localeCompare(b.name));
  return out;
}

/* ---------- the grid ---------- */
let pgMode = "habits";                 // "habits" or "tasks"; never saved
const PG_INF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16c5 0 7-8 12-8a4 4 0 0 1 0 8c-5 0-7-8-12-8a4 4 0 1 0 0 8"/></svg>';
const gradeBadgeHtml = (g) => g === "X" ? `<i class="gb x">X</i>` : `<i class="gb" style="--gc:${GCOL[g]}">${g}</i>`;

function pgHabitCell(h, q, now, ended) {
  const f = FREQ[h.freq];
  return `<button class="pgcell${ended ? " ended" : ""}" type="button" data-hid="${esc(h.id)}" style="--c:${f.color}">
    <span class="pgt"><span class="pge">${esc(h.icon)}</span>${gradeBadgeHtml(pgGrade(h, now))}${ended ? "" : '<u class="fd"></u>'}</span>
    <span class="pgn">${pgMark(h.name, q)}</span></button>`;
}
function pgTaskCell(g, q) {
  return `<button class="pgcell ptk" type="button" data-gid="${esc(g.id)}">
    <span class="pgt"><span class="pge">${esc(g.icon)}</span><u class="fd"></u></span>
    <span class="pgn">${pgMark(g.name, q)}</span><small class="pgs">×${g.done}</small></button>`;
}

function pgDraw() {
  const now = new Date(), todayKey = S.ymd(now), q = $("search").value;
  let battles = 0;
  for (const rec of Object.values(state.log)) for (const n of Object.values(rec)) battles += n;
  $("bw-count").textContent = battles;
  $("tg-tasks").classList.toggle("on", pgMode === "tasks");
  $("tg-tasks").setAttribute("aria-pressed", pgMode === "tasks");
  $("search").placeholder = pgMode === "tasks" ? "Search tasks" : "Search habits";
  $("search-clear").hidden = q === "";
  const grid = $("pg-grid");
  const qf = pgFold(q).trim();
  let html = "", note = "";
  if (pgMode === "tasks") {
    const list = pgGroups().filter((g) => !qf || g.words.some((w) => pgFold(w).includes(qf)) || pgFold(g.name).includes(qf));
    html = list.map((g) => pgTaskCell(g, q)).join("");
    if (!html) html = `<div class="noteline pgempty">${qf ? `No task matches “${esc(q.trim())}”.` : "No tasks yet. Tap + on Today to add one."}</div>`;
  } else {
    const ended = (h) => !!(h.deadline && h.deadline < todayKey);
    const all = state.habits.filter((h) => !ended(h)).concat(allHabits().filter(ended));
    const list = all.filter((h) => !qf || pgFold(h.name).includes(qf));
    if (!qf) html += `<button class="pgcell all" type="button" data-hid="__all__"><span class="pgt">${PG_INF}</span><span class="pgn">All</span></button>`;
    html += list.map((h) => pgHabitCell(h, q, now, ended(h))).join("");
    if (!list.length) html = `<div class="noteline pgempty">${qf ? `No habit matches “${esc(q.trim())}”.` : "No habits yet."}</div>`;
    if (list.length) note = `Grades show your consistency over the last two months.<br><i class="gb x inl">X</i> means the habit is newer than that.`;
  }
  grid.classList.toggle("ptasks", pgMode === "tasks");
  grid.innerHTML = html;
  $("pg-note").innerHTML = note;
}
function renderOutput() { if ($("screen-output").classList.contains("active")) pgDraw(); }

$("search").addEventListener("input", pgDraw);
$("search").addEventListener("keydown", (e) => { if (e.key === "Enter") $("search").blur(); });
$("search-clear").onclick = () => { $("search").value = ""; pgDraw(); $("search").focus(); };
$("tg-tasks").onclick = () => { pgMode = pgMode === "tasks" ? "habits" : "tasks"; pgDraw(); };

let pgPress = null, pgHeld = false;
const pgGrid = $("pg-grid");
pgGrid.addEventListener("pointerdown", (ev) => {
  pgHeld = false;
  const c = ev.target.closest("[data-gid]");
  if (!c) return;
  clearTimeout(pgPress);
  pgPress = { x: ev.clientX, y: ev.clientY, t: setTimeout(() => { pgHeld = true; openGroupMenu(c.dataset.gid); }, 550) };
});
pgGrid.addEventListener("pointermove", (ev) => {
  if (pgPress && Math.hypot(ev.clientX - pgPress.x, ev.clientY - pgPress.y) > 10) { clearTimeout(pgPress.t); pgPress = null; }
});
["pointerup", "pointercancel", "pointerleave"].forEach((n) => pgGrid.addEventListener(n, () => { if (pgPress) clearTimeout(pgPress.t); pgPress = null; }));
pgGrid.addEventListener("contextmenu", (ev) => { if (ev.target.closest("[data-gid]")) ev.preventDefault(); });
pgGrid.addEventListener("click", (ev) => {
  if (pgHeld) { pgHeld = false; return; }
  const h = ev.target.closest("[data-hid]");
  if (h) { openHabitPop(h.dataset.hid === "__all__" ? null : h.dataset.hid); return; }
  const g = ev.target.closest("[data-gid]");
  if (g) openTaskPop(g.dataset.gid);
});

/* ---------- habit popup ---------- */
const pgChip = (g, proj, tip) => `<i class="gc${proj ? " pj" : ""}" style="--gc:${g ? GCOL[g] : "#55608f"}" title="${tip}">${g || "–"}</i>`;
/** Week / Month / Year tabs: the last finished period on the left, this period's projection on the right (same as Today). */
function pgFillTabs(habits, now) {
  const yest = S.addDays(now, -1);
  const kinds = [["week", "Week", S.weekRange], ["month", "Month", S.monthRange], ["year", "Year", S.yearRange]];
  document.querySelectorAll("#out-tabs button").forEach((b, i) => {
    const [kind, label, rng] = kinds[i];
    const [s, e] = rng(now), prev = rng(S.addDays(s, -1));
    const last = S.buildReport(habits, state.log, kind, prev[0], prev[1], yest).overall;
    const proj = S.projectPeriod(habits, state.log, kind, s, e, now);
    b.innerHTML = pgChip(last && last.grade, false, `Last ${kind}` + (last ? ": " + Math.round(last.pct) + "%" : ": no data"))
      + `<span>${label}</span>` + pgChip(proj && proj.grade, true, `This ${kind} (projected)` + (proj ? ": " + Math.round(proj.pct) + "%" : ""));
  });
}

function pgPopHead(emoji, color, name, sub, task) {
  const b = $("pop-badge");
  b.innerHTML = task ? `<span class="cr">${emoji}</span>` : emoji;
  b.className = "pbadge" + (task ? " ptk" : "");
  b.style.setProperty("--c", color);
  $("pop-name").textContent = name;
  $("pop-sub").textContent = sub;
}

/** "More details" under the charts: opens or closes the extra section. */
function pgMore(btn, box, open) {
  box.hidden = !open;
  btn.setAttribute("aria-expanded", open);
  btn.textContent = open ? "Fewer details" : "More details";
  btn.classList.toggle("open", open);
}
$("pop-more").onclick = () => { pgMore($("pop-more"), $("pop-extra"), $("pop-extra").hidden); if (!$("pop-extra").hidden) $("pop-more").scrollIntoView({ block: "start", behavior: "smooth" }); };
$("tp-more").onclick = () => { pgMore($("tp-more"), $("tp-extra"), $("tp-extra").hidden); if (!$("tp-extra").hidden) $("tp-more").scrollIntoView({ block: "start", behavior: "smooth" }); };

function openHabitPop(id) {
  const h = id ? allHabits().find((x) => x.id === id) : null;
  if (id && !h) return;
  const now = new Date();
  const ended = !!h && !state.habits.some((x) => x.id === id);
  progressHabitId = ended ? null : id;
  $("pop-habit").hidden = false;
  $("pop-task").hidden = true;
  if (h) {
    const f = FREQ[h.freq], st = habitStatus(h, now);
    pgPopHead(esc(h.icon), f.color, h.name, `${h.target} time${h.target === 1 ? "" : "s"} ${S.isCycle(h) ? S.everyText(h) : "a " + f.label}` + (st === "Ongoing" ? "" : "  ·  " + st), false);
  } else {
    pgPopHead(PG_INF, "#efe6c6", "All habits", `${state.habits.length} habit${state.habits.length === 1 ? "" : "s"} together`, false);
  }
  // ended habits only have their whole-life section
  $("out-tabs").hidden = ended; $("chart-pane").hidden = ended; $("pop-more").hidden = ended;
  $("pop-sum").hidden = ended; $("btn-export-one").hidden = ended;
  $("pop-life").innerHTML = h ? lifeHtml(h) : "";
  pgMore($("pop-more"), $("pop-extra"), ended || !h);      // All: details open (the By habit list lives there)
  if (!ended) {
    pgFillTabs(h ? [h] : state.habits, now);
    progress.reset();
    progress.draw();
  }
  if (!popOpen()) ovOpen($("pop"), "pop");
  $("pop-panel").scrollTop = 0;
}

/* ---------- task popup ---------- */
let pgGroup = null;
function pgDay(g, key) {
  let sch = 0, done = 0, to = null;
  for (const t of g.tasks) {
    if (taskOccurs(t, key)) { sch++; if ((t.doneOn || {})[key]) done++; }
    else if (t.moved && t.moved[key]) to = t.moved[key];
  }
  return { sch, done, moved: sch ? null : to };           // "moved": nothing left on that day because it was rescheduled
}
/** The first reschedule in a stretch of days (used when a whole month holds nothing else). */
function pgMovedIn(g, s, e) {
  for (let d = new Date(s); d <= e; d = S.addDays(d, 1)) { const x = pgDay(g, S.ymd(d)); if (x.moved) return x.moved; }
  return null;
}
function pgAgg(g, s, e) {
  let sch = 0, done = 0;
  for (let d = new Date(s); d <= e; d = S.addDays(d, 1)) { const x = pgDay(g, S.ymd(d)); sch += x.sch; done += x.done; }
  return { sch, done };
}
function pgGroupFirst(g) {
  let first = null;
  for (const t of g.tasks) {
    const k = t.dates && t.dates.length ? t.dates[0] : t.date;
    const d = S.parse(k);
    if (!first || d < first) first = d;
  }
  const now = new Date();
  return !first || first > now ? now : first;
}

function pgTaskBars(g, kind, s, e, today) {
  const bars = [];
  if (kind === "year") {
    for (let m = 0; m < 12; m++) {
      const ms = new Date(s.getFullYear(), m, 1), me = S.monthRange(ms)[1];
      const a = ms > today ? { sch: 0, done: 0 } : pgAgg(g, ms, me > today ? today : me);
      const moved = !a.sch && pgMovedIn(g, ms, me);
      if (moved) { bars.push({ label: MON3[m][0], moved }); continue; }
      if (ms > today) { bars.push({ label: MON3[m][0], future: true }); continue; }
      const pct = a.sch ? 100 * a.done / a.sch : 0;
      bars.push({ label: MON3[m][0], v: pct, sch: 100, pct });
    }
  } else {
    for (let d = new Date(s); d <= e; d = S.addDays(d, 1)) {
      const dd = new Date(d), x = pgDay(g, S.ymd(dd));
      bars.push({ moved: x.moved, label: kind === "week" ? DOW3[(dd.getDay() + 6) % 7][0] : String(dd.getDate()), v: x.done, sch: x.sch, pct: x.sch ? 100 * x.done / x.sch : 0, future: dd > today });
    }
  }
  return bars;
}

function pgTaskSlide({ kind, s, e, today, now, idx, count }) {
  const g = pgGroup;
  HEAT = palette(PURPLE);
  const end = e > today ? today : e;
  const a = s > end ? { sch: 0, done: 0 } : pgAgg(g, s, end);
  const pct = a.sch ? Math.round(100 * a.done / a.sch) : null;
  const fn = (key) => { const x = pgDay(g, key); return { score: x.sch ? x.done / x.sch : null, sch: x.sch, done: x.done, moved: x.moved }; };
  const first = pgGroupFirst(g);
  const all = pgAgg(g, first, S.addDays(now, -1) < first ? first : S.addDays(now, -1));
  const rate = all.sch ? Math.round(100 * all.done / all.sch) + "%" : "–";
  const bars = pgTaskBars(g, kind, s, e, today);
  const mv = bars.some((b) => b.moved) ? `<span><i style="background:#6b7192"></i>Moved</span>` : "";
  const legend = kind === "year" ? (mv ? `<span class="lgd">${mv}</span>` : `<span class="lg2"><i></i>All done</span>`)
    : `<span class="lgd"><span><i style="background:${PURPLE}"></i>Done</span><span><i style="background:#242c63"></i>Scheduled</span>${mv}</span>`;
  const chart = `<div class="pbox">${chartTitle(kind, s, idx, count, legend)}<div class="chart">${barSvg(bars, { kind, base: PURPLE, ghost: kind !== "year" })}</div></div>`;
  const heat = heatPanel(kind, s, e, today, fn, "All done");
  const stats = statTiles([[g.done, "Times done"], [all.sch, "Scheduled"], [rate, "Done vs scheduled"]]);
  $("tp-extra").innerHTML = `<div class="prange">${periodLabel(kind, s)} · ${periodSub(kind, s, e)}</div>`
    + `<div class="sum"><div class="tpct">${pct == null ? "–" : pct + "%"}</div><div><b>${pct == null ? "Nothing scheduled" : "done vs scheduled"}</b>
    <span>${pct == null ? "No task of this group fell in this period." : `${a.done} of ${a.sch} done`}</span></div></div>` + pendingNote(e, now)
    + `<div class="hm-note">Dark bar = scheduled, coloured bar = done. Gold = everything scheduled that day was done. Dashed grey = rescheduled.</div>`;
  return chart + heat + stats;
}

const tpager = makePager({
  tabs: "tp-tabs", name: "tp-name", range: "tp-range", prev: "tp-prev", next: "tp-next", pane: "tp-pane", slide: "tp-slide",
  habits: () => [],
  first: () => pgGroupFirst(pgGroup),
  slideHtml: pgTaskSlide,
});
$("tp-pane").addEventListener("click", (ev) => {
  const t = ev.target.closest("[data-d]");
  if (!t || !pgGroup) return;
  document.querySelectorAll("#tp-slide .sel").forEach((x) => x.classList.remove("sel"));
  t.classList.add("sel");
  const r = $("hm-readout"), d = S.parse(t.dataset.d), x = pgDay(pgGroup, t.dataset.d);
  const label = d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  if (r) r.textContent = x.moved ? "" : t.dataset.d > S.ymd(new Date()) ? `${label}: not yet` : t.dataset.d === S.ymd(new Date()) ? `${label}: today, counted once the day is over`
    : x.sch ? `${label}: ${x.done} of ${x.sch} done` : `${label}: nothing scheduled`;
});

function openTaskPop(gid) {
  const g = pgGroups().find((x) => x.id === gid);
  if (!g) return;
  pgGroup = g;
  $("pop-habit").hidden = true;
  $("pop-task").hidden = false;
  pgPopHead(esc(g.icon), PURPLE, g.name, g.words.length === 1 ? "1 wording" : `${g.words.length} wordings, treated as one`, true);
  $("tp-words").innerHTML = g.words.length > 1 ? g.words.map((w) => `<span>${esc(w)}</span>`).join("") : "";
  $("tp-words").hidden = g.words.length < 2;
  pgMore($("tp-more"), $("tp-extra"), false);
  tpager.reset();
  tpager.draw();
  if (!popOpen()) ovOpen($("pop"), "pop");
  $("pop-panel").scrollTop = 0;
}

/* ---------- merge / split by hand (hold a task group) ---------- */
let gsId = null, gsView = "main";
function pgLinkSave() { save(); pgDraw(); }
function pgTouched(g) { const l = state.taskLinks || {}; return g.keys.some((k) => k in l); }
function pgReset(g) {
  const l = state.taskLinks || {};
  for (const k of Object.keys(l)) if (g.keys.includes(k) || g.keys.includes(l[k])) delete l[k];
}
function pgMerge(a, b) {
  const l = (state.taskLinks = state.taskLinks || {});
  const rep = b.keys[0];
  a.keys.concat(b.keys).forEach((k) => { l[k] = rep; });
}
function pgSplit(g, key) {
  const l = (state.taskLinks = state.taskLinks || {});
  const rest = g.keys.filter((k) => k !== key);
  if (!rest.length) return;
  const rep = rest[0];
  rest.forEach((k) => { l[k] = rep; });       // pin the rest together, so the group does not re-form around the split-off wording
  l[key] = key;
}
function openGroupMenu(gid) {
  gsId = gid; gsView = "main";
  const g = pgGroups().find((x) => x.id === gid);
  if (!g) return;
  drawGroupMenu();
  if ($("gsheet").hidden || !$("gsheet").classList.contains("on")) ovOpen($("gsheet"), "gsheet");
}
function drawGroupMenu() {
  const groups = pgGroups(), g = groups.find((x) => x.id === gsId);
  if (!g) { ovClose($("gsheet"), "gsheet"); return; }
  $("gs-badge").innerHTML = `<span class="cr">${esc(g.icon)}</span>`;
  $("gs-name").textContent = g.name;
  $("gs-sub").textContent = g.words.length === 1 ? "1 wording" : `${g.words.length} wordings`;
  const others = groups.filter((x) => x.id !== g.id);
  let html = "";
  if (gsView === "merge") {
    html += `<div class="gsh">Merge “${esc(g.name)}” into which group?</div>`;
    html += others.map((x) => `<button class="gsrow" type="button" data-merge="${esc(x.id)}"><span class="gse">${esc(x.icon)}</span><span class="gst">${esc(x.name)}<small>${x.words.length === 1 ? "1 wording" : x.words.length + " wordings"}</small></span></button>`).join("");
    html += `<button class="gsbtn" type="button" data-gs="back">Back</button>`;
  } else {
    html += `<div class="gsh">Words that belong together</div><div class="gswords">` + g.keys.map((k, i) => {
      const w = g.tasks.find((t) => pgKey(t.name) === k).name.trim();
      return `<div class="gsw"><span>${esc(w)}</span>${g.keys.length > 1 ? `<button type="button" data-split="${esc(k)}">Make separate</button>` : ""}</div>`;
    }).join("") + `</div>`;
    html += `<button class="gsbtn" type="button" data-gs="merge"${others.length ? "" : " disabled"}>Merge with another group…</button>`;
    if (pgTouched(g)) html += `<button class="gsbtn alt" type="button" data-gs="reset">Go back to automatic grouping</button>`;
    html += `<div class="phint">The app groups tasks by what they mean (“Buy Luna a gift” and “Gift for Luna”). Use this when it gets one wrong.</div>`;
  }
  $("gs-body").innerHTML = html;
}
$("gs-body").addEventListener("click", (ev) => {
  const g = pgGroups().find((x) => x.id === gsId);
  if (!g) return;
  const m = ev.target.closest("[data-merge]");
  if (m) {
    const b = pgGroups().find((x) => x.id === m.dataset.merge);
    if (b) { pgMerge(g, b); pgLinkSave(); ovClose($("gsheet"), "gsheet"); toast("Groups merged"); }
    return;
  }
  const sp = ev.target.closest("[data-split]");
  if (sp) { pgSplit(g, sp.dataset.split); pgLinkSave(); ovClose($("gsheet"), "gsheet"); toast("Made separate"); return; }
  const b = ev.target.closest("[data-gs]");
  if (!b) return;
  if (b.dataset.gs === "merge") { gsView = "merge"; drawGroupMenu(); }
  else if (b.dataset.gs === "back") { gsView = "main"; drawGroupMenu(); }
  else if (b.dataset.gs === "reset") { pgReset(g); pgLinkSave(); ovClose($("gsheet"), "gsheet"); toast("Back to automatic grouping"); }
});
