/* Tasks (one-off or repeating things to do, shown on Today under the habits) + the calendar overlay.
   state.tasks = [{ id, name, icon, date: "YYYY-MM-DD", repeat: "none"|"day"|"week"|"month", doneOn: { "YYYY-MM-DD": true } }] */
const TASK_ICONS = ["📄","📞","✉️","🛒","💳","🧾","🔧","📅","🎓","🚗","🏥","🎁","📦","🧺","🖨️","💡","🏦","🧪","📝","🔑","✈️"];
const TASK_REPEATS = ["none", "day", "week", "month", "year"];
const REPEAT_TEXT = { day: "every day", week: "every week", month: "every month", year: "every year" };
const D_RE = /^\d{4}-\d{2}-\d{2}$/;
const WDN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MNAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const isOnce = (t) => (!t.repeat || t.repeat === "none") && !(t.dates && t.dates.length);
const tasksOf = () => (state.tasks = state.tasks || []);

/** Does this task fall on the day `key` (YYYY-MM-DD)? */
function taskOccurs(t, key) {
  if (t.dates && t.dates.length) return t.dates.includes(key);      // a task with a hand-picked list of days
  if (key < t.date) return false;
  if (!t.repeat || t.repeat === "none") return key === t.date;
  if (t.repeat === "day") return true;
  const a = S.parse(t.date), b = S.parse(key);
  if (t.repeat === "week") return Math.round((b - a) / 864e5) % 7 === 0;
  if (t.repeat === "year") return b.getMonth() === a.getMonth() && b.getDate() === Math.min(a.getDate(), S.daysInMonth(b.getFullYear(), b.getMonth()));
  return b.getDate() === Math.min(a.getDate(), S.daysInMonth(b.getFullYear(), b.getMonth()));
}

/** Clean the tasks of a backup file. */
function cleanTasks(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((t) => t && typeof t.id === "string" && t.id && typeof t.name === "string" && t.name.trim() && D_RE.test(t.date))
    .map((t) => ({
      id: t.id, name: t.name.trim().slice(0, 40),
      icon: typeof t.icon === "string" && t.icon ? t.icon : TASK_ICONS[0],
      date: t.date, repeat: TASK_REPEATS.includes(t.repeat) ? t.repeat : "none",
      ...(Array.isArray(t.dates) && t.dates.filter((k) => D_RE.test(k)).length ? { dates: [...new Set(t.dates.filter((k) => D_RE.test(k)))].sort().slice(0, 400), repeat: "none" } : {}),
      doneOn: Object.fromEntries(Object.keys(t.doneOn && typeof t.doneOn === "object" ? t.doneOn : {}).filter((k) => D_RE.test(k)).map((k) => [k, true])),
    }));
}

function whenText(t, key, overdue) {
  if (overdue) return `<span class="tag late">Overdue</span> · ${S.parse(t.date).getDate()} ${MON3[S.parse(t.date).getMonth()]}`;
  if (t.dates && t.dates.length) return (key === S.ymd(new Date()) ? '<span class="tag">Today</span>' : `${DOW3[(S.parse(key).getDay() + 6) % 7]} ${S.parse(key).getDate()} ${MON3[S.parse(key).getMonth()]}`) + ` · ${t.dates.length} days`;
  const rep = !isOnce(t) ? ` · ${REPEAT_TEXT[t.repeat]}` : "";
  const todayKey = S.ymd(new Date()), tomorrow = S.ymd(S.addDays(new Date(), 1));
  const word = key === todayKey ? "Today" : key === tomorrow ? "Tomorrow" : key === S.ymd(S.addDays(new Date(), -1)) ? "Yesterday" : "";
  return word ? `<span class="tag">${word}</span>${rep}` : `${DOW3[(S.parse(key).getDay() + 6) % 7]} ${S.parse(key).getDate()} ${MON3[S.parse(key).getMonth()]}${rep}`;
}

/* ---------- Today list ---------- */
function renderTasks(day) {
  const list = $("task-list");
  if (!list) return;
  const key = S.ymd(day);
  const shown = tasksOf().filter((t) => taskOccurs(t, key) || (isOnce(t) && t.date < key && !(t.doneOn || {})[t.date]));
  $("task-head").hidden = !shown.length;
  list.innerHTML = "";
  shown.forEach((t, i) => {
    const overdue = t.date < key && isOnce(t);
    const doneKey = overdue ? t.date : key;
    const dn = !!(t.doneOn || {})[doneKey];
    const row = document.createElement("div");
    row.className = "task" + (dn ? " dn" : "") + (overdue ? " late" : "");
    row.innerHTML = `<button class="tmain" type="button"><span class="tt"><b></b><small>${whenText(t, key, overdue)}</small></span></button>
      <button class="rh" type="button" aria-label="${dn ? "Mark as not done" : "Mark as done"}"><span>${dn ? "✓" : esc(t.icon)}</span></button>`;
    row.querySelector("b").textContent = t.name;
    row.querySelector(".tmain").onclick = () => { if (suppressClick) { suppressClick = false; return; } openTask(t); };
    row.querySelector(".rh").onclick = () => {
      t.doneOn = t.doneOn || {};
      if (dn) delete t.doneOn[doneKey]; else t.doneOn[doneKey] = true;
      save(); render(); if (!$("cal").hidden) drawCal();
    };
    row.querySelector(".tmain").addEventListener("pointerdown", (ev) => startPress(ev, row, i, {
      listId: "task-list", cls: "task",
      move(from, to) {
        const all = tasksOf(), slots = shown.map((x) => all.indexOf(x)).sort((a, b) => a - b);
        const order = shown.slice(); const [m] = order.splice(from, 1); order.splice(to, 0, m);
        slots.forEach((slot, n) => (all[slot] = order[n]));
        save();
      },
    }));
    row.addEventListener("contextmenu", (ev) => ev.preventDefault());
    list.appendChild(row);
  });
}

/* ---------- task editor ---------- */
let editingTask = null;
const tform = { icon: TASK_ICONS[0], repeat: "none", mode: "one", dates: [] };
function buildTaskIcons() {
  const box = $("t-icons");
  box.innerHTML = "";
  for (const ic of TASK_ICONS) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = ic; b.className = ic === tform.icon ? "on" : "";
    b.onclick = () => { tform.icon = ic; buildTaskIcons(); };
    box.appendChild(b);
  }
}
const ordinal = (n) => n + ([, "st", "nd", "rd"][n % 10 > 3 || [11, 12, 13].includes(n) ? 0 : n % 10] || "th");
function syncTaskForm() {
  document.querySelectorAll("#t-mode button").forEach((b) => (b.onclick = () => { tform.mode = b.dataset.m; syncTaskForm(); }));
$("t-adddate").onclick = () => {
  const v = $("t-date").value;
  if (!D_RE.test(v)) { toast("Pick a day first"); return; }
  if (!tform.dates.includes(v)) tform.dates.push(v);
  tform.dates.sort(); syncTaskForm();
};
$("t-chips").addEventListener("click", (e) => {
  const b = e.target.closest("[data-rm]");
  if (b) { tform.dates = tform.dates.filter((k) => k !== b.dataset.rm); syncTaskForm(); }
});
document.querySelectorAll("#t-repeat button").forEach((b) => b.classList.toggle("on", b.dataset.r === tform.repeat));
  document.querySelectorAll("#t-mode button").forEach((b) => b.classList.toggle("on", b.dataset.m === tform.mode));
  const many = tform.mode === "many";
  $("t-one").hidden = many; $("t-many").hidden = !many;
  $("t-daylabel").textContent = many ? "Pick a day, then add it" : "Day";
  const d = $("t-date").value ? S.parse($("t-date").value) : null;
  $("t-hint").textContent = many ? (tform.dates.length ? "" : "Add as many days as you like. The task shows up on each of them.")
    : !d ? "" : tform.repeat === "week" ? `Comes back every ${["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][d.getDay()]}.`
    : tform.repeat === "month" ? `Comes back on the ${ordinal(d.getDate())} of every month.`
    : tform.repeat === "year" ? `Comes back every year on ${d.getDate()} ${MNAMES[d.getMonth()]}.`
    : tform.repeat === "day" ? "Shows up on Today every day from that day on." : "";
  $("t-chips").innerHTML = tform.dates.map((k) => { const x = S.parse(k); return `<span class="dchip">${DOW3[(x.getDay() + 6) % 7]} ${x.getDate()} ${MON3[x.getMonth()]} ${x.getFullYear()}<button type="button" data-rm="${k}" aria-label="Remove ${k}">×</button></span>`; }).join("");
}
function openTask(t, dateKey) {
  editingTask = t || null;
  $("t-title").textContent = t ? "Edit task" : "New task";
  $("t-name").value = t ? t.name : "";
  tform.icon = t ? t.icon : TASK_ICONS[0];
  tform.repeat = t ? t.repeat || "none" : "none";
  tform.dates = t && t.dates ? t.dates.slice().sort() : [];
  tform.mode = tform.dates.length ? "many" : "one";
  $("t-date").value = t && !tform.dates.length ? t.date : (dateKey || S.ymd(new Date()));
  $("t-delete").hidden = !t;
  buildTaskIcons(); syncTaskForm();
  $("tsheet").hidden = false;
  pushNav("tsheet", () => closeTask());
  if (!t) setTimeout(() => $("t-name").focus(), 50);
}
function closeTask() { $("tsheet").hidden = true; editingTask = null; dropNav("tsheet"); }
document.querySelectorAll("#t-repeat button").forEach((b) => (b.onclick = () => { tform.repeat = b.dataset.r; syncTaskForm(); }));
$("t-date").addEventListener("input", syncTaskForm);
$("t-cancel").onclick = closeTask;
$("tsheet").addEventListener("click", (e) => { if (e.target.id === "tsheet") closeTask(); });
$("t-save").onclick = () => {
  const name = $("t-name").value.trim();
  if (!name) { toast("Give your task a name"); $("t-name").focus(); return; }
  let data;
  if (tform.mode === "many") {
    const pending = D_RE.test($("t-date").value) && !tform.dates.length ? [$("t-date").value] : [];   // a day picked but not added yet still counts if the list is empty
    const dates = [...new Set(tform.dates.concat(pending))].sort();
    if (!dates.length) { toast("Add at least one day"); return; }
    data = { name, icon: tform.icon, date: dates[0], dates, repeat: "none" };
  } else {
    if (!D_RE.test($("t-date").value)) { toast("Pick a day"); return; }
    data = { name, icon: tform.icon, date: $("t-date").value, repeat: tform.repeat };
  }
  if (editingTask) { delete editingTask.dates; Object.assign(editingTask, data); }
  else tasksOf().push({ id: uid(), ...data, doneOn: {} });
  save(); closeTask(); render(); if (!$("cal").hidden) drawCal();
};
$("t-delete").onclick = () => {
  if (!editingTask || !confirm(`Delete "${editingTask.name}"${!isOnce(editingTask) ? " and all its repeats" : ""}?`)) return;
  state.tasks = tasksOf().filter((t) => t !== editingTask);
  save(); closeTask(); render(); if (!$("cal").hidden) drawCal();
};

/* ---------- calendar ---------- */
let calMonth = null, calSel = null;     // first day of the shown month, selected day key
/** Everything planned on a day: tasks, weekly / monthly reminders, last days. */
function eventsOn(key) {
  const d = S.parse(key), out = [];
  for (const t of tasksOf()) if (taskOccurs(t, key)) out.push({ kind: "task", name: t.name, icon: t.icon, task: t, done: !!(t.doneOn || {})[key], sub: "Task" + (t.repeat !== "none" ? ` · ${REPEAT_TEXT[t.repeat]}` : "") });
  for (const h of state.habits) {
    if (h.deadline === key) out.push({ kind: "end", name: h.name, icon: h.icon, sub: "Last day of this habit" });
    if (h.freq === "day" || !h.notify || !h.notify.on) continue;
    if (h.created && h.created > key) continue;
    if (h.deadline && h.deadline < key) continue;
    for (const x of Notify.cleanItems(h.notify.items, h.freq)) {
      if (x.wd !== d.getDay()) continue;
      if (h.freq === "month" && Notify.nthWeekday(d.getFullYear(), d.getMonth(), x.wd, x.nth).getDate() !== d.getDate()) continue;
      out.push({ kind: h.freq, name: h.name, icon: h.icon, time: x.time, sub: `${h.freq === "week" ? "Weekly" : "Monthly"} reminder · ${x.time}` });
    }
  }
  const rank = { task: 0, week: 1, month: 2, end: 3 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || (a.time || "").localeCompare(b.time || ""));
}
const DOT = { task: "dt", week: "dy", month: "dr", end: "de" };

let calWide = false;
function drawCal() {
  const y = calMonth.getFullYear(), m = calMonth.getMonth(), todayKey = S.ymd(new Date());
  $("cal-month").textContent = `${MNAMES[m]} ${y}`;
  $("cal-tag").textContent = calWide ? "Close" : "Open";
  if (calWide) { drawWide(y, m, todayKey); return; }
  $("cal-grid").className = "calgrid";
  $("cal-grid").style.gridTemplateRows = "";
  const lead = (calMonth.getDay() + 6) % 7, n = S.daysInMonth(y, m);
  let html = "<i></i>".repeat(lead);
  for (let d = 1; d <= n; d++) {
    const key = S.ymd(new Date(y, m, d));
    const evs = eventsOn(key);
    const top = evs.filter((e, i) => e.kind !== "task" && evs.findIndex((x) => x.kind === e.kind && x.name === e.name) === i).slice(0, 4);          // one small dot per habit
    const tks = evs.filter((e) => e.kind === "task");
    html += `<button type="button" class="cd${key === todayKey ? " td" : ""}${key === calSel ? " sel" : ""}" data-k="${key}">`
      + `<span class="ctop">${top.map((e) => `<b class="${DOT[e.kind]}"></b>`).join("")}</span>${d}`
      + `<span class="cbot">${tks.slice(0, 3).map((e) => `<i${e.done ? ' class="dn"' : ""}></i>`).join("")}${tks.length > 3 ? "<em>+</em>" : ""}</span></button>`;
  }
  $("cal-grid").innerHTML = html;
  // weekly / monthly habits without reminder days have no day to show on: say so instead of leaving them out silently
  const lost = state.habits.filter((h) => h.freq !== "day" && !(h.notify && h.notify.on && Notify.cleanItems(h.notify.items, h.freq).length));
  $("cal-note").hidden = !lost.length;
  $("cal-note").innerHTML = lost.length ? `Not on the calendar: <b>${lost.map((h) => esc(h.name)).join(", ")}</b>. ${lost.length === 1 ? "It has" : "They have"} no reminder days. Open ${lost.length === 1 ? "it" : "them"}, tap Edit and switch on Reminders to see ${lost.length === 1 ? "it" : "them"} here.` : "";
  const sd = S.parse(calSel), evs = eventsOn(calSel);
  let ag = `<div class="agh">${WDN[sd.getDay()].toUpperCase()} ${sd.getDate()} ${MON3[sd.getMonth()].toUpperCase()}</div>`;
  ag += evs.length ? evs.map((e, i) => `<button type="button" class="ev ${DOT[e.kind]}" data-i="${i}"><span class="bar"></span><span class="et"><b>${esc(e.icon)} ${esc(e.name)}</b><small>${e.done ? "Done · " : ""}${esc(e.sub)}</small></span></button>`).join("")
    : `<div class="none">Nothing planned.</div>`;
  ag += `<div class="agfoot"><button type="button" class="addday" id="cal-add">＋ Add a task on this day</button><button type="button" class="addday" id="cal-today2">Today</button></div>`;
  $("cal-agenda").innerHTML = ag;
  $("cal-agenda").querySelectorAll(".ev[data-i]").forEach((b) => (b.onclick = () => { const e = evs[+b.dataset.i]; if (e.task) openTask(e.task); }));
  $("cal-add").onclick = () => openTask(null, calSel);
  $("cal-today2").onclick = goToday;
}

/** The big version: every day shows what it has in store, tasks first, then habits. */
function drawWide(y, m, todayKey) {
  const lead = (new Date(y, m, 1).getDay() + 6) % 7, n = S.daysInMonth(y, m), rows = Math.ceil((lead + n) / 7);
  let html = "<i></i>".repeat(lead);
  for (let d = 1; d <= n; d++) {
    const key = S.ymd(new Date(y, m, d)), evs = eventsOn(key);
    const chips = evs.map((e) => e.kind === "task"
      ? `<button type="button" class="wtk${e.done ? " dn" : ""}" data-task="${esc(e.task.id)}">${esc(e.name)}</button>`
      : `<div class="whb ${DOT[e.kind]}">${esc(e.name)}</div>`).join("");
    html += `<div class="wd${key === todayKey ? " td" : ""}${key === calSel ? " sel" : ""}" data-k="${key}"><div class="wn">${d}${key === calSel ? `<button type="button" class="wadd" data-add="${key}" aria-label="Add a task on this day">＋</button>` : ""}</div><div class="ws">${chips}</div></div>`;
  }
  const g = $("cal-grid");
  g.className = "calgrid xl";
  g.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
  g.innerHTML = html;
}
function goToday() { const n = new Date(); calMonth = new Date(n.getFullYear(), n.getMonth(), 1); calSel = S.ymd(n); drawCal(); }

/** Widen / shrink the calendar. It stays centred. The text fades out, only the empty card changes size
 *  (cheap, so it stays smooth), then the new content fades in. */
let calBusy = false;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function setCalWide(on) {
  if (on === calWide || calBusy) return;
  calBusy = true;
  const cal = $("cal"), panel = $("cal-panel");
  const jump = (h) => { panel.style.transition = "none"; panel.style.height = h; void panel.offsetHeight; panel.style.transition = ""; };
  const from = panel.offsetHeight;
  jump(from + "px");
  cal.classList.add("morph");                               // content fades out
  await wait(130);
  let to;
  if (on) {
    cal.classList.add("xl");                                // wide card, content still hidden
    to = window.innerHeight - 12;
  } else {
    calWide = false;
    cal.classList.remove("xl");
    drawCal();                                              // compact content, still hidden
    jump("auto"); to = panel.offsetHeight; jump(from + "px");
  }
  void panel.offsetHeight;
  panel.style.height = to + "px";
  await wait(480);
  if (on) { calWide = true; drawCal(); }
  cal.classList.remove("morph");                            // content fades in
  if (!on) panel.style.height = "";
  calBusy = false;
}
function shiftMonth(dir) {
  calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + dir, 1);
  const first = S.ymd(calMonth);
  if (!calSel.startsWith(first.slice(0, 7))) calSel = first;
  drawCal();
}
function openCal() {
  calWide = false; $("cal").classList.remove("xl"); $("cal-panel").style.height = "";
  const now = new Date();
  calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  calSel = S.ymd(now);
  drawCal();
  const cal = $("cal"), panel = $("cal-panel");
  cal.hidden = false;
  // grow out of the year map: start at the map's size and position, then settle in the middle
  const from = $("mapwrap").getBoundingClientRect(), to = panel.getBoundingClientRect();
  panel.style.transition = "none";
  panel.style.transform = `translate(${from.left + from.width / 2 - (to.left + to.width / 2)}px, ${from.top + from.height / 2 - (to.top + to.height / 2)}px) scale(${Math.min(.9, from.width / to.width)})`;
  panel.style.opacity = "0";
  cal.classList.remove("on");
  void panel.offsetWidth;
  panel.style.transition = ""; panel.style.transform = ""; panel.style.opacity = "";
  cal.classList.add("on");
  pushNav("cal", () => closeCal());
}
function closeCal() {
  const cal = $("cal");
  dropNav("cal");
  if (cal.hidden || !cal.classList.contains("on")) return;
  cal.classList.remove("on");
  setTimeout(() => { cal.hidden = true; calWide = false; cal.classList.remove("xl", "morph"); $("cal-panel").style.height = ""; }, 320);
}
$("mapwrap").onclick = openCal;
$("mapwrap").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openCal(); } });
$("cal").addEventListener("click", (e) => { if (e.target.id === "cal") closeCal(); });
$("cal-prev").onclick = () => shiftMonth(-1);
$("cal-next").onclick = () => shiftMonth(1);
$("cal-today").onclick = goToday;
$("cal-title").onclick = () => setCalWide(!calWide);
$("cal-grid").addEventListener("click", (e) => {
  const tk = e.target.closest("[data-task]");
  if (tk) { const t = tasksOf().find((x) => x.id === tk.dataset.task); if (t) openTask(t); return; }
  const add = e.target.closest("[data-add]");
  if (add) { openTask(null, add.dataset.add); return; }
  const b = e.target.closest("[data-k]");
  if (b && b.dataset.k !== calSel) { calSel = b.dataset.k; drawCal(); }
});
// swipe between months
(() => {
  let x0 = null;
  const p = $("cal-panel");
  p.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  p.addEventListener("touchend", (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 60) shiftMonth(dx < 0 ? 1 : -1);
  });
})();
