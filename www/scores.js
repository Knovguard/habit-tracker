/* Per-habit grade tiles, shown inside each habit card on Today.
   Left = the last finished week / month / year, right = projection for the current one.
   Only finished days count, so today never lowers a score before the day is over. */
const SCORE_ROWS = [
  { kind: "week",  size: "xl", range: (d) => S.weekRange(d),  lastName: "Last week" },
  { kind: "month", size: "md", range: (d) => S.monthRange(d), lastName: "Last month" },
  { kind: "year",  size: "sm", range: (d) => S.yearRange(d),  lastName: "Last year" },
];

const gl = (g, t) => `<b style="color:${g ? GCOL[g] : "#55608f"}" title="${t}">${g || "–"}</b>`;

/** The little tab hanging off the habit card: week, month, year, each as last › projected. */
function habitScoresHtml(h, now) {
  const yesterday = S.addDays(now, -1);
  return SCORE_ROWS.map((row) => {
    const [s, e] = row.range(now);
    const prev = row.range(S.addDays(s, -1));
    const rep = S.buildReport([h], state.log, row.kind, prev[0], prev[1], yesterday).overall;
    const proj = S.projectPeriod([h], state.log, row.kind, s, e, now);
    return `<div>${row.kind[0].toUpperCase()} `
      + gl(rep && rep.grade, row.lastName + (rep ? ": " + Math.round(rep.pct) + "%" : ": no data"))
      + `<u>›</u>`
      + gl(proj && proj.grade, "This " + row.kind + " (projected)" + (proj ? ": " + Math.round(proj.pct) + "%" : ""))
      + `</div>`;
  }).join("");
}
