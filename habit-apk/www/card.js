/* Build 35: the card that opens when you tap a habit or a task on Today (schedule, Edit, Delete),
   and the "i" notes on the Reports and backup deck. */
const icEl = $("icard"), icBox = $("ic-card");
const icLab = (t) => `<div class="ic-lab">${t}</div>`;
const icChip = (t, dim) => `<span class="ctc${dim ? " dim" : ""}">${esc(t)}</span>`;
const icClock = (t) => String(t).padStart(5, "0");
const icOrd = (n) => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");
const icPlural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
function icStat(rows) {
  return `<div class="ic-stat">${rows.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join("")}</div>`;
}
function icHead(badge, name, sub) {
  return `<div class="ic-head">${badge}<div class="ic-t"><b>${esc(name)}</b><span>${sub}</span></div><button type="button" class="ic-x" data-ic="close" aria-label="Close">×</button></div>`;
}
function closeCard() { icEl.hidden = true; icBox.innerHTML = ""; dropNav("icard"); }
function showCard(html, actions) {
  icBox.innerHTML = html + `<div class="ic-btns"><button type="button" class="pri" data-ic="edit">✎ Edit</button><button type="button" class="del" data-ic="del">Delete</button></div>`;
  icBox.onclick = (e) => {
    const a = e.target.closest("[data-ic]");
    if (!a) return;
    if (a.dataset.ic === "close") closeCard();
    else if (a.dataset.ic === "edit") { closeCard(); setTimeout(actions.edit, 90); }
    else if (a.dataset.ic === "del") { if (actions.del()) closeCard(); }
  };
  icEl.hidden = false;
  icBox.scrollTop = 0;
  pushNav("icard", () => closeCard());
}
icEl.addEventListener("click", (e) => { if (e.target === icEl) closeCard(); });

/* ---------- habit ---------- */
function icNextReminder(h, now) {
  if (!h.notify || !h.notify.on || (h.freq === "day" && !S.isCycle(h))) return null;
  const rn = new Date(), nowT = String(rn.getHours()).padStart(2, "0") + ":" + String(rn.getMinutes()).padStart(2, "0");
  for (let i = 0; i < 400; i++) {
    const d = S.addDays(midnight(now), i);
    if (h.deadline && S.ymd(d) > h.deadline) return null;
    if (h.created && S.ymd(d) < h.created) continue;
    if (!dueToday(h, d)) continue;
    const times = S.isCycle(h) ? [(h.notify.times || [])[0]].filter(Boolean)
      : Notify.cleanItems(h.notify.items, h.freq)
        .filter((x) => x.wd === d.getDay() && (h.freq === "week" || Notify.nthWeekday(d.getFullYear(), d.getMonth(), x.wd, x.nth).getDate() === d.getDate()))
        .map((x) => x.time);
    const t = times.map(icClock).sort().find((x) => i > 0 || x > nowT);
    if (t) return `${WDN[d.getDay()]} ${d.getDate()} ${MON3[d.getMonth()]}, ${t}`;
  }
  return null;
}
function icWhen(h) {
  if (!h.notify || !h.notify.on || !Notify.count(h)) return icLab("REMINDERS") + icChip("None set", true);
  if (S.isCycle(h)) return icLab("FIRST DAY OF EACH ROUND, AT") + icChip(icClock((h.notify.times || [])[0]));
  if (h.freq === "day") return icLab("EVERY DAY AT") + h.notify.times.slice().sort().map((t) => icChip(icClock(t))).join("");
  const items = Notify.cleanItems(h.notify.items, h.freq).sort((a, b) => ((a.nth || 0) - (b.nth || 0)) || (((a.wd + 6) % 7) - ((b.wd + 6) % 7)) || a.time.localeCompare(b.time));
  return icLab(h.freq === "week" ? "EVERY WEEK ON" : "EACH MONTH ON")
    + items.map((x) => icChip(`${h.freq === "month" ? Notify.NTH_NAMES[x.nth] + " " : ""}${Notify.WD_NAMES[x.wd]} · ${icClock(x.time)}`)).join("");
}
function deleteHabit(h) {
  if (!confirm(`Delete "${h.name}"? Its history will be removed too.`)) return false;
  state.habits = state.habits.filter((x) => x.id !== h.id);
  for (const k of Object.keys(state.log)) {
    delete state.log[k][h.id];
    if (!Object.keys(state.log[k]).length) delete state.log[k];
  }
  save(); render(); Notify.sync(state.habits);
  return true;
}
function leftText2(k, now) { const n = Math.round((S.parse(k) - midnight(now)) / DAY_MS); return n === 1 ? "tomorrow" : `in ${n} days`; }
function openCard(h) {
  const now = appNow(), today = midnight(now), f = FREQ[h.freq];
  const [s, e] = periodRange(h, today);
  const count = Math.min(h.target, countIn(h, s, e > today ? today : e));
  const col = f.color;
  const sub = S.isCycle(h)
    ? `${S.everyText(h).replace(/^./, (c) => c.toUpperCase())} · ${icPlural(h.target, "time")} each round`
    : `${f.word} · ${icPlural(h.target, "time")} a ${f.label}`;
  const dots = h.target > 8 ? `<b>${count}/${h.target}</b>`
    : Array.from({ length: h.target }, (_, i) => `<i class="icdot${i < count ? " on" : ""}"></i>`).join("");
  const st = S.streak(h, state.log, now), grade = pgGrade(h, now), next = icNextReminder(h, now);
  const rows = [[S.isCycle(h) ? "This round" : h.freq === "day" ? "Today" : "This " + f.label, `<span class="dts">${dots}</span>`]];
  if (h.created > S.ymd(now)) rows.unshift(["Starts", `${niceDay(h.created)} · ${leftText2(h.created, now)}`]);
  if (next) rows.push(["Next reminder", next]);
  if (h.deadline) rows.push(["Ends", `${niceDay(h.deadline)} · ${leftText(daysLeft(h, now))}`]);
  rows.push(["Best streak", st.unit === "time" ? `${st.best} in a row` : icPlural(st.best, st.unit)]);
  rows.push(["Last 2 months", grade === "X" ? '<span class="dimv">too early</span>' : `<span class="grade sm g-${grade}">${grade}</span>`]);
  icBox.style.setProperty("--c", col);
  showCard(
    icHead(`<span class="ic-badge" style="border-color:${col}">${h.icon}</span>`, h.name, sub) + icWhen(h) + icLab("RIGHT NOW") + icStat(rows),
    { edit: () => openEditor(h), del: () => deleteHabit(h) });
}

/* ---------- task ---------- */
function icTaskWhen(t) {
  if (t.dates && t.dates.length) return icLab("ON THESE DAYS") + t.dates.slice().sort().map((d) => icChip(niceDay(d))).join("");
  const d = S.parse(t.date);
  if (isOnce(t)) return icLab("WHEN") + icChip(niceDay(onceDate(t))) + icChip("Does not repeat", true);
  const txt = { day: "Every day", week: `Every ${LONG_DAY[d.getDay()]}`, month: `Monthly on the ${icOrd(d.getDate())}`, year: `Every year on ${d.getDate()} ${MON3[d.getMonth()]}` }[t.repeat];
  return icLab("WHEN") + icChip(txt);
}
function openTaskCard(t, dayKey) {
  const key = S.ymd(appNow());
  const note = noteOf(t, dayKey || key);
  const doneN = Object.keys(t.doneOn || {}).length;
  const rows = [];
  const od = isOnce(t) ? onceDate(t) : null;
  if (od && od < key && !(t.doneOn || {})[od]) rows.push(["Status", '<span class="late">Overdue</span>']);
  else if (taskOccurs(t, key)) rows.push(["Today", (t.doneOn || {})[key] ? "Done" : "To do"]);
  else rows.push(["Today", '<span class="dimv">not scheduled</span>']);
  if (od && od !== t.date) rows.push(["Moved", `from ${niceDay(t.date)}`]);
  else if (!isOnce(t) && t.moved) {
    const p = Object.entries(t.moved).filter(([, b]) => b >= key).sort((a, b) => a[1].localeCompare(b[1]))[0];
    if (p) rows.push(["Moved", `${niceDay(p[0])} → ${niceDay(p[1])}`]);
  }
  if (!isOnce(t) || doneN) rows.push(["Done", icPlural(doneN, "time")]);
  const sub = "Task" + (isOnce(t) ? "" : (t.dates && t.dates.length ? " · several days" : ` · repeats ${REPEAT_TEXT[t.repeat].replace("every ", "")}ly`.replace("dayly", "daily")));
  icBox.style.setProperty("--c", "#a99cff");
  showCard(
    icHead(`<span class="ic-dia"><span><i>${t.icon}</i></span></span>`, t.name, sub) + (note ? `<div class="ncq"><small>NOTE</small>${esc(note).replace(/\n/g, "<br>")}</div>` : "") + icTaskWhen(t) + icLab("RIGHT NOW") + icStat(rows),
    { edit: () => openTask(t, undefined, dayKey || key), del: () => {
      if (!confirm(`Delete "${t.name}"${!isOnce(t) ? " and all its repeats" : ""}?`)) return false;
      state.tasks = tasksOf().filter((x) => x !== t);
      save(); render(); if (!$("cal").hidden) drawCal();
      return true;
    } });
}

/* ---------- Reports and backup: the "i" notes ---------- */
const DECK_TX = {
  x: "Saves all your habits as one Excel workbook. To export a single week, month or year, open Progress, tap a habit and use the button under its chart.",
  e: "Saves all your data to a file. Eject before you uninstall or reinstall the app, and keep the file somewhere safe (Files or Drive).",
  i: "Restores everything from an eject file. After reinstalling, insert it to carry on where you stopped.",
};
let deckOn = null;
function deckNote(k) {
  deckOn = deckOn === k ? null : k;
  const box = $("deck-note");
  box.hidden = !deckOn;
  box.textContent = deckOn ? DECK_TX[deckOn] : "";
  document.querySelectorAll(".ibtn").forEach((b) => b.classList.toggle("on", b.dataset.n === deckOn));
}
document.querySelectorAll(".ibtn").forEach((b) => (b.onclick = () => deckNote(b.dataset.n)));
$("pg-docs").addEventListener("click", () => { deckOn = "x"; deckNote("x"); });   // always opens with the text hidden
