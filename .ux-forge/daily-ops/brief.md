# Brief — Daily operations (TicketFlow admin internal dashboard)

**Mode:** department (requested by the user).

## Request (in my words)
Re-architect and redesign, from scratch, the "Daily operations" tab of the admin internal dashboard
(`src/app/(app)/admin/internal-dashboard/daily/`). The user rejected the current design as disorganised,
illogical and redundant ("looks like a fresh graduate took on a big project").

## Hard rules from the user
- **No side drawers anywhere in the app.** The current drill-down drawer (`src/components/dashboard/Drilldown.tsx`)
  must not be used on this page (and will be removed app-wide later).
- **No redundant information or unnecessary UI.** Example rejected: a "3 urgent tickets waiting" button that opens a
  drawer showing the table already displayed under it.
- Use the existing **M.Design design system** (`@mdesign-solutions/ui`, rules in `design-system/MASTER.md`). Do not modify
  the package. No hex/Tailwind palette colours; tokens only; Tailwind for layout only. Light + dark.

## Primary user and the one success action
The LLD support **team lead** (role ADMIN), every morning (and a few times a day). Success = in under a minute they know
**what needs action now, by whom**, and can act (open the ticket, record a reminder) — then leave the page.
Secondary: the dispatcher deciding who takes the next ticket (a dedicated Dispatching page comes later, out of scope).

## Requirements (source: "TicketFlow Dashboard — Full Requirements", §3.1 Daily operations)
Question of the page: **what needs action today?**
| Show | Question it answers |
|---|---|
| Not-yet-started tickets, with time waiting | Has the dispatcher emptied the Inbox? |
| Open tickets per engineer right now | Who has room for a new ticket? |
| Aging buckets 0–1, 1–3, 3+ business days, with the 3+ list | What is getting old? |
| Urgent tickets not yet picked up | Is the same-day rule kept? |
| Waiting for partner input > 3 business days | Which reminders are due today? |
| Returned by L2 and not yet answered | Which partners can get an answer now? |
| Reopen windows ending today | Which tickets close today? |
Principles from the doc: every view answers a question; every number leads to the tickets behind it (now: WITHOUT a drawer);
business days (Belgian holidays skipped); separate what the team controls from what it doesn't.

## Data available (already computed server-side — `daily/types.ts`, `daily/getDailyOpsData.ts`)
notStarted (tickets, waiting days/hours, urgency), urgent (overdue flag = past the end of the day it arrived), aging
(3 buckets with ids + oldest list; team-controlled = not started / in progress / reopened), workload (per engineer: open +
by status, team average; "high load" > 150% of average), reminders due (waiting-for-partner on hold, clock, last reminder;
action "Reminder sent" = POST /api/tickets/<id>/reminder), returned from L2 (days since return, flag after N days), closing
today (reopen window ends tonight). Thresholds come from Admin → Settings. Definitions in `src/lib/metric-definitions.ts`.
Ticket list page supports `/tickets?ids=a,b,c` (≤300) — a legitimate way to "see the tickets behind a number" without a drawer.

## Current state (rejected) — see screenshots
`screenshots/before/1440-light.png` (full page, ~3,700 px tall), `390-light.png`, dark variants.
Director's diagnosis:
1. The same ticket appears up to 3 times (#31905 in Urgent, Not yet started and the Aging list).
2. Counts are triplicated: a 6-tile KPI strip, a count button in every card, and the table itself.
3. Every count button opens a drawer with the same rows already on screen.
4. Empty sections keep full table headers + big empty states (Reminders, Back from L2) — noise on a "what to do" page.
5. Aging "buckets" are odd-width cards with "Show tickets" links under them; workload is a card inside a card with
   "Team average" styled as a heading.
6. No priority: everything has the same visual weight; the page is a stack of 8 equal cards.

## Assumptions (to validate)
- Typical volumes: 10–30 actionable tickets on a morning; 5–8 engineers. Desktop first (1440), must work at 390.
- The team lead acts on a ticket by opening it (ticket page) — inline status edits are not required on this page,
  except "Reminder sent" which already exists.
- Thresholds stay editable in Settings; the page shows their current values where it helps understanding.

## Stack
Next.js 16 App Router, React 19, TypeScript, Tailwind v4 (layout only), `@mdesign-solutions/ui` 1.3.2 (see its `.d.ts` in
`node_modules/@mdesign-solutions/ui/dist/types/components/`), Prisma. Page is server-loaded (`page.tsx` → `getDailyOpsData()`),
rendered client-side by `DailyOpsTab.tsx` + `DailyOpsSections.tsx`.
