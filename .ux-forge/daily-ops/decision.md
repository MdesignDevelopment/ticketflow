# Decision — Daily operations

**Chosen direction: B · Triage bands** (chosen by the user on 2026-12-16; director's recommendation).
Visual target: `directions/triage-bands.html` and its shots in `directions/shots/triage-bands/` (1440/390, light/dark).

## Why
- The page's question is "what needs action today?". Severity bands make the priority visible before any reading
  (overdue urgent → past the 3-day promise → waiting inside the promise), each band states its own rule, so no
  separate legend, KPI strip, chips or info buttons are needed. [Von Restorff, Hick, Krug]
- Each ticket appears once, in the band of its most severe reason; the owner is on every row (who acts).
- "Who has room" (fewest open first) and "Closing for good tonight" live in a slim right column; nothing is repeated.

## Rules carried into the build (from ia.md / copy.md, adapted to B)
- No drawers, no count buttons, no duplicated tables. Counts appear once (band header, Inbox total, Younger line,
  Who has room open count).
- Bands with zero tickets don't render; their rules go into the single "Clear" line (e.g. "no reminder due · no L2
  return to answer"). If every band is empty: one "Nothing needs action" state.
- Bands (in order, only when non-empty): Urgent, not picked up (overdue = danger; today = warning) · Answer due, back
  from L2 · Over {agingEdgeHigh} business days · Reminder due (with "Reminder sent") · Back from L2 · Not started,
  {agingEdgeHigh} days or less.
- Every number leads to its tickets without a drawer: rows link to `/tickets/<id>`; the Inbox and Younger counts and
  each engineer's open count link to `/tickets?ids=…`.
- One "How this is counted" popover for definitions and the thresholds; link to Settings.
- Mobile (390): bands stack; rows become two-line list items; right column moves below. No horizontal scroll.

## Open questions kept for the lead (not blocking)
- Is owner "Admin" a person or "unassigned"? Rendered as a person for now.
- Is day 3 "at risk" or late? Today "Over 3 days" starts at day 4 (Settings value).
