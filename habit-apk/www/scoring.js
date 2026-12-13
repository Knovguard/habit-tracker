/* Pure logic: dates, periods, expected counts, scores and grades.
   Works in the browser (global `Scoring`) and in Node (module.exports). */
/* The app's day starts at 04:00: until then it still counts as the previous day. */
const DAY_START_H = 4;
function appNow() { return new Date(Date.now() - DAY_START_H * 3600000); }
const Scoring = (() => {
  const GRADES = ["F", "E", "D", "C", "B", "A", "S"];
  const THRESHOLDS = [ ["S", 95], ["A", 85], ["B", 70], ["C", 55], ["D", 40], ["E", 25], ["F", 0] ];

  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
  const isLeap = (y) => new Date(y, 1, 29).getMonth() === 1;
  const dayOfYear = (d) => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(d.getFullYear(), 0, 1)) / 864e5) + 1;
  const diffDays = (a, b) => Math.round((b - a) / 864e5) + 1; // inclusive

  // Monday-based week
  const weekStart = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const weekRange = (d) => { const s = weekStart(d); return [s, addDays(s, 6)]; };
  const monthRange = (d) => [new Date(d.getFullYear(), d.getMonth(), 1), new Date(d.getFullYear(), d.getMonth() + 1, 0)];
  const yearRange = (d) => [new Date(d.getFullYear(), 0, 1), new Date(d.getFullYear(), 11, 31)];

  // ISO week number (for labels)
  function isoWeek(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dn = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - dn);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return { week: Math.ceil(((t - y0) / 864e5 + 1) / 7), year: t.getUTCFullYear() };
  }

  const gradeFor = (pct) => THRESHOLDS.find(([, min]) => pct >= min)[0];

  /* ---------------- "every X days / weeks / months" habits ----------------
     freq = the unit ("day" | "week" | "month"), every = X (2 or more), anchor = first day of the first stretch.
     Each stretch of X units needs `target` completions. Stretches run back to back. */
  const isCycle = (h) => h.every > 1;
  const isDaily = (h) => h.freq === "day" && !isCycle(h);
  /** Too long to judge inside one week. */
  const skipsWeek = (h) => isCycle(h) ? h.freq !== "day" || h.every > 7 : h.freq === "month";
  const everyText = (h) => `every ${h.every} ${h.freq}s`;
  const addMonths = (d, n) => {                                  // clamps to the month's last day
    const first = new Date(d.getFullYear(), d.getMonth() + n, 1);
    return new Date(first.getFullYear(), first.getMonth(), Math.min(d.getDate(), daysInMonth(first.getFullYear(), first.getMonth())));
  };
  /** [first, last] day of the stretch that contains `date`. */
  function roundAt(h, date) {
    const a = parse(h.anchor || h.created), d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    if (h.freq === "month") {
      let k = Math.floor(((d.getFullYear() - a.getFullYear()) * 12 + d.getMonth() - a.getMonth()) / h.every);
      while (addMonths(a, k * h.every) > d) k--;
      while (addMonths(a, (k + 1) * h.every) <= d) k++;
      return [addMonths(a, k * h.every), addDays(addMonths(a, (k + 1) * h.every), -1)];
    }
    const len = h.every * (h.freq === "week" ? 7 : 1);
    const k = Math.floor(Math.round((d - a) / 864e5) / len);
    return [addDays(a, k * len), addDays(a, k * len + len - 1)];
  }
  /** The stretch around `date`, cut short by the habit's end date. */
  function liveRound(h, date) {
    const [s, e] = roundAt(h, date);
    const dl = h.deadline ? parse(h.deadline) : null;
    return [s, dl && dl < e && dl >= s ? dl : e];
  }
  const countRange = (h, log, s, e) => {
    let n = 0;
    for (let d = new Date(s); d <= e; d = addDays(d, 1)) n += (log[ymd(d)] || {})[h.id] || 0;
    return n;
  };
  const tenth = (n) => Math.round(n * 10) / 10;

  /** {expected, done} over [s,e]. `asOf` = the last finished day.
   *  For "every X" habits each stretch's result is spread evenly over its days, so a week, month or year that
   *  cuts a stretch in two scores it fairly. A stretch that is still running counts only once its goal is met. */
  function tally(h, log, s, e, asOf) {
    if (!isCycle(h)) return { expected: expected(h, s, e), done: done(h, log, s, e) };
    let exp = 0, dn = 0;
    for (let d = new Date(s); d <= e;) {
      const [rs, re] = liveRound(h, d);
      const last = re < e ? re : e;
      const days = diffDays(d, last), len = diffDays(rs, re);
      const got = Math.min(h.target, countRange(h, log, rs, re));
      if (re <= asOf || got >= h.target) { exp += h.target * days / len; dn += got * days / len; }
      d = addDays(last, 1);
    }
    return { expected: exp, done: dn };
  }

  /** Clip [start,end] to the days the habit has existed and that are not in the future. */
  function activeRange(habit, start, end, today) {
    const created = habit.created ? parse(habit.created) : start;
    const s = created > start ? created : start;
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate());   // ignore the time of day
    let last = end;
    if (habit.deadline) { const dl = parse(habit.deadline); if (dl < last) last = dl; }   // habits with an end date stop counting there
    const e = last > day ? day : last;
    return s > e ? null : [s, e];
  }

  /** Expected number of completions for a habit over [s,e] (already clipped). */
  function expected(habit, s, e) {
    const n = diffDays(s, e);
    if (isCycle(habit)) {
      let sum = 0;
      for (let d = new Date(s); d <= e; d = addDays(d, 1)) { const [rs, re] = liveRound(habit, d); sum += habit.target / diffDays(rs, re); }
      return sum;
    }
    if (habit.freq === "day") return habit.target * n;
    if (habit.freq === "week") return habit.target * (n / 7);
    // month: pro-rate month by month so a full month == target exactly
    let total = 0;
    for (let d = new Date(s); d <= e; d = addDays(d, 1)) {
      total += habit.target / daysInMonth(d.getFullYear(), d.getMonth());
    }
    return total;
  }

  /** Completions actually logged over [s,e]. Daily habits cap at target per day. */
  function done(habit, log, s, e) {
    let total = 0;
    for (let d = new Date(s); d <= e; d = addDays(d, 1)) {
      const c = (log[ymd(d)] || {})[habit.id] || 0;
      total += isDaily(habit) ? Math.min(c, habit.target) : c;
    }
    return total;
  }

  /**
   * Build a report for one period.
   * kind: "week" | "month" | "year". Weekly reports skip monthly habits
   * (a twice-a-month habit can't be judged fairly inside a single week).
   */
  function buildReport(habits, log, kind, start, end, today) {
    const rows = [];
    for (const h of habits) {
      if (kind === "week" && skipsWeek(h)) {
        rows.push({ habit: h, skipped: true, why: "long" });
        continue;
      }
      const r = activeRange(h, start, end, today);
      if (!r) { rows.push({ habit: h, skipped: true }); continue; }
      const t = tally(h, log, r[0], r[1], today);
      if (isCycle(h) && t.expected <= 0) { rows.push({ habit: h, skipped: true, why: "open" }); continue; }
      const pct = t.expected > 0 ? Math.min(100, (t.done / t.expected) * 100) : 100;
      rows.push({ habit: h, expected: t.expected, done: isCycle(h) ? tenth(t.done) : t.done, pct, grade: gradeFor(pct) });
    }
    const scored = rows.filter((r) => !r.skipped);
    const avg = scored.length ? scored.reduce((a, r) => a + r.pct, 0) / scored.length : null;
    return { kind, start, end, rows, overall: avg === null ? null : { pct: avg, grade: gradeFor(avg) } };
  }

  /** How much of one day's goals were hit. Daily habits: done / target. Weekly and monthly
   *  habits count (as done) on the days they are checked and never count against the other days.
   *  score is null when nothing applies to that day. */
  function dayHeat(habits, log, key) {
    const rec = log[key] || {};
    let due = 0, done = 0;
    for (const h of habits) {
      if (h.created && h.created > key) continue;
      const c = rec[h.id] || 0;
      if (isDaily(h)) { due += h.target; done += Math.min(c, h.target); }
      else if (c > 0) { due += c; done += c; }
    }
    return { due, done, score: due > 0 ? done / due : null };
  }

  /** Streak of consecutive met periods (days for daily, weeks for weekly, months for monthly habits).
   *  The current, still-open period never breaks a streak: it only adds to it once it is met. */
  function streak(habit, log, today) {
    const created = habit.created ? parse(habit.created) : today;
    if (isCycle(habit)) {
      const met = [];
      for (let d = roundAt(habit, created)[0]; d <= today; d = addDays(roundAt(habit, d)[1], 1)) {
        const [s, e] = roundAt(habit, d);
        met.push(countRange(habit, log, s, e < today ? e : today) >= habit.target);
      }
      return { ...runs(met), unit: "time" };
    }
    const unit = habit.freq === "day" ? "day" : habit.freq === "week" ? "week" : "month";
    const periods = [];
    if (unit === "day") for (let d = created; d <= today; d = addDays(d, 1)) periods.push([d, d]);
    else if (unit === "week") for (let d = weekStart(created); d <= today; d = addDays(d, 7)) periods.push(weekRange(d));
    else for (let d = new Date(created.getFullYear(), created.getMonth(), 1); d <= today; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) periods.push(monthRange(d));
    const met = periods.map(([s, e]) => {
      let n = 0;
      for (let d = new Date(s); d <= e && d <= today; d = addDays(d, 1)) n += (log[ymd(d)] || {})[habit.id] || 0;
      return n >= habit.target;
    });
    return { ...runs(met), unit };
  }
  function runs(met) {
    let best = 0, run = 0;
    for (const m of met) { run = m ? run + 1 : 0; best = Math.max(best, run); }
    let cur = 0, i = met.length - 1;
    if (i >= 0 && !met[i]) i--;                      // current period still open
    for (; i >= 0 && met[i]; i--) cur++;
    return { cur, best };
  }

  /** Periods that have at least started, newest first. `from` = first day of data. */
  function listPeriods(kind, from, today) {
    const out = [];
    if (kind === "year") {
      for (let y = today.getFullYear(); y >= from.getFullYear(); y--) out.push(yearRange(new Date(y, 0, 1)));
    } else if (kind === "month") {
      let d = new Date(today.getFullYear(), today.getMonth(), 1);
      const stop = new Date(from.getFullYear(), from.getMonth(), 1);
      while (d >= stop) { out.push(monthRange(d)); d = new Date(d.getFullYear(), d.getMonth() - 1, 1); }
    } else {
      let d = weekStart(today);
      const stop = weekStart(from);
      while (d >= stop) { out.push(weekRange(d)); d = addDays(d, -7); }
    }
    return out;
  }

  /** One habit on one day, for its own heat map. Daily habits: done / target. Weekly and monthly habits:
   *  a day counts when they are checked and is left blank otherwise. score is null when nothing applies. */
  function habitHeat(h, log, key) {
    if (h.created && h.created > key) return { due: 0, done: 0, score: null, count: 0 };
    if (h.deadline && h.deadline < key) return { due: 0, done: 0, score: null, count: 0 };
    const c = (log[key] || {})[h.id] || 0;
    if (isDaily(h)) { const d = Math.min(c, h.target); return { due: h.target, done: d, score: d / h.target, count: c }; }
    return c > 0 ? { due: c, done: c, score: 1, count: c } : { due: 0, done: 0, score: null, count: 0 };
  }

  /* ---------------- projection for the current week / month / year ---------------- */
  // How many days of "perfect" the projection starts with, per kind. It is S on day one and is pulled
  // toward what you actually do as finished days come in. Weekly and monthly habits get twice the cushion.
  const PRIOR_DAYS = { week: 2, month: 5, year: 21 };

  /** Projected overall score for the period [start,end] that contains `now`, if the rest of it goes at the pace so far. */
  function projectPeriod(habits, log, kind, start, end, now) {
    const yesterday = addDays(now, -1);
    const pcts = [];
    for (const h of habits) {
      if (kind === "week" && skipsWeek(h)) continue;
      const full = activeRange(h, start, end, end);                 // the whole period (within the habit's life)
      if (!full) continue;
      const T = expected(h, full[0], full[1]);
      if (T <= 0) continue;
      const past = activeRange(h, start, end, yesterday);           // finished days only
      const got = past ? tally(h, log, past[0], past[1], yesterday) : { expected: 0, done: 0 };
      const E = got.expected, D = got.done;
      const P = PRIOR_DAYS[kind] * (isDaily(h) ? 1 : 2) * (T / diffDays(full[0], full[1]));
      const rate = (D + P) / (E + P);                               // 1 (perfect) when nothing has happened yet
      pcts.push(Math.min(100, ((D + rate * (T - E)) / T) * 100));
    }
    if (!pcts.length) return null;
    const avg = pcts.reduce((a, b) => a + b, 0) / pcts.length;
    return { pct: avg, grade: gradeFor(avg) };
  }

  /* ---------------- a habit's whole life (for search results) ---------------- */
  /** Overall consistency from the day it started to its end date (or yesterday). null if it has no finished day yet. */
  function lifeReport(h, log, now) {
    const yesterday = addDays(now, -1);
    const start = h.created ? parse(h.created) : yesterday;
    const r = activeRange(h, start, h.deadline ? parse(h.deadline) : yesterday, yesterday);
    if (!r) return null;
    const { expected: exp, done: dn } = tally(h, log, r[0], r[1], yesterday);
    if (isCycle(h) && exp <= 0) return null;
    const pct = exp > 0 ? Math.min(100, (dn / exp) * 100) : 100;
    return { s: r[0], e: r[1], expected: exp, done: dn, pct, grade: gradeFor(pct), days: diffDays(r[0], r[1]) };
  }

  /** Consistency over time, in day / week / month buckets chosen to suit how long the habit ran. */
  function lifeSeries(h, log, s, e) {
    const span = diffDays(s, e);
    const unit = skipsWeek(h) ? "month" : isDaily(h) && span <= 21 ? "day" : span <= 200 ? "week" : "month";
    const buckets = [];
    let cumDone = 0, cumExp = 0, d = new Date(s);
    while (d <= e) {
      let be = unit === "day" ? d : unit === "week" ? addDays(weekStart(d), 6) : monthRange(d)[1];
      if (be > e) be = e;
      const { expected: exp, done: dn } = tally(h, log, d, be, e);
      cumDone += dn; cumExp += exp;
      buckets.push({ s: new Date(d), e: new Date(be), expected: exp, done: dn,
        pct: exp > 0 ? Math.min(100, (dn / exp) * 100) : null, cum: cumExp > 0 ? Math.min(100, (cumDone / cumExp) * 100) : null });
      d = addDays(be, 1);
    }
    return { unit, buckets };
  }

  /** Extra numbers about a habit's life. `now` caps habits that are still running. */
  function lifeStats(h, log, now) {
    const start = h.created ? parse(h.created) : now;
    let last = h.deadline ? parse(h.deadline) : now;
    if (last > now) last = now;
    let battles = 0, activeDays = 0, perfectDays = 0, lastKey = null;
    const weeks = {};
    for (const [key, rec] of Object.entries(log)) {
      const c = rec[h.id] || 0;
      if (c <= 0) continue;
      battles += c; activeDays++;
      if (!lastKey || key > lastKey) lastKey = key;
      const wk = ymd(weekStart(parse(key)));
      weeks[wk] = (weeks[wk] || 0) + c;
      if (isDaily(h) && c >= h.target) perfectDays++;
    }
    const days = Math.max(1, diffDays(start, last));
    return {
      battles, activeDays, perfectDays, lastKey,
      bestWeek: Math.max(0, ...Object.values(weeks)),
      perWeek: battles / Math.max(1, days / 7),
      streak: streak(h, log, last < start ? start : last),
    };
  }

  const api = { GRADES, pad, ymd, parse, addDays, daysInMonth, isLeap, dayOfYear, diffDays, weekStart, weekRange,
    monthRange, yearRange, isoWeek, gradeFor, activeRange, expected, done, buildReport, listPeriods, streak, dayHeat,
    habitHeat, isCycle, isDaily, skipsWeek, everyText, addMonths, roundAt, tally, projectPeriod, lifeReport, lifeSeries, lifeStats };
  if (typeof module !== "undefined") module.exports = api;
  return api;
})();
