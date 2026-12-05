/* Today screen: six grade tiles. Left = the last finished week / month / year, right = projection for the current one.
   Only finished days count, so today never lowers a score before the day is over. */
const SCORE_ROWS = [
  { kind: "week",  size: "xl", range: (d) => S.weekRange(d),  name: "Week",  lastName: "Last week" },
  { kind: "month", size: "md", range: (d) => S.monthRange(d), name: "Month", lastName: "Last month" },
  { kind: "year",  size: "sm", range: (d) => S.yearRange(d),  name: "Year",  lastName: "Last year" },
];

function scoreTile(cls, label, grade, pct, note) {
  const col = grade ? GCOL[grade] : "#55608f";
  return `<div class="tile ${cls}" style="--g:${col}">
    <div class="tl">${label}</div>
    <div class="tg">${grade || "–"}</div>
    <div class="tp">${pct == null ? "no data yet" : Math.round(pct) + "%"}</div>
    ${note ? `<div class="tn">${note}</div>` : ""}
  </div>`;
}

function renderScores() {
  const box = $("scores");
  if (!box) return;
  const now = new Date(), yesterday = S.addDays(now, -1);
  if (!state.habits.length) { box.hidden = true; return; }
  box.hidden = false;
  let html = "";
  for (const row of SCORE_ROWS) {
    const [s, e] = row.range(now);
    const prev = row.range(S.addDays(s, -1));
    const rep = S.buildReport(state.habits, state.log, row.kind, prev[0], prev[1], yesterday).overall;
    const proj = S.projectPeriod(state.habits, state.log, row.kind, s, e, now);
    html += `<div class="srow ${row.size}">`
      + scoreTile("last", row.lastName, rep ? rep.grade : null, rep ? rep.pct : null, "")
      + scoreTile("proj", "This " + row.kind, proj ? proj.grade : null, proj ? proj.pct : null, "on pace")
      + `</div>`;
  }
  box.innerHTML = html;
}
