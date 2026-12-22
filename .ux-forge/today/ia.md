# Structure & skeleton: TicketFlow · Dashboard → Today (re-architecture)

Inputs: brief.md, research.md, screenshots/before-*, the code (`dashboard/page.tsx`, `today/*`, `tickets/daily/*`,
`lib/report-figures*`, `lib/metric-definitions.ts`, `lib/dashboard-settings.ts`), DS `.d.ts` of Stat, BarChart, LineChart,
DonutChart, Sparkline, ProgressBar, List, Card, Toast; `design-system/MASTER.md`.
I could not read the KIT reference files (they are outside the allowed directory), so the WCAG and law tags below come from memory.

Standing rules applied everywhere: no drawers · a number appears once per page · no section that repeats the one below ·
empty sections are hidden or turned into one sentence, never an empty table · M.Design components only · thresholds from
Settings, business days with Belgian holidays.

---

## 0. Decisions in one screen

| Topic | Decision |
|---|---|
| Who sees what | The role picks the page. `ENGINEER`: **My day**, a ranked list of *their* tickets. `ADMIN`: **Team day**, figures and charts about the team, with no ticket lists. EXTERN roles: Trends only (unchanged). |
| Team/Mine switch | **Gone** (in practice it was already gone: `page.tsx` sets the scope from the role and nothing renders a switch). Admins get no "mine" view. Their own tickets show up as one phrase on Team day ("… 2 of them yours", linked). Reason: their tickets already appear in Daily operations, so a second list would duplicate it. |
| AlertStack | **Deleted** (the component and its CSS). Each of its 3 alerts moves into the content that answers it (§1). A page with a fixed order needs no carousel. |
| Ranking logic | Reuse Daily operations: `buildQueue` → `buildBands`, filtered to the engineer's own tickets, each ticket once. "Needs action" has a single definition across the app. |
| L2 on Today | Actionable items only. Engineer: answer what came back from L2, add missing Jira links. Admin: two linked numbers. No L2 charts, no 218-row table, no Jira filters, no "open with L2" total. |
| Daily operations | Team day shows **one** entry point to it: "23 tickets need action today · Open Daily operations". No other part of Team day lists tickets. |
| Numbers → tickets | Every count of tickets links to `/tickets?ids=…` (the ticket list page; no drawer). Comparison values (deltas, last week, averages) are not links. DS charts can't be clicked, so each chart sits next to linked numbers or linked names (§5). |

---

## 1. KEEP / REMOVE / CHANGE vs the current page

| # | Current element | Verdict | Where it goes / why |
|---|---|---|---|
| 1 | Page header: eyebrow "LLD support" | KEEP | Identity. |
| 2 | Title "Actions Required" | CHANGE → **"Today"** | The admin page is not a list of actions. "Today" matches how the Trends view titles itself. The role shows in the description ("Your tickets · …" / "The team · …"). |
| 3 | Description: date + "last refresh" + ⟳ (`RefreshStatus`) | KEEP | The page's only freshness line. The engineer view does **not** add Daily ops' `Freshness`, because that would be a second one. |
| 4 | View bar: Today / Trends tabs, Export, New ticket | KEEP | Trends untouched. Export still uses the old `getTodayData` workbook (see Q3). |
| 5 | AlertStack carousel (urgent not picked up / L2 backlog growing / not started since yesterday) | REMOVE | Urgent → engineer band 1 and the admin Stat "Urgent not picked up". L2 growing → dropped (L2 analytics live in Internal dashboard → Escalations). Not started → engineer band "Not started" and the admin Promise + Daily ops count. |
| 6 | Green "Nothing urgent right now" Alert | REMOVE | Engineer: the "Clear" line or the EmptyState. Admin: the "On track" line in Promise. |
| 7 | KPI "Not yet started" | REMOVE | Engineer: its own band. Admin: inside the Daily ops count. |
| 8 | KPI "On hold" | CHANGE | Admin: the count in the heading of "On hold, by reason". Engineer: "On hold, nothing due" in the rail. |
| 9 | KPI "With L2 218 (+25)" | REMOVE | Chronic and not a decision for today. Lives in Escalations. |
| 10 | KPI "Older than 3 days" | CHANGE | Admin: the highlighted Stat **"Over 3 business days"** (Settings `agingEdgeHigh`, received date, as in Daily ops). Engineer: the band "Over 3 business days". |
| 11 | KPI "Urgent waiting" | CHANGE | Admin Stat "Urgent not picked up". Engineer band 1. |
| 12 | KPI "Back from L2" | CHANGE | Engineer bands "Partner answer due" and "Back from L2". Admin Stat in "Where is work waiting?". |
| 13 | Chart "Open tickets by age" (3 bars) | REMOVE | Three values don't need axes. The decision-relevant parts (over the promise, late tomorrow) become Stats. |
| 14 | Table "Oldest open tickets" (nested card) | REMOVE | It is an action list: engineer "Over 3 business days" band, Daily ops for admins. |
| 15 | Card "Workload now, per engineer" (bars, Normal / Lowest load pills, "Next ticket suggested for …") | CHANGE | Admin: "Is the load balanced?", a stacked bar per engineer by status. "Lowest load" and "Normal" pills are dropped, and so is the suggestion line ("Who has room" in Daily ops does that job). Engineers: not shown (no colleague numbers on a personal page). |
| 16 | 8 on-hold reason tiles (mostly 0) | REMOVE | Admin: a list of the **non-zero** reasons only, with links. Engineer: only "On-hold reason not set" (a fix, in "Complete the record"). |
| 17 | Table "On-hold tickets, longest first" | REMOVE | The tickets open through the reason counts (admin). The engineer sees what is due (reminder band) or needs a fix. |
| 18 | L2 stats ×4 (open, escalated, returned, no Jira) | REMOVE, except "No Jira link" → CHANGE | Engineer: rows in "Complete the record". Admin: Stat "At L2 without a Jira link". |
| 19 | L2 charts ×3 (time, topics, weekly flow) | REMOVE | Escalations tab. |
| 20 | Jira filter chips + topic select | REMOVE | |
| 21 | Table "Tickets with L2" (218 rows, paginated) | REMOVE | |
| 22 | Card "Reminders due today" (nested duplicate title) | CHANGE | Engineer band "Waiting for the partner" with the **Reminder sent** button. Admin: not shown (Daily ops). |
| 23 | Card "Back from L2: answer today" | CHANGE | Engineer bands (see 12). |
| 24 | Card "Closing today (reopen window ends)" | CHANGE | Engineer: the rail, only when non-empty. Admin: REMOVE (it's in the Daily ops rail). |
| 25 | Cards nested in cards, duplicate titles | REMOVE (pattern) | One heading per block. |
| 26 | Empty tables with headers ("No reminders due today") | REMOVE (pattern) | Hidden, or one sentence. |
| 27 | In-page anchors `#l2`, `#old-tickets`, `#back-from-l2` | REMOVE | Nothing scrolls the page to itself any more. |

---

## 2. Screen inventory

| Screen | Primary job | Primary action | Entry points |
|---|---|---|---|
| **My day** (`/dashboard`, role ENGINEER) | "Which of my tickets do I work on first?" | Open the first ticket in the first band (row link). Secondary: Reminder sent. | Side nav "Dashboard" (home after login), Today tab |
| **Team day** (`/dashboard`, role ADMIN) | "How is the team's day going, and where should it push?" | Open Daily operations (`/tickets?view=daily`), or a Stat that opens its tickets | Side nav "Dashboard", Today tab |
| Ticket list `/tickets?ids=…` (existing) | Every drill-down lands here | | Count links on both pages |
| Daily operations `/tickets?view=daily` (existing, admin) | Act on the team queue | | The one entry point on Team day |
| Ticket detail `/tickets/[id]` (existing) | Work the ticket | | Rows on My day |

No new routes and no query flags: the same URL renders by role.

## 3. Navigation model

- Unchanged shell. Side nav "Dashboard" carries `aria-current="page"`. Inside the page, DS `Tabs` (Today · Trends) mark the active view. Help stays where it is today (account menu); nothing new [WCAG 3.2.6].
- Page header = identity only (MASTER §4). View bar = Tabs + Export + New ticket (the one primary, last).
- Headings: `h1` Today → `h2` per section → `h3` per band or sub-block. A screen-reader user can jump section by section; this replaces the old in-page anchors.
- Drill-downs open in the same tab. Back returns to Today with the scroll position (Next default).
- Engineers see no link to `/admin/*`. The "How this is counted" popover drops its "Change thresholds in Settings" footer for engineers.

---

## 4. ENGINEER · My day

### 4.1 Content and priority (what the eye hits first)

1. **`h2` "Needs you today" + total** (tickets in bands 1–6 below) + (i) "How this is counted". This total appears nowhere else.
2. **Clear line** (only when at least one band exists): `StatusPill success "Clear"` + `clearPhrases()` for *their* zero categories ("No urgent ticket waiting · no reminder due · …"). Good news costs one line.
3. **Triage bands**: Daily ops `buildBands(queue filtered to ownerId === viewer)`, most severe first, empty bands not rendered, each ticket in exactly one band:
   1. `Overdue | Today` **Urgent, not picked up**: "Start on the day it arrives"
   2. `Answer due` **Partner answer due**: back from L2 longer than `l2ReturnedUnansweredDays`
   3. `Late` **Over N business days**: row shows the status pill (only in this band, as in Daily ops)
   4. `Reminder due` **Waiting for the partner**: row note "Last reminder 10/12, 4 d ago" + **[Reminder sent]**
   5. `Back from L2` **Partner not answered yet**: "Answer the partner with what L2 said"
   6. `Waiting` **Not started, up to N business days** (compact)
   7. *(engineer only, compact)* `Fix` **Complete the record**: "So L2 and the team can follow". Rows: their `ESCALATED_TO_L2` tickets with no atlassian.net link (note "No Jira link"), and their `ON_HOLD` tickets with no reason (note "On-hold reason not set"). Tickets already in bands 1–6 are left out. At most 8 rows, then "+N more" → `/tickets?ids=` of all of them. It comes after the work bands because these are 1-minute fixes, not today's work. Ranking it higher would let 6 missing links push urgent work down.
   - Row = `#number` (mono) · partner · topic (truncated, `title`) · [note] · age (`3 d` / `5 h`). **No owner column** (it is always you). Whole row links to `/tickets/[id]`.
4. **Rail: "Your other open tickets"**: what is open but needs nothing today, as counts only, so the engineer knows nothing was forgotten:
   - "In progress, inside the promise" (aging low+mid, minus queue ids) → `/tickets?ids=`
   - "On hold, nothing due" (on hold, not in the queue or band 7) → ids
   - "At L2, Jira linked" (at L2, not in band 7) → ids
   - zero rows hidden; whole section hidden at 0. Footer link "All your tickets" → `/tickets`.
5. **Rail: "Closing for good tonight"** (only when non-empty): "Their reopen window ends today". Up to 8 rows (number, partner, solved date), "+N more". This is the last chance to reopen; it is information, so it gets the lowest place.

What engineers no longer see: age chart, colleagues' workload, on-hold reason tiles, L2 analytics, alerts.

### 4.2 Wireframes

```
DESKTOP 1440 · My day (engineer with most open tickets)
┌ nav ┬──────────────────────────────────────────────────────────────────────────────────────┐
│     │ LLD SUPPORT                                                                          │
│     │ H1 Today                                                                             │
│     │ Your tickets · Wednesday 16 Dec 2026 · updated 09:42 · ⟳                             │
│     │ [Today] Trends ─────────────────────────────────────────────────────── [⤓] [+]       │
│     │ ┌ main ≈ 2/3 ───────────────────────────────────────────┐ ┌ rail ≈ 1/3 ───────────┐  │
│     │ │ H2 Needs you today  8                            (i)  │ │ H2 Your other open     │  │
│     │ │ (✓ Clear) No partner answer due · no reminder due     │ │    tickets             │  │
│     │ │ ┌[✕ Overdue] H3 Urgent, not picked up  1 ───────────┐ │ │ In progress, inside    │  │
│     │ │ │ Start on the day it arrives                       │ │ │ the promise      [4]   │  │
│     │ │ │ #31905  UNIT-T   Export / Schemes            3 d ›│ │ │ On hold, nothing due[1]│  │
│     │ │ └───────────────────────────────────────────────────┘ │ │ At L2, Jira linked [87]│  │
│     │ │ ┌[◷ Late] H3 Over 3 business days  2 ───────────────┐ │ │ All your tickets →     │  │
│     │ │ │ #31898  YUNGO  Export / Schemes  (In progress) 6 d│ │ ├────────────────────────┤  │
│     │ │ │ #31903  HETA   YAML / Import err (In progress) 4 d│ │ │ H2 Closing for good    │  │
│     │ │ └───────────────────────────────────────────────────┘ │ │    tonight  2          │  │
│     │ │ ┌[◷ Waiting] H3 Not started, up to 3 bd  3 ─ compact┐ │ │ Their reopen window    │  │
│     │ │ │ #90041  ESC     Splicing           5 h ›          │ │ │ ends today             │  │
│     │ │ │ …                                                 │ │ │ #31901 HETA    11 Dec ›│  │
│     │ │ └───────────────────────────────────────────────────┘ │ │ #31902 EQUANS  11 Dec ›│  │
│     │ │ ┌[ⓘ Fix] H3 Complete the record  6 ──────── compact─┐ │ └────────────────────────┘  │
│     │ │ │ So L2 and the team can follow                     │ │                             │
│     │ │ │ #30046 CIRCET Export / Schemes  No Jira link    › │ │                             │
│     │ │ │ #30083 ESC    Splicing issues   No Jira link    › │ │                             │
│     │ │ │ … (max 8) · +N more →                             │ │                             │
│     │ │ └───────────────────────────────────────────────────┘ │                             │
│     │ └───────────────────────────────────────────────────────┘                             │
└─────┴──────────────────────────────────────────────────────────────────────────────────────┘
Height ≈ 1,000–1,300 px (was 3,600).
Band 4 row when present:  #90025 EQUANS  Last reminder 10/12, 4 d ago   [✓ Reminder sent]   4 d ›
```

```
MOBILE 390 · My day
┌───────────────────────────────┐
│ ☰ TicketFlow          (avatar)│
│ LLD SUPPORT                   │
│ H1 Today                      │
│ Your tickets · Wed 16 Dec ·   │
│ 09:42 ⟳                       │
│ [Today] Trends      [⤓] [+]   │
│ H2 Needs you today 8      (i) │
│ (✓ Clear) No reminder due…    │
│ ┌[✕ Overdue] Urgent, not  1 ┐ │
│ │ picked up                 │ │
│ │ #31905 UNIT-T        3 d ›│ │
│ │ Export / Schemes          │ │  ← topic wraps to line 2
│ └───────────────────────────┘ │
│ ┌[◷ Late] Over 3 bd  2 ─────┐ │
│ │ #31898 YUNGO          6 d ›│ │
│ │ (In progress) Export/Sch… │ │
│ └───────────────────────────┘ │
│ … bands …                     │
│ ┌[ⓘ Fix] Complete the record┐ │
│ └───────────────────────────┘ │
│ H2 Your other open tickets    │  ← rail drops below
│ In progress, inside …    [4]  │
│ H2 Closing for good tonight 2 │
└───────────────────────────────┘
```

---

## 5. ADMIN · Team day

### 5.1 Content and priority

Four questions, in decision order: **promise → pace → blockers → balance**. Each is an `h2` stated as a question (the
Trends tab writes its sections the same way).

1. **Is the promise holding?** The headline. It also holds the single Daily ops entry point.
2. **Are we keeping up?** Demand against throughput this week, and backlog direction.
3. **Where is work waiting?** On hold by reason, plus the two L2 hand-offs.
4. **Is the load balanced?** Open tickets per engineer, split by status.

### 5.2 Signals: question → decision → visual → exit

| # | Signal (label) | Question it answers | Decision it drives | Visual (DS) | Exit (where the tickets are) |
|---|---|---|---|---|---|
| P1 | **Over N business days** (`agingEdgeHigh`), source "of 21 being worked on" | Are we breaking the promise right now? | Swarm or reassign the late ones; hold off on starting new work | `Stat highlight` (the screen's one saffron accent), whole tile is a link (`StatLink`) | `/tickets?ids=` aging high bucket |
| P2 | **Late tomorrow**, source "Reach N+1 business days tomorrow" | How many break the promise tomorrow if nobody touches them? | Rebalance **today**, before they slip | `Stat` link | `/tickets?ids=` `aging.dueTomorrow` (new, §9) |
| P3 | **Urgent not picked up**, source "1 overdue" / "All arrived today" | Is the same-day rule holding? | Assign now | `Stat` link | `/tickets?ids=` urgent ids |
| P4 | Line: "**23** tickets need action today · **2** of them yours · [Open Daily operations]" | How much is on the team's plate? | Go and act | body text + `LinkButton secondary` (the only Daily ops link on the page) | `/tickets?view=daily`. "2 yours" → `/tickets?ids=` (admin's queue ids; phrase hidden at 0) |
| K1 | **Received this week**, delta "+6 vs Mon–Wed last week" (tone neutral) | Is demand unusual this week? | Plan cover, pause side work | `Stat` + `delta` | `/tickets?ids=` `current.received.ids` |
| K2 | **Solved this week**, delta vs the same days last week (up = success) | Are we keeping up with it? | When solved < received two weeks running, ask for help | `Stat` + `delta` | `/tickets?ids=` `current.solved.ids` |
| K3 | **Open backlog**, delta "+8 since Friday" (up = warning), sparkline of Friday backlogs | Is the pile growing or shrinking? | Same as K2, over a longer horizon | `Stat` + `delta` + `trend` (Sparkline, `trendLabel` "Open at each Friday, from {first} to {last}") | Status filter `/tickets?status=NOT_YET_STARTED,IN_PROGRESS,ON_HOLD,ESCALATED_TO_L2,REOPENED&engineerFilter=all` (usually more than 300 ids, so `ids=` would be ignored) |
| K4 | **Received and solved, per week** (`trendWeeks` weeks, last = "This week (so far)") | Is this week out of line with recent weeks? | Context for K1–K3 | `BarChart` grouped, 2 series (chart-1 Received, chart-2 Solved), `showValues` off, `dataToggle` on | None. This week's numbers are K1/K2. Past weeks are context: tooltip and "Show data" only |
| W1 | **On hold, by reason** `h3` + total; rows for **non-zero** reasons only, biggest first ("Reason not set" included), meta "longest 4 bd" | What is blocking us, and is it in our hands? | Colleague → assign someone · System problem → escalate to tooling · Reason not set → ask owners to set it · Partner → check reminders go out | `List` compact: reason · longest wait · **count link** | `/tickets?ids=` per reason |
| W2 | **Back from L2, partner not answered**, source "1 past 1 business day" | Do L2 answers reach partners? | Nudge the owners | `Stat` link (hidden at 0) | `/tickets?ids=` returned ids |
| W3 | **At L2 without a Jira link** | Can L2 work on what we sent them? | Ask the owners to add the links | `Stat` link (hidden at 0) | `/tickets?ids=` (plain number when > 300) |
| B1 | **Open tickets per engineer**, stacked by status (Not started · In progress · On hold · Reopened), engineers sorted **by name** (no ranking); caption "Average 4.2 open · High load above 6.3: Issam El-farissi" | Is work spread evenly, and who is blocked rather than busy? (9 open, 7 on hold = has room) | Move not-started tickets off high-load engineers (assign in Daily ops) | `BarChart orientation="horizontal" stacked showValues` (totals at bar ends), `colorIndex` pinned per status | Under the chart: "Open tickets of: **Abdellah El Bahli** · **Issam El-farissi** · …". Names are links → `/tickets?ids=` that engineer's open ids |

Left out on purpose:
- A DonutChart of open by state: L2 would take about 70 % of it, which is the chronic L2 total under another name.
- The on-hold reasons as a BarChart: 1–4 non-zero rows read faster as a list, and a list can carry links.
- ProgressBar as a share bar: its role is `progressbar`, which is wrong for a share.
- Today-only received/solved: one day's count swings with the time of day (it is always ~0 at 09:00) and drives no decision. The week-to-date figure compared with the same days last week does. Easy to add later through the same `periodFigures`.

### 5.3 How every number reaches its tickets (no drawers)

- **A count of tickets is a link.** Stat tile → `StatLink` (whole tile one link, `aria-label` "Over 3 business days: 4 tickets. Open them in the ticket list"). Count inside a list → Daily ops' `CountLink` (mono figure link). **Zero** = plain muted figure, not a link (it would open an empty list).
- **Charts draw, links name.** DS charts have no click handlers. Each chart is paired with links on the *names* (B1) or with the Stats that carry its current numbers (K4 ↔ K1/K2/K3). The same figure is never printed twice in view (hard rule). Screen readers get the DS data table, always in the DOM.
- **More than 300 ids** (the `/tickets` `ids` cap): fall back to an equivalent filter URL if one exists (K3 statuses), otherwise show a plain number.
- **Comparisons are not links**: deltas, last week, averages, longest wait.
- Engineer page: rows link to `/tickets/[id]`. Rail counts link to `/tickets?ids=`. Engineers' ticket list defaults to their own tickets, so the ids links work unchanged.

### 5.4 Wireframes

```
DESKTOP 1440 · Team day
┌ nav ┬─────────────────────────────────────────────────────────────────────────────────────────┐
│     │ LLD SUPPORT                                                                             │
│     │ H1 Today                                                                                │
│     │ The team · Wednesday 16 Dec 2026 · updated 09:42 · ⟳                                    │
│     │ [Today] Trends ────────────────────────────────────────────────────────── [⤓] [+]       │
│     │ H2 Is the promise holding?  (i)                                                         │
│     │ ┌★ Over 3 business days ─┐ ┌ Late tomorrow ─────────┐ ┌ Urgent not picked up ──┐        │
│     │ │ 4                      │ │ 2                      │ │ 2                      │        │
│     │ │ of 21 being worked on  │ │ Reach 4 bd tomorrow    │ │ 1 overdue              │        │
│     │ └────────────────────────┘ └────────────────────────┘ └────────────────────────┘        │
│     │ 23 tickets need action today · 2 of them yours              [Open Daily operations →]   │ ← primary
│     │                                                                                         │
│     │ H2 Are we keeping up?                                                                   │
│     │ ┌ Received this week ─┐ ┌ H3 Received and solved, per week ───────────────────────────┐ │
│     │ │ 34  ↑6 vs Mon–Wed   │ │ ■ Received ■ Solved                                         │ │
│     │ ├ Solved this week ───┤ │ ▮▯ ▮▯ ▮▯ ▮▯ ▮▯ ▮▯ ▮▯ ▮▯ ▮▯ ▮▯ ▮▯ ▮▯                          │ │
│     │ │ 29  ↓3 vs Mon–Wed   │ │ 22 Sep …                               This week (so far)   │ │
│     │ ├ Open backlog ───────┤ │                                                 Show data   │ │
│     │ │ 312 ↑8 since Fri ~~~│ └─────────────────────────────────────────────────────────────┘ │
│     │ └─────────────────────┘                                                                 │
│     │ ┌ H2 Where is work waiting? ─────────────┐ ┌ H2 Is the load balanced? ────────────────┐ │
│     │ │ H3 On hold  4                          │ │ ■Not started ■In progress ■On hold ■Reop. │ │
│     │ │ Reason not set       longest 2 bd  [3] │ │ Abdellah El Bahli  ▇▇▇▆▆▒        7        │ │
│     │ │ Waiting for a        longest 4 bd  [1] │ │ Issam El-farissi   ▇▆▆▒▒▒▒▒▒     9        │ │
│     │ │ colleague                              │ │ Mohamed amin H.    ▇▆▒           3        │ │
│     │ │ H3 From L2                             │ │ Morad ELferdousy                 0        │ │
│     │ │ ┌ Back from L2, ──┐ ┌ At L2 without ──┐│ │ Average 4.2 open · High load above 6.3:   │ │
│     │ │ │ partner not ans.│ │ a Jira link     ││ │ Issam El-farissi, Abdellah El Bahli       │ │
│     │ │ │ 2  1 past 1 bd  │ │ 53              ││ │ Open tickets of: Abdellah · Issam · …     │ │
│     │ │ └─────────────────┘ └─────────────────┘│ └───────────────────────────────────────────┘ │
│     │ └────────────────────────────────────────┘                                              │
└─────┴─────────────────────────────────────────────────────────────────────────────────────────┘
Height ≈ 1,250 px (was 3,950).
ALL CLEAR (P1–P3 all 0): the 3 tiles become one line: (✓ On track) No ticket over 3 business days, none turns late
tomorrow, no urgent ticket waiting. The P4 line stays when Daily ops still has tickets.
```

```
MOBILE 390 · Team day
┌───────────────────────────────┐
│ H1 Today                      │
│ The team · Wed 16 Dec · ⟳     │
│ [Today] Trends      [⤓] [+]   │
│ H2 Is the promise holding? (i)│
│ ┌★ Over 3 business days ────┐ │
│ │ 4   of 21 being worked on │ │
│ └───────────────────────────┘ │
│ ┌ Late tomorrow ┐┌ Urgent ───┐│  ← 2-up below the headline
│ │ 2             ││ 2  1 over.││
│ └───────────────┘└───────────┘│
│ 23 need action today · 2 yours│
│ [Open Daily operations →]     │  ← full-width button
│ H2 Are we keeping up?         │
│ ┌ Received 34 ↑6 ┐┌ Solved 29 ┐│
│ ┌ Open backlog 312 ↑8 ~~~~~~ ┐│
│ H3 Received and solved / week │
│ [BarChart, full width, 280px] │
│ H2 Where is work waiting?     │
│ On hold 4 · list rows         │
│ From L2 · 2 stat tiles stack  │
│ H2 Is the load balanced?      │
│ [horizontal stacked bars]     │
│ Open tickets of: names…       │
└───────────────────────────────┘
```

---

## 6. Flows

**E1 · Engineer starts the day (happy path)**
1. Logs in → `/dashboard` → My day.
2. Reads `h2` "Needs you today 8" and the first band's pill and title.
3. Opens the first row → ticket detail → works it → Back → My day (the ticket left its band if its status changed).

**E2 · Reminder due**
1. In "Waiting for the partner", sends the reminder by mail (outside the app), then presses **Reminder sent**.
2. The button keeps focus while busy (`aria-busy`). POST `/api/tickets/[id]/reminder`.
3. Success: toast "Reminder recorded. Next one in 3 business days." → `router.refresh()` → the row leaves the band → focus goes to the next row, else the band heading, else `h2` (`focusAfterRefresh`, reused).
4. Failure: danger toast with the reason. The row and focus stay. **Fix needed:** the 403 text says "Only admins can record reminders", which is false (the API allows ENGINEER). Change it to "You can't record reminders for this ticket."
5. No confirm and no undo in v1. The action is low-risk, and undo would need a new API (restore `oldValue` from history). Revisit if mis-clicks come up.

**E3 · Complete the record**: open the row → edit the ticket (add the Jira URL, set the on-hold reason) → Back → the row is gone.

**E4 · Unhappy paths (engineer)**
- Nothing due → EmptyState (§8). Rail still shows other open tickets and closing tonight.
- No open tickets at all (new engineer) → first-run EmptyState. Rail hidden.
- Queue failed to load → Alert danger instead of the bands. The rest of the page still renders where it can.
- Jira check failed → the band is replaced by an inline Alert warning "Missing Jira links could not be checked." Bands 1–6 unaffected.
- Long content: 15 tickets fit without paging. Bands 7 and "closing" are capped at 8 rows + "+N more". Long topic/partner names truncate with `title`.
- Offline or refresh fails → `RefreshStatus` keeps the old time. Next's error boundary covers navigation.
- Permission: roles other than ADMIN/ENGINEER never reach Today (EXTERN → Trends).

**A1 · Admin morning read (happy path)**
1. `/dashboard` → Team day. Reads P1 (saffron), then P2/P3, then the P4 line: about 10 s.
2. Glances at K1–K3 deltas and the chart for "normal week?", then W1 and B1: under 60 s.
3. Acts: **Open Daily operations**, or a Stat → `/tickets?ids=…`, or an engineer name → their open tickets.

**A2 · Unhappy paths (admin)**: see the state matrix. Each section loads and fails on its own (§9 `Promise.allSettled`). A failed section shows an inline Alert and the others render.

---

## 7. State matrix

**My day (engineer)**

| Component | Empty | Loading | Error | Success | Partial | First-run (no tickets) |
|---|---|---|---|---|---|---|
| Needs you today (bands 1–6) | `EmptyState` "Nothing needs you today": "Checked at 09:42. Your tickets are started, none is over 3 business days, no reminder or L2 answer is due." Action link "Open your tickets" | `loading.tsx` skeleton: header, view bar, 3 list blocks + rail block | `Alert danger` "Your list could not be loaded" + "Reload the page. Your tickets are also in Tickets." (link) | Bands, Clear line | Clear line names the zero categories | `EmptyState` "No open tickets": "Tickets assigned to you appear here, most pressing first." (New ticket is already in the view bar) |
| Complete the record | hidden | (part of page skeleton) | inline `Alert warning` "Missing Jira links could not be checked" | ≤ 8 rows + "+N more" | only one kind of gap present | hidden |
| Your other open tickets | hidden (each zero row hidden) | skeleton | hidden with the queue error | count rows + "All your tickets" | some rows | hidden |
| Closing for good tonight | hidden | skeleton | hidden | ≤ 8 rows + more | n/a | hidden (or shown if they still have solved tickets) |

**Team day (admin)**

| Component | Empty / zero | Loading | Error | Success | Partial | First-run (fresh DB / no history) |
|---|---|---|---|---|---|---|
| Promise (P1–P3) | **All clear**: one line `StatusPill success "On track"` + sentence. If only some are 0: those tiles show a muted "0", not linked | skeleton: 3 tiles | `Alert danger` "Today's figures could not be loaded. Reload the page." (Daily ops shares the loader) | tiles + P4 | mix | all zero → All clear line |
| P4 Daily ops line | queue 0 → "Nothing needs action today" (link to Daily ops kept, as plain text link) | inside Promise skeleton | with Promise error | line + button | "yours" omitted at 0 | queue 0 |
| Keeping up (K1–K4) | Monday 08:00: Received 0 / Solved 0 with deltas vs Monday last week; chart's last bar empty, labelled "This week (so far)" | skeleton: 3 tiles + 280px block | `Alert danger` "Weekly figures could not be loaded." Other sections render | stats + chart | backlog `count: null` for weeks before the history → sparkline gaps | no history: Backlog shows "—", source "Needs the status history"; chart shows received only for weeks before the history start |
| On hold by reason (W1) | "Nothing on hold." | in section skeleton | with Promise error (same loader) | non-zero rows | 1 row | "Nothing on hold." |
| From L2 (W2, W3) | both 0 → "Nothing from L2 needs the team: every return is answered and every escalation has its Jira link." One 0 → that tile hidden | skeleton | W3 query fails → `Alert warning` "Jira links could not be checked" in place of W3 | 2 tiles | 1 tile | both 0 line |
| Load (B1) | no active engineers → `EmptyState` "No active engineers" + "Manage users" (as Daily ops). All at 0 → "No open tickets with the team." (no all-zero chart) | skeleton block | with Promise error | chart + caption + names | single engineer → no High-load flag (Daily ops rule) | EmptyState |

Stale data: `RefreshStatus` "updated 09:42 · 35 min ago" + ⟳. Nothing auto-refreshes, so nothing moves under the cursor.

---

## 8. Interaction & keyboard spec

- **No custom widgets remain.** The AlertStack (wheel, arrow-key carousel) is gone. Everything is DS `Tabs`, `List`/`ListItem`, `Stat`, links, `Button`, `Popover` and charts.
- **Tab order, My day:** Today/Trends tabs (arrows between tabs, DS) → Export → New ticket → (i) popover trigger → band 1 rows top to bottom (row link, then its **Reminder sent** if present) → … → band 7 → "+N more" → rail count links → "All your tickets" → closing rows. Band headings are `tabIndex=-1`: focus targets after a refresh, never tab stops.
- **Tab order, Team day:** tabs → Export → New ticket → (i) → P1 → P2 → P3 → "2 of them yours" → **Open Daily operations** → K1 → K2 → K3 → K4 plot (DS: focus, ←/→ between points, Home/End, live read-out) → "Show data" → W1 count links → W2 → W3 → B1 plot → engineer name links.
- **Popover "How this is counted"**: Enter/Space opens, `Esc` closes and returns focus to the (i) button (DS). Content: definitions from `metricDefinition()` (admin: oldTickets, `lateTomorrow` (new), urgentNotPickedUp, received, solved, backlog, week, workload, returnedFromL2, `missingJira` (new)). Engineer: the band rules (Daily ops `HowCounted` rows, owner wording removed), without the Settings footer.
- **Feedback** [Norman]: the Reminder sent result is a toast plus the row leaving. Refresh: spinner and a `role=status` message ("Refreshing" → "Updated 09:44"). Links show focus rings (Stat tiles use `tf-stat-link` focus styles).
- **Drag**: none [WCAG 2.5.7 n/a].
- **Destructive actions**: none on either page.
- **Status is never colour alone**: band pills carry a word and an icon. Chart series have a legend, and the stacked bars have totals at the bar end. "High load" is written out in the caption.
- **Targets**: `ListItem` 48 px (default) / 40 px (compact) and Stat tiles: all ≥ 24 px [WCAG 2.5.8].
- **Motion**: none left (the carousel animation is gone).
- **What the system does for the user** [Tesler]: picks the role view; ranks and bands tickets; computes business days with holidays; reads thresholds from Settings; finds missing Jira links; removes tickets already shown from the rail counts; picks the comparison window (same weekdays last week).

---

## 9. Data / loader changes (small, reuse first)

| # | Change | File | Size |
|---|---|---|---|
| D1 | `getDailyOpsData(now, opts?: { ownerId?: string })`: when `ownerId` is set, add `engineerId: ownerId` to the open-tickets, on-hold-history, returned-history and solved queries; skip the users query (`workload = shapeWorkload([], raw)`). | `tickets/daily/getDailyOpsData.ts` | ~10 lines + 1 test |
| D2 | `AgingSection.dueTomorrow: { count; ticketIds }`: tickets whose age today is exactly `agingEdgeHigh` (they reach high + 1 on the next business day). Set in `shapeAging`. | same + `types.ts` | ~6 lines + test |
| D3 | `DailyOpsData.onHold: { count; byReason: Array<{ reason: OnHoldReason \| 'NOT_SET'; count; ticketIds; longestDays }> }`: non-zero only, count desc. `since = onHoldAt ?? updatedAt` (fields already selected). | same + `types.ts` | ~25 lines + test |
| D4 | `getL2JiraGaps({ ownerId? })` → `{ missing: TicketRef[]; linkedIds: string[] }`: one query on `ESCALATED_TO_L2` (ref fields + description). Move `JIRA_RE`/`jiraUrl` from `getTodayData.ts` to `src/lib/jira-link.ts` (getTodayData imports it). | new `dashboard/today/getL2JiraGaps.ts`, `lib/jira-link.ts` | ~30 lines |
| D5 | Week figures: **reuse `getReportFigures` as is** with `current = resolveTimeFrame('thisWeek', now)` and `previous = { from: monday − 7, to: today − 7 }`. K1/K2 = `current`/`previous`. K3 = `weeks.at(-1).backlog` (taken at now, since the week is partial) vs `weeks.at(-2).backlog` (last Friday). Sparkline = `weeks.map(w => w.backlog.count)`. K4 = `weeks` received/solved. No new loader. | `dashboard/page.tsx` | 0 new logic |
| D6 | `page.tsx` Today branch: `ENGINEER` → `Promise.allSettled([getDailyOpsData(now, { ownerId }), getL2JiraGaps({ ownerId })])` → `<MyDay/>`. `ADMIN` → `Promise.allSettled([getDailyOpsData(now), getReportFigures(...), getL2JiraGaps({})])` → `<TeamDay/>`. Rejected results become per-section errors. | `dashboard/page.tsx` | small |
| D7 | Views: `today/MyDay.tsx` (client: bands, Reminder sent) and `today/TeamDay.tsx` (server-safe: Stat/StatLink, BarChart, List). Export `BandList` (+ a `showOwner` prop, default true), `CountLink`, `AgeMeta` and `HowCounted` from `tickets/daily/DailyOpsTab.tsx` (or move them to `tickets/daily/queueParts.tsx`). Reuse layout classes `tf-daily`, `tf-daily__queue`, `tf-daily__rail`. | | moderate |
| D8 | Metric definitions: add `lateTomorrow` and `missingJira`. | `lib/metric-definitions.ts` | ~10 lines |
| D9 | Delete: `today/TodayView.tsx`, `today/TodayTables.tsx`, `today/AlertStack.tsx`, `today/MarkReminderButton.tsx`, CSS `tf-alert-stack*` / `tf-alert-compact` / `tf-anchor` in `globals.css`. Rewrite `dashboard/loading.tsx` to a neutral skeleton (header, view bar, 3 tiles, 2 blocks). **Keep** `getTodayData.ts`, `types.ts` and `exportWorkbook.ts`: the Export button still uses them (Q3). Optional: drop the two now-unused `scopeCounts` queries. | | deletions |
| D10 | Fix the 403 message in `ReminderSentButton` (E2.4). | | 1 line |

Definition changes users will notice (every one moves to the Daily ops / Settings definitions, so Today and Daily ops agree):
"Older than 3 days" now counts from the received date (it used `startDate`) and uses `agingEdgeHigh`. "Back from L2" means
"latest status change was the return, still open" (it used a 2-day window). "Closing tonight" uses Settings
`reopenWindowDays` and `solvedAt` (see Q1).

Performance: `loadFigureTickets` reads every ticket and its full status history. That is fine for Reporting, but it now runs on the home page.
Measure it. If it takes more than ~300 ms, add a `since` pre-filter (received ≥ the first week shown, OR open now, OR `actualEnd` ≥ the first week shown).

---

## 10. Open questions for the user

1. **Closing tonight: which reopen window?** Earlier decision: Today keeps `RULES.reopenWindowDays` (code), not Settings. Reusing Daily ops switches the engineer's list to Settings, so both pages agree. Both are 3 days today. Confirm the switch.
2. **Admins' own tickets.** I propose only "2 of them yours" (a link to a plain ticket list). If admins want their own banded list, the cheapest option is to render My day for admins under a second tab, but that brings back a switch. Recommend no.
3. **Export** still writes the old sections (alerts, L2 table, on-hold…). Keep it for now, or re-scope it to the new pages in a follow-up?
4. **Load chart sort order**: by name (my choice, so it isn't a ranking) or by open count (quicker to scan)? Research suggests checking the "capacity, not blame" reading with the team lead before shipping.
