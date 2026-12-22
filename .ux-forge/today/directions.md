# Directions: Dashboard → Today (My day · Team day)

Art Director, 2026-12-16. Inputs: `brief.md`, `research.md`, `ia.md`, `copy.md`, the before screenshots, Daily operations
(`.ux-forge/daily-ops/directions/triage-bands.html`, live `src/app/(app)/tickets/daily/`), `design-system/MASTER.md`, the DS
`.d.ts` files and `dist/styles.css`, KIT `anti-generic.md` and `polish.md`.

**The visual language is fixed** (brief: M.Design only, tokens only, Figtree + JetBrains Mono, one saffron accent per
screen). The three directions therefore differ in **composition, density, hierarchy and how statistics are presented**, not
in fonts or colours. Structure is the one in `ia.md`; strings are from `copy.md` unless a deviation is listed.

## How the specimens were made

- `directions/_render.mjs` server-renders the **real DS components** (`AppHeader`, `SideNav`, `Tabs`, `List`/`ListItem`,
  `StatusPill`, `Stat`, `BarChart`, `Sparkline`, `Card`, `Button`, `IconButton`, `Link`) with `react-dom/server`, so markup
  and classes are exactly what the package produces. Queue and band CSS is **copied verbatim from `src/app/globals.css`**
  (Daily operations block, `tf-stat-link`, `tf-reveal`), so My day and Daily operations share one rulebook. Re-run with
  `node .ux-forge/today/directions/_render.mjs` from the project root.
- Stylesheet: `node_modules/@mdesign-solutions/ui/dist/styles.css`; dark mode = `[data-theme="dark"]` on `<html>` (set from
  `prefers-color-scheme` so `shoot.mjs --color-scheme` drives it).
- Two specimen-only lines: `*{box-sizing:border-box}` (Tailwind preflight, which the app has and the DS sheet assumes) and
  `.md-chart__marks{animation:none}` (otherwise the screenshot catches the DS fade-in half way).
- Charts are SSR'd at fixed widths (desktop and 390 variants toggled by media query), because `useChartWidth` needs a browser.
- Each file = the product page, then a **specimen sheet** (type roles, tokens, control states default/hover/focus/loading,
  signature in light and dark side by side).
- **Data is real**, read-only from the DEV branch on 2026-12-16 (`getDailyOpsData`, `getDailyOpsData({ownerId})`,
  `getL2JiraGaps`, `getReportFigures`), same tickets and people as the before screenshots. Engineer = Abdellah EL Bahli (most
  open tickets). Figures used: 4 over 3 business days of 17 worked on, 9 late tomorrow, 2 urgent (both overdue), 16 need
  action, 0 of them the admin's (phrase hidden), received 6 / solved 5 this week vs 35 / 36 Mon–Wed last week, backlog 239
  (+3 since Friday), Fridays 185→239, on hold 4 (Reason not set 3, longest 2 bd; Waiting for a colleague 1, longest 4 bd),
  back from L2 0 (tile hidden), at L2 without Jira link 53, load by name 7/9/3/0/2, average 4.2, high load above 6.3.
  Abdellah: 6 need him today (1 urgent overdue, 2 over 3 bd, 3 not started), 6 L2 tickets with no Jira link (real numbers),
  1 in progress inside the promise, 87 at L2 with Jira link, 2 closing tonight.

## Subject's world (references collected before choosing)

1. **The shift lead's morning stand-up sheet**: a handful of questions read out loud, each answered in a sentence, numbers
   only when they mean something. (Drives A.)
2. **A support NOC wallboard / control-room panel**: fixed grid, every gauge in the same place every day, read at a glance
   from across the room. (Drives B.)
3. **The TicketFlow mark**: four teal tiles on a **gold grout line**, a saffron ticket with a check. Tiles and the line
   between them are the product's own visual vocabulary. (Drives C.)
4. **The 3-business-day promise and the Belgian business calendar**: the team's one public commitment; a ticket's age
   ticks once per business day, so "3 d today" is "late tomorrow". Research: "Few tools put that promise on the home
   screen as the primary health signal. Make it the headline." (Drives C.)
5. **Daily operations triage bands** (the sibling page the engineer view must feel related to): severity bands with a
   pill, a rule line and quiet rows. (Shared by all three.)
6. **Reporting's weekly sheet**: received vs solved per Mon–Fri week, backlog at each Friday: the team's existing vocabulary.

## Fixed across all three (so the comparison is about composition only)

- Shell: `AppHeader` + `SideNav` (engineer: Dashboard / Tickets / Library; admin adds the Admin group), `tf-page`, page
  header (eyebrow "LLD support", H1 "Today", "Your tickets · Wednesday 16 Dec 2026 · Updated 09:42 · 35 min ago" + Refresh),
  view bar (Tabs Today/Trends, `tf-reveal` Export + New ticket primary).
- **Type** (DS, not open): Figtree for everything, JetBrains Mono for ticket numbers, ages and count links. Roles:
  `heading-md` 26/32·700 H1, `heading-sm` 20/28·700 section H2, `label` 14/20·600 band H3 / Stat labels, `body-ui` 15/22 rows,
  `body-sm` 14/20 rules and sources (ink-muted), `caption` 12/16·600 pills and ticks, `data` 14/20·500 mono, Stat figure
  40/44·700. A adds `lead` 21/30 for its answer sentences. Blend check: one family + one mono, contrast comes from weight
  (400/600/700) and size (15 → 40 on figures, 2.7×), not from a second display face.
- **Colour** (DS tokens): surface-000 page and lists ~80 %, surface-200 band headers ~8 %, ink/ink-muted text, brand-strong
  links, saffron for the single highlight Stat (B, C; A has none), status-no-subtle only on the Overdue band header,
  chart-1/2/3 marks only. Dark mode = the DS dark token set (lighter elevated surfaces, saffron unchanged); band headers use
  surface-100 in dark as Daily operations does.
- **Shape**: DS radius-md (12) on lists, Stat tiles, cards; radius-sm (4) on pills and tiles; 1px `--line` borders, no
  shadows. Spacing on the DS scale (8/16/24/40).
- **Icons**: the DS icon set only (lucide-style, 2px stroke): clock, x, info, check, users, circle-help, link,
  triangle-alert, arrow-right. No illustration, no photography: the content is the image.
- **Motion**: none added. The DS's own transitions (button hover, chart fade-in, `tf-reveal` label slide) stay;
  nothing moves on load or on its own (IA §8). Reduced motion respected by the DS.
- Load chart: horizontal stacked `BarChart`, engineers **by name**, totals at bar ends, legend, "High load" as a pill with
  a word; no "lowest", no rank, no colour per person.

## Contrast (checked with `KIT/scripts/contrast.mjs`)

| Pair | Light | Dark | Need |
|---|---|---|---|
| ink on surface-000 | 11.24 | 12.20 | 4.5 |
| ink-muted on surface-000 | 5.63 | 7.37 | 4.5 |
| ink-muted on band header (surface-200 / dark surface-100) | 4.72 | 8.20 | 4.5 |
| brand-strong (links, count links, focus ring) on surface-000 | 7.02 | 6.34 | 4.5 / 3 |
| on-saffron on saffron (highlight Stat) | 5.87 | 5.87 | 4.5 |
| ink on status-no-subtle (Overdue band rule) | 8.88 | 12.19 | 4.5 |
| on-tile-teal on tile-teal (primary button) | 4.70 | 4.70 | 4.5 |
| line-strong (secondary button border) on surface-000 | 3.98 | 4.08 | 3 |
| chart-1 / chart-2 / chart-3 marks on surface-000 | 4.59 / 3.51 / 5.63 | 4.75 / 5.23 / 4.57 | 3 |
| C: chart-1 / chart-2 tiles on the "Over" zone | 4.10 / 3.14 | 4.39 / 4.83 | 3 |
| C: "Over" label (status-partly) on surface-000 | 6.12 | 7.60 | 4.5 |
| C: the 3-business-day line, **--grout** on surface-000 | **2.58 (fail)** | 4.73 | 3 |
| C: the line, changed to **--status-partly** | 6.12 | 7.60 | 3 |
| C: day labels (ink-muted) on the "Over" zone | 5.03 | 6.82 | 4.5 |

The one failure was changed, not footnoted: C's line now uses `--status-partly` (dark ochre in light, saffron in dark)
instead of `--grout`. Empty cells of C's word-sized row rulers use `--line` (decorative, `aria-hidden`; the age is printed
beside them as text).

---

## A · Briefing

**Concept.** The shift lead's morning briefing, read top to bottom: each question is answered by **one plain sentence**
with its numbers as links, and the evidence (a chart or a short list) sits under the sentence. No KPI tiles anywhere.

**Style family.** M.Design used as an editorial report: take the `lead` text style, generous section rhythm, hairline
section rules; leave the Stat tile grid (the before page's main source of repetition).

**Type.** As fixed, plus `lead` 21/30 for the answer sentence (body 17/26 at 390). Numbers inside sentences are mono 600
links, so they still scan as figures. Measure capped at 62ch.

**Colour.** No saffron at all: the page is calm on purpose; the Overdue band (engineer) is the only warm ground. Comparison
values in sentences ("35 and 36 by Wednesday last week") are ink-muted and not links.

**Shape & space.** One column, max 880px, left-aligned with the page header (one left edge). Sections separated by a
1px `--line` rule and 40px. Engineer: bands full width; the rail becomes a two-column footer under a rule.

**Imagery.** The weekly `BarChart` (12 weeks), the on-hold `List`, the load chart. A 72×20 `Sparkline` sits **inside the
sentence** after "3 more than on Friday" (the DS calls it "word-sized"; here it is used as a word).

**Motion.** None added.

**Signature.** The answer sentence: *"**4** of the 17 tickets being worked on are over 3 business days. **9** reach 4
business days tomorrow. **2** urgent tickets are not picked up, both overdue."* Every count a link, said once.

**Key screens.**
```
TEAM DAY 1440                                   MY DAY 1440
H2 Is the promise holding?               (i)    H2 Needs you today 6                  (i)
4 of the 17 tickets being worked on are         (✓ Clear) No reminder due · no L2 return
over 3 business days. 9 reach 4 business        [✕ Overdue] Urgent, not picked up 1 ……
days tomorrow. 2 urgent … both overdue.          #31905 UNIT-T Duct / Cable Ops      3 d
┌ 16 tickets need action today [Open Daily →]┐  [◷ Late] Over 3 business days 2 ………
──────────────────────────────────────────      [◷ Waiting] Not started … 3 ………………
H2 Are we keeping up?                           [ⓘ Fix] Complete the record 6 ………
6 received and 5 solved so far this week        ───────────────────────────────────
(35 and 36 by Wednesday last week). Open        Your other open tickets │ Closing for
backlog 239, 3 more than on Friday ~~~•.        In progress … [1]       │ good tonight 2
[ Received and solved, per week ▮▯▮▯▮▯ … ]      At L2, Jira linked [87] │ #31901 HETA
── Where is work waiting? (sentence + list)
── Is the load balanced? (sentence + chart + names)
```

**Risks.** Copy cost: every sentence is a set of ICU plural messages per state (zero, one, other, all clear), more work for
Writer and i18n than tiles. Scan speed: a lead reading a sentence is slower than glancing at a tile when the number is all
they want. Names in the load sentence ("Abdellah EL Bahli and Issam El-farissi are above the high-load line") read closer to
blame than a pill in a caption (copy.md already flags `team.load.high`). Lowest build cost otherwise: no new components.
Height at 1440: ~3,500 px with sheet (page ~2,300).

**Deviations from ia.md / copy.md.** P1–P3, K1–K3, W3 are sentences instead of Stat tiles (same links and accessible
names); no highlight Stat; engineer rail moves under the queue.

**Preview**
```
A · Briefing — the morning stand-up, one sentence per question
Fonts: Figtree (lead 21/30 for answers) + JetBrains Mono (numbers)
surface-000 oklch(1 0 0) · ink oklch(0.348 0.042 222.6) · ink-muted oklch(0.512 0.028 216.2)
brand-strong oklch(0.459 0.059 223.5) · chart-1 oklch(0.556 0.102 221.1) · chart-2 oklch(0.633 0.131 79.2)
Signature: the answer sentence, every count a link, said once
 ┌ Is the promise holding? ─────────────────────────┐
 │ 4 of the 17 … are over 3 business days. 9 reach  │
 │ 4 tomorrow. 2 urgent … both overdue.  [Daily →]  │
 └──────────────────────────────────────────────────┘
Specimens: directions/briefing-engineer.html · directions/briefing-admin.html
Shots: directions/shots/briefing-{engineer,admin}/{1440x900,390x844}-{light,dark}@2x.png
```

---

## B · Instrument panel

**Concept.** A control-room panel on a strict **four-column grid**: figures first, every figure a tile, every tile a
link, the same gauge in the same place every morning. The top strip reads left to right and **ends at the exit** (Daily
operations). My day goes compact: **age leads each row**; the work queue owns the main column and record-keeping moves to
the rail.

**Style family.** M.Design as a dense operations UI: take Stat tiles, compact `List` density, the `surface-100` "well" for
the exit tile; leave generous whitespace and prose.

**Type.** As fixed. Stat figure 40px is the loudest element; age in rows is mono 600 in the first column.

**Colour.** Saffron once (P1 "Over 3 business days"). The exit tile sits on `surface-100` with a line border so it reads as
a different kind of cell (an action, not a figure).

**Shape & space.** 4-column grid, 16px gutters, sections separated by 1px rules. Row 1: P1 · P2 · P3 · exit. Row 2: K1–K3
stacked in column 1, weekly chart across columns 2–4 (height matched to the stack). Row 3: Where is work waiting (2 cols) ·
Load (2 cols). Engineer: main + 340px rail; all bands compact (40px rows).

**Imagery.** Stat tiles with the DS sparkline in the backlog tile; weekly `BarChart` 380px high; compact lists; load chart.

**Motion.** None added.

**Signature.** The **exit tile**: the fourth cell of the promise strip is not a number but "16 tickets need action today
[Open Daily operations →]", so the scan path ends at the action. On My day: the age-first row (`3 d │ #31905 │ UNIT-T`).

**Key screens.**
```
TEAM DAY 1440                                                MY DAY 1440
Is the promise holding?                               (i)    Needs you today 6         (i) │ [Fix] Complete the record 6
┌★Over 3 bd ┐┌Late tomorrow┐┌Urgent not ┐┌16 need action ┐   (✓ Clear) No reminder due …   │ #30046 CIRCET  No Jira link
│ 4         ││ 9           ││ 2         ││today          │   [✕ Overdue] Urgent … 1 ……… │ #30083 ESC     No Jira link
│ of 17 …   ││ Reach 4 bd …││ 2 overdue ││[Open Daily →] │    3 d  #31905  UNIT-T Duct… │ …
└───────────┘└─────────────┘└───────────┘└───────────────┘   [◷ Late] Over 3 bd 2 ……… │ Your other open tickets
Are we keeping up?                                            6 d  #31898  YUNGO (In prog)│ In progress …      [1]
┌Received 6 ┐┌ Received and solved, per week ──────────────┐  4 d  #31903  HETA (Not st.) │ At L2, Jira linked [87]
├Solved 5   ┤│ ▮▯ ▮▯ ▮▯ ▮▯ ▮▯ ▮▯ ▮▯ ▮▯ ▮▯ ▮▯ ▮▯ ▮▯           │  [◷ Waiting] Not started… 3 │ Closing for good tonight 2
├Backlog 239┤└──────────────────────────────────────────────┘   3 d  #31906  WKF             │ #31901 HETA  Solved 11 Dec
Where is work waiting? (On hold 4 list · From L2 list) │ Is the load balanced? (chart)
```

**Risks.** Closest of the three to the generic analytics dashboard (a grid of KPI tiles over bar charts): seven tiles on
one screen is the pattern the before page was criticised for, even if none repeats another here. Above the fold at 1440×900
only rows 1–2 fit, not all four questions. Age-first rows break the visual alignment with Daily operations (number column
moves right), so the two pages stop looking like one family. The rail split of "Complete the record" contradicts ia.md's
order (band 7 after the work bands) and hides it below the fold at 390 behind the queue anyway. Build cost low.

**Deviations.** Exit tile instead of the P4 line; K1–K3 stacked beside the chart; "From L2" as a compact list row instead
of a Stat; "Complete the record" in the rail; compact density for every band; topic hidden in rail rows.

**Preview**
```
B · Instrument panel — control-room grid, figures first, the strip ends at the exit
Fonts: Figtree (Stat figure 40/44·700) + JetBrains Mono (ages first in rows)
saffron oklch(0.797 0.163 83) (P1 only) · surface-000 oklch(1 0 0) · ink oklch(0.348 0.042 222.6)
brand-strong oklch(0.459 0.059 223.5) · chart-1 oklch(0.556 0.102 221.1) · chart-2 oklch(0.633 0.131 79.2) · chart-3 oklch(0.524 0.155 272.2)
Signature: the 4th cell of the promise strip is the exit, not a number
 ┌★4 over 3 bd┐┌9 late tmrw┐┌2 urgent┐┌16 need action [Daily →]┐
 ┌6 ┐┌ received/solved per week ▮▯▮▯▮▯▮▯▮▯▮▯ ┐
 ┌on hold list┐┌ load by name ▇▇▆▒ ┐
Specimens: directions/instrument-panel-engineer.html · directions/instrument-panel-admin.html
Shots: directions/shots/instrument-panel-{engineer,admin}/{1440x900,390x844}-{light,dark}@2x.png
```

---

## C · Promise line

**Concept.** The team's 3-business-day promise drawn as **a gold line** (the grout line of the TicketFlow mark), the one
boundary every number on both pages is measured against. On Team day it splits a **tile ruler**: one tile per ticket being
worked on, stacked by age in business days, so tomorrow's wave (9 tickets sitting at 3 d) is visible before any number is
read. On My day the first ticket becomes a **"Start here"** card and every row carries a word-sized ruler showing how close
it is to the line. Everything else is the IA as written, so it stays conventional to use.

**Style family.** M.Design's own tile language (the logo's tiles and grout) turned into a data mark; the rest is the DS as
the app already uses it.

**Type.** As fixed. "Start here" card title in `heading-sm` (#31905 mono 700 + partner).

**Colour.** Saffron once (P1). The line and the "Over" label use `--status-partly` (see contrast). The "Over" zone gets a
70 % `--status-partly-subtle` wash. Tiles: chart-1 not started, chart-2 in progress (pinned like the load chart).

**Shape & space.** Admin: ruler (≈ 3/4) beside the P1–P3 column (300px), then the P4 line full width; "Are we keeping up?"
as a row of three Stats over a full-width chart; waiting (5/12) and load (7/12) side by side. Engineer: as Daily operations
(main + 288px rail); "Start here" `Card` (whole card one link, `line-strong` border to lift it without a shadow), then
"Then" and the remaining bands. Ruler tiles 28px with 4px gaps, radius-sm.

**Imagery.** The tile ruler (custom HTML, `aria-hidden`, with a visually hidden data table and a `figure`/`figcaption`
using the DS chart title/description/legend classes), the weekly `BarChart`, the load chart. Rows: a 6-cell ruler (6×12px
cells, ink-muted up to 3, status-partly beyond, the line after cell 3) next to the printed age; hidden at 390 except in
the "Start here" card.

**Motion.** None added. (A tempting move, tiles stepping right at midnight, is out: nothing moves under the cursor.)

**Signature.** The tile ruler with the gold line between 3 d and 4 d: the 4 and the 9 stop being bare numbers; you see four
tiles past the line and a column of nine waiting at it.

**Key screens.**
```
TEAM DAY 1440                                                  MY DAY 1440
Is the promise holding?                                 (i)    Needs you today 6                 (i) │ Your other open
Tickets being worked on, by age in business days     ┌★Over 3 ┐ (✓ Clear) No reminder due …           │ tickets
■ Not started ■ In progress                           │ bd  4  │ Start here                            │ In progress… [1]
Up to 3 business days            │ Over               │of 17 … │ ┌[✕ Overdue] Urgent, not picked up ▮▮▮│▯▯▯ 3 d┐│ At L2 …    [87]
                          ■      │░░░░░░░░░░░░░░░░    ├Late    │ │ #31905  UNIT-T                          ││ All your tickets
                    ■     ■      │░░░░░░░░░░░░░░░░    │tmrw 9  │ │ Duct / Cable Operations · Start on …    ││
                    ■     ■      │░■░░░░░░░░░░░░░░    ├Urgent  │ └─────────────────────────────────────────┘│ Closing for good
                    ■     ■      │░■░░░■░░░░░■░░░     │ 2      │ Then                                      │ tonight 2
   0 d   1 d  2 d   3 d  ║ 4 d   5 d   6+ d          └────────┘ [◷ Late] Over 3 bd 2 ……… #31898 YUNGO ▮▮▮│▮▮▮ 6 d
16 tickets need action today                 [Open Daily operations →] [◷ Waiting] … 3 ……… #31906 WKF  ▮▮▮│▯▯▯ 3 d
Are we keeping up?  [Received 6][Solved 5][Backlog 239 ~~]                [ⓘ Fix] Complete the record 6 …
[ Received and solved, per week ───────────────────────── ]
Where is work waiting? (list + Stat)  │  Is the load balanced? (chart + caption + names)
```

**Risks.** The ruler is **not a DS component**: it is plain HTML with tokens (no new colours, no SVG library), but it must
be built, tested and given its own a11y treatment (hidden table, `figure` name, no keyboard stop because it holds no
links; the Stats beside it carry the links). Scale: at ~60 tickets the 3 d column would be ~15 tiles high; above 12 a
column needs to switch to tiles of 5 or a number (spec it). New data: a per-business-day age count by status
(`aging.byDay`, a few lines in `shapeAging`). "Start here" makes the ranking more visible, so a wrong rank is more visible
too (research assumption 1). The row rulers add visual noise to 15-row lists; they are hidden at 390 and can be dropped
without touching the rest. The tile column and P2 show the same fact two ways (nine tiles and "9"); acceptable because the
tiles carry no printed count.

**Deviations.** New ruler above P1–P3 (P1–P3 unchanged); K1–K3 as a row over the chart (IA allows either); "Start here"
renders the first ticket of the first band as a card and removes it from that band (band hidden when emptied); row rulers;
new strings: "Start here", "Then", ruler title "Tickets being worked on, by age in business days", description "One tile per
ticket. The gold line is 3 business days.", zone labels "Up to 3 business days" / "Over".

**Preview**
```
C · Promise line — the 3-day promise as the gold line from the TicketFlow mark
Fonts: Figtree + JetBrains Mono (as the DS)
saffron oklch(0.797 0.163 83) (P1) · status-partly oklch(0.498 0.102 82.7) (the line) · chart-1 oklch(0.556 0.102 221.1)
chart-2 oklch(0.633 0.131 79.2) · ink oklch(0.348 0.042 222.6) · surface-000 oklch(1 0 0)
Signature: tile ruler, one tile per ticket, the line between 3 d and 4 d; "Start here" card on My day
        ■
     ■  ■  │░■░░■░░■░   ┌★ 4 over ┐
     ■  ■  │░■░░░░░░░   │ 9 late tomorrow · 2 urgent
  0 1 2  3 ║ 4  5  6+
Specimens: directions/promise-line-engineer.html · directions/promise-line-admin.html
Shots: directions/shots/promise-line-{engineer,admin}/{1440x900,390x844}-{light,dark}@2x.png
```

---

## Tells audit

Run on the plan and on the 2x screenshots (1440 and 390, light and dark). "Cover the logo" test first:

- **A** could not be another product: the sentences name this team's promise, its partners and its weekly vocabulary. Without
  the words it is a quiet column of charts; with them it is specific.
- **B** fails the test: with the labels blurred it is any analytics dashboard (tile grid over bar charts). Its content is
  specific; its form is not.
- **C** passes: the tile ruler with a gold line at 3 business days exists only because this team has that promise, and it
  borrows its marks from TicketFlow's own logo.

| Tell | A | B | C | Verdict |
|---|---|---|---|---|
| Figtree (a common grotesk) as the only face | yes | yes | yes | Keep: mandated by the brief (M.Design only); character comes from layout and the mono numbers |
| Identical rounded cards, same radius everywhere | lists only | 7 Stat tiles + lists | 6 Stat tiles + lists | Keep: DS radius-md everywhere is the system's rule. B's tile count is its weakness (listed under risks) |
| Eyebrow / kicker label | "LLD support" | same | same | Keep: existing page identity (ia.md #1). No eyebrow on any section |
| Middle-dot meta strings | header description, Clear phrases, load caption | same | same | Keep: real metadata (date, time, freshness) and the Daily operations Clear line, not slogans |
| Trailing arrow on links | 1 (Open Daily operations) | 1 | 1 | Keep: the single exit button, DS `iconEnd`; no other link has an arrow |
| Thick side-tab accent border | none | none | none | — |
| Icon-in-rounded-square + title + grey text, repeated | on-hold list rows (DS `ListItem icon`) | same | same | Keep: two rows, the icon encodes the reason (circle-help = not set, users = colleague) |
| Badges / dividers that encode nothing | none: every count is a count, every rule separates a question | same | same | — |
| Numbered markers 01/02/03 | none | none | none | — |
| Bento grid for fashion | — | 4-col grid | — | B: the grid is the concept (fixed gauge positions); still flagged as risk |
| Glass, gradients, blobs, emoji | none | none | none | — |
| Hype copy / emphasised headline word | none | none | none | All strings from copy.md or plain additions ("Start here", "Then") |
| Shadow on everything | none (DS: borders, no shadow) | none | none | C's "Start here" is lifted with `line-strong`, not a shadow |

Polish fixes made after looking at the shots: CSS for `tf-reveal` was sliced wrong (broke the whole page: fixed); Stat tiles
overlapped because the specimen lacked border-box (fixed with the preflight rule); chart bars were caught mid fade (frozen);
B's band titles did not line up with the partner column (lead set to 132px); B's age-first rows lost the topic at 390
(flex-basis fix); the 12-week chart truncated every date at 390 ("28…", "5 …"), so at 390 it renders horizontal (all
labels readable, ~700px tall: see For other roles); C's stats stack left a dead area under the chart (K1–K3 moved to a row);
C's line failed 3:1 in light (token changed). No horizontal scroll at 390 in any file (scrollWidth ≤ clientWidth, checked).

## Recommendation: **C · Promise line**

1. **It answers the admin's first question visually** (research A1, IA P1/P2: "rebalance today, before they slip"). The
   decisive fact in today's data is not the 4 late tickets, it is the 9 sitting exactly at 3 business days. A Stat says "9";
   the ruler shows a column of nine tiles against the line next to four past it. Research: "Make the promise the headline."
2. **It meets the engineer's < 30 s target most directly.** "Start here" is the answer to "which ticket first", one click,
   and the rest of the page is the Daily operations bands unchanged, so My day and Daily operations read as one family
   (brief: one family; IA: reuse `buildBands`).
3. **It costs the least deviation from the agreed IA and copy.** Everything below the ruler is the IA wireframe with the
   copy.md strings; A would need a sentence catalogue rewrite, B contradicts the IA's band order and drifts from Daily ops.
4. **It is the only one that passes the cover-the-logo test with its form, not just its words**, using marks the product
   already owns (tiles, the grout line), inside the DS tokens.
5. **Capacity, not blame**: identical in all three (load by name, totals, "High load" as a workload state); C adds no
   per-person visual.

Take from the others if the Director wants: A's word-sized sparkline inside a sentence is a good small move for the backlog
line; B's exit tile is worth considering if user tests show the P4 line under the ruler gets missed.

## Assumptions

- The DEV branch snapshot stands for "today". Its week-to-date figures look stale (6 received Mon–Wed vs 35 last week),
  probably because DEV stopped receiving imports on Monday. Shown as is rather than invented.
- "Admin" is not an engineer in today's workload (the current `getDailyOpsData` returns five people); the 16-ticket queue has
  none of the admin's tickets, so "of them yours" is hidden, as copy.md specifies.
- Complete-the-record rows show no age (400-day L2 ages are noise there); IA's row spec lists age for all rows.

## For other roles

- **Front-end / data:** C needs `aging.byDay` (counts per business-day age 0…6+, split by status) from `shapeAging`; the row
  rulers need nothing new (`ageDays`). The 12-week `BarChart` truncates every category label below ~600px wide: render
  `orientation="horizontal"` under 600px (used in the specimens) or show the last 6 weeks there; decide in the build.
  `.tf-stat-link` tiles inside a flex column rely on border-box (Tailwind preflight provides it; keep it).
- **Copy:** C adds "Start here", "Then", the ruler title, description and zone labels, and the ruler's hidden-table caption.
  If A is chosen, every section needs a sentence message with plural and zero variants.
- **IA:** confirm "Start here" (first ticket lifted out of band 1) and how the ruler scales past ~12 tickets in one column.
- **Accessibility:** C's ruler is `aria-hidden` with a hidden table; check with a screen reader that the figure is announced
  once and not doubled by the Stats beside it.
- **Tooling:** `shoot.mjs` found no Chrome and used Edge (fine). Headless Edge cannot go below ~480px wide, so the 390
  overflow check used the Playwright viewport.
