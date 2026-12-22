# Copy: TicketFlow · Internal dashboard › Daily operations

Method note: kit files (`KIT/protocol.md`, `reference/*.md`) were not read (outside the allowed directories). Inputs: `brief.md`, `research.md`, `ia.md`, and the terms already used in `src/lib/metric-definitions.ts`. Everything is English only.

Conventions used in this file
- Strings are ICU MessageFormat. `{name}` is a variable and `{n, plural, ...}` is a plural. Every string below is one complete message. No sentence is assembled from fragments.
- `key` names are suggestions for the message catalogue (`dailyOps.*`).
- "Business days" means Mon–Fri minus Belgian public holidays. The page never shows dates to subtract.

---

## Voice

Three adjectives: **plain, direct, calm.**

| Adjective | This | Not that |
|---|---|---|
| Plain | "3 tickets are over 3 business days old." | "3 tickets have breached the aging SLA threshold." |
| Direct | Tag: "Reminder due · 6 d". Button: "Reminder sent". | "Action required: please consider sending a reminder" |
| Calm | "Nothing needs action" | "All clear!!! You're all caught up" |

Rules that follow from the existing app voice: British-leaning spelling, no exclamation marks, no emoji, sentence case, no "please", no apologies ("Couldn't refresh", not "Sorry, something went wrong"). The only red words on the page are "Urgent · overdue".

Tone by moment
| Moment | Tone | Example |
|---|---|---|
| Normal read | Neutral, factual | "Updated 09:43 · 2 min ago" |
| Something is late | Matter-of-fact, never alarmist | "Urgent · overdue" |
| Success | One short fact, no celebration | "Reminder recorded. Next one in 3 business days." |
| Error | What happened, then the way out | "Couldn't refresh. Showing data from 09:43." |
| All clear | Reassure with what was checked | "Nothing needs action" + what was checked |

---

## Glossary

| Term (use this) | Definition | Never call it |
|---|---|---|
| ticket | One support request | case, issue, item, task |
| partner | The external customer organisation that raised the ticket | client, customer, account |
| owner | The engineer the ticket is assigned to (column header "Owner") | assignee, handler, agent |
| engineer | A person on the support team who can own tickets | agent, resource, user |
| Not started | Status "Not yet started" | New, Unworked, Inbox ticket (the word "Inbox" appears only in "Inbox empty") |
| Urgent | Urgency High and not started | Critical, P1, high priority |
| overdue | Urgent and the day it arrived has ended | late, breached, SLA breach |
| Over {agingEdgeHigh} days | Team-controlled and older than the threshold in business days | stale, old, aged, breached |
| Reminder due | Waiting for the partner, with no reminder for {reminderAfterDays} business days or more | chase, nudge, follow-up |
| Reminder sent | The button that records a reminder you sent | Send reminder (nothing is sent by the app), Mark as reminded |
| Back from L2 | L2 returned the ticket and the partner has not been answered | L2 return, returned, de-escalated |
| Answer due | A "Back from L2" ticket unanswered for more than {l2ReturnedUnansweredDays} business days | overdue (reserved for urgent) |
| High load | An engineer with more than 150 % of the team's average open tickets | overloaded, busy, over capacity |
| open tickets | Tickets in any status except solved and closed | active, live, in flight |
| business days | Working days, Belgian public holidays skipped | working days, days (alone, when a unit is needed), BD |
| Closing for good tonight | Solved tickets whose reopen window ends today | Closing today (the metric key keeps that name; the page doesn't), expiring |
| reopen window | The period after solving during which a ticket can be reopened | grace period |
| Settings | Admin → Settings, where thresholds are set | Config, Preferences |

---

## Number and time formats (decision and why)

**Decision: abbreviated `d` and `h` inside the table, tags and list; the full words "business days" in the column header, the popover and every screen-reader string.**

Why: the Age column is right-aligned mono and must hold "12 d" without wrapping at 8/12 width (the old "4 business / days" wrapped on two lines, which was a rejected detail). The unit is stated once, in the header "Age (business days)", so the cell does not repeat it (no redundancy). Tags such as "Reminder due · 6 d" are pills with a 24-character budget, so "6 business days" would not fit. Screen readers never get "d": every abbreviated visible value has a full-word accessible name (see the Accessibility section).

| Case | Visible | Accessible name | Rule |
|---|---|---|---|
| Age under 1 business day | `5 h` | "5 hours" | Use `waitingHours`. Round down. Minimum shown is `1 h`. |
| Age 1 business day or more | `3 d` | "3 business days" | Whole business days, no decimals. |
| Age column header | "Age (business days)" | same | Unit stated once here. |
| Mobile list meta (no column header) | `3 d` | "3 business days" | Same as desktop. The Age line label "Age" and the popover give the unit. |
| Tag with a duration | "Reminder due · 6 d", "Back from L2 · 2 d" | "Reminder due, 6 business days since the last contact" | `d` only, no plural, no full word. |
| Bucket ranges in the Age line | "0–1 days", "2–3 days" | "0 to 1 business days" | Ranges are always plural ("0–1 days"). Uses an en dash with no spaces. |
| Threshold in running text | "3 business days" | same | `{n, plural, one {# business day} other {# business days}}` |
| Counts | `14` | "14 tickets" | No thousands separator below 10 000 (not expected). |
| Averages | `3.7` | "3.7" | One decimal, dot as the separator (English). Whole numbers drop the decimal ("4", not "4.0"). |
| Clock time | `09:43` | "09:43" | 24-hour, zero-padded. |
| Relative time | `just now`, `2 min ago`, `1 h ago`, `3 h ago` | same | Under 1 min: "just now". 1–59 min: "N min ago". 1–23 h: "N h ago". Over 24 h: "yesterday" or the date `14 Dec` (see `refreshed.*`). |
| Ticket number | `#31905` | "Ticket 31905" | Mono. Never wraps. |

Singular and plural, all in one place
| Message | ICU |
|---|---|
| Ticket count | `{count, plural, one {# ticket} other {# tickets}}` |
| Business day | `{n, plural, one {# business day} other {# business days}}` |
| Over-threshold label | `{n, plural, one {Over # day} other {Over # days}}` |
| Reminder count | `{count, plural, one {# reminder} other {# reminders}}` |
| Zero | Uses the `other` form, so "0 tickets". Zero never appears in chips (they are hidden), but it can appear in sentences and the Age line. |

---

## Screens

One view (a tab inside Internal dashboard). Keys are `dailyOps.<region>.<name>`.

### Page title (document title)
| key | String |
|---|---|
| `meta.title` | Daily operations – Internal dashboard – TicketFlow |

The tab label "Daily operations" is unchanged. The H1 "Internal dashboard" and its subtitle are out of scope and unchanged.

### R0 Refresh line
| key | String | Notes |
|---|---|---|
| `refresh.updated` | `Updated {time} · {relative}` | Example: "Updated 09:43 · 2 min ago". `{relative}` comes from the formats table. The two parts are separate `<span>`s joined by CSS separator; this one message is kept whole so translators can reorder. |
| `refresh.button.label` | Refresh data | aria-label of the ghost IconButton. Also the tooltip. |
| `refresh.loading` | Refreshing | Spinner label (replaces the icon while loading). |

No visible "Refresh" word: the icon button is enough, and the tooltip names it.

### R1 Needs action today (card)
Card heading (H2): **Needs action today**. No sub-caption (the chips carry the counts).

| key | String | Notes |
|---|---|---|
| `queue.title` | Needs action today | H2 |
| `queue.info.label` | How this is counted | aria-label and tooltip of the ⓘ IconButton; also the Popover title. |
| `queue.caption` | Most pressing first | One line, table `caption`, visible `body-sm`, ink-muted. For mobile it sits above the list. |

**Filter chips** (group label, hidden: `queue.filter.label` = "Filter the queue")

| key | Visible chip | Accessible name | Shown when |
|---|---|---|---|
| `chip.all` | All `17` | "All, 17 tickets" | At least 1 ticket in the queue |
| `chip.urgent` | Urgent `3` | "Urgent, 3 tickets" | count > 0 |
| `chip.notStarted` | Not started `15` | "Not started, 15 tickets" | count > 0 |
| `chip.reminder` | Reminder due `4` | "Reminder due, 4 tickets" | count > 0 |
| `chip.returned` | Back from L2 `2` | "Back from L2, 2 tickets" | count > 0 |
| `chip.old` | Over {days} days `4` (inside the Age line) | "Over 3 business days, 4 tickets" | count > 0. At 0 it is plain "0", not a chip. |

Chip pattern: `{label} {count}` where the count is `font-mono`. The label and the count are two elements in one control, so there is no sentence to translate. The accessible name is a full `aria-label`-style message (`chip.a11y`: `{label}, {count, plural, one {# ticket} other {# tickets}}`). The pressed state is announced by `aria-pressed`, not by text.

**Age line**

| key | String | Notes |
|---|---|---|
| `age.label` | Age | Row label, sits before the three figures. No "(business days)" here: the column header and the popover state the unit once. |
| `age.bucket.low` | `{from}–{to} days` + count | `from` = 0, `to` = agingEdgeLow. Example "0–1 days `0`". |
| `age.bucket.mid` | `{from}–{to} days` + count | `from` = agingEdgeLow + 1, `to` = agingEdgeHigh. Example "2–3 days `14`". |
| `age.bucket.high` | Over {agingEdgeHigh} days + count | Is the `chip.old` chip. |
| `age.bucket.link.a11y` | `{count, plural, one {# ticket} other {# tickets}} aged {from} to {to} business days, open in the ticket list` | Accessible name of the count Link, which goes to `/tickets?ids=…`. |
| `age.bucket.zero.a11y` | `No tickets aged {from} to {to} business days` | Plain muted "0" (not a link). |

If agingEdgeLow = 1 the first bucket is "0–1 days". If a bucket has a single value (edge settings give "2–2"), render `{n} days` via `age.bucket.single`: `{n, plural, one {# day} other {# days}}`.

**Clear line** (shown only when at least one category is at 0)

| key | String |
|---|---|
| `clear.pill` | Clear |
| `clear.notStarted` | Inbox empty |
| `clear.urgent` | No urgent ticket waiting |
| `clear.reminder` | No reminder due |
| `clear.returned` | No L2 return to answer |
| `clear.closing` | No reopen window closes tonight |

Rendering: a success `StatusPill` ("Clear", check icon) then the phrases as list items (`<ul>` with a CSS " · " separator). The phrases are never joined into one string in code, so each one stays translatable and the list can use `Intl.ListFormat` if a locale needs "and". Phrase order: Inbox, urgent, reminder, L2, closing. Visible text is sentence-case after the pill, so only the first phrase is capitalised: "Inbox empty · no urgent ticket waiting". To keep that language-safe, the first phrase in the list is rendered with its first letter as written in the catalogue, and the others use the lowercase variants `clear.*.inline`: "no urgent ticket waiting", "no reminder due", "no L2 return to answer", "no reopen window closes tonight". (Inbox empty has no inline variant because "Inbox" is a proper noun and always capitalised.)

**Table (desktop ≥ md)**

| Column | Header | Cell content |
|---|---|---|
| Ticket | Ticket | `#31905` link (mono) |
| Partner / topic | Partner / topic | Line 1 partner, line 2 topic (omitted when empty, no dash) |
| Owner | Owner | Name. Empty: "Unassigned" (muted) |
| Why | Why | Reason tags (below) |
| Action | (visually hidden header) Action | "Reminder sent" button. Column only exists when a visible row has a reminder. |
| Age | Age (business days) | `3 d` or `5 h`, right-aligned, mono |

Row link accessible name (the ticket link): `row.link.a11y` = "Open ticket {number}, {partner}". The whole row is also clickable for mouse users but has no extra role.

**Reason tags** (all ≤ 24 characters including the count; each has an icon, and the word carries the meaning, so colour is never the only signal)

| Reason | Visible tag | Chars | Tone | Icon | Accessible name (`aria-label` on the tag) |
|---|---|---|---|---|---|
| urgent, overdue | Urgent · overdue | 16 | danger | alert | "Urgent, overdue: arrived on an earlier day and still not started" |
| urgent, today | Urgent · pick up today | 22 | warning | clock | "Urgent, pick up today: arrived today and not started" |
| returned, flagged | Answer due · from L2 | 20 | warning | return | "Answer due: back from L2 for more than {l2ReturnedUnansweredDays} business days, partner not answered" |
| old | Over {agingEdgeHigh} days | 11 | warning | clock | "Over {agingEdgeHigh} business days old" |
| reminder | Reminder due · {n} d | 18 (up to 21 with a 3-digit n) | warning | bell | "Reminder due, {n} business days since last contact with the partner" |
| returned | Back from L2 · {n} d | 18 | info | return | "Back from L2, {n} business days ago" |
| notStarted | Not started | 11 | neutral | circle | "Not started" |

Notes
- `Answer due · from L2` replaces the draft wording "Back from L2 · answer due" (25 characters, one over budget). It reads as the job (answer the partner) and keeps the word "L2". The unflagged tag keeps "Back from L2", which matches the chip and the glossary.
- Tag messages use `{n}` as a number and a fixed "d". The separator " · " is part of each message, so translators control it. For `Reminder due · {n} d`, a French catalogue can set `Rappel dû · {n} j`.
- Expansion: the longest tag "Urgent · pick up today" is 22 characters. At +35 % it is about 30, so the Why cell must allow tags to wrap onto the next line (already in ia.md F1.8). Tags never truncate.
- `n` for reminder: business days since on hold or since the last reminder, whichever is later. `n` for returned: business days since the return (the "days since return" value).

**Reminder sent button** (only on rows with the reminder reason)

| key | String | Notes |
|---|---|---|
| `reminder.button` | Reminder sent | Secondary, `size="sm"`, check icon. |
| `reminder.button.a11y` | Record a reminder sent for ticket {number} | `aria-label`; the visible label alone doesn't say which ticket. |
| `reminder.button.loading` | Recording | Hidden label for the loading state (`aria-busy`). |

On mobile the same label sits in the list item's action slot.

**Show more** (when the queue has more than 25 rows after filtering)
| key | String |
|---|---|
| `queue.more` | `Show {count} more` |
| `queue.more.a11y` | `Show {count, plural, one {# more ticket} other {# more tickets}}` |

**All-clear state** (replaces the table when the queue is empty)
| key | String |
|---|---|
| `queue.empty.title` | Nothing needs action |
| `queue.empty.body` | `Checked at {time}. Every ticket is started, none is over {agingEdgeHigh} business days, and no reminder or L2 answer is due.` |

The body lists what was checked, which is the reassurance the lead wants. It is one message with the threshold as a variable. Since "Over {agingEdgeHigh} business days" uses the plural form, the whole sentence is `queue.empty.body` with `{agingEdgeHigh, plural, one {# business day} other {# business days}}` inside it.

**Chip selection with no rows** (a chip filter that matches nothing can't happen because zero chips are hidden, so there is no "no results" state).

### R2 Who has room (card)

| key | String | Notes |
|---|---|---|
| `workload.title` | Who has room | H2 |
| `workload.caption` | `Fewest open first · team average {average} · High load above {highLoadAbove}` | Table caption, `body-sm`, ink-muted. One message so the order can change by locale. `{average}` and `{highLoadAbove}` use one decimal (drop ".0"). |
| `workload.col.engineer` | Engineer | |
| `workload.col.open` | Open | Right-aligned, mono |
| `workload.highLoad` | High load | `StatusPill tone="warning"`, warning icon |
| `workload.open.link.a11y` | `{count, plural, one {# open ticket} other {# open tickets}} for {name}, open in the ticket list` | Link on the count when count > 0 |
| `workload.open.zero.a11y` | `{name} has no open tickets` | Plain "0" |
| `workload.highLoad.a11y` | `High load: more than 150 % of the team average` | `aria-label` / title of the pill |

Empty state (no active engineers)
| key | String |
|---|---|
| `workload.empty.title` | No active engineers |
| `workload.empty.body` | Add or activate an engineer to see who has room. |
| `workload.empty.link` | Manage users |

"High load" stays neutral about the person: it's a state of the workload, not a judgement ("overloaded", "above average" were rejected in the glossary).

### R3 Closing for good tonight (card)

| key | String | Notes |
|---|---|---|
| `closing.title` | `Closing for good tonight ({count})` | H2. Count is in the heading, once. |
| `closing.item` | `#{number} · {partner}` | `ListItem` title. Number mono. Owner is the `meta` text. |
| `closing.owner.empty` | Unassigned | Muted, same word as in the queue. |
| `closing.more` | `+{count} more` | Link to `/tickets?ids=…`. Shown above 8 items. |
| `closing.more.a11y` | `Show all {total} tickets closing tonight in the ticket list` | |

There is no caption. The heading already says what happens ("closing for good"), and the popover explains the reopen window.

Not rendered when 0 (see the Clear line).

### "How this is counted" popover (the only ⓘ)

Title: **How this is counted**. Width 360 px. Use definition-list structure (term, then text). Variables come from Settings and are pluralised with the business-days rule.

| Term | Text |
|---|---|
| Age | Business days since the ticket was received. Weekends and Belgian public holidays don't count. Under one business day, the age shows in hours. |
| Urgent | Tickets with high urgency that are not started. "Overdue" means the day they arrived has ended. "Pick up today" means they arrived today. |
| Not started | Tickets whose status is Not yet started, whatever their age. |
| Over {agingEdgeHigh} days | Tickets the team is working on (not started, in progress or reopened) that were received more than `{agingEdgeHigh, plural, one {# business day} other {# business days}}` ago. On hold and at L2 don't count. |
| Reminder due | Tickets on hold waiting for the partner, with no reminder for `{reminderAfterDays, plural, one {# business day} other {# business days}}` or more. Counted from when they went on hold or from the last reminder. "Reminder sent" restarts the count. |
| Back from L2 | Open tickets whose latest change was the return from L2. They become "Answer due" after `{l2ReturnedUnansweredDays, plural, one {# business day} other {# business days}}` without an answer. |
| Who has room | Open tickets per engineer, fewest first. "High load" means more than 150 % of the team average. |
| Closing for good tonight | Solved tickets whose reopen window (`{reopenWindowDays, plural, one {# business day} other {# business days}}`) ends today. After tonight they can't be reopened. |
| Several reasons | A ticket with several reasons appears once. The counts above can add up to more than "All". |

Link at the bottom: **Change thresholds in Settings** (→ `/admin/settings`).

Notes
- The last row ("Several reasons") answers the one confusion the design creates (chip counts that add up to more than All). It lives here instead of as an on-page caption, so there is no extra visible text.
- Terms in the popover match the visible tag and chip names exactly.
- "Who has room" and "Closing for good tonight" repeat the card heading as terms; this is fine because the popover is a lookup, not a caption.

---

## System messages

### Whole-tab states
| State | Title | Body | Action |
|---|---|---|---|
| Load error (Alert, danger) | Daily operations could not be loaded | The data didn't load. Your other dashboard tabs still work. | Button: **Try again** |
| First load | (skeleton, no text) | | `aria-busy` region; sr text "Loading daily operations" |

`error.title`, `error.body`, `error.retry`. No error codes shown. If the server returns an error id, add `Reference: {id}` as a separate muted line (`error.reference`).

### Refresh
| Event | Type | String |
|---|---|---|
| Refreshing | inline | Spinner with label "Refreshing" |
| Refresh succeeded | none | Relative time resets to "just now". No toast (visible change is enough). |
| Refresh failed | toast, danger | `Couldn't refresh. Showing data from {time}.` |
| Offline | toast, danger | `You're offline. Showing data from {time}.` |

### Reminder sent (F2)
| Event | Type | String |
|---|---|---|
| Success | toast, success | `Reminder recorded. Next one in {reminderAfterDays, plural, one {# business day} other {# business days}}.` |
| Error, generic | toast, danger | Title `Reminder not recorded`, body `Try again in a moment.` |
| Error, API message | toast, danger | Title `Reminder not recorded`, body = API message, unchanged |
| Error, 403 | toast, danger | Title `Reminder not recorded`, body `Only admins can record reminders.` |
| Error, 404 (ticket gone) | toast, danger | Title `Reminder not recorded`, body `Ticket {number} no longer exists. Refresh the page.` |
| Error, 409 (no longer waiting) | toast, danger | Title `Reminder not recorded`, body `Ticket {number} isn't waiting for the partner any more. Refresh the page.` |

No confirmation dialog (non-destructive, frequent). No Undo.

### Filter
| Event | Live-region message (polite) |
|---|---|
| Chip pressed, not All | `Showing {shown} of {total} tickets: {label}.` |
| All selected | `Showing all {total} tickets.` |
| Selected chip drops to 0 after refresh | `No more {label} tickets. Showing all {total} tickets.` |

`{label}` is the chip's plain label ("Urgent", "Not started", "Reminder due", "Back from L2", "Over 3 days"). In the "No more" message a label such as "Urgent" would read "No more Urgent tickets" with a capital; the catalogue therefore has one lowercase form per chip (`chip.urgent.lower`: "urgent", `chip.notStarted.lower`: "not started", `chip.reminder.lower`: "reminder due", `chip.returned.lower`: "back from L2", `chip.old.lower`: "over {days} days"). The first two messages keep the capitalised label.

### Other
| Event | String |
|---|---|
| Show more expanded | Live region: `Showing {total} tickets.` (focus goes to the first new row) |
| Reminder removed the last row | Live region: `Reminder recorded. Nothing else needs action.` |
| Many results | No message. |
| Row with no partner name | Partner cell shows "No partner" (muted) |
| Row with no owner | "Unassigned" (muted) |

### Form errors
There are no form fields on this page.

---

## Accessibility strings

### Icon-only buttons and links
| Element | Accessible name |
|---|---|
| Refresh | Refresh data |
| How this is counted | How this is counted |
| Reminder sent (per row) | Record a reminder sent for ticket {number} |
| Count links (workload) | `{count, plural, one {# open ticket} other {# open tickets}} for {name}, open in the ticket list` |
| Count links (Age line) | `{count, plural, one {# ticket} other {# tickets}} aged {from} to {to} business days, open in the ticket list` |
| Ticket link | `Open ticket {number}, {partner}` |
| "+N more" (closing) | `Show all {total} tickets closing tonight in the ticket list` |

### Landmarks and headings
| Element | Name |
|---|---|
| Queue card | `<section aria-labelledby>` pointing to H2 "Needs action today" |
| Who has room card | Section named by H2 "Who has room" |
| Closing card | Section named by H2 "Closing for good tonight ({count})" |
| Chip group | "Filter the queue" (hidden label) |
| Queue table | Caption "Most pressing first" |
| Workload table | Caption (the `workload.caption` message) |
| Mobile queue list | `aria-label` "Tickets that need action today" |
| Closing list | `aria-label` "Tickets closing for good tonight" |

### Live regions
- One `aria-live="polite"` region for filter changes and "Show more" (messages in System messages).
- Toasts use the DS role (status for success, alert for danger).
- Loading: the skeleton container has `aria-busy="true"` and a visually hidden "Loading daily operations".
- Refresh: the spinner label "Refreshing" is announced once; completion is silent (the time text changes, and this is not announced).

### Status never on colour alone
Every tag has an icon and a word. The "High load" pill has a warning icon and the word. The "Clear" pill has a check icon and the word. Chip selection uses `aria-pressed` plus a visible filled style and a check mark, not just a fill colour.

### Images and icons
No images. Decorative icons use `aria-hidden="true"`. The `EmptyState` check icon is decorative.

### Time elements
`Updated {time}` wraps the time in `<time datetime="{ISO}">` so assistive tech can read the full timestamp. The relative part (`2 min ago`) is `aria-hidden`; the screen-reader text is "Updated at 09:43".

---

## Removed strings (do not carry over)
"Pick up these urgent tickets now", "15 tickets not yet started", "Check how long open tickets have been waiting", "Oldest bucket: more than 3 days (4), oldest first", "Show tickets", "Send a reminder to these partners", "Answer the partner on tickets L2 sent back", "Reopen windows ending today", "Closes tonight" (per-row pill), "Team average" as a heading, "Urgency", "Received", "On hold since", "Last reminder", the per-card empty-state titles and bodies, all eight ⓘ labels except the one "How this is counted".

## Placeholders and open items
- `{agingEdgeLow}`, `{agingEdgeHigh}`, `{reminderAfterDays}`, `{reopenWindowDays}`, `{l2ReturnedUnansweredDays}` come from Settings through the existing settings object. All are integers.
- Nothing here needs `[NEEDS REAL DATA]`: there are no testimonials, statistics or customer names. The example names and numbers in the tables come from the 14/12 screenshot and are only illustrations.
- To confirm with the lead (copy depends on the answer): if "Admin" as owner means unassigned, the owner cell should read "Unassigned" for it, and the glossary should list "Admin" as not a valid owner name. If day 3 counts as late, change `Over {agingEdgeHigh} days` to a lower threshold in Settings; no copy change is needed.
- 409 and 404 reminder messages assume the API returns those codes. If it doesn't, the generic error is used.
