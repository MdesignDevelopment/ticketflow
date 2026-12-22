# Research & strategy: TicketFlow Dashboard > Today (LLD Support)

Note: KIT files (protocol.md, process.md, principles.md) were unreadable (outside the allowed working directory), so this uses the brief, the two "before" screenshots and general knowledge of the category. No web search was used; the conventions below come from memory, not fresh sources.

## Users

**Primary A: Engineer (role ENGINEER).** One of 5-8 L1 LLD support engineers. Opens the app at the start of the shift, then returns between tickets. Desktop first (1440), occasionally phone. Owns 0-15 open tickets. Expert in the domain, a novice in nothing here, so no explanations or onboarding copy. Needs a short list, a clear order, and one click into the ticket. Accessibility: keyboard and screen reader, WCAG AA contrast in light and dark, status never colour-only (the EAA applies to this tool only indirectly, but the DS already targets AA).

**Primary B: Admin / team lead (role ADMIN).** One or two people. Opens it a few times a day: morning for the plan, midday to check, late afternoon for the closing view. Reads, decides, then leaves for Daily operations or a filtered list. Also owns a few tickets (see the open question under Scope). Wants a 60-second read, not a workspace.

**Secondary:** the director (the brief's "Director's diagnosis") glances at it in meetings. They are served by B's page, not by a third view.

## Jobs to be done

Engineer
- E1. When I start my day, I want to see my tickets in the order I should work them, so I can start on the right one without sorting a list myself.
- E2. When a partner or L2 has answered, I want it to surface above everything else, so I reply today and the ticket doesn't go stale (back from L2 is a hard "answer today").
- E3. When I put something on hold, I want to know when it needs my attention again (reminder due, reason missing), so nothing sits forgotten.
- E4. When one of my escalated tickets has no Jira link, I want a clear prompt, so L2 can pick it up.
- E5. When I have nothing urgent, I want the page to say so plainly, so I can take the next unassigned ticket (link to the Tickets queue) rather than hunt.

Admin / team lead
- A1. When the day starts, I want to know if the team can keep the 3-business-day promise today, so I can rebalance or call for help before it slips.
- A2. When I look mid-day, I want to see whether we are keeping up (received vs solved, backlog direction), so I know if this is a bad day or a bad week.
- A3. When I see risk, I want to see where it sits (age, stuck on hold, with L2, unassigned/not started), so I choose the right lever.
- A4. When load looks uneven, I want to see it across engineers without a ranking game, so I can reassign. (The list of who to give tickets to lives in Daily operations.)
- A5. When I know what is wrong, I want one click to the exact ticket list (`/tickets?ids=` or Daily operations), so I can act.

## Success

| Screen | One success action | Outcome | Measure |
|---|---|---|---|
| Engineer Today | Open the first ticket on the list (or record a reminder / set an on-hold reason) | Tickets move before they age past 3 business days; urgent picked up the same day | Time from page load to first ticket click (target < 30 s); share of sessions that end in a ticket open; urgent not-picked-up age at 12:00 |
| Admin Today | Click through from a number/chart to Daily operations or a filtered list, or decide "no action" in < 60 s | Promise kept; backlog not growing; load balanced | Time on page (shorter is better, < 60 s); click-through rate to Daily ops; count of tickets > 3 business days at close of day; backlog at Friday (from `getReportFigures`) |

Instrumentation is new (flag as later): there are no event names listed in the brief, so add them in the build, not as a new data source.

## Scope

### Engineer page (personal, scope = mine)
In, ordered by decision priority, each ticket appears once:
1. **Today's list** (the hero): my tickets that need action, ranked. Ranking reasons, shown as one chip per ticket (not separate blocks): urgent same-day rule, back from L2 (answer today), reminder due today, older than 3 business days or close to it, not started. Row = ticket, partner, topic, age, reason chip. Link to ticket.
2. **Needs a fix from me** (only when non-empty): on hold without a reason; L2 ticket missing a Jira link. These are chips in the same list, or a compact second group; do not make 8 reason tiles.
3. **Closing today** (reopen window ends): only when mine and non-empty. It is information, not an action, so keep it as a one-line footer or fold into a chip. Weak case; candidate to cut.
4. **Header sentence** instead of KPI tiles: "3 to do today, 1 urgent". The count appears once.
5. Empty state: one sentence plus a link to unassigned tickets. No table headers when empty.

Out: age chart, oldest-tickets table, on-hold reason tiles, L2 charts and table, Jira filters, team workload, alert carousel.

### Admin page (team statistics, charts, not action lists)
In (each answers one decision):
- **Promise health, single number set at top:** tickets past 3 business days (and urgent not picked up) as a headline stat with a link to the list. This is the only "alert", and it replaces the carousel. Number, not chart.
- **Demand vs throughput, today and this week:** received vs solved per Mon-Fri week over 12 weeks (`getReportFigures`), as a bar or line chart. Answers "are we keeping up". Chart earns its place because it is a trend/comparison.
- **Backlog direction:** backlog at each Friday (12 weeks), Sparkline or LineChart, next to or combined with the previous chart. One chart showing both received/solved and backlog, or two small ones; decide in IA, but do not show the same numbers twice.
- **Age profile of open tickets:** 3 buckets (0-1, 1-3, 3+ days) as a single stacked bar or ProgressBar-style strip. It shows where risk sits. Numbers link to the filtered list. A full bar chart for 3 values is overkill.
- **Where it is stuck:** one composition of open tickets by state: not started / in progress / on hold / with L2. Donut or stacked strip. Includes on-hold counted by state only; the reasons breakdown is dropped unless "reason not set" is high (that is a data hygiene count, 1 number with link).
- **Load balance:** one bar per engineer, open ticket count, with the high-load threshold from Settings as a reference. Neutral wording: no "lowest" badge, no ranking by speed or solved. Link to Daily operations for "who has room".
- **Handoff counts only:** "back from L2: N" and "L2 without Jira link: N" as two numbers, each linked. No L2 charts or table.

Out: the action queue and triage bands (Daily operations); closing tonight (Daily operations); the 218-row L2 table; L2 age/topic/flow charts (Internal dashboard > Escalations); resolution-time and completion trends (Trends tab) unless a single number is needed for context; per-engineer solved counts; alert carousel; the "oldest open tickets" table (it is an action list; belongs in Daily operations).

### Where the system absorbs complexity [Tesler]
- Ranking: the system orders each engineer's list; they never sort or filter.
- One reason chip per ticket, picked by priority, instead of making the engineer read several flags.
- Thresholds come from Settings; business days and Belgian holidays are computed, never shown as maths.
- Role decides the page; no Team/Mine toggle. Open question for IA: do admins need "mine"? Recommendation: no toggle. Admin sees a single line in the stat area, "Your tickets: N needing action", linked to the engineer-style list under Tickets (`mine` filter is a small addition to `getDailyOpsData`). Avoid duplicating the engineer page inside the admin page.

### Chart vs number vs nothing

| Signal | Treatment | Why |
|---|---|---|
| Past promise (> 3 business days) | Big number + link | Single threshold decision, act now |
| Urgent not picked up | Big number + link; surface only if > 0 | Same-day rule; zero needs no space |
| Received vs solved per week | Chart (12 weeks) | Comparison across time |
| Backlog at Fridays | Chart or sparkline | Direction matters, not value |
| Age buckets (3 values) | Stacked strip or numbers | Three values do not need axes |
| State composition | Strip or donut | Part-to-whole |
| Load per engineer | Bar chart with threshold | Comparison; supports reassign |
| On-hold reasons (8 types) | Nothing; except "reason not set" as a number | Mostly 0; no decision |
| Back from L2 | Number + link; hidden at 0 | Action |
| L2 missing Jira | Number + link; hidden at 0 | Action |
| L2 open total (218) | Nothing on Today | Chronic, not today's decision; lives in Escalations |
| Closing today | Nothing on admin (Daily ops has it); chip or footer for engineer | |
| Reminders due | Engineer chip; admin nothing | Personal |

Rule: zero-value items are hidden, not shown as "0" or an empty table. Where a "0" is the good news (e.g. nothing past promise), show a single positive status line instead.

## Category conventions

Based on prior knowledge of Zendesk, Freshdesk, Linear and PagerDuty (not freshly verified):
- **Agent home (Zendesk "views" / Freshdesk "My tickets" / Linear "My issues"):** a ranked list of my work is the page; counts live in the view names, not in tiles. Keep: list-first, one row per ticket, status/priority chip, click opens the ticket. Linear's "My issues" groups by status and is calm when empty.
- **Supervisor dashboards (Zendesk Explore, Freshdesk Analytics):** a top row of 3-5 KPIs (backlog, first reply time, solved), then trend charts (created vs solved, backlog over time), then agent load table. Keep: created vs solved and backlog trend; a load-per-agent view. Differentiate: drop vanity KPIs (CSAT, averages) and make every number a link to a list.
- **PagerDuty:** a personal "on-call/incidents assigned to me" list; urgency colour reserved for the actionable; team view shows load and who is on. Keep: reserve the red/urgent colour for what needs action now; ack-based ownership of urgent items.
- Jakob: users will expect "created vs solved" wording or the equivalent ("Received / Solved" is already in `getReportFigures`; use the team's vocabulary, not Zendesk's).
- Opening to differentiate: this team has a clear 3-business-day promise and a same-day urgent rule. Few tools put that promise on the home screen as the primary health signal. Make it the headline.

## Risks & regulatory flags

- **Value:** the admin page is a duplicate of Daily operations or Trends in disguise. Mitigation: a strict test per element ("which decision, and where is the list?"). Anything that is a list goes to Daily ops; anything that is a long-range trend goes to Trends.
- **Usability:** ranking logic unclear to engineers, who then distrust it. Show the reason chip on every ticket. Admin charts without annotations (DS has no click handlers): numbers beside charts must carry the links.
- **Feasibility:** `getTodayData` mine/team scope and `getDailyOpsData` bands logic are separate sources; the engineer ranking should reuse the bands/rank logic to avoid two definitions of "needs action". Charts are limited to the DS set. 12-week figures exist; "today" received/solved needs checking in `getReportFigures` (a daily slice may be new = later).
- **Viability:** none significant; internal tool.
- **Vanity metrics:** total L2 open (218), averages, totals without a threshold. Cut.
- **Chart junk:** 3-bar charts, donuts with 2 slices, "Show data" toggles on trivial charts.
- **Alert fatigue:** the current carousel plus red tiles repeating the same counts. One alert location only, and only when > 0.
- **Duplication:** Today vs Daily ops (lists), vs Trends (history), vs Internal dashboard (L2 analytics). Keep a boundary table in the IA doc.
- **Per-person shaming:** admin load chart shows open count, not speed or solved; no rankings, no "lowest" badges, no individual colour-coding of "slow". Engineers should not see colleagues' numbers on their own page. Load chart is presented as capacity, not performance. Check with the team lead before shipping.
- **Regulatory:** GDPR/works-council angle on per-employee metrics (employee monitoring in the EU; Belgium has collective-agreement rules on monitoring). Keep per-engineer data to ticket load, which is already visible in current UI. No AI features, so no AI Act disclosure. No consent/subscription flows, so DSA/deceptive patterns do not apply. Accessibility: charts need text alternatives (numbers adjacent, "Show data" equivalent) and colour-independent encodings.
- "Later" (new data, not in the brief): daily received/solved for today only, first-response time, per-engineer solved counts, SLA breach history, event instrumentation. Do not build now.

## Assumptions to validate

1. **The ranking matches how engineers actually prioritise.** Think-aloud (3 engineers): "It is 9:00. Show me what you would work on first, and tell me why." Watch for: do they follow the order, do they re-sort mentally, do they understand the reason chip, do they miss something they expected (e.g. waiting partner replies).
2. **The admin can judge "how is the team's day going" in under 60 seconds without the ticket lists.** Think-aloud (the lead plus 2 others who step in, e.g. the director): "Tell me whether the team is OK today and what you would do next." Watch for: which number they look at first, whether they find the promise-at-risk figure, whether they reach for something we removed, and whether the click-through to Daily ops feels natural.
3. **Removing L2 analytics and on-hold reasons from Today does not hurt.** Task (3 people, both roles): "A partner calls about a ticket stuck with L2. Find out what is going on." Watch whether they find Escalations/ticket detail unaided, or go back to Today looking for it.
4. (Optional) **Load chart read as capacity, not blame.** Show the load chart to 3 engineers, ask: "What do you think this is for?" Watch for discomfort.
