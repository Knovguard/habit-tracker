/* Progress search + a habit's "life" page (works for habits that have ended too). */
let lifeHabit = null;
const fmtD = (d, y) => `${d.getDate()} ${MON3[d.getMonth()]}${y ? " " + d.getFullYear() : ""}`;
const allHabits = () => state.habits.concat(state.archive || []);
const habitStatus = (h, now) => {
  const k = S.ymd(now);
  if (h.created && h.created > k) return "Not started";
  if (h.deadline && h.deadline < k) return "Ended";
  return h.deadline ? "Running" : "Ongoing";
};

function searchRows(q) {
  const now = new Date(), k = S.ymd(now);
  q = q.trim().toLowerCase();
  const list = allHabits().filter((h) => !q || h.name.toLowerCase().includes(q));
  list.sort((a, b) => {
    const ea = a.deadline && a.deadline < k ? 1 : 0, eb = b.deadline && b.deadline < k ? 1 : 0;
    return ea - eb || (eb ? b.deadline.localeCompare(a.deadline) : 0);
  });
  if (!list.length) return `<div class="noteline" style="padding:18px 4px">No habit matches “${esc(q)}”.</div>`;
  return list.map((h) => {
    const r = S.lifeReport(h, state.log, now), st = habitStatus(h, now);
    const s = h.created ? S.parse(h.created) : now;
    const span = fmtD(s, true) + " – " + (h.deadline ? fmtD(S.parse(h.deadline), true) : "now");
    return `<button class="rrow" type="button" data-life="${esc(h.id)}" style="--c:${FREQ[h.freq].color}">
      <span class="badge">${esc(h.icon)}</span>
      <span class="rt"><b>${esc(h.name)}</b><small>${span} · ${st}</small></span>
      <span class="rg" style="--g:${r ? GCOL[r.grade] : "#55608f"}">${r ? r.grade : "–"}</span>
    </button>`;
  }).join("");
}

function updateSearch() {
  const q = $("search").value, on = document.activeElement === $("search") || q.trim() !== "";
  $("search-clear").hidden = q === "";
  $("search-results").hidden = !on;
  $("out-main").hidden = on;
  if (on) $("search-results").innerHTML = searchRows(q);
}
$("search").addEventListener("input", updateSearch);
$("search").addEventListener("focus", updateSearch);
$("search-clear").onclick = () => { $("search").value = ""; $("search").focus(); updateSearch(); };
$("search-results").addEventListener("click", (ev) => {
  const r = ev.target.closest("[data-life]");
  if (!r) return;
  const h = allHabits().find((x) => x.id === r.dataset.life);
  if (h) openLife(h);
});
// tapping outside the search while it is empty returns to the normal Progress view
document.addEventListener("click", (ev) => {
  if ($("search").value === "" && !ev.target.closest(".searchbox, #search-results")) { $("search").blur(); updateSearch(); }
});

/* ---------- XY chart: consistency per bucket (line) and running consistency (dashed) ---------- */
function lifeChart(ser) {
  const b = ser.buckets, W = 320, H = 190, L = 28, R = 10, T = 12, B = 26, pw = W - L - R, ph = H - T - B;
  const x = (i) => L + (b.length === 1 ? pw / 2 : (i / (b.length - 1)) * pw);
  const y = (v) => T + ph - (v / 100) * ph;
  let svg = `<svg class="chart life" viewBox="0 0 ${W} ${H}" role="img" aria-label="Consistency over time">`;
  [0, 25, 50, 75, 100].forEach((v) => { svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#262f5e" stroke-dasharray="${v ? "2 4" : ""}"/><text x="${L - 6}" y="${y(v) + 3}" text-anchor="end">${v}</text>`; });
  const pts = (key) => b.map((q, i) => q[key] == null ? null : [x(i), y(q[key])]).filter(Boolean);
  const line = (p, attrs) => p.length > 1 ? `<polyline fill="none" ${attrs} points="${p.map((a) => a[0].toFixed(1) + "," + a[1].toFixed(1)).join(" ")}"/>` : "";
  const cum = pts("cum"), per = pts("pct");
  svg += line(cum, 'stroke="#efe6c6" stroke-width="1.6" stroke-dasharray="4 3" stroke-opacity=".8"');
  svg += line(per, 'stroke="#4ee38f" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"');
  per.forEach((p) => { svg += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${b.length > 40 ? 1.6 : 3.2}" fill="#4ee38f" stroke="#0a0e24" stroke-width="1.2"/>`; });
  const every = Math.ceil(b.length / 6);
  b.forEach((q, i) => {
    if (i % every && i !== b.length - 1) return;
    const lab = ser.unit === "month" ? MON3[q.s.getMonth()] : ser.unit === "day" ? String(q.s.getDate()) : fmtD(q.s);
    svg += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${lab}</text>`;
  });
  const unit = { day: "each day", week: "each week", month: "each month" }[ser.unit];
  return `<h4>Consistency over time</h4>${svg}</svg>
    <div class="legendrow"><i style="background:#4ee38f"></i>${unit}<i class="dash"></i>overall so far</div>`;
}

/* ---------- Heat map across the whole life ---------- */
function lifeHeat(h, s, e) {
  const nowKey = S.ymd(new Date());
  const lead = (s.getDay() + 6) % 7, days = S.diffDays(s, e);
  const cols = Math.ceil((lead + days) / 7), W = 320, left = 14, step = Math.min(34, (W - left) / cols), cell = step - 2;
  const big = cell >= 20, H = 6 + 7 * step;
  let svg = `<svg class="hm-year life" viewBox="0 0 ${W} ${H}" role="img" aria-label="Heat map">`;
  DOW3.forEach((d, i) => { svg += `<text x="0" y="${6 + i * step + cell * 0.68}" font-size="8" fill="#8e98c4">${d[0]}</text>`; });
  for (let i = 0; i < days; i++) {
    const date = S.addDays(s, i), key = S.ymd(date), c = Math.floor((lead + i) / 7), r = (date.getDay() + 6) % 7;
    const fill = key > nowKey ? HEAT_FUTURE : (() => { const l = heatLevel(S.habitHeat(h, state.log, key).score); return l < 0 ? HEAT_NONE : HEAT[l]; })();
    const px = left + c * step, py = 6 + r * step;
    svg += `<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${cell.toFixed(1)}" height="${cell.toFixed(1)}" rx="${big ? 6 : 2}" fill="${fill}" data-d="${key}"${key === nowKey ? ' class="today"' : ""}/>`;
    if (big) svg += `<text x="${(px + cell / 2).toFixed(1)}" y="${(py + cell / 2 + 3).toFixed(1)}" text-anchor="middle" font-size="9" fill="${fill === HEAT[3] || fill === HEAT[4] ? "#08130d" : "#a2acd6"}" pointer-events="none">${date.getDate()}</text>`;
  }
  return `<h4>Heat map</h4>${svg}</svg><div class="hm-readout" id="l-readout">Tap a day</div>`;
}

function openLife(h) {
  lifeHabit = h;
  showScreen("life");
  const now = new Date(), f = FREQ[h.freq];
  $("l-badge").textContent = h.icon;
  $("l-badge").style.setProperty("--c", f.color);
  $("l-name").textContent = h.name;
  $("l-sub").textContent = `${h.target}× per ${f.label}  ·  ${habitStatus(h, now)}`;
  const r = S.lifeReport(h, state.log, now);
  const start = h.created ? S.parse(h.created) : now;
  const last = h.deadline ? S.parse(h.deadline) : now;
  const shown = last > now ? now : last;
  const st = S.lifeStats(h, state.log, now);
  let html = `<div class="lifecard"><div class="lgrade" style="--g:${r ? GCOL[r.grade] : "#55608f"}">${r ? r.grade : "–"}</div>
    <div class="lt"><b>${r ? Math.round(r.pct) + "% consistency" : "No finished day yet"}</b>
    <span>${fmtD(start, true)} – ${h.deadline ? fmtD(last, true) : "now"}</span>
    <span>${S.diffDays(start, last)} day${S.diffDays(start, last) === 1 ? "" : "s"}${h.deadline ? "" : " so far"}${r ? ` · ${r.done} of ${r.expected} done` : ""}</span></div></div>`;
  const stat = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
  const unit = st.streak.unit === "day" ? "day" : st.streak.unit === "week" ? "wk" : "mo";
  html += `<div class="stats">${stat(st.battles, "Battles won")}${stat(st.activeDays, "Days active")}${stat(st.streak.best + " " + unit, "Best streak")}
    ${stat(st.bestWeek, "Best week")}${stat(st.perWeek.toFixed(1), "Per week")}${stat(h.freq === "day" ? st.perfectDays : (st.lastKey ? fmtD(S.parse(st.lastKey)) : "–"), h.freq === "day" ? "Perfect days" : "Last done")}</div>`;
  const first = r ? r.s : start;
  if (r && S.diffDays(first, r.e) >= 1) {
    html += `<div class="card lifeblock">${lifeChart(S.lifeSeries(h, state.log, first, r.e))}</div>`;
  } else html += `<div class="noteline" style="padding:14px 4px">The graph appears once a full day has passed.</div>`;
  html += `<div class="card lifeblock">${lifeHeat(h, start, shown)}</div>`;
  $("l-body").innerHTML = html;
}
$("l-body").addEventListener("click", (ev) => {
  const t = ev.target.closest("[data-d]");
  if (!t || !lifeHabit) return;
  document.querySelectorAll("#l-body .sel").forEach((x) => x.classList.remove("sel"));
  t.classList.add("sel");
  const hh = S.habitHeat(lifeHabit, state.log, t.dataset.d), d = S.parse(t.dataset.d);
  const txt = hh.due === 0 && !hh.count ? "Nothing logged" : lifeHabit.freq === "day" ? `${hh.done} of ${hh.due} done` : `${hh.count}× done`;
  $("l-readout").textContent = `${DOW3[(d.getDay() + 6) % 7]} ${fmtD(d)} · ${txt}`;
});
$("l-back").onclick = () => showScreen("output");
