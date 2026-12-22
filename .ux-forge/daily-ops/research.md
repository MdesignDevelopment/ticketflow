# Research & strategy: Daily operations (TicketFlow admin internal dashboard)

Method note: the kit files (`KIT/protocol.md`, `reference/*.md`) sit outside the allowed working directories and could not be read. This follows the brief's output format and uses the principles named in the task (Jakob, Tesler, Inspired's four risks). Category conventions come from my knowledge of Zendesk, Linear, PagerDuty, Intercom and Front. I did no web search, so none of it is verified against live products. Findings about the current page come from `brief.md`, `daily/types.ts` and the 1440 light screenshot.

## Users

**Primary: the LLD support team lead (role ADMIN).**
- Opens the page first thing every morning, then 2-4 more times a day. It is a glance-and-leave page, not a place to work.
- Desktop first (1440), usually with the ticket page one click away. Must stay usable at 390 for a quick phone check.
- Expert in the domain and fluent in the vocabulary: partners, L2, on hold, reopen window, business days. Needs no onboarding copy and no tooltips on every card (the current "i" icons on every section are noise for this user).
- Accessibility: the team is in the EU, so EAA applies. Status must never rely on colour alone (always icon or text with colour), contrast must hold in light and dark, and everything must work by keyboard. Rows need real links.

**Secondary: the dispatcher** (who takes the next ticket). The "who has room" view serves them. A dedicated Dispatching page is out of scope.

**Not users of this page:** the ~5-8 engineers. They work from their own ticket list. This page must not become a per-engineer scoreboard, because the lead is the only audience (see Risks).

Context numbers: 10-30 actionable tickets on a typical morning, 5-8 engineers, a 3-business-day promise, and an urgent same-day rule.

Evidence from the "before" screenshot (2026-12-14 data): 15 not started, 3 urgent (all overdue), 4 older than 3 days, 0 reminders, 0 back from L2, 5 closing tonight. That is 15 distinct tickets of real work. The page showed ~26 ticket rows to display them.

## Jobs to be done

1. **Triage.** When I open TicketFlow in the morning, I want to see which tickets break or are about to break our promise (urgent not picked up, not started 3+ days, aging 3+), so I can get them moving before 10:00.
2. **Hand-off.** When I find a stalled ticket, I want to know who owns it and who has room, so I can ask the owner to start or reassign it to someone with capacity.
3. **Inbox check.** When the dispatcher says they are done, I want to confirm the Inbox is actually empty of unstarted tickets, so I know intake worked.
4. **Partner follow-up.** When a ticket has been waiting for partner input past the reminder threshold, I want to send the reminder and record it in one step, so the partner is chased and the ticket stops resurfacing.
5. **L2 returns.** When L2 sends a ticket back, I want to see it if it is still unanswered, so the partner gets an answer.
6. **Closing awareness.** When a reopen window ends tonight, I want a heads-up, so I can intervene if someone is about to reopen or a closure is wrong. This one is low urgency and informational.
7. **Reassurance.** When nothing is wrong, I want to see that fast ("All clear, checked 09:43"), so I can leave the page without hunting through empty sections.

## Success

**Success action for the page:** in under 60 seconds the lead identifies the tickets needing action and who owns each, then clicks through to a ticket (or presses "Reminder sent") and leaves.

Per key area:

| Area | One success action | Business outcome |
|---|---|---|
| Needs-action list (top of page, the bulk of the page) | Open a ticket from a row, or record a reminder | The 3-day promise and the same-day urgent rule are kept |
| Reminders (inside that list) | "Reminder sent" on the row | Partners are chased on time, fewer silent holds |
| Workload | Read who is above and below the team average | Tickets go to engineers with room, which reduces aging |
| Closing tonight / aging distribution | Glance only, no action | Awareness, no extra clicks |

**How to measure** (no new tracking needed beyond existing events):
- Time on page per visit: target a median under 60 seconds.
- Click-through to a ticket within the visit: target at least 70% of visits that show a non-empty list.
- Business outcome, from existing ticket data: number of tickets that reach 3+ business days not started, and overdue urgent count at 17:00. Both should trend down.
- Qualitative check: the lead can answer "what needs action, by whom?" without scrolling past the first screen at 1440.

## Scope

**In (page answers "what needs action today?", in this priority order):**
1. A single prioritized action list. Each ticket appears once, with reason tags that say why it is there (Urgent overdue; Not started N business days; Older than 3 days; Reminder due; Back from L2 unanswered). Columns: ticket, partner, topic, owner, age or waiting, reason. Sorted by severity, then oldest first. Group headers carry the counts, which replace the KPI strip.
2. Workload per engineer: open count, split by status, a team-average marker, and a "high load" flag (>150% of average, from existing data). One compact list or bar chart. This is the only place that shows per-engineer numbers.
3. Aging at a glance: one line showing the 0-1 / 2-3 / 3+ split as a single stacked bar with counts. The 3+ tickets themselves are already in the list.
4. Reopen windows ending tonight: a quiet secondary block, collapsed to a count when it has nothing worth reading.
5. Updated-at timestamp and Refresh.
6. "See all in Tickets" links per group using `/tickets?ids=a,b,c` (up to 300). This replaces every drawer and works only where it adds something the page doesn't already show (for example the full 3+ set, or a long reminders group).

**Out:**
- Side drawers (hard rule). Delete the Drilldown usage on this page.
- The 6-tile KPI strip, per-card count buttons ("3 urgent tickets waiting") and "Show tickets" links under every bucket. Counts appear once, in group headers.
- Separate tables for Urgent, Not started and the 3+ aging list. They repeat the same tickets (#31905 appeared three times).
- Full table headers and big empty states for empty groups. An empty group is omitted. A single "Nothing waiting on: partner reminders, L2 returns" line replaces them.
- Info-icon tooltips on every section. Definitions can live in the Settings page or one "How this is calculated" link (to `metric-definitions.ts` content) if needed.
- Inline status editing, reassignment, bulk actions (later, needs design and new write paths).
- Trend charts, SLA percentages, per-partner analytics. These belong on the General, Performance, Partners and Engineers tabs.
- The Dispatching page.

**Where the system absorbs complexity [Tesler]:**
- Deduping: the system merges the same ticket from multiple rules into one row with several reason tags, and ranks by the most severe reason. The lead never reconciles three lists.
- Business-day maths and Belgian holidays stay server-side. The page shows "3 business days", never dates to subtract. Use "Waiting 4h" for same-day items (data has `waitingHours`).
- Overdue vs not overdue urgent is decided by the system. The row says "Overdue" or "Due today", the lead sets no thresholds here.
- Empty and all-clear states are computed, not shown as boxes.
- Threshold values are shown only where they explain a flag (for example "Reminder due after 3 days"), as small helper text next to the group header.

**Proposed page structure (for the next plane, not a design):**
1. Header row: title context from the parent, "Updated 09:43", Refresh.
2. A one-line status summary: "7 tickets need action. 3 urgent overdue." (or "All clear"). This is text, not a tile strip.
3. Action list, grouped Urgent, then Overdue-promise (not started 3+ and aging 3+), then Not started (1-2 days), then Reminders, then L2 returns. Groups with zero tickets are not rendered.
4. Below or beside it at 1440: workload, aging bar, closing tonight.
5. At 390: the list becomes stacked ticket cards with the reason tag first. Workload stays below.

## Category conventions

What leading tools do, and what users will expect (Jakob's Law):

| Tool | Convention | Take for this page |
|---|---|---|
| Zendesk views (e.g. "Unassigned", "Pending >3 days") | One ticket per row; the view is a saved filter; counts sit in the view name, not in tiles; sort by oldest/priority; columns for requester, age, assignee | Keep: one row per ticket, age column, assignee column, sorted by severity |
| Linear Triage | A single inbox, one item per row, empty state is a short "Triage zero" message, actions are keyboard-first | Keep: a single list, a short all-clear message. Differentiate: we link to the ticket page instead of in-place actions |
| PagerDuty incidents | Triggered and Acknowledged are separate lists ordered by urgency; urgency is colour plus icon plus text; ownership shown on each row | Keep: severity ordering, owner visible, never colour alone |
| Intercom inbox | Left rail of views with counts; unassigned/mine/team splits; SLA timers on rows (waiting, overdue) | Keep: a waiting timer on the row. Differentiate: we show groups on one page instead of a rail, since 10-30 tickets fit on one screen |
| Front | Shared inbox with per-teammate assignment, a workload view with who is available | Keep: workload as a compact list with team average |
| Logistics control rooms | Exceptions-first ("only what is late"), green means nothing shown, a clear escalation order | Keep: exceptions-first, silent when fine |

Conventions to keep:
- Rows as the unit, with a link on the ticket number.
- Waiting time and an overdue marker on the row.
- Count in the group header, not repeated elsewhere.
- Severity expressed in text and icon plus the design system's token colours.
- Ticket number, partner and owner are the identifying columns (matches the current page, the lead already knows them).

Openings to differentiate:
- Exceptions-first: most helpdesk views list everything open. Ours lists only what needs action, plus tags saying why.
- Merge reason tags per ticket instead of one list per rule.
- The all-clear state is explicit and cheap, which tools rarely do well.

Sources: my knowledge of the products' documented behaviour. No live search done.

## Risks & regulatory flags

**Inspired's four risks:**
- **Value:** the lead may find even a clean page of little value if tickets are already visible in the Tickets list with filters. Mitigation: the page must beat a filtered list on one thing, the dedupe-and-reason view across rules, plus workload and reminders. If the lead keeps going to the Tickets list, the page failed.
- **Usability:** the biggest current failure. The main design risks:
  - *Priority clarity:* if everything looks equal, nothing is urgent. Only three visual levels: overdue/urgent (strong), promise at risk (medium), routine (plain).
  - *Duplication:* any ticket shown twice, or any count shown twice, is a defect.
  - *Empty-state noise:* empty groups show nothing. One summary line.
  - *Alert fatigue:* if 15 not-started tickets all look alarming, red stops meaning anything. Only escalate by rule: overdue urgent, 3+ days. Day 1-2 not-started rows stay neutral.
  - *The 3-day line:* "waiting 3 business days" is the promise. State clearly whether day 3 is "at risk" or "breached". This is a definition to confirm with the lead.
- **Feasibility:** low. All data is computed already. Merging the lists into one ticket-keyed structure can be done in `getDailyOpsData` or a pure client-side transform. Risk is moderate only if `/tickets?ids=` hits the 300 limit (not a real risk at 10-30 tickets).
- **Viability:** low. Internal tool. But removing the drawer app-wide is a separate piece of work. Do not leave dangling imports of `Drilldown` on this page.

**Other risks:**
- *Per-engineer shaming:* a visible high-load flag next to a name is sensitive. Keep it admin-only (already the case) and phrase it neutrally ("Above average"), not as a score.
- *Stale data:* a morning page opened for hours stays stale. Show "Updated 09:43" prominently and keep Refresh. A silent auto-refresh would reorder rows under the cursor, so avoid it.
- *The "Admin" owner:* tickets owned by "Admin" (for example #000005) probably mean unassigned. The page should label these ("Unassigned") if that is what it means. This needs confirmation, see below.
- *Mobile:* 7-column tables break at 390. Needs cards, not horizontal scroll.

**Regulatory flags:**
- **EAA accessibility (EU):** keyboard operation, visible focus, non-colour status cues, 4.5:1 contrast in both themes, accessible names on icon-only buttons, and a heading structure that matches the page order.
- **GDPR:** partner names and engineer names are business data, no new personal data collected. The "Reminder sent" action is already logged. No consent issue.
- **EU AI Act:** no AI feature on this page, so no disclosure needed. Do not add "AI suggested assignee" without revisiting this.
- **DSA / deceptive patterns:** not applicable to an internal tool.

## Assumptions to validate

Riskiest first. Each needs a 3-person think-aloud (the lead plus two other leads or senior engineers who understand the process), per Rocket Surgery.

1. **One merged list with reason tags is clearer than separate lists per rule.** Risk: the lead has the mental model of the 7 questions and may want them separated.
   - *Task:* "It's 09:00. Find what you would act on first, and tell me who you would talk to." Watch whether they scan tags or look for sections. Ask them to find the tickets that break the 3-day promise.
   - *Pass:* all three name the same first ticket within 30 seconds, and nobody asks "where is the urgent list?"
2. **Colour-based severity with only 3 levels is enough, and the 3-day rule is read the same way by everyone.**
   - *Task:* show a page with 15 tickets and ask "which of these are late, and which are about to be?"
   - *Pass:* they distinguish overdue from at risk correctly without explanation. If they disagree on what day 3 means, fix the definition first.
3. **Workload at a glance is enough to pick who gets the next ticket without drilling in.**
   - *Task:* "A new ticket arrived. Who would you give it to?" Observe whether they want the status split (not started / in progress / on hold) or just the open count and average.
   - *Pass:* a decision in under 15 seconds. If they want the split, keep it. If they ignore it, drop the columns.
4. **(Lower risk) Seeing only the count of tickets closing tonight is acceptable, and the lead will not ask to see the rows.** Task: "What happens to tickets closing tonight? What would you want to do?" Validates whether this block deserves space or just a link.

**Open questions to confirm with the lead before design starts:**
- Does "Admin" as the owner mean unassigned?
- At 3 business days not started, is the ticket "at risk" or already "breached"? (Affects the red/amber boundary.)
- Should "Reminder sent" remain the only inline action? (Assumed yes.)
- Is the Reopen windows block actionable at all? (If not, shrink it to a footer line.)

**Later, flagged as needing new data (not in scope now):** per-engineer capacity such as leave or part-time hours (for a truer "who has room"), an assignment action from the page, and a history of "what the lead did this morning" for handover.
