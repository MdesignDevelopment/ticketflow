# Build notes — Daily operations (B · Triage bands)

## Files
- `src/app/(app)/admin/internal-dashboard/daily/DailyOpsTab.tsx` — rewritten: queue (bands), summary (Clear · In progress inside the promise), rail (Who has room, Closing for good tonight), Freshness (refresh with persistent status region), "How this is counted" popover.
- `daily/bands.ts` (+ test) — pure band grouping, age text, Clear phrases.
- `daily/getDailyOpsData.ts` (+ `buildQueue.test.ts`) — `buildQueue()` merges every rule into one queue, each ticket once; workload fewest-open-first with `highLoad`/`highLoadAbove`.
- `daily/types.ts` — `QueueTicket`, `QueueSection`, workload fields.
- `daily/ReminderSentButton.tsx` — label-in-name, aria-disabled/busy, focus hand-off (`focusAfterRefresh.ts`).
- Deleted: `daily/DailyOpsSections.tsx` (KPI strip, count buttons, drawers, per-rule tables).
- `src/app/globals.css` — "Daily operations" block (tokens only).

## Removed (user's rules: no drawers, no redundancy)
KPI strip · per-card count buttons · Drilldown drawer · duplicate tables (a ticket appeared up to 3×) · empty tables with headers ·
8 info buttons (now 1 popover) · "Inbox N" line (listed already) · not-started tickets in the summary count.

## Deviations from the specimen
- Freshness/refresh in the queue heading row (not the tab bar) so it belongs to this tab and never overlaps tabs.
- Summary shows only tickets NOT on the page ("In progress inside the promise").

## Known / open
- The user's running dev server stopped recompiling `globals.css`; final shots were taken with a freshly compiled stylesheet
  injected. Restart `npm run dev` to see the final CSS.
- Reminder / Back-from-L2 bands are not in today's data → verified by unit tests and code review only.
- Drawers still exist elsewhere (Escalations L2 section, report figures, CompareTile) → next pages.
- "Admin" shown as an engineer in Who has room (open question for the lead).
