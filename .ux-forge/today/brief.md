# Brief — Today tab (Dashboard → Today), redesign

**Mode:** department (requested). Page: `/dashboard` (Today tab; the Trends tab is out of scope).
Code today: `src/app/(app)/dashboard/page.tsx`, `today/TodayView.tsx`, `today/TodayTables.tsx`, `today/AlertStack.tsx`,
`today/getTodayData.ts`, `today/types.ts`, `HeaderActions.tsx` (export + new ticket), `DashboardViewBar.tsx`.

## Request (user's words, interpreted)
"Redesign the Today tab to be decision-oriented, get rid of redundant information; structured and polished."
Decisions taken with the user (2026-12-16):
1. **Two audiences, two jobs:**
   - **Engineer (role ENGINEER):** "what do I need to do today" — a personal, decision-oriented action page about their own tickets.
   - **Admin / team lead (role ADMIN):** "what should the team do today" — a **statistical page with charts** about the team's
     situation today. It must NOT duplicate the action lists of **Daily operations** (now the first tab of the Tickets page,
     `/tickets?view=daily`, admin-only: triage bands of tickets needing action, who has room, closing tonight). Admin Today
     shows the numbers/charts that explain the day and links to Daily operations for the ticket lists.
   - The current Team/Mine switch is therefore replaced by role-based content (confirm in IA whether admins still need "mine").
2. **L2 on Today:** only what needs action (tickets back from L2 to answer; L2 tickets missing a Jira link). Drop the L2 charts,
   the long L2 table and the Jira filters (the admin Escalations tab of the internal dashboard has the L2 analytics).

## Hard rules (from the user, standing)
- No side drawers anywhere. No redundant information or UI (a number shown once; no count button that opens the list already
  on screen; no tiles repeating the section below; no empty tables with headers).
- M.Design design system only (`@mdesign-solutions/ui`, `design-system/MASTER.md`); do not modify the package; tokens only.
- Business days, Belgian holidays; thresholds from Admin → Settings (`src/lib/dashboard-settings*`).

## Current state (rejected) — screenshots
`screenshots/before-admin/1440-light.png` (team view, ~3,950 px) · `before-admin/390-light.png` ·
`screenshots/before-engineer/1440-light.png` (mine view, ~3,600 px, engineer with most open tickets).
Director's diagnosis:
1. Alert banner carousel repeats the KPI tiles; KPI tiles repeat the sections below; each section repeats its count.
2. "On hold" shows 8 reason tiles, mostly 0, then the same tickets in a table.
3. A full L2 analytics block (3 charts, 218-row paginated table, Jira filter chips) on a "today" page.
4. Cards nested in cards with duplicate titles ("Reminders due today" → "Reminders due today").
5. Empty sections keep table headers ("No reminders due today").
6. No decision hierarchy: ~10 equal-weight blocks.

## Data available (reuse, don't invent)
- `getTodayData({ scope: 'team' | 'mine', viewerId })` — not-started, on hold (+ reasons, reminders), L2 (open, ages, topics,
  weekly flow, missing Jira), aging buckets, oldest, workload, back from L2, closing today, alerts. See `today/types.ts`.
- `getDailyOpsData()` (`src/app/(app)/tickets/daily/`) — merged action queue (each ticket once, reasons, rank), bands logic
  (`bands.ts`), workload (fewest first, high load), closing tonight. Team-wide; a `mine` filter would be a small addition.
- `getReportFigures()` (`src/lib/report-figures.server.ts`) — received / solved / completion / resolution time per period and
  per Mon–Fri week (12 weeks), backlog at each Friday, completion split; ticket ids for every count.
- Settings thresholds; metric definitions `src/lib/metric-definitions.ts`; DS charts: BarChart, LineChart, DonutChart, Sparkline,
  Stat, ProgressBar (no annotations/click handlers on charts — numbers must be clickable elsewhere, as links to `/tickets?ids=`).

## Primary success actions
- Engineer: in < 30 s knows which of *their* tickets to do first, and opens it (or records a reminder).
- Admin: in < 60 s understands how today/this week is going for the team (demand vs throughput, backlog direction, where it is
  stuck, promise at risk, load balance) and jumps to Daily operations or a filtered list to act.

## Assumptions
- 5–8 engineers; an engineer has ~0–15 open tickets; admins also own a few tickets.
- Desktop first (1440), must work at 390 and in dark mode.
- Export and New ticket actions on the view bar stay (HeaderActions).
