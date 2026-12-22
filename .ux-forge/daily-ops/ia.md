# Structure & skeleton: TicketFlow · Internal dashboard › Daily operations

Method note: the kit files (`KIT/protocol.md`, `reference/*.md`) are outside the allowed directories and could not be
read. This file follows the output format in the task brief and the principles named there (Hick, Von Restorff, Jakob,
Miller, Tesler, Norman, Postel, WCAG 2.2). Inputs: `brief.md`, `research.md`, the before screenshots, `daily/types.ts`,
`daily/getDailyOpsData.ts`, the current `DailyOpsTab.tsx` / `DailyOpsSections.tsx`, `design-system/MASTER.md`, and the
DS `.d.ts` files (Table, Tag/TagGroup, List/ListItem, Card, StatusPill, Popover, Tooltip, EmptyState, Alert, ProgressBar,
BarChart, Stat, ToggleButtonGroup, Accordion).

**The page has one question: "What needs action today, and who has it?"** It has one main object (the
**action queue**) and two side panels that support it (**Who has room**, **Closing for good tonight**). There is no
primary button. The main action is "open the ticket", repeated on every row; the only on-page write is the existing
**Reminder sent**.

---

## 0. Verdict on the director's hypothesis

| Hypothesis | Verdict | Why |
|---|---|---|
| One prioritised action queue, each ticket once, with reason tags | **Keep** | It fixes diagnoses 1, 3 and 6. Today's data gives 17 distinct tickets, but the old page showed 26 ticket rows. |
| …and a "next action" per row | **Beat** | A separate next-action column would repeat the reason ("Not started" → "Start it"). Instead, **reason tags are worded as the job** ("Urgent · overdue", "Reminder due · 6 d", "Back from L2 · answer due"). The owner column says who. The one real on-page action, **Reminder sent**, appears only on rows that need it. |
| Reason chips carry the counts and filter the queue | **Keep** | Each count appears once and is also the control that shows the tickets behind it. One click answers each of the 7 questions. |
| Research's alternative: a list grouped under headers with counts | **Rejected** | The DS `Table` has no group rows, so groups would mean 4–5 stacked tables again (the rejected look). It would also split "not started" across groups (urgent / old / plain), so "Has the Inbox been emptied?" would no longer be one number. |
| Compact "who has room" workload panel | **Keep, slimmer** | Sorted **fewest open first**, because that is the question. One count column instead of five. The status split is dropped until usability test #3 shows the lead needs it. |
| Aging as one compact distribution, not 3 cards | **Keep, merged into the queue's filter bar** | A separate panel or chart would repeat the 3+ count, which is already the "Over 3 days" chip. The page uses **one "Age" line** instead: `0–1 day 0 · 2–3 days 14 · (Over 3 days 4)`. The 3+ bucket *is* the filter chip, and the other two counts link to `/tickets?ids=…`. That gives three numbers with no repeat, and every number leads to its tickets. A `BarChart` was rejected because its bars can't be clicked, so its numbers would lead nowhere. |
| Zero-count categories collapse | **Keep** | No empty tables. All zero categories go into **one** line: `Clear: no reminder due · no L2 return to answer`. |
| "Closing tonight" as low-priority information | **Keep** | It goes in the side panel, below workload, as a quiet compact list. If the count is 0, it moves into the "Clear" line and the block disappears. |

---

## 1. KEEP / REMOVE / CHANGE (element by element vs the current page)

| # | Current element | Decision | New form / reason |
|---|---|---|---|
| 1 | Page header "Internal dashboard" + tab bar | **KEEP** | Out of scope. Unchanged. |
| 2 | "Updated at 09:43" + secondary **Refresh** button | **CHANGE** | One quiet line at the top right of the tab: `Updated 09:43 · 2 min ago` + ghost `IconButton` "Refresh data" (same pattern as `dashboard/RefreshStatus.tsx`, without the date). Relative time shows when data is stale. |
| 3 | 6-tile KPI strip (Not started 15, Urgent 3, Older 4, Reminders 0, Back from L2 0, Closing 5) | **REMOVE** | Each count moves to the one place where it filters or titles its tickets: the reason chips, the age line, and the closing heading. |
| 4 | "Pick up these urgent tickets now" card (count button, 7-col table, ⓘ) | **REMOVE as a section** | Its rows merge into the queue with the tag `Urgent · overdue` (danger) or `Urgent · pick up today` (warning). They sort first. The count becomes the **Urgent** chip. |
| 5 | "Not yet started" card (count button, 15-row table) | **REMOVE as a section** | Its rows merge into the queue with the tag `Not started`. The count becomes the **Not started** chip, which answers "Has the Inbox been emptied?". |
| 5a | – its **Urgency** column (Low/High pill on every row) | **REMOVE** | "Low" on 12 rows is noise. High urgency is already shown by the Urgent tag. |
| 5b | – its **Received** column (full date-time, wraps) | **REMOVE** | The lead needs age, not a date to subtract (Tesler). Age is a column. |
| 5c | – its **Waiting** column ("4 business / days", wraps) | **CHANGE** | It becomes the **Age** column: `4 d` (or `5 h` when under 1 business day), mono, right-aligned, header `Age (business days)`. The "How this is counted" popover explains the Belgian calendar. |
| 6 | "Check how long open tickets have been waiting" card: 3 odd-width Stat cards + 3 "Show tickets" buttons | **CHANGE** | It becomes the single **Age** line in the queue's filter bar. `0–1 day` and `2–3 days` show counts as `Link`s to `/tickets?ids=…`, or plain muted text when the count is 0. `Over 3 days` is a filter chip on the queue. |
| 6a | – "Oldest bucket: more than 3 days (4), oldest first" caption + 4-row table | **REMOVE** | Those 4 tickets are queue rows tagged `Over 3 days`. The chip filters to them. |
| 6b | – its **Status** column | **REMOVE** | The `Not started` tag shows which of the old tickets are untouched. Tickets with no such tag have been started. |
| 7 | "Open tickets per engineer" card holding a second card, "Team average" styled as a heading | **CHANGE** | One card, **Who has room**. The average and the high-load threshold go in its caption line, which is no longer a heading. |
| 7a | – columns Not started / In progress / On hold / Reopened | **REMOVE (validate)** | They don't answer "who has room". They come back only if test #3 in research.md shows the lead uses them. |
| 7b | – Open count as a ghost button opening the drawer | **CHANGE** | `Link` to `/tickets?ids=<that engineer's open ids>`. A 0 count is plain text. |
| 7c | – sort: most open first | **CHANGE** | **Fewest open first**, so the answer to "who has room" is the top row. |
| 7d | – "High load" pill | **KEEP** | `StatusPill tone="warning"` with the word "High load". The rule (> 150 % of the average) is computed server-side and spelled out in the caption. |
| 8 | "Send a reminder to these partners" card (count button, 7-col table, big empty state) | **REMOVE as a section** | Rows merge into the queue with the tag `Reminder due · N d` (N = business days since on hold or since the last reminder). The count becomes the **Reminder due** chip. When it is 0 there is no chip; the "Clear" line says "no reminder due". |
| 8a | – **Reminder sent** button | **KEEP** | It appears in the queue's Action column, only on rows with the reminder reason. Behaviour is unchanged (POST, toast, refresh). |
| 8b | – On hold since / Last reminder columns | **REMOVE** | The tag carries the one figure that matters: days since we last contacted the partner. |
| 9 | "Answer the partner on tickets L2 sent back" card + empty state | **REMOVE as a section** | Rows merge into the queue with the tag `Back from L2 · N d` (info), or `Back from L2 · answer due` (warning) when flagged. The count becomes the **Back from L2** chip, or an entry in the "Clear" line when 0. |
| 10 | "Reopen windows ending today" card: count button, table, a "Closes tonight" pill on every row | **CHANGE** | A side-panel block, **Closing for good tonight (5)**, as a compact `List`: number · partner, owner as meta. The per-row "Closes tonight" pill and the Solved date are removed, because the heading already says it. |
| 11 | Count buttons in every card ("3 urgent tickets waiting", "15 tickets not yet started"…) | **REMOVE** | They were the redundancy the user called out. |
| 12 | `DrilldownProvider` / `useDrilldown` / every drawer | **REMOVE** | Hard rule. The tickets behind a number are shown either by filtering the queue in place or by a link to `/tickets?ids=…`. |
| 13 | 8 × ⓘ `MetricInfo` popovers | **CHANGE → 1** | One `IconButton` "How this is counted" on the queue card opens a `Popover` with all reason definitions and the current thresholds from Settings. The workload rule is written in that card's caption, so it needs no icon. |
| 14 | Empty tables with headers + large `EmptyState`s | **REMOVE** | A zero-count category adds a phrase to the "Clear" line. A full all-clear shows one small `EmptyState` inside the queue card. |
| 15 | 8 stacked cards of equal weight | **CHANGE** | Two columns at ≥1280 px: the queue (8/12, dominant) and a narrow side panel (4/12). Hierarchy comes from size and position, not colour (Von Restorff is kept for danger tags only). |
| 16 | Ticket number as mono link | **KEEP** | First cell of every row. The whole row is also clickable for mouse users. |
| 17 | Owner column | **KEEP** | This is the "by whom". An empty owner renders as muted "Unassigned". Open question: does the "Admin" owner mean unassigned? (research.md) |
| 18 | Partner + Topic columns | **CHANGE** | One two-line cell: partner (ink) over topic (`body-sm`, ink-muted). With no topic, the second line is omitted (no "—"). |
| 19 | Imperative card titles ("Pick up these…", "Check how long…") | **CHANGE** | Three H2s only: **Needs action today**, **Who has room**, **Closing for good tonight**. |

---

## 2. Screen inventory

There is one view (a tab, not a new route). Regions, in priority order:

| Region | Primary job | Primary action | Entry points / exits |
|---|---|---|---|
| R0 Refresh line | Show how fresh the data is | Refresh data (ghost icon) | – |
| R1 **Needs action today** (action queue) | List every ticket needing action today, once, most pressing first, with why and who | Open a ticket (row / number link); on reminder rows, **Reminder sent** | Exits to `/tickets/<id>`, `/tickets?ids=` (age buckets 0–1 and 2–3) |
| R2 **Who has room** | Show who can take the next ticket | Read the top row (no click needed). The count links to that engineer's open tickets | Exits to `/tickets?ids=` |
| R3 **Closing for good tonight** | Warn about solved tickets that stop being reopenable tonight | Open a ticket if something looks wrong | Exits to `/tickets/<id>`, `/tickets?ids=` ("+N more") |

### How each requirement row is answered (each ticket once, each count once)

| Requirement | Where | The number | Tickets behind it |
|---|---|---|---|
| Not-yet-started, with time waiting | R1 chip **Not started** | chip count | chip filters R1. Age column shows the wait. |
| Open tickets per engineer | R2 | Open per row | `/tickets?ids=` per engineer |
| Aging buckets 0–1 / 1–3 / 3+ and the 3+ list | R1 **Age** line | three bucket figures | 0–1 and 2–3 → `/tickets?ids=` (mostly not actionable, so not in the queue). 3+ → chip filters R1. |
| Urgent not picked up | R1 chip **Urgent** + tag on the row | chip count | chip filters R1 |
| Waiting for partner > N days (reminders) | R1 chip **Reminder due** + tag + button | chip count | chip filters R1 |
| Returned by L2, not answered | R1 chip **Back from L2** + tag | chip count | chip filters R1 |
| Reopen windows ending today | R3 heading count | "(5)" | the list itself, or "+N more" → `/tickets?ids=` |

A zero count is never a chip, table or card. It becomes one phrase in R1's **Clear** line (see §5).

Chip counts can overlap. #31905 counts under Urgent *and* Not started, so the chip counts add up to more than **All**.
That is correct: each chip answers its own question, and **All** is the only count of distinct tickets.

### Inclusion and sort rules for the queue (computed server-side, Tesler)

A ticket is in the queue if it has **at least one** reason:

| Reason key | Rule (existing) | Tag text | Tag tone | Severity rank |
|---|---|---|---|---|
| `urgent` (overdue) | NOT_YET_STARTED + HIGH, arrival day ended | `Urgent · overdue` | danger | 0 |
| `urgent` (today) | NOT_YET_STARTED + HIGH, arrived today | `Urgent · pick up today` | warning | 1 |
| `returned` (flagged) | last change = back from L2, > `l2ReturnedUnansweredDays` | `Back from L2 · answer due` | warning | 2 |
| `old` | team-controlled, age > `agingEdgeHigh` | `Over 3 days` (value from settings) | warning | 3 |
| `reminder` | ON_HOLD/WAITING_PARTNER, ≥ `reminderAfterDays` since clock | `Reminder due · 6 d` | warning | 4 |
| `returned` | back from L2, not flagged | `Back from L2 · 2 d` | info | 5 |
| `notStarted` | NOT_YET_STARTED | `Not started` | neutral | 6 |

- **Row order:** first by the row's best (lowest) rank, then oldest received first, then ticket number.
- **Tag order inside a row:** by rank. A row shows every tag it has (at most 4 can co-occur; 2–3 in practice).
  `Not started` stays on urgent rows so the Not started filter matches what the rows say.
- **Tone budget:** only rank 0 is red. "Not started" on its own stays neutral, which avoids alert fatigue (research.md).
- **Team-controlled vs not:** the queue only holds work the team can move today. Sending a reminder is our move.
  A partner-blocked ticket shows up only when a reminder is due, and on-hold/L2 tickets never count as "old" (existing
  aging rule).

---

## 3. Navigation model

- Unchanged: side nav → **Internal dashboard** (`aria-current="page"`) → `Tabs` → **Daily operations** (default tab for
  ADMIN; hidden for EXTERN_PLUS).
- Everything leaving this page is a plain link: `/tickets/<id>` (same tab; Ctrl/Cmd-click opens a new tab natively) and
  `/tickets?ids=a,b,c` (≤ 300 ids, already supported). There are no drawers, dialogs or in-page panels.
- Coming back from a ticket with browser Back returns to the dashboard on its default tab. The **chip selection is kept
  in `?reason=` on the page URL** (`router.replace`, no history entry), so Back restores the filtered queue. This is
  a small change in `InternalDashboardClient` (read and write `?tab=daily&reason=urgent`). Without it, Back lands on
  "All", which is acceptable as a fallback.
- Heading outline: H1 Internal dashboard → (tab panel) → H2 Needs action today · H2 Who has room · H2 Closing for good
  tonight. `Card titleAs="h2"`.

---

## 4. Flows

### F1. Morning triage (primary, target < 60 s)
1. The lead opens Internal dashboard. Daily operations is the default tab.
2. The eye lands on R1's chip row (counts), then on the first queue rows (red `Urgent · overdue` first).
3. They read Owner on the top rows (the "by whom") and open the ticket from its number. If they act outside the app
   (call the owner), they don't click at all.
4. Optionally they press **Not started** to check that the Inbox is being emptied, or **Over 3 days** to see what is
   getting old. Each filters in place. Pressing the chip again (or **All**) returns to the full queue.
5. They glance at R2 (who has room) and R3 (closing tonight), then leave.

Unhappy paths
1. **Load error** (`getDailyOpsData` throws): the tab shows `Alert tone="danger"` "Daily operations could not be
   loaded." with a **Try again** button (`router.refresh()`). The other tabs keep working (needs a page.tsx change,
   §8). Today the whole dashboard fails.
2. **Loading** (first server render): `loading.tsx` (new) shows a `SkeletonGroup` shaped like the layout (filter bar,
   8 rows, side panel). On **Refresh**, the current data stays on screen, the refresh icon becomes a `Spinner`
   "Refreshing", and rows do not blank out.
3. **Refresh fails** (offline / 500): the current data stays and a toast says (danger) "Couldn't refresh. Showing data
   from 09:43." The relative time keeps ageing, so the staleness is visible.
4. **All clear**: see §5. The `EmptyState` says what was checked and when.
5. **Selected chip goes to 0 after a refresh** (e.g. the last reminder was recorded): selection falls back to **All**, and
   the live region announces "No more reminders due. Showing all 16 tickets."
6. **Many rows** (e.g. 60 after a long weekend): the first 25 rows render, then a `Button variant="ghost"` reads
   "Show 35 more". It expands in place (no pagination, no inner scroll), and focus moves to the first new row's ticket
   link. Filters apply before the cut-off, and chip counts always cover the full set.
7. **Permission**: EXTERN_PLUS never sees the tab (existing). The reminder API returns 403 for non-admins, which shows as a
   danger toast (F2.4).
8. **Long content**: long owner names and partner/topic text wrap inside their cell, and tags wrap under each other in
   the Why cell. Ticket numbers never wrap (mono, `white-space: nowrap` on the link).

### F2. Record a reminder
1. In the queue, a row tagged `Reminder due · 6 d` shows **Reminder sent** (secondary, `iconStart="check"`) in the
   Action column. The lead first sends the reminder by email or phone, outside the app.
2. Pressing it sets `loading` on the button (prevents double submit) and POSTs `/api/tickets/<id>/reminder`.
3. On success, a toast (success) says "Reminder recorded. Next one in 3 business days." `router.refresh()` runs.
   The row loses its reminder reason and leaves the queue if it had no other reason.
4. On error, a toast (danger) shows "Reminder not recorded" with the API message. The button returns to idle and the
   row stays.
5. Focus after success: the button no longer exists, so focus moves to the **ticket link of the next row**, or to
   the **All** chip if the queue is now empty. It is never lost to `<body>`.
6. Undo: none. The action is non-destructive and only stamps `lastReminderAt`. If mis-clicks become a problem, add
   an Undo in the toast backed by a DELETE endpoint (not in scope).

### F3. Who gets the next ticket (dispatcher, secondary)
1. Read R2. The top row is the engineer with the fewest open tickets.
2. Optionally open that engineer's open tickets (count link → `/tickets?ids=`).
3. The assignment itself happens on the ticket page or in a future Dispatching page (out of scope).

Unhappy: **no active engineers** → R2 shows `EmptyState` (no pattern, small) "No active engineers", with a link
"Manage users" → `/admin/users`.

### F4. Closing tonight (glance)
1. R3 lists the tickets. If one looks wrong, open it (the reopen action lives on the ticket page).
2. With more than 8 tickets, the first 8 show, followed by `Link` "+N more" → `/tickets?ids=<all closing ids>`.
3. With 0 tickets, R3 is not rendered, and "no reopen window closes tonight" joins R1's Clear line.

---

## 5. State matrix

| Component | Loading | Empty / zero | Error | Success (normal) | Partial | Many | First run |
|---|---|---|---|---|---|---|---|
| R0 Refresh line | `Spinner` "Refreshing" in place of the icon | – | toast, stale time stays visible | `Updated 09:43 · 2 min ago` ⟳ | – | – | – |
| R1 chip row | skeleton chips | chip hidden when its count is 0. With the queue fully empty, the chip row is hidden | page-level Alert | `All 17` · `Urgent 3` · `Not started 15` | only non-zero chips render (e.g. `All 4` · `Reminder due 4`) | counts unchanged | same as empty |
| R1 Age line | skeleton line | a 0 bucket is plain muted "0" (no link). If all three are 0, the line is hidden | – | `0–1 day 0 · 2–3 days 14 · [Over 3 days 4]` | the 3+ bucket at 0 is plain "0", not a chip | – | hidden |
| R1 Clear line | – | lists every zero category, e.g. `Clear: Inbox empty · no urgent ticket waiting · no reminder due · no L2 return to answer · no reopen window closes tonight` | – | hidden when nothing is zero | `Clear: no reminder due · no L2 return to answer` | – | – |
| R1 queue table | 8 skeleton rows | **All clear** `EmptyState` (`pattern={false}`, `icon="check"`, h3): "Nothing needs action" + "Checked at 09:43: every ticket is started, none is over 3 business days, no reminder or L2 answer is due." The Age line stays above it when 0–1 / 2–3 buckets are non-zero. | page-level Alert | rows by severity | Action column hidden when no visible row has the reminder reason | first 25 + "Show N more" | same as all clear |
| R1 Reminder sent | `Button loading` | – | danger toast, row stays | success toast + refresh; row updates/leaves | – | – | – |
| R2 Who has room | skeleton 6 rows | `EmptyState` "No active engineers" + link | page-level Alert | ascending, High load pills | engineers with 0 open show "0" (plain) | all rows (5–8 expected) | same as empty |
| R3 Closing tonight | skeleton 3 rows | block not rendered → phrase in the Clear line | page-level Alert | compact list | – | 8 + "+N more" link | not rendered |
| Whole tab | `loading.tsx` skeleton | – | `Alert` danger + Try again, the other tabs work | – | – | – | – |

The Clear-line phrase for each category: notStarted 0 → "Inbox empty", urgent 0 → "no urgent ticket waiting",
reminder 0 → "no reminder due", returned 0 → "no L2 return to answer", closing 0 → "no reopen window closes tonight".
(Old = 0 is already visible as "0" in the Age line, so it is not repeated.) Rendering: `StatusPill tone="success"`
"Clear" followed by the phrases in `body-sm`, ink-muted, separated by " · ".

---

## 6. Wireframes

### DESKTOP 1440 · Daily operations (data from the 14/12 screenshot)
```
┌ side nav ┬──────────────────────────────────────────────────────────────────────────────────────────────────────┐
│          │ H1 Internal dashboard                                                                                │
│          │ Operational metrics overview — admin access only                                                     │
│          │ [Daily operations]  General  Performance  Escalations  Partners  Engineers                          │
│          │ ──────────────────────────────────────────────────────────────────────────────────────────────────── │
│          │                                                                 Updated 09:43 · 2 min ago  [⟳]  R0  │
│          │ ┌ H2 Needs action today ─────────────────────────── [ⓘ] ┐  ┌ H2 Who has room ─────────────────┐ R2 │
│          │ │ Why  (●All 17) (Urgent 3) (Not started 15)            │  │ Fewest open first · team average │    │
│          │ │ Age  0–1 day 0 · 2–3 days 1̲4̲ · (Over 3 days 4)         │  │ 3.7 · High load above 5.5        │    │
│          │ │ ✓Clear  no reminder due · no L2 return to answer      │  │ Engineer                    Open │    │
│          │ │ ───────────────────────────────────────────────────── │  │ Morad ELferdousy               0 │    │
│          │ │ Ticket   Partner / topic    Owner        Why      Age │  │ Admin                          1̲ │    │
│          │ │ #31905̲   UNIT-T             Abdellah     [✕Urgent·    │  │ zafivavaly mahaligny durnaud   2̲ │    │
│          │ │          Duct / Cable Ops   EL Bahli      overdue]  3d│  │ Mohamed amin HAJJOUM           3̲ │    │
│          │ │                                          [Not started]│  │ Abdellah EL Bahli [High load]  7̲ │    │
│          │ │ #70072̲   ALPHATELECOM       Issam        [✕Urgent·    │  │ Issam El-farissi  [High load]  9̲ │    │
│          │ │          App / System err   El-farissi    overdue]  2d│  └──────────────────────────────────┘    │
│          │ │                                          [Not started]│  ┌ H2 Closing for good tonight (5) ─┐ R3 │
│          │ │ #000005̲  ALPHATELECOM       Admin        [✕Urgent·…]2d│  │ #80092̲ · ZTE     Younesse A.O.   │    │
│          │ │ #31898̲   YUNGO              Abdellah     [Over 3 days]│  │ #90032̲ · BESIX   Mohamed a. H.   │    │
│          │ │          Export / Schemes   EL Bahli                6d│  │ #31901̲ · HETA    Abdellah E.B.   │    │
│          │ │ #90024̲   EQUANS             Mohamed      [Over 3 days]│  │ #90034̲ · CIRCET  Mohamed a. H.   │    │
│          │ │          Sheath / Cable     HAJJOUM                 5d│  │ #31902̲ · EQUANS  Abdellah E.B.   │    │
│          │ │ #90030̲   FIFTHNET · Other   Issam        [Over 3 days]│  └──────────────────────────────────┘    │
│          │ │                                          [Not started]4d                                           │
│          │ │ #31903̲   HETA · YAML…       Abdellah     [Over 3 d][NS]4d                                          │
│          │ │ #90035̲   UNIT-T · Other     Mohamed      [Not started]3d                                           │
│          │ │ … 9 more rows (17 total, under the 25 cut-off, so no "Show more")                                  │
│          │ └───────────────────────────────────────────────────────┘                                           │
└──────────┴──────────────────────────────────────────────────────────────────────────────────────────────────────┘
Grid ≥1280: [ R1 col-span-8 ][ R2+R3 col-span-4, stacked, gap 24 ]. 1024–1279: R1 full width, then R2 | R3 side by side.
(●) = selected filter chip (aria-pressed). Underlined = link. [ ] in Why = StatusPill (icon + word).
Action column (Reminder sent) appears between Why and Age only when a visible row has the reminder reason:
│ #41020̲  CIRCET · Splicing  Issam  [⏱Reminder due · 6 d]  [✓ Reminder sent]  9d │
EMPTY (all clear): chip row hidden; Age line kept if non-zero; EmptyState "Nothing needs action" + checked-at sentence.
```

### MOBILE 390 · Daily operations
```
┌──────────────────────────────────────┐
│ ≡  TicketFlow | L1 Support      (👤) │
│ H1 Internal dashboard                │
│ [Daily operations] General  Perf… ›  │
│          Updated 09:43 · 2 min ago ⟳ │ R0
│ ┌ H2 Needs action today        [ⓘ] ┐ │ R1
│ │ (●All 17) (Urgent 3)             │ │ chips wrap
│ │ (Not started 15)                 │ │
│ │ Age 0–1 d 0 · 2–3 d 1̲4̲           │ │
│ │     (Over 3 days 4)              │ │
│ │ ✓Clear no reminder due ·         │ │
│ │   no L2 return to answer         │ │
│ │ ──────────────────────────────── │ │
│ │ #31905̲ · UNIT-T             3 d  │ │ ListItem: title = number · partner,
│ │ Abdellah EL Bahli · Duct / Cable │ │   meta = age (mono); description =
│ │ [✕Urgent · overdue][Not started] │ │   owner · topic, then tags
│ │ ──────────────────────────────── │ │
│ │ #70072̲ · ALPHATELECOM       2 d  │ │
│ │ Issam El-farissi · App / System  │ │
│ │ [✕Urgent · overdue][Not started] │ │
│ │ ──────────────────────────────── │ │
│ │ #41020̲ · CIRCET             9 d  │ │
│ │ Issam El-farissi · Splicing      │ │
│ │ [⏱Reminder due · 6 d]            │ │
│ │                [✓ Reminder sent] │ │ actions slot (separate from row link)
│ │ … rows …                         │ │
│ └──────────────────────────────────┘ │
│ ┌ H2 Who has room ─────────────────┐ │ R2 (Table, 2 cols, fits)
│ │ Fewest open first · avg 3.7 ·    │ │
│ │ High load above 5.5              │ │
│ │ Morad ELferdousy             0   │ │
│ │ Admin                        1̲   │ │
│ │ …                                │ │
│ │ Issam El-farissi [High load] 9̲   │ │
│ └──────────────────────────────────┘ │
│ ┌ H2 Closing for good tonight (5) ─┐ │ R3
│ │ #80092̲ · ZTE    Younesse A. O.   │ │
│ │ …                                │ │
│ └──────────────────────────────────┘ │
└──────────────────────────────────────┘
No horizontal scroll anywhere. The queue switches from Table (≥ md) to List (< md). One of them is rendered via
`hidden md:block` / `md:hidden` (display:none, so the hidden copy is out of the tab order and the a11y tree).
```

### Content priority (where the eye goes first)
1. R1 chip row: the counts answer "how much and of what" (top-left, F-scan start).
2. The first R1 rows, the only red on the page (`Urgent · overdue`, Von Restorff).
3. The Owner column on those rows ("by whom").
4. R2's top row ("who has room").
5. Age line, Clear line, R3 (quiet, ink-muted or plain).
6. R0 freshness (top right, small).

---

## 7. Interaction specs

### Tab order (DOM order = visual order; side panel after the queue)
R0 Refresh → R1 ⓘ "How this is counted" → chips (All, Urgent, Not started, … , then the Age line: `14` link, `Over 3 days`
chip) → queue rows (per row: ticket link, then Reminder sent if present) → "Show N more" → R2 count links →
R3 ticket links → "+N more".

### Filter chips (R1)
- Component: one controlled state `filter: 'all' | QueueReason`, rendered as DS `Tag` filter chips (`selected` +
  `onSelectedChange`, which renders a toggle button with `aria-pressed`) inside a `TagGroup label="Filter the
  queue" labelHidden`. The Why chips and the Over-3-days chip in the Age line belong to **the same single
  selection**. They are laid out in two rows because the age chip sits inside the distribution.
- Chip content: `Urgent <span class="font-mono">3</span><span class="sr-only"> tickets</span>`. `Tag` has no label
  prop, so the accessible name comes from its children and reads "Urgent 3 tickets".
- Each chip is its own tab stop. **Enter/Space** toggles it. Pressing the selected chip again selects **All**, so one
  chip is always active.
- Filtering is instant and client-side (no network). Focus stays on the chip. A visually hidden `aria-live="polite"`
  region announces "Showing 3 of 17 tickets: Urgent."
- The selection is kept in `?reason=` (§3) and survives Refresh. It falls back to All when the reason drops to 0.

### Queue rows
- Desktop `Table density="compact"` (cells grow to 2 lines). The first cell is a real `Link` (mono) to
  `/tickets/<id>`. `onRowClick` also navigates, as a mouse-only convenience. Clicks on the Reminder sent button
  `stopPropagation()`.
- Mobile `List` + `ListItem href` (whole row is the link) with `actions` = Reminder sent (DS keeps the two separate).
- No sorting controls: the order is the point (severity first). A one-line `caption` on the table says "Most pressing
  first."
- The column headers are plain text: Ticket · Partner / topic · Owner · Why · (Action) · Age (business days). No
  tooltips; definitions live in the single "How this is counted" popover.

### Age line
- `0–1 day 0` / `2–3 days 14`: the count is a DS `Link` to `/tickets?ids=<bucket ids>`, with visible text "14" and
  sr-only text " tickets aged 2–3 business days, open in the ticket list". At 0 it is plain muted text, not a link.
- `Over 3 days 4`: a filter chip (see above).

### Reminder sent
See F2. No confirm dialog: the action is non-destructive and frequent, so a confirm would be friction for no safety
gain (Norman). `loading` prevents double submit. Feedback comes as a toast (announced) and the row changing. Focus moves
to the next row's link.

### "How this is counted" (the only ⓘ)
`IconButton icon="info" variant="ghost" size="sm" label="How this is counted"` → `Popover title="How this is counted"
width={360}`. It holds a short definition list, one entry per reason plus Age, using the existing `metric-definitions.ts`
texts with the current Settings values, and a `Link` "Change thresholds in Settings" → `/admin/settings`. **Esc** or a
press outside closes it, and focus returns to the trigger (DS behaviour).

### Who has room
A `Table density="compact"` with two columns: Engineer (name + optional `StatusPill tone="warning"` "High load") and
Open (right-aligned, mono, `Link` to `/tickets?ids=` when > 0). Its `caption` reads "Fewest open first · team average 3.7 ·
High load above 5.5". No row click.

### Closing for good tonight
`List density="compact"` inside the Card. `ListItem title={<mono>#80092</mono> · ZTE}`, `meta` = owner, `href` =
ticket. At most 8 items, then a `Link` "+N more".

### Drag, destructive, AI
- No drag interactions (WCAG 2.5.7 n/a).
- No destructive actions on the page.
- No AI features (EU AI Act n/a).

### Feedback locations (Norman)
Filter → the list and the live region. Reminder → the button spinner, then a toast, then the row. Refresh → the icon spinner,
then the relative time resets to "just now".

### Target sizes
Chips `size="md"` (32 px). Reminder sent `size="sm"` (32 px). Links are inline text inside rows ≥ 32 px tall
(WCAG 2.5.8 ≥ 24 px met).

---

## 8. Data / loader changes (precise)

1. **`daily/types.ts`: add the merged queue**
   ```ts
   export type QueueReason = 'urgent' | 'returned' | 'old' | 'reminder' | 'notStarted'
   export interface QueueTicket extends TicketRef {
     status: string
     receivedAt: string            // ISO
     ageDays: number               // business days since received (same basis as aging)
     waitingHours: number          // shown when ageDays === 0
     reasons: QueueReason[]        // ordered by severity rank
     rank: number                  // best (lowest) rank of the row, 0..6 (table in §2)
     urgentOverdue: boolean        // meaningful only with 'urgent'
     reminder: { waitingDays: number; lastReminderAt: string | null } | null
     returned: { daysSince: number; flagged: boolean } | null
   }
   export interface QueueSection {
     tickets: QueueTicket[]                   // sorted: rank, receivedAt asc, ticketNumber
     counts: Record<QueueReason, number>      // tickets carrying each reason (chips)
   }
   ```
   `DailyOpsData` becomes `{ generatedAt, settings, queue, aging: { buckets }, workload, closing }`.
   `notStarted`, `urgent`, `reminders` and `returned` become internal inputs (keep their `shape*` functions and tests).
   `aging.oldest` / `oldestLabel` are dropped (they are now `reason: 'old'`). `aging.buckets[].ticketIds` stays
   (used by the 0–1 / 2–3 links).
2. **`getDailyOpsData.ts`: new pure `buildQueue(raw, sections, now)`**. Key by ticket id. Union of reasons from
   `urgent.tickets`, `notStarted.tickets`, `aging.buckets[2].ticketIds`, `reminders.tickets`, `returned.tickets`.
   Compute `ageDays`/`waitingHours` with the existing `waitingTime(receivedOf(t), now)` for every row, including
   reminder/returned rows, which lack them today. Unit-test the dedupe with #31905 (urgent + not started → 1 row, 2 reasons).
3. **Workload**: sort ascending (`open` asc, then name) and add `highLoad: boolean` per row plus `highLoadAbove: number`
   (average × 1.5, one decimal) on the section. The 150 % rule moves from `DailyOpsTab.tsx` to the server.
4. **`page.tsx`**: wrap `getDailyOpsData()` in try/catch → `dailyOps: DailyOpsData | { error: true }`. The client shows the
   tab with the Alert instead of silently falling back to General or crashing the page.
5. **New `internal-dashboard/loading.tsx`**: skeleton shaped like §6.
6. **Delete from the tab**: `SummaryStrip`, `SectionCard`, `UrgentSectionView`, `AgingSectionView`, `RemindersSectionView`,
   `ReturnedSectionView`, `ClosingSectionView`, the local `NotStartedSection`/`WorkloadSection`, all `Drilldown`
   imports, 7 of 8 `MetricInfo` uses, and `SECTION_IDS` anchors. `ReminderSentButton.tsx` is kept as is, plus an
   `onDone` callback for the focus move in F2.5.
7. **`InternalDashboardClient`** (optional, §3): read and write `?reason=` for the queue filter.

## 9. Open questions (carry to the lead; none block the build)
1. Does owner "Admin" mean unassigned? If yes, render it as "Unassigned" and rank it with the urgent rows.
2. Is 3 business days "at risk" or "breached"? Today "Over 3 days" starts at 4. If day 3 is already late, lower
   `agingEdgeHigh` in Settings; no design change is needed.
3. Keep the per-status split in Who has room? Dropped pending usability test #3.
