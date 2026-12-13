/* Tasks (one-off or repeating things to do, shown on Today under the habits) + the calendar overlay.
   state.tasks = [{ id, name, icon, date: "YYYY-MM-DD", repeat: "none"|"day"|"week"|"month", doneOn: { "YYYY-MM-DD": true } }] */
const TASK_ICON = "📄";
const TASK_REPEATS = ["none", "day", "week", "month", "year"];
const REPEAT_TEXT = { day: "every day", week: "every week", month: "every month", year: "every year" };
const D_RE = /^\d{4}-\d{2}-\d{2}$/;
const WDN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MNAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const isOnce = (t) => (!t.repeat || t.repeat === "none") && !(t.dates && t.dates.length);
const tasksOf = () => (state.tasks = state.tasks || []);

/** Does this task fall on the day `key` (YYYY-MM-DD)? Takes rescheduling into account:
 *  t.moved = { "from": "to" } takes the task off `from` and puts it on `to`. */
function taskOccurs(t, key) {
  const m = t.moved;
  if (m) {
    if (m[key]) return false;
    if (Object.values(m).includes(key)) return true;
  }
  return plannedOn(t, key);
}
/** Where a one-off task sits now (its date, followed through every reschedule). */
function onceDate(t) {
  let k = t.date;
  for (const seen = new Set(); t.moved && t.moved[k] && !seen.has(k); k = t.moved[k]) seen.add(k);
  return k;
}
function cleanMoved(m) {
  return Object.fromEntries(Object.entries(m && typeof m === "object" ? m : {}).filter(([a, b]) => D_RE.test(a) && D_RE.test(b) && b > a));
}
/** Does the task's own schedule (before any rescheduling) include `key`? */
function plannedOn(t, key) {
  if (t.dates && t.dates.length) return t.dates.includes(key);      // a task with a hand-picked list of days
  if (key < t.date) return false;
  if (!t.repeat || t.repeat === "none") return key === t.date;
  if (t.repeat === "day") return true;
  const a = S.parse(t.date), b = S.parse(key);
  if (t.repeat === "week") return Math.round((b - a) / 864e5) % 7 === 0;
  if (t.repeat === "year") return b.getMonth() === a.getMonth() && b.getDate() === Math.min(a.getDate(), S.daysInMonth(b.getFullYear(), b.getMonth()));
  return b.getDate() === Math.min(a.getDate(), S.daysInMonth(b.getFullYear(), b.getMonth()));
}

/* Notes: one per task per day, never repeated. t.notes = { "YYYY-MM-DD": "text" }, filed under the day the task was planned for
   (a one-off task always uses its own date, so rescheduling it keeps the note; a moved repeat keeps the note of its original day). */
const NOTE_MAX = 500;
function noteKeyFor(t, key) {
  if (isOnce(t)) return t.date;
  const m = t.moved || {};
  return Object.keys(m).find((a) => m[a] === key) || key;
}
const noteOf = (t, key) => String((t.notes || {})[noteKeyFor(t, key)] || "");
function cleanNotes(n) {
  const out = Object.fromEntries(Object.entries(n && typeof n === "object" ? n : {}).filter(([k, v]) => D_RE.test(k) && typeof v === "string" && v.trim()).map(([k, v]) => [k, v.trim().slice(0, NOTE_MAX)]));
  return Object.keys(out).length ? { notes: out } : {};
}
const NOTE_ICON = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14.5 3.5V8H19M9.5 12.5h6M9.5 16h4"/></svg>';

/** Clean the tasks of a backup file. */
function cleanTasks(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((t) => t && typeof t.id === "string" && t.id && typeof t.name === "string" && t.name.trim() && D_RE.test(t.date))
    .map((t) => ({
      id: t.id, name: t.name.trim().slice(0, 40),
      icon: typeof t.icon === "string" && t.icon ? t.icon : TASK_ICON,
      date: t.date, repeat: TASK_REPEATS.includes(t.repeat) ? t.repeat : "none",
      ...(Array.isArray(t.dates) && t.dates.filter((k) => D_RE.test(k)).length ? { dates: [...new Set(t.dates.filter((k) => D_RE.test(k)))].sort().slice(0, 400), repeat: "none" } : {}),
      ...(Object.keys(cleanMoved(t.moved)).length ? { moved: cleanMoved(t.moved) } : {}),
      ...cleanNotes(t.notes),
      doneOn: Object.fromEntries(Object.keys(t.doneOn && typeof t.doneOn === "object" ? t.doneOn : {}).filter((k) => D_RE.test(k)).map((k) => [k, true])),
    }));
}

function whenText(t, key, overdue) {
  if (overdue) { const o = S.parse(onceDate(t)); return `<span class="tag late">Overdue</span> · ${o.getDate()} ${MON3[o.getMonth()]}`; }
  if (t.dates && t.dates.length) return (key === S.ymd(appNow()) ? '<span class="tag">Today</span>' : `${DOW3[(S.parse(key).getDay() + 6) % 7]} ${S.parse(key).getDate()} ${MON3[S.parse(key).getMonth()]}`) + ` · ${t.dates.length} days`;
  const rep = !isOnce(t) ? ` · ${REPEAT_TEXT[t.repeat]}` : "";
  const todayKey = S.ymd(appNow()), tomorrow = S.ymd(S.addDays(appNow(), 1));
  const word = key === todayKey ? "Today" : key === tomorrow ? "Tomorrow" : key === S.ymd(S.addDays(appNow(), -1)) ? "Yesterday" : "";
  return word ? `<span class="tag">${word}</span>${rep}` : `${DOW3[(S.parse(key).getDay() + 6) % 7]} ${S.parse(key).getDate()} ${MON3[S.parse(key).getMonth()]}${rep}`;
}

/** After 21:00: faded rows for tomorrow's tasks. They are placed by renderHabits, under the TOMORROW divider at the bottom. */
function tomorrowTaskRows() {
  const tmrKey = S.ymd(S.addDays(midnight(appNow()), 1));
  return tasksOf().filter((t) => taskOccurs(t, tmrKey) && !(t.doneOn || {})[tmrKey]).map((t) => {
    const row = document.createElement("div");
    row.className = "task soon";
    row.innerHTML = `<button class="tmain" type="button"><span class="tt"><b></b><small>Tomorrow</small></span></button><span class="stag">TOMORROW</span>`;
    row.querySelector("b").textContent = `${t.icon} ${t.name}`;
    row.querySelector(".tmain").onclick = () => openTaskCard(t, tmrKey);
    return row;
  });
}

/* ---------- Today list ---------- */
function renderTasks(day) {
  const list = $("task-list");
  if (!list) return;
  const key = S.ymd(day);
  closePush();
  // a ticked task leaves the list; the yesterday view keeps it, so a wrong tick can still be undone
  const shown = tasksOf().filter((t) => {
    if (taskOccurs(t, key)) return ghost || !(t.doneOn || {})[key];
    return isOnce(t) && onceDate(t) < key && !(t.doneOn || {})[onceDate(t)];
  });
  $("task-head").hidden = !shown.length;
  $("habit-head").hidden = ($("task-head").hidden) || !state.habits.length;
  list.innerHTML = "";
  shown.forEach((t, i) => {
    const overdue = isOnce(t) && onceDate(t) < key;
    const doneKey = overdue ? onceDate(t) : key;
    const dn = !!(t.doneOn || {})[doneKey];
    const row = document.createElement("div");
    row.className = "task" + (dn ? " dn" : "") + (overdue ? " late" : "");
    row.innerHTML = `<button class="tmain" type="button"><span class="tt"><b></b><small>${whenText(t, key, overdue)}</small></span></button>
      <button class="rh" type="button" aria-label="${dn ? "Mark as not done" : "Mark as done"}"><span>${dn ? "✓" : esc(t.icon)}</span></button>`;
    row.querySelector("b").textContent = t.name;
    row.querySelector(".tmain").onclick = () => { if (suppressClick) { suppressClick = false; return; } openTaskCard(t, key); };
    row.querySelector(".rh").onclick = () => {
      t.doneOn = t.doneOn || {};
      if (dn) delete t.doneOn[doneKey]; else t.doneOn[doneKey] = true;
      save(); render(); if (!$("cal").hidden) drawCal();
      if (!dn && !ghost) undoToast(`"${t.name}" done`, () => { delete t.doneOn[doneKey]; save(); render(); });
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
    if (!ghost && !dn) attachSwipe(row, t, doneKey);
    list.appendChild(row);
  });
}

/* ---------- task editor ---------- */
let editingTask = null;
const tform = { icon: TASK_ICON, repeat: "none", mode: "one", dates: [], picked: false };
const taskIcons = makeIconPicker("t", "task", (ic) => { tform.icon = ic; });
/** Today and the next six days. */
function drawWeek() {
  const now = appNow(), many = tform.mode === "many";
  $("t-week").innerHTML = Array.from({ length: 7 }, (_, i) => {
    const d = S.addDays(now, i), k = S.ymd(d);
    const on = many ? tform.dates.includes(k) : $("t-date").value === k;
    return `<button type="button" data-day="${k}" class="${on ? "on" : ""}" aria-pressed="${on}">${i ? WDN[d.getDay()] : "Today"}<small>${d.getDate()}</small></button>`;
  }).join("");
}
const ordinal = (n) => n + ([, "st", "nd", "rd"][n % 10 > 3 || [11, 12, 13].includes(n) ? 0 : n % 10] || "th");
function syncTaskForm() {
  document.querySelectorAll("#t-repeat button").forEach((b) => b.classList.toggle("on", b.dataset.r === tform.repeat));
  document.querySelectorAll("#t-mode button").forEach((b) => b.classList.toggle("on", b.dataset.m === tform.mode));
  const many = tform.mode === "many";
  $("t-one").hidden = many; $("t-many").hidden = !many;
  $("t-daylabel").textContent = many ? "Tap days to add or remove them" : "Day";
  drawWeek();
  const v = $("t-date").value, x = D_RE.test(v) ? S.parse(v) : null;
  $("t-datetext").textContent = x ? `${WDN[x.getDay()]} ${x.getDate()} ${MNAMES[x.getMonth()]}${x.getFullYear() === appNow().getFullYear() ? "" : " " + x.getFullYear()}` : "Pick a date";
  const d = $("t-date").value ? S.parse($("t-date").value) : null;
  $("t-hint").textContent = many ? (tform.dates.length ? "" : "Add as many days as you like. The task shows up on each of them.")
    : !d ? "" : tform.repeat === "week" ? `Comes back every ${["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][d.getDay()]}.`
    : tform.repeat === "month" ? `Comes back on the ${ordinal(d.getDate())} of every month.`
    : tform.repeat === "year" ? `Comes back every year on ${d.getDate()} ${MNAMES[d.getMonth()]}.`
    : tform.repeat === "day" ? "Shows up on Today every day from that day on." : "";
  $("t-chips").innerHTML = tform.dates.map((k) => { const x = S.parse(k); return `<span class="dchip">${DOW3[(x.getDay() + 6) % 7]} ${x.getDate()} ${MON3[x.getMonth()]} ${x.getFullYear()}<button type="button" data-rm="${k}" aria-label="Remove ${k}">×</button></span>`; }).join("");
}
document.querySelectorAll("#t-mode button").forEach((b) => (b.onclick = () => { tform.mode = b.dataset.m; syncTaskForm(); }));
$("t-week").addEventListener("click", (e) => {
  const b = e.target.closest("[data-day]");
  if (!b) return;
  const k = b.dataset.day;
  if (tform.mode === "many") {
    tform.dates = tform.dates.includes(k) ? tform.dates.filter((x) => x !== k) : tform.dates.concat(k).sort();
    tform.picked = false;
  } else $("t-date").value = k;
  syncTaskForm();
});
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
$("t-date").addEventListener("click", () => { try { $("t-date").showPicker(); } catch (e) {} });
function openTask(t, dateKey, occKey) {
  editingTask = t || null;
  tform.occ = t ? (occKey || (taskOccurs(t, S.ymd(appNow())) ? S.ymd(appNow()) : isOnce(t) ? t.date : (t.dates && t.dates.length ? t.dates[0] : t.date))) : null;
  const note = t ? noteOf(t, tform.occ) : "";
  $("t-note").value = note; $("t-note").hidden = !note; $("t-notebtn").classList.toggle("on", !!note);
  $("t-note").placeholder = t && !isOnce(t) ? `A note for ${niceDay(tform.occ)} only…` : "Add a note…";
  $("t-title").textContent = t ? "Edit task" : "New task";
  $("t-name").value = t ? t.name : "";
  tform.icon = t ? t.icon : TASK_ICON;
  tform.repeat = t ? t.repeat || "none" : "none";
  tform.dates = t && t.dates ? t.dates.slice().sort() : [];
  tform.mode = tform.dates.length ? "many" : "one";
  $("t-date").value = t && !tform.dates.length ? (isOnce(t) ? onceDate(t) : t.date) : (dateKey || S.ymd(appNow()));
  $("t-delete").hidden = !t;
  tform.picked = false;
  if (!t && taskDraft && performance.now() - taskDraft.at < 60000) {
    const d = taskDraft;
    Object.assign(tform, d.tform); $("t-name").value = d.name; $("t-date").value = d.date;
    $("t-note").value = d.note; $("t-note").hidden = !d.noteOpen; $("t-notebtn").classList.toggle("on", !!d.note.trim());
  }
  taskDraft = null;
  syncTaskForm();
  $("tsheet").hidden = false;
  taskIcons.open(tform.icon);
  $("tsheet").querySelector(".sheet-card").scrollTop = 0;
  pushNav("tsheet", () => closeTask());
  if (!t) setTimeout(() => $("t-name").focus(), 50);
}
$("t-notebtn").onclick = () => {
  const open = $("t-note").hidden;
  $("t-note").hidden = !open;
  $("t-notebtn").classList.toggle("on", open || !!$("t-note").value.trim());
  if (open) setTimeout(() => $("t-note").focus(), 30);
};
$("t-note").addEventListener("input", () => $("t-notebtn").classList.toggle("on", true));
let taskDraft = null;
function closeTask(saved) {
  if (!editingTask && !saved && !$("tsheet").hidden) taskDraft = { at: performance.now(), name: $("t-name").value, note: $("t-note").value, noteOpen: !$("t-note").hidden, date: $("t-date").value, tform: JSON.parse(JSON.stringify(tform)) };
  if (saved) taskDraft = null;
  $("tsheet").hidden = true; editingTask = null; dropNav("tsheet");
}
document.querySelectorAll("#t-repeat button").forEach((b) => (b.onclick = () => { tform.repeat = b.dataset.r; syncTaskForm(); }));
$("t-date").addEventListener("input", () => { tform.picked = true; syncTaskForm(); });
$("t-cancel").onclick = closeTask;
$("tsheet").addEventListener("click", (e) => { if (e.target.id === "tsheet") closeTask(); });
$("t-save").onclick = () => {
  const name = $("t-name").value.trim();
  if (!name) { toast("Give your task a name"); $("t-name").focus(); return; }
  let data;
  if (tform.mode === "many") {
    const pending = tform.picked && D_RE.test($("t-date").value) && !tform.dates.length ? [$("t-date").value] : [];   // a date picked but not added yet still counts if the list is empty
    const dates = [...new Set(tform.dates.concat(pending))].sort();
    if (!dates.length) { toast("Add at least one day"); return; }
    data = { name, icon: tform.icon, date: dates[0], dates, repeat: "none" };
  } else {
    if (!D_RE.test($("t-date").value)) { toast("Pick a day"); return; }
    data = { name, icon: tform.icon, date: $("t-date").value, repeat: tform.repeat };
  }
  const noteText = $("t-note").value.trim().slice(0, NOTE_MAX);
  if (editingTask) {
    const t = editingTask, shownDate = isOnce(t) ? onceDate(t) : t.date;
    const same = data.repeat === (t.repeat || "none") && String(data.dates || "") === String(t.dates || "") && (data.dates || data.date === shownDate);
    if (same) data.date = t.date;                       // only the name or icon changed: keep the reschedules
    else if (t.moved) {                                 // new schedule: past reschedules stay as history, pending ones go
      const today = S.ymd(appNow()), fresh = data.dates || [data.date];
      t.moved = Object.fromEntries(Object.entries(t.moved).filter(([a, b]) => b < today && !fresh.includes(a)));
    }
    const nk = noteKeyFor(t, tform.occ || data.date);
    delete t.dates; Object.assign(t, data);
    t.notes = t.notes || {};
    if (isOnce(t)) { t.notes = noteText ? { [t.date]: noteText } : {}; }
    else if (noteText) t.notes[nk] = noteText; else delete t.notes[nk];
    if (!Object.keys(t.notes).length) delete t.notes;
  }
  else tasksOf().push({ id: uid(), ...data, ...(noteText ? { notes: { [data.date]: noteText } } : {}), doneOn: {} });
  save(); closeTask(true); render(); if (!$("cal").hidden) drawCal();
};
$("t-delete").onclick = () => {
  if (!editingTask || !confirm(`Delete "${editingTask.name}"${!isOnce(editingTask) ? " and all its repeats" : ""}?`)) return;
  state.tasks = tasksOf().filter((t) => t !== editingTask);
  save(); closeTask(true); render(); if (!$("cal").hidden) drawCal();
};

/* ---------- calendar ---------- */
let calMonth = null, calSel = null;     // first day of the shown month, selected day key
/** Everything planned on a day: tasks, weekly / monthly reminders, last days. */
function eventsOn(key) {
  const d = S.parse(key), out = [];
  for (const t of tasksOf()) if (taskOccurs(t, key)) out.push({ kind: "task", name: t.name, icon: t.icon, task: t, note: noteOf(t, key), done: !!(t.doneOn || {})[key], sub: "Task" + (t.repeat !== "none" ? ` · ${REPEAT_TEXT[t.repeat]}` : "") });
  for (const h of state.habits) {
    if (h.deadline === key) out.push({ kind: "end", name: h.name, icon: h.icon, sub: "Last day of this habit" });
    if (S.isDaily(h) || !h.notify || !h.notify.on) continue;
    if (h.created && h.created > key) continue;
    if (h.deadline && h.deadline < key) continue;
    if (S.isCycle(h)) {
      const time = (h.notify.times || [])[0];
      if (time && S.ymd(S.roundAt(h, d)[0]) === key) out.push({ kind: h.freq, name: h.name, icon: h.icon, time, sub: `Reminder, ${S.everyText(h)} · ${time}` });
      continue;
    }
    for (const x of Notify.cleanItems(h.notify.items, h.freq)) {
      if (x.wd !== d.getDay()) continue;
      if (h.freq === "month" && Notify.nthWeekday(d.getFullYear(), d.getMonth(), x.wd, x.nth).getDate() !== d.getDate()) continue;
      out.push({ kind: h.freq, name: h.name, icon: h.icon, time: x.time, sub: `${h.freq === "week" ? "Weekly" : "Monthly"} reminder · ${x.time}` });
    }
  }
  const rank = { task: 0, day: 1, week: 2, month: 3, end: 4 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || (a.time || "").localeCompare(b.time || ""));
}
const DOT = { task: "dt", day: "dg", week: "dy", month: "dr", end: "de" };

let calWide = false;
function drawCal() {
  const y = calMonth.getFullYear(), m = calMonth.getMonth(), todayKey = S.ymd(appNow());
  $("cal-month").textContent = `${MNAMES[m]} ${y}`;
  $("cal-lg-days").hidden = !state.habits.some((h) => S.isCycle(h) && h.freq === "day" && Notify.count(h));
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
  const lost = state.habits.filter((h) => !S.isDaily(h) && !(Notify.count(h) && (S.isCycle(h) || Notify.cleanItems(h.notify.items, h.freq).length)));
  $("cal-note").hidden = !lost.length;
  $("cal-note").innerHTML = lost.length ? `Not on the calendar: <b>${lost.map((h) => esc(h.name)).join(", ")}</b>. ${lost.length === 1 ? "It has" : "They have"} no reminder days. Open ${lost.length === 1 ? "it" : "them"}, tap Edit and switch on Reminders to see ${lost.length === 1 ? "it" : "them"} here.` : "";
  const sd = S.parse(calSel), evs = eventsOn(calSel);
  let ag = `<div class="agh">${WDN[sd.getDay()].toUpperCase()} ${sd.getDate()} ${MON3[sd.getMonth()].toUpperCase()}</div>`;
  ag += evs.length ? evs.map((e, i) => `<button type="button" class="ev ${DOT[e.kind]}" data-i="${i}"><span class="bar"></span><span class="et"><b>${esc(e.icon)} ${esc(e.name)}</b><small>${e.done ? "Done · " : ""}${esc(e.sub)}</small></span>${e.note ? `<span class="ni" data-note="${i}" role="button" tabindex="0" aria-label="Show the note">${NOTE_ICON}</span>` : ""}</button>${e.note ? `<div class="nq" data-nq="${i}" hidden><small>NOTE</small>${esc(e.note)}</div>` : ""}`).join("")
    : `<div class="none">Nothing planned.</div>`;
  ag += `<div class="agfoot"><button type="button" class="addday" id="cal-add">＋ Add a task on this day</button><button type="button" class="addday" id="cal-today2">Today</button></div>`;
  $("cal-agenda").innerHTML = ag;
  $("cal-agenda").querySelectorAll(".ev[data-i]").forEach((b) => (b.onclick = () => { const e = evs[+b.dataset.i]; if (e.task) openTask(e.task, undefined, calSel); }));
  $("cal-agenda").querySelectorAll(".ni[data-note]").forEach((n) => (n.onclick = (ev) => {
    ev.stopPropagation();
    const q = $("cal-agenda").querySelector(`.nq[data-nq="${n.dataset.note}"]`);
    q.hidden = !q.hidden; n.classList.toggle("on", !q.hidden);
  }));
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
function goToday() {
  const n = appNow(), target = new Date(n.getFullYear(), n.getMonth(), 1);
  const change = () => { calMonth = target; calSel = S.ymd(n); drawCal(); };
  if (+target === +calMonth) change(); else slideMonth(target > calMonth ? 1 : -1, change);
}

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
/* Changing month: the old month drifts away and fades, the new one drifts in from the other side. */
const CAL_DRIFT = 46;
const calMoving = () => ["cal-grid", "cal-agenda", "cal-month"].map($);
let calSliding = false;
async function slideMonth(dir, change, from = { x: 0, o: 1 }) {
  if (calSliding || calBusy) return;
  calSliding = true;
  const els = calMoving();
  const run = (a, b, ms, easing) => Promise.all(els.map((el) => {
    const frame = (p) => el.id === "cal-month" ? { opacity: p.o } : { transform: `translateX(${p.x}px)`, opacity: p.o };
    return el.animate([frame(a), frame(b)], { duration: ms, easing, fill: "forwards" }).finished.catch(() => {});
  }));
  await run(from, { x: -dir * CAL_DRIFT, o: 0 }, 140, "ease-in");
  change();
  const arrive = run({ x: dir * CAL_DRIFT, o: 0 }, { x: 0, o: 1 }, 240, "cubic-bezier(.2,.8,.25,1)");
  els.forEach((el) => { el.style.transform = ""; el.style.opacity = ""; });
  await arrive;
  els.forEach((el) => el.getAnimations().forEach((a) => { if (a.playState === "finished") a.cancel(); }));
  calSliding = false;
}
function shiftMonth(dir, from) {
  slideMonth(dir, () => {
    calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + dir, 1);
    const first = S.ymd(calMonth);
    if (!calSel.startsWith(first.slice(0, 7))) calSel = first;
    drawCal();
  }, from);
}
function openCal() {
  calWide = false; $("cal").classList.remove("xl"); $("cal-panel").style.height = "";
  const now = appNow();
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
// swipe between months: the month follows the finger a little, then drifts out
(() => {
  let x0 = null, y0 = 0, side = false, at = { x: 0, o: 1 };
  const p = $("cal-panel");
  const place = (x, o, ease) => calMoving().forEach((el) => {
    el.style.transition = ease ? "transform .2s ease, opacity .2s ease" : "none";
    if (el.id !== "cal-month") el.style.transform = x ? `translateX(${x}px)` : "";
    el.style.opacity = o === 1 ? "" : o;
  });
  const settle = () => { place(0, 1, true); setTimeout(() => calMoving().forEach((el) => (el.style.transition = "")), 220); };
  p.addEventListener("touchstart", (e) => { x0 = calSliding || calBusy ? null : e.touches[0].clientX; y0 = e.touches[0].clientY; side = false; at = { x: 0, o: 1 }; }, { passive: true });
  p.addEventListener("touchmove", (e) => {
    if (x0 === null) return;
    const dx = e.touches[0].clientX - x0, dy = e.touches[0].clientY - y0;
    if (!side) { if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.3) return; side = true; }
    const x = Math.max(-CAL_DRIFT, Math.min(CAL_DRIFT, dx * .35));
    at = { x, o: 1 - Math.abs(x) / CAL_DRIFT * .5 };
    place(at.x, at.o);
  }, { passive: true });
  const done = (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (e.type === "touchend" && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) {
      calMoving().forEach((el) => (el.style.transition = "none"));
      shiftMonth(dx < 0 ? 1 : -1, at);
    } else if (side) settle();
  };
  p.addEventListener("touchend", done);
  p.addEventListener("touchcancel", done);
})();
