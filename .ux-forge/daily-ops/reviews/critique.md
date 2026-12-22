# Design critique: Admin › Internal dashboard › Daily operations (built, B · Triage bands)     VERDICT: REVISE     CONFIDENCE: high

Evidence: `screenshots/review/{1440,768,390}-{light,dark}.png` (full page, 2x, live dev data, 2026-12-16 10:48),
zoomed crops at 2x of the 1440 header/queue and the rail, and the 390 page in four segments. Compared against
`screenshots/before/1440-light.png` and the specimen `directions/shots/triage-bands/`. The Reminder due, Back from L2
and Answer due bands are empty today, so I reviewed them from `bands.ts` and `DailyOpsTab.tsx` only, not from a
screenshot. I could not see hover, focus or pressed states in static shots; they come from DS `ListItem`, `IconButton`
and `Button`.

Compared with the rejected page, this is a big step forward. It fixes all six of the director's diagnoses: each ticket
appears once, there is no KPI strip, no count buttons, no drawer, and empty bands are not rendered. It is close to the
specimen. It does not pass yet for three reasons. Two summary items repeat or contradict what the bands already show,
which runs against the user's no-redundancy rule. The signature move ("row height and weight drop band by band") was
partly lost in the build. And the 768 and 390 rows are untidy.

## Scores

| # | Dimension | Score | Evidence |
|---|---|---|---|
| 1 | Brief fit | 4 | Answers "what needs action, by whom" above the fold at 1440: 3 bands, owner on every row, "Who has room" beside them. Reminder sent is wired, with toasts. The Inbox and Younger line serves the brief less well than the bands (see F1, F2). |
| 2 | Five-second clarity | 4 | "Needs action today" plus the Overdue/Late/Waiting bands read at once. The line under the H2 ("Inbox 15 … Younger 0–1 day 0 · 2–3 days 14") is the one thing that needs decoding, and 14 contradicts the band count of 10. |
| 3 | Hierarchy & layout | 4 | One focal column, with the rail clearly secondary. Bands are in severity order. In grayscale, though, all three band headers have the same ground, and Urgent rows are no heavier than Late rows (both 48px, owners bold everywhere). |
| 4 | Usability | 4 | Rows are real links, counts open `/tickets?ids=` (no drawer), there is one "How this is counted" popover, Refresh shows a spinner, and Reminder sent gives success/error toasts. Ticket numbers carry no link affordance, but that is acceptable because the whole row is the link. |
| 5 | Craft | 3 | At 2x: owner names wrap ("zafivavaly mahaligny / durnaud"); band titles start at three different x positions; the "Waiting" pill has no ground, which breaks the left edge; linked counts use the text face while "0" uses mono; the rail caption leaves a dangling "·"; Closing rows have tighter padding than Who has room rows. |
| 6 | Distinctiveness | 3 | The layout matches the specimen almost 1:1. The specimen's signature (Urgent rows taller and heavier, Waiting rows light) did not survive: Urgent rows are 48px like Late, and owners are 600 weight in every band. Middle-dot meta strings appear in three places. |
| 7 | Responsive & themes | 3 | 1440 is good in light and dark, and dark looks designed rather than inverted. At 768 rows wrap unevenly (topic or status pill drop to a second line on some rows only). At 390 rows run to 3 or 4 lines (the decision said two lines), the age floats mid-row, and the page is about 2,880px tall. Nothing overflows horizontally. |
| 8 | States & content | 4 | All-clear EmptyState with "Checked at", a Clear line that lists only zero categories, empty bands omitted, error copy on Reminder sent. Back from L2 says "Back from L2" three times per row group (code). "Younger" is jargon. |

Average 3.625. Craft is 3, and Distinctiveness is 3. Result: **REVISE**. No blockers.

## Findings

### [Major] "Inbox 15 not started in total" repeats the bands, and its link opens the same tickets
Where: all pages, all viewports and themes, the summary line under "Needs action today" (`DailyOpsTab.tsx`, `notStartedIds` / `<dt>Inbox</dt>`).
Saw: "Inbox 15̲ not started in total". The 15 is exactly 3 (Urgent) + 2 (Late, Not started) + 10 (Waiting): every one of those tickets is already a row on the screen, and the link opens `/tickets?ids=` with those same 15 tickets.
Violates: the user's hard rule ("no redundant information… a button that opens the table already displayed"); research ("any count shown twice is a defect").
Fix: delete the Inbox `<div>` from `.tf-daily__summary`. The "has the dispatcher emptied the Inbox?" question is already answered: either a band has Not started rows, or the Clear line says "Inbox empty". Also delete the "'Inbox' counts every ticket not started…" sentence from the "One band per ticket" entry in `HowCounted`.

### [Major] "Younger 2–3 days 14" contradicts "Not started, 3 days or less 10" and "Younger" is unreadable
Where: all viewports, summary line, `<dt>Younger</dt>`.
Saw: "Younger 0–1 day 0 · 2–3 days 14̲" sits right above a band that says 10. The 4 extra tickets are in-progress tickets inside the promise, but nothing says so. "Younger" has no referent: younger than what?
Violates: Krug (self-evident labels), Nielsen #2 (match the user's language), consistency.
Fix: rename the dt to **"Open inside the promise"** and keep both buckets with their links (they lead to tickets not all shown on the page, which is what a count link is for). Show the 0–1 bucket only when its count is greater than 0. Add to `HowCounted`: `['Open inside the promise', 'Every ticket the team is working on (not started, in progress, reopened) aged 3 business days or less. It includes in-progress tickets, which are not in the bands.']`. After F1 this item and the Clear line are the whole summary line. Put the Clear item first, because it is the reassurance.

### [Major] The direction's signature, "severity drops band by band", is lost in the build
Where: 1440/768, light and dark, all bands (`.tf-qrow__owner`, `bands.ts` density).
Saw: Urgent rows are 48px, the same as Late (specimen: 56 / 48 / 40). Owner names are 600 weight in every band, including Waiting: the ListItem title is bold by default and `.tf-qrow__owner` never resets it. The three band headers share one beige ground, so in grayscale the severity rests only on the order and the small pill.
Violates: decision.md and the specimen ("Row height and weight drop band by band, so severity reads before any word is read") [Von Restorff, Refactoring UI hierarchy].
Fix: (1) `.tf-qrow__owner { font-weight: 400; }` then keep `.tf-band--urgent .tf-qrow__owner, .tf-band--answerDue .tf-qrow__owner { font-weight: 600; }`. (2) `.tf-band--urgent .tf-qrow, .tf-band--answerDue .tf-qrow { min-block-size: 56px; }` (token `--space-7`/`3.5rem` if the scale has it). (3) Set `.tf-qrow__num { font-weight: 400 }` in `.tf-band--waiting`, so the Waiting band is entirely light. (4) Give the Urgent band header the danger-subtle ground when its pill is Overdue: `.tf-band--urgent[data-overdue] .md-list__header { background: var(--status-no-subtle); }` (set `data-overdue` from `band.pill.label === 'Overdue'`). Keep the other band headers on `--surface-200`.

### [Major] 390: rows run to 3–4 lines; the decision specified two-line items
Where: 390 light and dark, all bands (`@media (max-width: 767px)` block for `.tf-qrow__main`).
Saw: number+partner / topic / status pill / owner, each on its own line. Late rows are about 110px tall, and the age "6 d" sits vertically centred against four lines. The full page is about 2,880 CSS px.
Violates: decision.md ("rows become two-line list items"), Fitts/scan cost on the morning phone check.
Fix: line 1 = `#31898 YUNGO` + (Late only) status pill inline, with the age right-aligned on that same line. Line 2 = owner icon + owner, then a muted `· Export / Schemes`, truncated with ellipsis. CSS: `.tf-qrow__topic { flex-basis: auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }`, `.tf-qrow__owner { order: 3; flex-basis: auto; }`, `.tf-qrow__topic { order: 4; }` and `.tf-qrow__topic::before { content: "· "; }` under 768. Align the DS meta to the first line: `.tf-qrow { align-items: flex-start; }`, or wrap the age in the title for mobile.

### [Major] 768: uneven wrapping makes the queue look broken
Where: 768 light and dark, Urgent and Late bands.
Saw: #31905 is on one line, while #70072 and #000005 drop "Application / System Error" to a second line. On #90024 only the "In progress" pill wraps onto its own line. Row heights alternate 48/66/48.
Violates: rhythm/consistency [Refactoring UI, Gestalt similarity].
Fix: for `min-width: 768px and max-width: 1279px`, make the topic always its own line: `.tf-qrow__topic { flex-basis: 100%; order: 3; }`, with the Late status pill after the partner on line 1. Change the owner column to `minmax(0, 200px)` with nowrap and ellipsis (see Polish). Every row in a band is then 2 lines tall.

### [Major] Back from L2 bands say the same words three times (code review; not on today's data)
Where: `bands.ts` `returned` and `answerDue`, and `QueueRow` note.
Saw (code): returned band = pill "Back from L2" + title "Back from L2" + every row note "Back from L2 2 d ago". answerDue = title "Back from L2, partner not answered" + row note "Back from L2 4 d ago".
Violates: user's no-redundancy rule; copy.md ("tags… read as the job").
Fix: `returned.title = 'Partner not answered yet'`, `returned.rule = 'Answer the partner with what L2 said'`. Row note for both bands becomes `Returned ${t.returned.daysSince} d ago`. Keep the pill "Back from L2" as the one place the phrase appears.

### [Major] Owner names wrap to two lines in a 220px column
Where: 1440/768, both themes, #80107 row ("zafivavaly mahaligny / durnaud").
Saw: a two-line owner makes that row 64px in a 40px band, and it is the only ragged row on the page.
Violates: polish ("truncation is deliberate"), rhythm.
Fix: `.tf-qrow__owner { white-space: nowrap; }` plus wrap the name in `<span class="tf-qrow__ownername" title={t.owner}>` with `overflow: hidden; text-overflow: ellipsis; min-width: 0;`. Widen the grid column to `minmax(0, 240px)` at ≥1280.

## Polish list

- [daily 1440/768 all] band header titles start at three x positions (Overdue ~81px pill, Late ~50px, Waiting ~70px) → put the pill in a fixed slot equal to the ticket-number column: `.tf-band__head { display: grid; grid-template-columns: var(--tf-lead) minmax(0,1fr) auto; }`, `.tf-qrow__main { grid-template-columns: var(--tf-lead) minmax(0,1fr) minmax(0,240px); }`, with `--tf-lead: 7.5rem` on `.tf-daily` (fits "Reminder due"). Titles then share the partner column's left edge.
- [daily all all] "Waiting" neutral pill has no visible ground, so its icon sits ~10px right of the band's left edge and of "Inside the promise…" at 390 → render it with a ground like the other pills (`StatusPill tone="neutral"` on `--surface-000` inside the beige header: `.tf-band--waiting .md-status-pill { background: var(--surface-000); }`), or drop the pill padding for this one band. Do not leave a padded, invisible box.
- [daily all all] linked counts (15, 14, 1, 2, 3, 7, 9) render in the text face while unlinked 0s render in mono → force the face inside links: `.tf-daily a .font-mono { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }` (or pass the mono class to `AppLink`'s `className`).
- [daily 1440 all] rail caption "Fewest open first · team average 3.7 · / High load above 5.6" leaves a dangling "·" at line end → split into two lines without middle dots: "Team average 3.7 open" / "High load above 5.6". Drop "Fewest open first", because the sort is visible. If kept, use `text-wrap: pretty` and `High load above&nbsp;5.6`.
- [daily 768/390 all] same caption breaks "High load / above 5.6" and "above / 5.6" → same fix (two lines, non-breaking space before the number).
- [daily all all] Closing for good tonight rows have ~8px top/bottom padding vs ~20px in Who has room, so "#80092 · ZTE" hugs the top border → `ClosingTonight` `List density="default"` (two-line rows need the 48px variant), or `.tf-daily__railsec .md-list-item { padding-block: var(--space-2); }`.
- [daily 1440 all] Who has room High load rows are 2-line (pill under name) while the others are 1-line → widen the rail to `288px` (`grid-template-columns: minmax(0,1fr) 288px`) and remove the `flex-direction: column` rule at ≥1280, letting the pill wrap only when the name is long.
- [daily all all] Who has room names are all 600, so the list is one bold block → `.tf-daily__rail .tf-room__name { font-weight: 400; }`. The count carries the information.
- [daily all all] "Updated 10:48 · just now" says the same thing twice in the first minute → when `relative()` returns "just now", render only "Updated 10:48". Show the relative part from 1 min onward ("Updated 10:48 · 5 min ago").
- [daily all all] band titles mix units: "Over 3 business days" vs "Not started, 3 days or less" → `waiting.title = \`Not started, up to ${bd(s.agingEdgeHigh)}\`` ("Not started, up to 3 business days").
- [daily all all] band header states the rule three times ("Late" + "Over 3 business days" + "Past the 3-day promise, oldest first") → shorten the rules: late `'Oldest first'`, waiting `'Get them started'`, urgent `'Start on the day it arrives'`. The title already carries the threshold.
- [daily all all] middle-dot meta in rail caption, Clear line and "#80092 · ZTE" (anti-generic: middle-dot meta strings) → keep the Clear-line separator (it is a list), change Closing rows to title `<span class="font-mono">#80092</span> ZTE` with a `--space-2` gap, no dot, matching the queue rows.
- [daily 1440 all] the age has no unit explanation on screen ("3 d") → add `title="3 business days"` on `.tf-age` (the sr-only text already exists) so pointer users get it on hover.
- [daily 390 all] "Updated 10:49 · just now", refresh and info icons wrap under the H2 with a ~20px gap between the two icons and ~12px to the text → `.tf-daily__head { column-gap: var(--space-1); }` so the two icon buttons sit together as one tool group.
- [daily 390 all] band header on mobile stacks pill+title then the rule; the rule's left edge (66px) does not match the pill text (82px) → resolved by the Waiting-pill fix above; also check the Overdue pill's text start against the rule after the fix.
- [daily 1440 all] the rail's first list starts ~10px lower than the first band (caption is 2 lines vs summary 1 line) → after the caption fix (2 short lines) set `.tf-daily__rail { padding-block-start: 0 }`. Accept the offset; do not hand-nudge with margins.
- [daily all all] page subtitle "Operational metrics overview — admin access only" under the H1 is noise on every tab (shell, not this tab) → For other roles: remove it, or replace it with nothing. The sidebar already marks the area as Admin.
- [daily all all] Late band "Not started" pill uses the same beige as the band header ground → fine on white rows; confirm the pill keeps ≥3:1 against `--surface-000` in dark (it reads as dark-on-dark in 1440-dark at #90030).
- [daily reminder band, code] row has both a whole-row link and a "Reminder sent" button; at 390 the button + age + 2-line title will crowd → under 768 put the button on its own line, full-width: `.tf-band--reminder .md-list-item__actions { flex-basis: 100%; }` (DS class name to confirm), with `block-size` matching the DS sm button.
- [daily all all] Who has room "0" for Morad is muted text while 1–9 are links: correct behaviour, but the "0" is also the only non-underlined figure → keep it, and apply the mono fix above so it aligns on the figure column.

## Protect

1. **One ticket, one row, in the band of its worst reason** (`buildQueue` + `buildBands`). #31905 now appears once instead of three times. This is the core fix; don't reintroduce reason chips or per-rule tables.
2. **Empty bands vanish and the Clear line names what is fine** ("No reminder due · no L2 return to answer"), with a real "Nothing needs action / Checked at …" EmptyState when everything is clear.
3. **No drawer anywhere on this tab.** Counts open `/tickets?ids=` and rows open `/tickets/<id>`. Dark mode reads as designed (surface steps, muted pills, no glowing white).

## Tells count

1. Middle-dot meta strings: rail caption "Fewest open first · team average 3.7 · High load above 5.6", "#80092 · ZTE", "Updated 10:48 · just now". The Clear-line separator is justified because it is a list.
2. Identical rounded bordered panels for every band and rail list: justified by the direction, since bands are the signature, but only if the severity drop (F3) makes them visibly unequal.
3. Badges that encode little: the "Waiting" pill repeats the band title and has no ground. Either give it a ground or drop it for this lowest band.

No gradient, glass, emoji, eyebrow or hero tells. Figtree is the DS face, so it is justified.

## For other roles

- **Hard rule not yet met app-wide:** `Drilldown` (side drawer) is still used in `src/app/(app)/admin/internal-dashboard/l2/L2Section.tsx` (Escalations tab), `src/app/(app)/admin/reporting/[id]/ReportFigures.tsx` and `src/components/dashboard/CompareTile.tsx`. This is out of scope for this tab, but the user said "no side drawers anywhere in the app".
- Open question still showing: "Admin" is listed as an engineer in Who has room (1 open) and as the owner of #000005.
