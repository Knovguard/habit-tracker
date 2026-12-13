# Athena (formerly Habit Tracker): handoff

**Installed version: build 45** (build number = the update zip number = the GitHub release `build-N`)
Owner: Cousous (medical student, personal use only, Android phone ~411 px wide, dark UI).

> To any LLM reading this: this file is the full picture of the app as it is installed on the owner's phone.
> Read it, then ask what they want to change. Do not assume anything not written here.
> When you deliver an update, ALSO deliver an updated copy of this file (bump the build number, add a row to the changelog, fix any table that changed). The owner uploads it with the rest.

## 1. How the owner works with you

| Topic | Rule |
|---|---|
| Format of answers | Prefer tables over prose. Only turn a table into text if asked. **Keep replies very short: the owner does not read long text.** Only write what the owner must answer (picks, questions) or must do (upload steps, a failure that needs their screenshot). No recaps, no lists of what changed, no explanations of how it works unless asked. Mockups go out as images with a one-line caption. |
| Design choices | When a look is not obvious, render 3 to 6 mockups as PNG and let the owner pick by letter or number BEFORE building. Owner has rejected "horrible" first guesses several times. |
| Style words | "subtle and classy", "stylish", small details (tags, dots) should not protrude outside their capsule. Gold/moon cream on deep navy. |
| Testing | Test in a browser with Playwright at 360 and 411 px wide, then send a preview PNG. The real phone is only tested by the owner. |
| Delivery | A zip named `habit-tracker-updateN.zip` where N = new build number. Contents: `www/`, `capacitor.config.json`, `package.json`, `package-lock.json`, `HANDOFF.md`. Tell the owner which of those changed if only some did. |
| Owner's install routine | Upload zip contents through the GitHub web UI into repo `habit-tracker`, folder `habit-apk` > wait for the green check in Actions > download `HabitTracker.apk` from the newest release > install over the old app (same signing key, data kept). |
| Naming | Owner counts builds by the zip number (this one is 45, next is **46**). The GitHub release number (`build-N`) is the Actions run counter and goes up with every single upload or delete, so it is NOT the same number. Check the repo's `HANDOFF.md` for the real version. |

## 2. Tech stack

| Part | Detail |
|---|---|
| App | Plain HTML, CSS and JavaScript in `www/`. No framework, no bundler. |
| Wrapper | Capacitor 8 (`@capacitor/android`, `core`, `cli`, `filesystem`, `local-notifications`, `share`, `app`). |
| Build | GitHub Actions workflow (`.github/workflows/build.yml`, copy in `build-workflow-copy.txt`). Runs `npm ci` (so `package-lock.json` MUST match `package.json`), `cap add android`, `scripts/patch-android.sh`, icon generation, `cap sync`, `gradlew assembleDebug`, then publishes release `build-<run number>` with `HabitTracker.apk` (the workflow in `.github/workflows/main.yml` does not attach `HANDOFF.md`). |
| Signing | Fixed `debug.keystore` in the repo, so new versions install over old ones. |
| Storage | `localStorage["habit-tracker.v1"]`. No server, no account. Uninstalling erases data unless the owner used Eject. |
| Service worker | `sw.js` is empty on purpose. |
| Fonts | Fraunces (serif, titles and numbers), Figtree (sans, UI). Bundled in `www/fonts`. |
| Colors | bg `#0a0e24`, card `#151c45`, line `#28326a`, text `#f1ecdd`, dim `#8e98c4`, moon `#efe6c6`, ink `#101431`, green `#4ee38f`, yellow `#ffc94a`, red `#ff6370`. Tasks use pink to violet (`#ff9ad5` to `#a99cff`). |

Script load order in `index.html`: exceljs, scoring, native, report, report-export, notify, icons, wheels, app, scores, life, tasks, move, ui, progress, card.

## 3. Files

| File | Job |
|---|---|
| `www/index.html` | All screens and sheets (markup only). |
| `www/style.css` | All styling. Later "update N" blocks at the bottom override earlier rules, so new fixes are appended there. |
| `www/scoring.js` | Scoring maths: period reports, per-habit heat, projections (`projectPeriod`), life report/series/stats. |
| `www/icons.js` | Icon catalogue by theme with English search words (`ICON_THEMES`), `searchIcons`, `makeIconPicker` (used by both editors). Add icons here; avoid emoji newer than Android 11. |
| `www/wheels.js` | `makeWheel`: the scroll wheels for "Every…". |
| `www/app.js` | State, Today list, drag-to-reorder (`startPress`), due-day highlight, navigation stack and Android back handling. |
| `www/scores.js` | Small score tab under each habit row (Week / Month / Year: last period, then projected). |
| `www/life.js` | "Whole life" section builder (`lifeHtml`, chart, heatmap) shown at the bottom of a habit popup. |
| `www/progress.js` | Progress grid, search, Tasks mode with English same-meaning grouping, habit and task popups, merge/split sheet, "Reports and backup" overlay. |
| `www/card.js` | The card that opens when a habit or task is tapped on Today (`openCard`, `openTaskCard`) and the "i" notes on the Reports and backup deck. |
| `www/move.js` | Rescheduling tasks: swipe gesture (`attachSwipe`), push-to-tomorrow panel, Reschedule day list with long-press preview, Undo bar (`undoToast`). |
| `www/tasks.js` | Tasks, task editor, calendar (small and wide), calendar animation. |
| `www/dates.js` | The three keys under "How often?" in the habit editor (green starting day, red end date, orange reminder) and the panels that open in the same sheet (`syncDates`, month calendar `dtCalendar`). Needs `form` from `ui.js`. |
| `www/ui.js` | Habit editor sheet, chart and heatmap builders, period pager, Excel export, backup (Eject / Insert), `showScreen`. |
| `www/notify.js` | Local notifications for reminders. |
| `www/report.js`, `report-export.js` | Excel progress report building and export (ExcelJS). |
| `www/native.js` | Capacitor helpers (share, filesystem). |
| `scripts/patch-android.sh`, `android-overlay/` | Adds the reminder icon and exact-alarm permissions to the generated Android project. |

## 4. Data model

| Object | Shape |
|---|---|
| State | `{habits, log, archive, tasks, taskLinks}` |
| Habit | `{id, name, icon, freq: day\|week\|month, every?, anchor?, target, created (= the starting day, may be in the future), notify:{on, times[], items[{wd, nth?, time}]}, deadline?, dlStart?}` |
| "Every X" habit | `every` >= 2 and `freq` = the unit. Stretches of X units run back to back from `anchor` (creation day, or the day X or the unit last changed). `target` = times per stretch (max 15). Reminder = `notify.times[0]` on the first day of each stretch (30 scheduled ahead, topped up on every opening). Use `S.isCycle` / `S.isDaily`, never `freq === "day"` alone. |
| Scoring of "every X" | A stretch counts against you only once its days are over (or its goal is met). Its result is spread evenly over its days, so week / month / year cuts are fair. Longer than 7 days = no week score. Editing a habit into "every X" re-reads its old history in those stretches. |
| Log | `log[YYYY-MM-DD][habitId] = count` |
| Task | `{id, name, icon, date, repeat: none\|day\|week\|month\|year, dates?[], moved?:{from:to}, notes?:{YYYY-MM-DD:text}, doneOn:{YYYY-MM-DD:true}}`. `moved` = rescheduled days (that occurrence leaves `from` and lands on `to`); `taskOccurs` applies it, `onceDate(t)` gives a one-off task's current day. If `dates` exists the task occurs on those dates only. Month and year repeats clamp to the month's last day. |
| taskLinks | `{foldedTaskName: representativeFoldedName}`. Manual merge/split of task groups (self-link = kept alone). |
| Backup (Eject) | Version 3 file: habits, archive, tasks, log, taskLinks (missing in older files = none). Older backups still restore. Eject saves everything the app stores. |

## 5. Features (what the owner sees)

| Area | Behaviour |
|---|---|
| Today | "Every X" habits read `0/1 · every 3 weeks` (owner rejected a "days left" line: do not add one). Colour follows the unit (days green, weeks yellow, months red). Habit rows with count buttons, drag to reorder by long-press. Compact cards (layout "A"): 56 px logo and 32 px circles (owner will not shrink the circles). Inside each card: name, count line (end-date countdown sits on it), then Week / Month / Year scores as `last › projected`, same `›` for all three. Weekly, monthly and "every X" habits get a highlight and a "DUE TODAY" tag beside the name on their reminder day ("DUE" if the name would be cut; if still cut, "DUE" moves to the count line; a long countdown shortens to "5d left"), and jump to the top of the list until their goal is met (saved order unchanged; dragging reorders within the due group or within the rest). |
| Tap on Today | Opens a centred card (no more habit page): schedule chips (daily times, weekly days + times, monthly nth weekday + time, "every X" first-day time), a "Right now" block (this period's checks, next reminder, end date, best streak, 2-month grade), Edit and Delete (with confirm). Tasks: when (date / repeat / several days), today's status, moved-from, times done, Edit, Delete. The old habit screen (`openDetail`) is no longer reachable from Today. |
| Today rules (build 40) | Today lists only what is due that day: tasks of the day, every daily habit, and weekly / monthly / "every X" habits whose reminder day it is (so those habits MUST have a reminder: the editor refuses to save one without it and opens the reminder panel). Everything else is hidden behind a small button that is the whole divider above the habits (no "HABITS" text): it reads "DUE HABITS" while the due list is shown and "ALL HABITS" while everything is shown; tapping toggles (not saved, resets on restart). A habit that is finished for the day (daily: target reached; weekly / monthly / every X: checked once) leaves the list until tomorrow, with an Undo bar; it stays reachable through the button, and the yesterday view keeps it. The button is always there. From 21:00 tomorrow's due items appear faded (dashed, "TOMORROW" tag, no checks, tap opens the card), ALL under one TOMORROW divider at the very bottom: tomorrow's tasks first, then tomorrow's habits. The task list at the top only ever holds today's tasks. Habits that have not started always sit at the very end under an empty divider, with a lock instead of their icon (the real icon is on the card and returns on the starting day). An "every X" habit is only "due" on the first day of each round (same as the old DUE TODAY tag). |
| Notes | A task note belongs to ONE task on ONE day and is never repeated: `t.notes[plannedDay]`. A one-off task uses its own date; a moved repeat keeps the note of its original day. Editor: note icon on the right of the name field opens a text box (E1 look); editing a repeating task from Today or the calendar edits that day's note only, so any occurrence can get its own note. Task card shows it as an italic quote (K2). Calendar agenda row shows a small note icon when that day has a note; tapping it unfolds the note under the row (C1), it does not open the editor. Notes are in backups (`cleanTasks` keeps them). |
| Today order | TASKS first (ticked tasks leave the list, except in the yesterday view), then HABITS: due weekly/monthly/every-X habits on top until one check is made today, then the rest in saved order. |
| Reschedule | Swipe a task right (past 122 px) = push to tomorrow; if tomorrow has open tasks they unfold under the task with Cancel / Push. Swipe left = day list (next 6 days + Another date); long-press a day to unfold its tasks, tap outside to fold; tap selects. Undo bar for 5 s. Ticked tasks and the yesterday view cannot be swiped. Only the swiped day's occurrence of a repeating task moves. Moved days show in task graphs as a dashed grey bar with the new date, and in heat maps as a dashed grey square (no text). They count as neither done nor scheduled. |
| Tasks | Below habits on Today. Glass capsule, rhombus tick on the right, drag to reorder. Overdue one-off tasks stay visible until done. Editor: modes "One day" or "Several days"; a strip of today + 6 days (tap to pick, or to add/remove in Several days) and a date field below for anything further; no today/tomorrow chips, no past days in the strip; repeat Never / Daily / Weekly / Monthly / Yearly. |
| Editors | Icon area keeps a fixed height and scrolls through themes; small magnifier beside "Icon" searches English words. Habit "How often?" = Daily / Weekly / Monthly / Every…, the last opening two scroll wheels (number, days/weeks/months). Under it three keys with captions "starting day" (green play), "end date" (red stop), "reminder" (orange bell). Each opens its panel in the same sheet, one at a time: starting day = quick chips + month calendar (today or later; can only be changed while the habit has not started), end date = chips counted from the starting day + calendar + remove link, reminder = the old switch and times. A small dot on a key means it holds a non-default value. A habit whose starting day is ahead shows on Today as a faded dashed card in its normal place with a date tag instead of check circles (`.habit.soon`), is never "due", and its reminders only start from that day. |
| Add menu | The floating + opens a menu: new habit or new task. |
| Calendar (small) | Opened by tapping the moon map on Today. Habit reminder days are tiny dots on TOP of the date number (yellow weekly, red monthly, cream last day of a deadline habit; one dot per habit). Tasks are pink-violet diamonds BELOW the number. Legend, a notice listing habits that have no reminder days (so they cannot appear), and an agenda for the selected day with "Add a task on this day" and "Today". Swipe sideways to change month: the month follows the finger slightly, then drifts and fades to the next (arrows and Today animate the same way). "Every X" habits with reminders show a dot on the first day of each stretch. |
| Calendar (wide) | Tap the month capsule (shows "Open" / "Close"). Card widens and grows to full height; each day cell lists its tasks first, then habit lines. A small + on the selected day adds a task; tapping a task chip edits it. Animation is staged (fade out, grow the empty card, fade in) to stay smooth. |
| Title capsule | Font size is `clamp(14px, 10vw - 19.5px, 24px)`, the largest that fits "September 2026" plus the "Close" tag at 360 to 430 px wide; the tag sits right after the month text. Do not shrink it without being asked. |
| Progress search | The matched letters are shown in bold only (no highlight background). |
| Progress | 4-column grid of round emoji tiles (the Today icons), "All" first, grade badge = last 60 finished days (black X on light chip if younger), ended habits faded. Header: Battles won pill + Reports and backup icon. Live search (anywhere in name, ignores capitals and accents) with a Tasks toggle. Tapping a tile opens a centred popup (calendar-style blur): Week / Month / Year tabs with last-period grade left and projected grade right, pager, bar chart and heat map (type colours: daily green, weekly yellow, monthly red, tasks purple, All cream; gold = maximum), stats, per-period Excel export, and a "Whole life" section. Ended habits show only Whole life. Tasks mode shows task groups (same meaning, English, offline); popup has done-vs-scheduled chart and heat map, no grades; long-press a group to merge or split. |
| Back gesture | `@capacitor/app` backButton listener. Order: close open sheet, then close calendar, then Progress popups / overlays (`pop`, `outsheet`, `gsheet`), then Progress goes to Today, and only back on Today exits the app. Browser fallback uses history.pushState. Layers register with `pushNav(id, closeFn)` and `dropNav(id)`. |
| Backup | "Reports and backup" overlay is a tape deck: cassette picture and three keys (Excel, Eject red, Insert blue), each with a small "i"; the explanation appears only after tapping an "i" (tap again to hide). Ids kept: `btn-export-all`, `btn-eject`, `btn-insert`, `f-insert`. Eject writes a backup file, Insert restores it. |

## 6. Known open points

| Item | Status |
|---|---|
| Does "days left" on deadline habits count today? | Asked once, never answered by the owner. Ask before changing. |
| Real-phone check of the back gesture | Reported failing on build 28; fixed with the app plugin in 29. Owner has not confirmed yet. If it still exits the app, the plugin was not picked up: ask for a screenshot of the Actions run. |
| "DUE TODAY" on "every X" habits | Shows on the first day of a stretch when reminders are on, and moves the habit to the top. Offered to remove; not answered. |
| "Whole life" day count | Can read one day too many after midday ("2 days so far" on the first day). Older bug, not yet fixed. |
| Today header | Half-height year map and one-line header were mocked up (layout A); owner picked A without a header, so the full map stayed. |
| Ideas offered, not requested | Task notifications; tasks inside Excel reports; collapsible habit score tabs. |

## 7. Changelog (newest first)

| Build | Change |
|---|---|
| 43 | The DUE HABITS / ALL HABITS button has no icon and is lit (cream) in both states. |
| 44 | Day starts at 04:00 (`appNow()` in `scoring.js` = now minus 4 h; use it, never `new Date()`, for anything day-based; `nightNow` = real 21:00). New habit / new task sheets: page behind no longer moves, drag down from the top closes (`sheetDrag` in `dates.js`), an unsaved new sheet is kept in memory for 60 s (`habitDraft`, `taskDraft`). Weekly / monthly / every-X circles (`circleStates` in `app.js`): checked on an earlier day = sealed filled circle with tick (`.lk`, picked L4), a reminder day that passed unchecked = sealed calm grey-blue disc (`.ms`, picked M6), both untappable; only today's check toggles; earlier checks are changed in the yesterday view. |
| 45 | Not-started (locked) habits show only under ALL HABITS; the DUE HABITS view hides them (they count toward the button's hidden state). |
| 42 | The divider above the habits is now only the toggle button: "DUE HABITS" / "ALL HABITS". |
| 41 | Tomorrow's tasks and habits now sit together under one divider at the bottom (after 21:00). Finished habits leave Today until tomorrow (Undo bar). The show-all button is always visible. |
| 40 | Task notes (editor icon, task card, calendar icon). Today shows only what is due, with a show-all button; faded tomorrow items from 21:00; not-started habits last with a lock icon; weekly/monthly habits must have a reminder. |
| 39 | Habit editor: three keys (starting day / end date / reminder) with in-sheet panels (`dates.js`). Habits can start on a later day (`created` in the future): faded "Starts ..." card on Today, card shows "Starts", reminders gated to the starting day, end date counted from the starting day. Old "Add an end date" link removed. |
| 38 | App renamed **Athena** (`appName` in `capacitor.config.json`, page title, manifest, backup file name `Athena backup <date>.json`, report footers, tape-deck label). `appId` stays `com.cousous.habittracker` so it installs over the old app; the APK file is still `HabitTracker.apk`. New icon: realistic full moon (cut-out, transparent) on the dark navy gradient. Sources are `assets/icon-only.png` (moon + navy), `icon-background.png` (navy only) and `icon-foreground.png` (moon on transparent) read by `capacitor-assets`; `www/icons/icon-192.png` and `icon-512.png` are the browser copies. Old backups still restore (they are checked by content, not name). |
| 36 | Bug fix: calendar day list (agenda) was squashed and overlapping because the new card's dots used the class `.dt`, which the calendar already uses for task events; renamed to `.icdot`. Also renamed the reschedule list's `.rrow` to `.rdrow` (older `.rrow` exists). |
| 35 | Tap card for habits and tasks on Today (schedule, Edit, Delete + small "right now" block); Progress search shows matches in bold only; Reports and backup redesigned as a tape deck with Excel / Eject / Insert keys and tap-to-read "i" notes. |
| 34 | Tasks above habits; swipe tasks to push to tomorrow / reschedule (`move.js`, `moved` field, in backups); grey dashed moved days in task graphs and heat maps; a due habit drops back to its place after one check. |
| 33 | Compact Today cards, scores and due tag inside the card, due habits jump to the top. Fixed the stretched "days left" tag (it shared the calendar's `.cd` class). |
| 32 | Calendar month change animates (drift + fade). Themed, searchable, scrolling icon picker (258 icons). Task day strip (today + 6 days). "Every X days / weeks / months" habits with scroll wheels. Fixed: manual task group merges/splits were lost on app restart. |
| 31 | Progress redesigned: grid with grades, live search, Tasks mode, popups, colour-by-type charts with gold maximum, task groups. Life page merged into the habit popup. Backup now includes `taskLinks`. |
| 30 | Calendar title capsule: largest possible text that does not protrude, "Open"/"Close" tag directly beside the month (no gap). Added this HANDOFF file, also attached to every GitHub release. |
| 29 | Smoother small to wide calendar animation, tag clipped inside capsule, Android back button via `@capacitor/app` (needs package.json + package-lock.json). |
| 28 | Wide calendar with title capsule, layout "S", back layering through history API (did not work on the phone). |
| 26 to 27 | Yearly and several-dates tasks, calendar notice for habits without reminder days, per-habit calendar dots. |
| 24 to 25 | Tasks, calendar overlay, reminder-day highlight, per-habit score tab (design D), Progress search with life page, "Battles won" rename, backup version 3. |

## 8. Rules for changing the code

| Rule | Why |
|---|---|
| If you add an npm package, run `npm install --package-lock-only` so the lock file matches. | CI uses `npm ci` and fails on a mismatch. |
| Append new CSS as an "update N" block at the end of `style.css` and use `!important` only where an older block already does. | Several older rules use `!important` on `.calbtn`. |
| Anything new that is saved must be added to `backupJson`, `parseBackup` and keep old backups restorable. | The owner relies on Eject. |
| Register every new overlay or sheet with `pushNav` / `dropNav`. | Otherwise the phone's back gesture closes the app. |
| In tests use `page.clock.setFixedTime`, not `clock.install`. | The latter freezes timers and animations. |


## Build 31 notes
- Class-name collisions have bitten twice (build 31 `.task`, build 35 `.dt`): before adding any class run `grep -n "\.name\b" style.css` AND grep the JS for `class="...name`, because calendar kinds are used as classes too (`dt`, `dy`, `dr`, `de`, `dg`).
- Class names in `style.css` are global. Progress uses `ptk`, `ptasks`, `lgd`, `lg2`, `pt`, `pbox` etc. because `.task`, `.tasks` and `.lg` already belong to Today. Check `grep -n "^\.name" style.css` before adding a class.
- Habit and task popups show chart, heat map and 3 stat tiles first; period summary, Excel export, By habit (All) and Whole life sit under "More details" (`#pop-extra`, `#tp-extra`). Period navigation: tiny arrows beside the chart title, or swipe.
- `makePager` now accepts configs without prev/next/name elements and exposes `step()`; `slideHtml` receives `idx` and `count`.
