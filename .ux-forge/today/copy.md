# Copy: TicketFlow · Dashboard › Today (My day, Team day)

Inputs: `brief.md`, `research.md`, `ia.md`, `src/app/(app)/tickets/daily/bands.ts`, `DailyOpsTab.tsx`, `.ux-forge/daily-ops/copy.md`.
Not read: the kit files (`protocol.md`, `reference/*.md`), which are outside the allowed paths. Everything is English only.

Conventions
- Strings are ICU MessageFormat. `{name}` is a variable. `{n, plural, ...}` is a plural. Every string is one whole message, never assembled from fragments in code.
- Keys are suggestions: `today.my.*` (engineer), `today.team.*` (admin), `today.shared.*`.
- Reused verbatim from Daily operations (do not retype, import from `bands.ts` / the catalogue): the six band pills, titles and rules, `clearPhrases`, the "How this is counted" rows, "Reminder sent", "Closing for good tonight", "Their reopen window ends today", "High load", the age formats (`3 d` / `5 h`, full words for screen readers).
- Business days: "business days" is written out wherever a unit is shown once (headings, source lines, definitions, screen-reader names). Row ages use `3 d` / `5 h`, as in Daily operations, because the unit is stated once in the band rule and the popover.
- Counts: a count appears once per page. A count of tickets is a link, except 0 (plain muted figure) and comparison values (deltas, last week, averages, longest wait).

---

## Voice

Three adjectives: **plain, direct, calm** (same as Daily operations, so both pages read as one product).

| Adjective | This | Not that |
|---|---|---|
| Plain | "2 tickets reach 4 business days tomorrow." | "2 tickets are at risk of SLA breach." |
| Direct | Button: "Open Daily operations". Heading: "Is the promise holding?" | "Navigate to the operations module" |
| Calm | "On track" + what was checked | "Great job, all clear!" |

Standing rules: British-leaning spelling, sentence case, no exclamation marks, no emoji, no "please", no apology theatre. Red words only where Daily operations uses them ("Overdue"). Never "unlock", "seamless", "supercharge".

Capacity, not performance (admin page, load chart): describe the workload, never the person. Use "open tickets", "has room", "High load" (a state of the workload). Never "busiest", "slowest", "behind", "lowest", "top", "worst", "overloaded", "falling behind". No per-engineer solved counts, speed, or ranking. Engineers sorted by name. No colleague figures on My day.

| Moment | Tone | Example |
|---|---|---|
| Start of day (My day) | Neutral, orderly | "Needs you today" |
| Something is late | Matter-of-fact | "Over 3 business days" |
| Nothing to do | Reassure with what was checked | "Nothing needs you today" + what was checked |
| Success | One short fact | "Reminder recorded. Next one in 3 business days." |
| Error | What happened, then the way out | "Your list could not be loaded. Reload the page." |

---

## Glossary

Terms already fixed by Daily operations are kept. New or Today-specific rows are marked (new).

| Term (use this) | Definition | Never call it |
|---|---|---|
| ticket | One support request | case, issue, item, task |
| partner | The external organisation that raised the ticket | client, customer |
| owner | The engineer a ticket is assigned to | assignee, handler, agent |
| engineer | A person on the support team who owns tickets | agent, resource, user |
| open tickets | Tickets in any status except solved and closed | active, live, in flight |
| the promise (new) | A ticket is worked on within {agingEdgeHigh} business days of being received. Only in the headings "Is the promise holding?" and the info popover. Elsewhere say the number: "Over 3 business days" | SLA, deadline, target |
| Over {n} business days | Team-controlled tickets received more than {agingEdgeHigh} business days ago | late (only the band pill says "Late"), stale, breached, aged |
| Late tomorrow (new) | Tickets that are exactly {agingEdgeHigh} business days old today and will be over the limit tomorrow | at risk, about to breach, near-breach |
| Urgent, not picked up | High-urgency tickets that are not started | Critical, unassigned urgent |
| Needs you today (new) | Engineer page: tickets in the bands, each counted once | Your to-do, action items |
| Needs action today | Daily operations: the same definition, team-wide. Admin page says "need action today" | Actions required (the old title) |
| Received / Solved (new, from Reporting) | Tickets that arrived / were solved in the period | Created, opened, closed, resolved, throughput |
| Open backlog (new) | Open tickets now, compared with last Friday | Queue, pile, inventory |
| On hold | Tickets paused for a stated reason | Paused, parked, blocked |
| Reason not set | On hold with no reason recorded | Unknown, missing reason |
| Back from L2, partner not answered | L2 returned the ticket and the partner has not been answered | L2 return, de-escalated |
| Jira link | The atlassian.net URL in an L2 ticket | Jira ID, reference |
| Complete the record (new) | Engineer band: own tickets with a missing Jira link or on-hold reason | Data quality, hygiene, errors |
| Reminder sent | Button that records a reminder the engineer sent | Send reminder, Mark as reminded |
| High load | More than 150 % of the team's average open tickets | overloaded, busiest, over capacity |
| has room | Few open tickets compared with the team. Only used in the link to Daily operations | free, idle, available |
| business days | Mon–Fri minus Belgian public holidays | working days, BD |
| Settings | Admin → Settings | Config, Preferences |

---

## Page title and description (per role)

| key | Engineer | Admin |
|---|---|---|
| `meta.title` | My day – Dashboard – TicketFlow | Team day – Dashboard – TicketFlow |
| H1 | Today | Today |
| Eyebrow | LLD support | LLD support |
| `header.description` | `Your tickets · {date} · {updated}` | `The team · {date} · {updated}` |

- `{date}`: "Wednesday 16 Dec 2026" (mobile: "Wed 16 Dec").
- `{updated}`: reuse `refresh.updated` from Daily operations: "Updated 09:42 · 35 min ago". Each description is one message so a locale can reorder the three parts.
- Refresh icon button: label "Refresh data". Spinner "Refreshing". Live region: "Updated 09:44" (silent on success otherwise).
- View bar (unchanged): tabs "Today" and "Trends"; icon button "Export" with accessible name "Export Today as a workbook" (keep the current export label if it already exists); primary button "New ticket".

---

## Screens

### S1 · My day (role ENGINEER)

Reading order: header, view bar, "Needs you today" (main), rails.

#### Needs you today (main, h2)

| key | String | Notes |
|---|---|---|
| `my.needs.title` | Needs you today | h2. The only place the total appears: shown as a number after the heading. No caption under it. |
| `my.needs.total.a11y` | `{count, plural, one {# ticket} other {# tickets}} need you today` | Read after the heading, e.g. visually-hidden. Visible: the bare number. |
| `my.info.label` | How this is counted | aria-label + tooltip + popover title of the (i) button |

**Clear line** (only when at least one band exists and at least one category is zero)

| key | String |
|---|---|
| `clear.pill` | Clear |
| Phrases | `clearPhrases()` for the engineer's own zero categories, unchanged: "Inbox empty", "No urgent ticket waiting", "No ticket over 3 business days", "No reminder due", "No L2 return to answer", "No reopen window closes tonight" |

Rendering as in Daily operations: pill, then a `<ul>` of phrases separated by CSS, first phrase capitalised, the rest lower-case.

**Bands** (reuse `buildBands`, filtered to the engineer's own tickets; empty bands not rendered). Each band: pill, h3 title, count, rule line.

| Band | Pill | h3 title | Rule line |
|---|---|---|---|
| urgent | Overdue (danger) or Today (warning) | Urgent, not picked up | Start on the day it arrives |
| answerDue | Answer due | Partner answer due | No change for over {l2ReturnedUnansweredDays, plural, one {# business day} other {# business days}} since L2 sent it back |
| late | Late | Over {agingEdgeHigh, plural, one {# business day} other {# business days}} | Oldest first |
| reminder | Reminder due | Waiting for the partner | No reminder for {reminderAfterDays, plural, one {# business day} other {# business days}} or more |
| returned | Back from L2 | Partner not answered yet | Answer the partner with what L2 said |
| waiting | Waiting | Not started, up to {agingEdgeHigh, plural, one {# business day} other {# business days}} | Get them started |
| fix (new) | Fix | Complete the record | So L2 and the team can follow |

Band count: bare number next to the h3, accessible name `{count, plural, one {# ticket} other {# tickets}}`.

**Row** (no owner column: it is always you)
- Visible: `#{number}` (mono) · partner · topic (truncated, full text in `title`) · note · age (`3 d` / `5 h`).
- Notes (only where they apply):

| key | String | Where |
|---|---|---|
| `row.note.arrivedToday` | Arrived today | urgent band, not overdue (as Daily operations) |
| `row.note.lastReminder` | `Last reminder {date}, {n} d ago` | reminder band |
| `row.note.noJira` | No Jira link | Complete the record |
| `row.note.noReason` | On-hold reason not set | Complete the record |
| `row.status` | Status pill: In progress, Reopened, Not started | Over {n} business days band only (as Daily operations) |

- Row link accessible name: `Open ticket {number}, {partner}` (same as Daily operations). The age has `title` and sr text with full words ("3 business days", "5 hours").
- Button: **Reminder sent** (secondary, small, check icon). Accessible name: `Record a reminder sent for ticket {number}`. Loading: `Recording` (aria-busy).

**Complete the record** (compact, last band)

| key | String |
|---|---|
| `fix.title` | Complete the record |
| `fix.rule` | So L2 and the team can follow |
| `fix.more` | `+{count} more` (link to `/tickets?ids=`, shown above 8 rows) |
| `fix.more.a11y` | `Show all {total, plural, one {# ticket} other {# tickets}} with a missing detail in the ticket list` |
| `fix.pill` | Fix (neutral, info icon) |

No "errors", "problems" or "missing data" wording: these are one-minute fixes, said as such by the rule line.

#### Right rail: Your other open tickets (h2, hidden at 0)

No caption (the heading says it, the rows carry the counts).

| key | Visible row (count is the link) | Accessible name of the count link |
|---|---|---|
| `rail.progress` | In progress, inside the promise | `{count, plural, one {# ticket} other {# tickets}} in progress, inside the promise, open in the ticket list` |
| `rail.hold` | On hold, nothing due | `{count, plural, one {# ticket} other {# tickets}} on hold, nothing due, open in the ticket list` |
| `rail.l2` | At L2, Jira linked | `{count, plural, one {# ticket} other {# tickets}} at L2 with a Jira link, open in the ticket list` |
| `rail.all` | All your tickets | Link to `/tickets`. Name: "All your tickets, open the ticket list" |

Zero rows are hidden. The section is hidden when all are 0. "In progress, inside the promise" is the same label as Daily operations (`In progress inside the promise`, there without a comma). Use one spelling in the catalogue: **"In progress, inside the promise"** on both pages (fix Daily operations to match).

#### Right rail: Closing for good tonight (h2, only when non-empty)

| key | String |
|---|---|
| `closing.title` | `Closing for good tonight ({count})` (count in the heading, once, as Daily operations) |
| `closing.caption` | Their reopen window ends today |
| `closing.item` | `#{number} · {partner}` and the solved date as meta (`Solved {date}`, e.g. "Solved 11 Dec") |
| `closing.more` | `+{count} more` (link, above 8 rows) |
| `closing.more.a11y` | `Show all {total} tickets closing tonight in the ticket list` |

Here the caption states the consequence the heading does not ("their reopen window ends today"), so it is not a repeat.

#### "How this is counted" popover (engineer)

Title: How this is counted. Rows reuse Daily operations: One band per ticket, Age, Urgent (not picked up), Over {agingEdgeHigh} business days, Waiting for the partner, Partner not answered yet, In progress inside the promise, Closing for good tonight. "Who has room" is removed. Owner wording removed. Add:

| Term | Text |
|---|---|
| Complete the record | Your tickets at L2 with no Jira link, and your on-hold tickets with no reason. Tickets already in a band above are left out. |
| Your other open tickets | Open tickets that need nothing today, so you can see nothing was forgotten. |

No "Change thresholds in Settings" footer for engineers.

#### Empty states (engineer)

| State | Title (h3) | Body | Action |
|---|---|---|---|
| Nothing due (no bands, has open tickets) | Nothing needs you today | `Checked at {time}. Your tickets are started, none is over {agingEdgeHigh, plural, one {# business day} other {# business days}}, and no reminder or L2 answer is due.` | Link: Open your tickets (`/tickets`) |
| Nothing due, but tickets to take | same | same | Link: See tickets to pick up (`/tickets` unassigned view, only if that view exists; otherwise omit) |
| No open tickets at all (new engineer, first run) | No open tickets | Tickets assigned to you appear here, most pressing first. | none (New ticket is in the view bar) |
| Complete the record, all fine | Band hidden. No text. | | |
| Rail sections empty | Hidden. No text. | | |

The "Nothing due" body is the Daily operations `queue.empty.body` rewritten for one person ("Your tickets are started" instead of "Every ticket is started"). Icon decorative (circle-check, `aria-hidden`).

---

### S2 · Team day (role ADMIN)

Four sections, each an h2 stated as a question. Reading order below.

#### Section 1 · Is the promise holding? (h2)

| key | String | Notes |
|---|---|---|
| `team.promise.title` | Is the promise holding? | h2 |
| `team.info.label` | How this is counted | (i) next to the heading. Popover below |

Stat tiles (whole tile is one link; value is the count; the label is the first line; the source line is the caption). A tile at 0 is a muted, unlinked "0".

| key | Label | Source line (caption) | Accessible name of the tile link |
|---|---|---|---|
| `team.over.label` (highlight) | Over {agingEdgeHigh, plural, one {# business day} other {# business days}} | `of {working, plural, one {# ticket} other {# tickets}} being worked on` | `Over {agingEdgeHigh} business days: {count, plural, one {# ticket} other {# tickets}}. Open them in the ticket list` |
| `team.lateTomorrow.label` | Late tomorrow | `Reach {next, plural, one {# business day} other {# business days}} tomorrow` | `Late tomorrow: {count, plural, one {# ticket} other {# tickets}}. Open them in the ticket list` |
| `team.urgent.label` | Urgent not picked up | `{overdue, plural, =0 {All arrived today} one {# overdue} other {# overdue}}` | `Urgent not picked up: {count, plural, one {# ticket} other {# tickets}}. Open them in the ticket list` |

`{working}` = tickets the team is working on (not started, in progress, reopened). `{next}` = agingEdgeHigh + 1. "Urgent not picked up" drops the comma used by the Daily operations band title "Urgent, not picked up" because it is a tile label; the band title keeps its comma. Same term, same words.

Zero accessible name (plain figure): `No tickets over {agingEdgeHigh} business days`, `No tickets late tomorrow`, `No urgent tickets waiting`.

**Daily operations line** (one entry, the only Daily operations link on the page)

| key | String | Notes |
|---|---|---|
| `team.daily.line` | `{count, plural, one {# ticket needs} other {# tickets need}} action today` | Count is not a link (the button opens the list). One message. |
| `team.daily.mine` | `{mine, plural, one {# of them is yours} other {# of them are yours}}` | Own sentence, link to `/tickets?ids=`, hidden at 0. Shown after the line, separated by CSS " · ". Accessible name: `{mine, plural, one {# ticket} other {# tickets}} of yours need action today, open in the ticket list` |
| `team.daily.button` | Open Daily operations | LinkButton secondary, links to `/tickets?view=daily`. Name is the visible label |
| `team.daily.zero` | Nothing needs action today | Queue is 0. The link stays as a plain text link: "Open Daily operations" |

**All-clear** (P1 to P3 all 0: replaces the three tiles; the Daily operations line stays)

| key | String |
|---|---|
| `team.clear.pill` | On track (success, check icon) |
| `team.clear.text` | `No ticket is over {agingEdgeHigh, plural, one {# business day} other {# business days}}, none turns late tomorrow, and no urgent ticket is waiting.` |

When only some tiles are 0, those tiles show a muted "0" and no link, and no "On track" is shown.

#### Section 2 · Are we keeping up? (h2)

Stats (compare the week so far with the same weekdays last week). The delta is not a link.

| key | Label | Delta | Notes |
|---|---|---|---|
| `team.received.label` | Received this week | `{delta, plural, =0 {Same as} other {{sign}#}} ...` see below | Link: `/tickets?ids=` |
| `team.solved.label` | Solved this week | as above | Link |
| `team.backlog.label` | Open backlog | `{sign}{n} since Friday` | Not a link when more than 300 (see Errors); otherwise the status filter URL. Sparkline `trendLabel` below |

Delta messages, whole sentences (no sign built in code):

| key | String |
|---|---|
| `team.delta.up.sameDays` | `{n} more than {days} last week` |
| `team.delta.down.sameDays` | `{n} fewer than {days} last week` |
| `team.delta.flat.sameDays` | `Same as {days} last week` |
| `team.delta.backlog.up` | `{n} more since Friday` |
| `team.delta.backlog.down` | `{n} fewer since Friday` |
| `team.delta.backlog.flat` | `Same as Friday` |

`{days}` is a localised weekday range: "Mon–Wed". Visual delta tone: Received neutral. Solved: up = success, down = neutral (never danger: it is not blame). Backlog: up = warning, down = success. Each also carries an arrow icon and the words, never colour alone.

Accessible names of the Stat links: `Received this week: {count, plural, one {# ticket} other {# tickets}}. Open them in the ticket list`; same pattern for Solved. Backlog: `Open backlog: {count, plural, one {# ticket} other {# tickets}}. Open them in the ticket list`.

Sparkline `trendLabel` (accessible text of the trend): `Open tickets at each Friday, from {first} to {last}` (e.g. "from 288 to 312").

**Chart: Received and solved, per week** (h3)

| key | String |
|---|---|
| `team.weeks.title` | Received and solved, per week |
| Legend | Received · Solved |
| Last category label | This week (so far) |
| Category labels | Week start date, "22 Sep" |
| "Show data" toggle | Show data (DS default). Hide: Hide data |
| Accessible description | `Bar chart. Received and solved tickets for each of the last {weeks} weeks. This week so far: {received} received, {solved} solved. Use the arrow keys to move between weeks. Show data gives the same figures as a table.` |

The h3 is a topic, not a question, because it sits under the question h2; it names the chart and does not repeat the h2.

#### Section 3 · Where is work waiting? (h2)

h3 "On hold" with the total as a bare number after it (the total appears only here). Rows: the non-zero reasons only, largest first, "Reason not set" included. Row = reason name · `longest {n, plural, one {# business day} other {# business days}}` · count link. Long form shown once in the section heading's popover; the row meta is the compact `longest 4 bd` form is NOT used: write it out, `longest {n, plural, one {# business day} other {# business days}}`.

| key | String |
|---|---|
| `team.hold.title` | On hold |
| `team.hold.longest` | `longest {n, plural, one {# business day} other {# business days}}` |
| `team.hold.link.a11y` | `{count, plural, one {# ticket} other {# tickets}} on hold: {reason}. Open them in the ticket list` |
| `team.hold.empty` | Nothing is on hold. |

Reason names come from the existing on-hold reason enum labels (do not retype them here; "Reason not set" is new and added to the same list). In the list it reads as a task, not an error: "Reason not set".

h3 "From L2"

| key | Label | Source line | Accessible name |
|---|---|---|---|
| `team.returned.label` | Back from L2, partner not answered | `{late, plural, =0 {None past {days, plural, one {# business day} other {# business days}}} other {# past {days, plural, one {# business day} other {# business days}}}}` | `Back from L2, partner not answered: {count, plural, one {# ticket} other {# tickets}}. Open them in the ticket list` |
| `team.noJira.label` | At L2 without a Jira link | none (the label is complete) | `At L2 without a Jira link: {count, plural, one {# ticket} other {# tickets}}. Open them in the ticket list` |

`{days}` = `l2ReturnedUnansweredDays`. Each tile hidden at 0. Over 300 tickets for "At L2 without a Jira link": plain number, not a link.

Both zero: `team.l2.clear` = **Nothing from L2 needs the team: every return is answered and every escalation has its Jira link.** (replaces the h3 and tiles; keep the h3 "From L2" above it).

#### Section 4 · Is the load balanced? (h2)

| key | String | Notes |
|---|---|---|
| `team.load.title` | Is the load balanced? | h2. No h3 under it |
| Legend | Not started · In progress · On hold · Reopened | Pinned colours; each also in the data table |
| `team.load.caption` | `Average {average} open · High load above {highLoadAbove}` | One message. Only appended: `: {names}` is its own message below |
| `team.load.high` | `High load: {names}` | `{names}` from `Intl.ListFormat`, alphabetical. Hidden when nobody is above, and when there is a single engineer |
| `team.load.links.label` | Open tickets of | Label before the name links |
| Name link | `{name}` | Accessible name: `{count, plural, one {# open ticket} other {# open tickets}} for {name}, open in the ticket list` |
| Name, zero | `{name}` plain muted | Accessible name: `{name} has no open tickets` |
| `team.load.footer` | Who has room is in Daily operations. | Optional last line, link text "Daily operations" to `/tickets?view=daily`. Drop it if the Daily operations button is already within one screen (it is, on desktop). Keep on mobile only |

Chart accessible name: `Open tickets per engineer, by status`.
Chart accessible description: `Horizontal stacked bar chart. One bar per engineer, in alphabetical order, split into not started, in progress, on hold and reopened tickets. The number at the end of each bar is the engineer's total open tickets. The team average is {average}.`

Why the wording is safe: the title asks about balance, not performance. Engineers are sorted by name. The caption states a workload threshold, not a person's fault. "High load" is a state of the workload. There is no word for "lowest" or "best".

Empty states

| State | Copy |
|---|---|
| No active engineers | Title "No active engineers", body "Add or activate an engineer to see the load.", link "Manage users" |
| Nobody has an open ticket | One line: "No open tickets with the team." (no chart) |

#### "How this is counted" popover (admin)

| Term | Text |
|---|---|
| Over {agingEdgeHigh} business days | Tickets the team is working on (not started, in progress or reopened) that were received more than {agingEdgeHigh, plural, one {# business day} other {# business days}} ago. On hold and at L2 don't count. |
| Late tomorrow | The same tickets that are exactly {agingEdgeHigh, plural, one {# business day} other {# business days}} old today. Tomorrow they will be over. |
| Urgent not picked up | High-urgency tickets that are not started. "Overdue" means the day they arrived has ended. |
| Need action today | Every ticket in Daily operations, each counted once. |
| Received, Solved | Tickets that arrived or were solved from Monday to today, compared with the same weekdays last week. |
| Open backlog | Open tickets now, compared with last Friday. |
| Business days | Weekends and Belgian public holidays don't count. |
| On hold | Open tickets on hold, grouped by the reason recorded. "Reason not set" means no reason was recorded. |
| Back from L2 | L2 sent the ticket back and the partner has not been answered. The second number counts those unanswered for more than {l2ReturnedUnansweredDays, plural, one {# business day} other {# business days}}. |
| At L2 without a Jira link | Tickets at L2 with no atlassian.net link in the description. |
| Open tickets per engineer | Not started, in progress, on hold and reopened tickets. "High load" means more than 150 % of the team average. It describes the workload, not the engineer. |

Footer link: **Change thresholds in Settings** (→ `/admin/settings`), admin only.

---

## System messages

### Section load failures (each section fails alone)

| Where | Type | Title | Body | Action |
|---|---|---|---|---|
| My day, list (bands + rail) | Alert danger | Your list could not be loaded | Reload the page. Your tickets are also in Tickets. | Link "Open your tickets" (`/tickets`); text "Reload the page" is plain text, no button needed. If a retry button exists: "Try again" |
| My day, Complete the record | Alert warning (inline, replaces the band) | Missing Jira links could not be checked | The rest of your list is complete. | none |
| Team day, promise + Daily operations line + on hold + load | Alert danger | Today's figures could not be loaded | Reload the page. | Link "Open Daily operations" |
| Team day, weekly figures (stats + chart) | Alert danger | Weekly figures could not be loaded | The other sections are up to date. Reload the page to try again. | none |
| Team day, At L2 without a Jira link | Alert warning (replaces the tile) | Jira links could not be checked | The other L2 figure is up to date. | none |

Rule: an error never sits alone on a blank page. Where one section fails, its neighbours render.

### Refresh

| Event | Type | String |
|---|---|---|
| Refreshing | Inline | Spinner label "Refreshing" |
| Refresh succeeded | none | Time resets. Live region: "Updated 09:44" |
| Refresh failed | toast, danger | `Couldn't refresh. Showing data from {time}.` |
| Offline | toast, danger | `You're offline. Showing data from {time}.` |

### Reminder sent (My day)

| Event | Type | String |
|---|---|---|
| Success | toast, success | `Reminder recorded. Next one in {reminderAfterDays, plural, one {# business day} other {# business days}}.` |
| Success, last row of Needs you today | live region | `Reminder recorded. Nothing else needs you today.` |
| Error, generic | toast, danger | Title "Reminder not recorded", body "Try again in a moment." |
| Error, API message | toast, danger | Title "Reminder not recorded", body = the API message, unchanged |
| Error, 403 | toast, danger | Title "Reminder not recorded", body "You can't record reminders for this ticket." (replaces the false "Only admins can record reminders") |
| Error, 404 | toast, danger | Title "Reminder not recorded", body `Ticket {number} no longer exists. Reload the page.` |
| Error, 409 | toast, danger | Title "Reminder not recorded", body `Ticket {number} isn't waiting for the partner any more. Reload the page.` |

No confirmation dialog, no undo (low-risk, frequent). "Reload the page" is used instead of "Refresh the page" to avoid clashing with the Refresh data button.

### Empty, zero and all-clear (summary)

| Where | String |
|---|---|
| My day, nothing due | Nothing needs you today (+ body above) |
| My day, new engineer | No open tickets |
| Team day, all clear | On track + sentence |
| Team day, Daily operations queue 0 | Nothing needs action today |
| Team day, nothing on hold | Nothing is on hold. |
| Team day, nothing from L2 | Nothing from L2 needs the team: every return is answered and every escalation has its Jira link. |
| Team day, no history for backlog | Value "—", source line "Needs the status history" (not an error) |
| Team day, Monday morning | Received 0 / Solved 0 shown as plain muted "0", delta text vs the same weekdays last week. Chart label "This week (so far)" |

### Loading

| Where | String |
|---|---|
| Page skeleton | no visible text. Container `aria-busy="true"`, visually-hidden "Loading today" |
| Refresh spinner | "Refreshing" |
| Reminder button | "Recording" (hidden label, `aria-busy`) |

### Form errors

No form fields on these pages.

### Confirmations

None needed: there are no destructive actions on either page.

---

## Accessibility strings

### Icon-only buttons and links

| Element | Accessible name |
|---|---|
| Refresh | Refresh data |
| (i) next to a heading | How this is counted |
| Reminder sent (per row) | Record a reminder sent for ticket {number} |
| Ticket row link | Open ticket {number}, {partner} |
| Stat tile links (admin) | `{Label}: {count, plural, one {# ticket} other {# tickets}}. Open them in the ticket list` (examples in S2) |
| Count links (rail, on hold rows) | `{count, plural, one {# ticket} other {# tickets}} {state}, open in the ticket list` (examples above) |
| Name links (load) | `{count, plural, one {# open ticket} other {# open tickets}} for {name}, open in the ticket list` |
| "+N more" | `Show all {total, plural, one {# ticket} other {# tickets}} ... in the ticket list` (examples above) |
| Export | Export Today as a workbook |
| Daily operations button | Open Daily operations (visible label is enough) |

### Landmarks, headings, lists

| Element | Name |
|---|---|
| h1 | Today |
| My day sections | h2 "Needs you today", h2 "Your other open tickets", h2 "Closing for good tonight ({count})". Band titles are h3 with `tabIndex=-1` (focus target after a refresh, not a tab stop) |
| Team day sections | h2 "Is the promise holding?", "Are we keeping up?", "Where is work waiting?", "Is the load balanced?". h3 "Received and solved, per week", "On hold", "From L2" |
| Band lists | `aria-label` = band title, e.g. "Over 3 business days" |
| Clear line list | `aria-label` "What is clear" |
| Closing list | `aria-label` "Tickets closing for good tonight" |
| On hold list | `aria-label` "On hold, by reason" |

### Chart descriptions

| Chart | Name | Description |
|---|---|---|
| Received and solved, per week | Received and solved, per week | See Section 2 |
| Open backlog sparkline | Open tickets at each Friday | `Open tickets at each Friday, from {first} to {last}` |
| Open tickets per engineer | Open tickets per engineer, by status | See Section 4 |

All three have the data in a table in the DOM (DS "Show data"). A figure is never only in the chart.

### Live regions

- One polite region for refresh and the reminder result ("Updated 09:44", "Reminder recorded. Nothing else needs you today.").
- Toasts use the DS role (status for success, alert for danger).
- After a reminder, focus goes to the next row, else the band heading, else the h2 "Needs you today".

### Status never on colour alone

Band pills have an icon and a word. "On track" and "Clear" have a check icon and the word. Deltas have an arrow and words. Stacked bars have a legend and a total at the bar end. "High load" is written out.

### Images and icons

No images. Decorative icons are `aria-hidden="true"`. The empty-state check icon is decorative.

### Time elements

`Updated {time}` wraps the time in `<time datetime="{ISO}">`. The relative part ("35 min ago") is `aria-hidden`; the screen-reader text is "Updated at 09:42".

---

## Removed strings (do not carry over)

"Actions Required" (H1), "Nothing urgent right now", "Not yet started", "On hold" as a KPI, "With L2", "Older than 3 days", "Urgent waiting", "Back from L2" as a KPI, "Open tickets by age", "Oldest open tickets", "Workload now, per engineer", "Normal", "Lowest load", "Next ticket suggested for …", "On-hold tickets, longest first", "Tickets with L2", "Reminders due today", "Back from L2: answer today", "Closing today (reopen window ends)", all 8 on-hold reason tile captions, the Jira filter labels, all alert-carousel text, and the 403 text "Only admins can record reminders".

## Open items

- No `[NEEDS REAL DATA]` items: no testimonials or statistics. Numbers and names in the tables are illustrations from the wireframes.
- Fix on Daily operations for one voice: "In progress inside the promise" becomes "In progress, inside the promise".
- Confirm with the team lead before shipping: the load chart sort (by name, as written) and the sentence "High load: {names}" naming people. If naming feels like blame, drop `team.load.high` and keep the names only in the chart.
- The 403 text and the "Reload the page" wording depend on the API returning 403, 404 and 409. Otherwise the generic message is used.
- Export button label depends on the existing label in `HeaderActions.tsx`; keep it if it already exists.
