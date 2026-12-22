# Directions: TicketFlow · Internal dashboard › Daily operations

Inputs: `brief.md`, `research.md`, `ia.md`, `design-system/MASTER.md`, the DS package (`@mdesign-solutions/ui` 1.3.2:
`.d.ts`, `styles.css`, `tokens.css`), and the before screenshots (the data source for every row below). `copy.md`
had not landed when I finished, so all strings come from ia.md and are marked for the Writer under **For other roles**.

**The visual language is fixed.** M.Design sets the type (Figtree, JetBrains Mono), the colour tokens, the radii and
the components, and this page does not change them. The three directions therefore differ only in **composition,
density, hierarchy, and how they treat reason tags, chips, the age line and workload**. Every direction uses the same
three regions from ia.md (queue, who has room, closing tonight). C merges the first two, which is a deliberate
deviation flagged below.

**How the specimens were made (honest pixels).** `directions/_render.mjs` server-renders the **real DS React
components** (`AppHeader`, `SideNav`, `Tabs`, `Table`, `List`/`ListItem`, `Tag`/`TagGroup`, `StatusPill`, `Badge`, `Link`,
`IconButton`, `Button`, `Avatar`) with `react-dom/server` and links the package's own `styles.css`. Fonts and tokens come
from that stylesheet. Dark mode is the DS selector `[data-theme="dark"]`, set from `prefers-color-scheme` by a
one-line script. The only hand-written CSS is layout (grid/flex/gap, the Tailwind equivalent) plus static copies of
DS `:hover`/`:focus-visible` rules for the state strip. Run it with `node .ux-forge/daily-ops/directions/_render.mjs` from the project root.

Data shown (16/12, 09:43): 17 distinct tickets (3 urgent-overdue, 4 over 3 business days, 10 more not started), 15 not
started in total, age buckets 0 / 14 / 4, 0 reminders, 0 L2 returns, 6 engineers (team average 3.7, high load above
5.5), 5 closing tonight. The reminder row (#41020) appears **only** in each specimen sheet, labelled as a state
sample from ia.md F2.

## Subject's world (references collected first)

1. **The shift-handover sheet** in a telecom network operations centre: a ruled sheet with ticket, owner and remark
   columns, initialled at 08:00. One line per item, no decoration.
2. **Emergency-department triage (Manchester Triage System):** a few severity bands, each with a maximum waiting time.
   The band, not the patient file, tells you how long you may wait.
3. **The morning stand-up / T-card planning board** used by field-maintenance teams: one rail per person, each person's
   cards hang under their name, and an overloaded rail is visible at a glance.
4. **Fibre-network vocabulary** of the partners (UNIT-T, CIRCET, EQUANS, BESIX): duct, sheath, splice. It is ordered
   and labelled, and a code is read before a name. This is why ticket numbers lead every row in mono.
5. **The M.Design zellige tile:** square tiles on a gold grout line. The DS already brings this through `Avatar`
   tiles, the `grout` divider and the tile-teal accents, so the page needs no extra ornament.

---

## A · Calm ledger (grounded)

**Concept.** A shift-handover ledger: one ruled sheet with every ticket once, read top to bottom. Nothing is coloured
except the reason a ticket is there, so the three red pills are the first thing the eye finds.

**Style family.** Swiss / Modern product ("Linear-style"), restrained [styles.md]. It takes the single table and the
grid discipline. It leaves out card chrome: no `Card` around the queue, because the old page's card-in-card was part of
the mess. Sections are an `h2` followed by a DS `Table`/`List`.

**Composition (follows ia.md exactly).** At ≥1280 px: queue `minmax(0,1fr)` + side column 320 px (Who has room, Closing
tonight). Between 768 and 1279 px: queue full width, with the two side blocks side by side below it. Under 768 px: the queue becomes a `List`.

**Type.** DS classes only. `heading-sm` H2s, `label` for column heads and chips, `body-ui` cells, `body-sm` ink-muted
topic line, `caption` in pills, mono (`data`) for ticket numbers, ages and counts. The age unit "d" is set in the text
face at 13 px muted, so mono "3 d" doesn't gape. Screen readers hear "3 business days". Blend-check (fonts.md) is not
applicable: the faces are the brand's, served by the package (no Google Fonts request).

**Colour** (tokens, not new colours). Dominant: `surface-000` (main), `surface-200` (table head), `ink`. The only accents are
the reason pills: `status-no` on `status-no-subtle` (Urgent · overdue, 3 rows), `status-partly` on `-subtle` (Over 3
days, High load) and the neutral pill (Not started). `brand-strong` is used only for links. Roughly 92 % neutral, 6 %
pill grounds, 2 % red. Dark mode uses the DS dark tokens unchanged. Contrast table: see **Contrast** below.

**Shape & space.** DS radii: `radius-md` on the table/list wrap, `radius-pill` on chips and pills, no shadows. `Table
density="compact"` with `table-layout: fixed` (Ticket 72 · Partner/topic flex · Owner 140 · Why 136 · Age 36). Rows are
two lines (partner over topic; Why pills stacked), about 60 px. Filter block: row labels "Why" / "Age" in a 40 px label
column, chips at 32 px.

**Imagery & icons.** No imagery: the data is the picture. Lucide icons via the DS: `info` (How this is counted),
`refresh-cw`, and the pill icons (`x`, `clock`, dot).

**Motion.** One moment: **filtering**. Non-matching rows disappear at once (no animation, so nothing slides under the
cursor), and the polite live region announces "Showing 3 of 17 tickets: Urgent". Hover colour changes at 120 ms (DS).
What never moves: row order (no auto-refresh) and the side column.

**Signature.** *Colour only means "why".* The Why column is the only place with colour on the page: three red pills at
the top of a calm cream-and-white ledger.

**Key screen (1440).**
```
Tabs ─────────────────────────────────────────────── Updated 09:43 · 2 min ago ⟳
Needs action today                          ⓘ │ Who has room
Why  (✓All 17)(Urgent 3)(Not started 15)        │ Fewest open first
Age  0–1 day 0   2–3 days 14̲   (Over 3 days 4)  │ Team average 3.7 · High load above 5.5
✓Clear  no reminder due · no L2 return to answer│ ┌Engineer─────────────────Open┐
┌Ticket─Partner / topic──────Owner──────Why──────────Age┐ │ Morad ELferdousy           0 │
│#31905 UNIT-T               Abdellah   [✕Urgent·overdue] 3d│ │ …                          │
│       Duct / Cable Ops     EL Bahli   [•Not started]     │ │ Issam El-farissi [High]   9̲ │
│#70072 ALPHATELECOM …       Issam …    [✕Urgent·overdue] 2d│ └────────────────────────────┘
│#31898 YUNGO · Export…      Abdellah   [◷Over 3 days]    6d│ Closing for good tonight 5
│ … 17 rows, about 60 px each                               │ #80092 · ZTE / Younesse Ait Ouarab
└───────────────────────────────────────────────────────────┘ …
390: chips wrap; queue = List (number · partner / owner · topic / pills; age right).
```

**Risks.** *A11y:* fine. All pills carry a word, the links are real, and the mobile/desktop copy is swapped with
`display:none`. *Brand fit:* exact. *Build cost:* lowest, since it is ia.md as written. *Product risk:* the one-colour rule is
diluted by **15 neutral "Not started" pills** (ia keeps them so the filter matches the rows), and 2-line rows plus stacked
pills put only about 7 rows on the first screen. The page hierarchy is still "one long table". It is the direction most likely to
look like "a filtered ticket list" (research Value risk).

### Preview A
```
A · Calm ledger: one ruled table, colour only in "Why"
Fonts  Figtree (DS text) · JetBrains Mono (numbers, ages)
Tokens surface-000 #fff/#152c34 · surface-200 #f3ebcf/#183139 · ink #1f3f4a/#f3ebcf
       status-no-subtle #f6e0da/#3d221c · status-partly-subtle #f8ecc4/#3a3110 · brand-strong #2f5f70/#7fb3c4
Signature  the Why column is the only colour on the page
  Needs action today            ⓘ │ Who has room
  (✓All 17)(Urgent 3)(Not started 15)│ Morad 0 · Admin 1 · …
  #31905 UNIT-T  Abdellah [✕Urgent·overdue] 3d│ Issam [High load] 9
Specimen  .ux-forge/daily-ops/directions/calm-ledger.html
Shots     .ux-forge/daily-ops/directions/shots/calm-ledger/{1440x900,390x844}-{light,dark}@2x.png, full/1440x900-{light,dark}.png
```

---

## B · Triage bands (bold)

**Concept.** Hospital triage applied to the queue. Each ticket goes into its most severe band, and the **band, not the
row, says why**. Bands are ordered by rule: the same-day rule, then the 3-day promise, then routine. Row height and
weight drop band by band, so severity reads before any word does.

**Style family.** Modern product layout with editorial hierarchy [styles.md: Editorial "size and position carry
rank"]. It takes the decisive step changes between levels. It leaves out any colour fields: band headers stay the DS
`List` header (surface-200), and only the pill in each header is coloured.

**Composition.** At ≥1280 px: queue `minmax(0,1fr)` + a **slim 264 px rail**. Between 768 and 1279 px: rail below, two columns. The
queue is up to three DS `List`s, one per non-empty band, each with a `header` holding a `StatusPill` (Overdue / Late /
Waiting), an `h3` title with a `Badge` count, and the rule on the right in muted text:
1. **Urgent, not picked up `3`**: "Same-day rule: start on the day it arrives". Default density, 56 px rows, owner in 600 weight.
2. **Over 3 business days `4`**: "Past the 3-day promise, oldest first". 48 px rows, plus a status pill (In progress /
   Not started), the one place where status adds information.
3. **Not started, 3 days or less `10`**: "Inside the promise; get them started". Compact 40 px single-line rows.

Each row is one `ListItem href` (the whole row is the link): number (mono 600), partner (600) and topic (muted),
`user`-icon + owner, age on the right. **No per-row reason tags** where the band already says it. **No filter chips:**
the bands already split the queue, and the ia's chips would be a second way to say the same thing. The ia's age line and
Clear line become one summary `dl` under the H2: *Inbox 15̲ not started in total · Younger 0–1 day 0 · 2–3 days 14̲ ·
✓Clear no reminder due · no L2 return to answer.* "15" links to `/tickets?ids=` (those 15 are spread over bands 1–3, so the link
shows them together; it is not a repeat). The 3+ count lives only in band 2's header.

**Type.** As A, plus `label` in 600 for band titles (h3). The weight step from band 1 to band 3 (owner 600 vs 400,
row 56 vs 40 px) is the hierarchy device.

**Colour.** As A, but with less of it: about 3 coloured pills in band headers instead of 31 pills in rows. Red appears exactly once per screen
(the Overdue band pill). Dark mode: DS tokens.

**Shape & space.** `radius-md` List wraps, `space-3` (16 px) between bands, rows on a 3-column inner grid (80 px ·
1fr · 220 px) + meta. At 390 the grid becomes three lines: `#31905 UNIT-T` / topic / owner.

**Imagery & icons.** `user` (16 px, ink-muted) marks the owner because there is no column header. Pill icons come from the DS.

**Motion.** One moment: after **Reminder sent**, the row leaves its band (200 ms height/opacity collapse, `ease-standard`)
and the band's Badge count updates. A band that reaches 0 disappears with it. Reduced motion: instant. What never moves: band order.

**Signature.** *The band header as a triage label:* `[✕ Overdue]  Urgent, not picked up [3] ……… Same-day rule: start on
the day it arrives`. The rule is stated at the point of action, so the threshold explains itself (research: "show
thresholds only where they explain a flag").

**Key screen (1440).**
```
Tabs ─────────────────────────────────────────────── Updated 09:43 · 2 min ago ⟳
Needs action today                                         ⓘ │ Who has room
Inbox 15̲ not started in total   Younger 0–1 day 0 · 2–3 days 14̲  ✓Clear …│ Open tickets, fewest first
┌[✕Overdue] Urgent, not picked up [3] ── Same-day rule: start on the day it arrives┐│ Team average 3.7
│#31905  UNIT-T  Duct / Cable Operations          👤 Abdellah EL Bahli   3d││ Morad ELferdousy     0
│#70072  ALPHATELECOM  Application / System Error 👤 Issam El-farissi    2d││ …
│#000005 ALPHATELECOM  Application / System Error 👤 Admin               2d││ Issam El-farissi     9
└──────────────────────────────────────────────────────────────────────────┘│ [High load]
┌[◷Late] Over 3 business days [4] ─────────────── Past the 3-day promise…┐│ Closing for good tonight 5
│#31898  YUNGO  Export / Schemes  (•In progress)  👤 Abdellah EL Bahli   6d││ #80092 · ZTE
│ … 4 rows                                                                   ││ Younesse Ait Ouarab …
└──────────────────────────────────────────────────────────────────────────┘│
┌[•Waiting] Not started, 3 days or less [10] ───── Inside the promise…┐ (compact rows)
```

**Risks.** *Model:* bands split "not started" across bands 1–3, the reason ia.md rejected groups. Mitigation: the
summary carries "Inbox 15 not started in total". Test it (research assumption 1). *DS fit:* `List` header holding an
`h3` + `Badge` is valid DS use. Whole-row links make the accessible name long ("#31905 UNIT-T Duct / Cable Operations
Abdellah EL Bahli"), which is acceptable but verbose. *Definition risk:* the band 3 title says "3 days or less" while research
still asks whether day 3 is "at risk" or "breached". If day 3 is late, those rows move to band 2 with no design change. *Build
cost:* low to medium. It needs grouping by best rank (already in ia's `QueueTicket.rank`), and List replaces Table for
desktop and mobile alike (**one** markup, no `hidden md:block` duplicate).

### Preview B
```
B · Triage bands: the band says why; row weight drops with severity
Fonts  Figtree (DS text) · JetBrains Mono (numbers, ages, counts)
Tokens surface-200 #f3ebcf/#183139 (band heads) · status-no #a23f2a/#e8876e on -subtle (once)
       status-partly #7f5c00/#efb104 on -subtle · ink #1f3f4a/#f3ebcf · ink-muted #556b71/#a9bcbf
Signature  [✕Overdue] Urgent, not picked up [3] …… Same-day rule: start on the day it arrives
  ┌[✕Overdue] Urgent, not picked up [3]─────────┐ │Who has room
  │#31905 UNIT-T Duct/Cable   👤Abdellah    3d│ │Morad 0 … Issam 9
  ┌[◷Late] Over 3 business days [4]─────────────┐ │Closing tonight 5
  ┌[•Waiting] Not started, ≤3 days [10] (compact)┐
Specimen  .ux-forge/daily-ops/directions/triage-bands.html
Shots     .ux-forge/daily-ops/directions/shots/triage-bands/{1440x900,390x844}-{light,dark}@2x.png, full/…
```

---

## C · Roster (unexpected, conventional to use)

**Concept.** The morning stand-up sheet. The lead acts by talking to people, so **every ticket sits under the person who
has to move it**, and the open count sits next to the name. Workload and queue become one object: who is stuck, who is
overloaded and who has room are read on the same row.

**Style family.** Sidebar/app-shell product UI, with a "group by assignee" table (Jira, Front, Zendesk all offer it, so
the interaction is familiar [Jakob]). It takes the grouping. It leaves out swimlane boards and drag: this is a read-and-act page.

**Composition.** One full-width `Table` (Owner 248 · Needs action today · Open 72) under a filter strip. **Owner** cell:
`Avatar` (initials on the DS tile) + name (`label`) + `StatusPill warning "High load"` when > 150 %. **Needs action** cell:
that person's escalated tickets one per 40 px line (number link · partner · topic · tags · age), then **one routine line**:
"3 not started, 3 days or less  #31906̲ #31907̲ #31908̲". **Open** is the workload figure, linked to `/tickets?ids=`. Owners
are sorted by their most severe ticket (then oldest), so people with nothing to do (Morad, 0 open) end up at the bottom,
which is where "who has room" is read. Closing tonight is a quiet wrapped inline list below the roster (`#80092̲ ZTE Younesse
Ait Ouarab · …`). Under 768 px, each person becomes a DS `List` whose header is the person (avatar, name, High load, "7̲ open").

**Tag treatment (the divergence).** Show **exceptions only**. Escalation pills appear (Urgent · overdue, Over 3 days), and
**"In progress" marks the two started tickets**, because on this page "not started" is the norm (15 of 17). The rule is stated
once in the caption: "Tickets are not started unless marked In progress." That removes 15 repeated pills. Filter chips
(All 17 · Urgent 3 · Over 3 days 4 · Not started 15) still filter the roster in place.

**Type.** As A. Owner names in `label` 600 are the row anchors, and ticket numbers stay mono links.

**Colour.** About 9 pills on the whole page (3 red, 6 amber or teal) instead of 31. `tile-teal` appears only in the avatar
tiles, which are DS identity, not new colour. Dark mode: DS tokens.

**Shape & space.** Table rows grow with their content. Cells are top-aligned (`vertical-align: top`; DS Table has no cell
`className`, so this is one rule in `globals.css` scoped to a `className` on the Table). Inner ticket lines are divided by 1 px
`line` rules and sit on a grid of 80 px · 1fr · auto · 44 px.

**Imagery & icons.** `Avatar` initials (on-brand tiles) are the only "imagery". They anchor each block for the scan, and
they are optional (see the tells audit).

**Motion.** One moment: filtering by chip collapses each person's non-matching lines, and people with no match fold to
their name row ("Nothing matches"), all instantly, with the live region. What never moves: person order during a visit.

**Signature.** *The person row:* `[AE] Abdellah EL Bahli [◷High load]` on the left, their urgent, late and routine
tickets on the right, `7̲` open at the far right. The conversation the lead is about to have is already assembled.

**Key screen (1440).**
```
Needs action today, by owner                                                       ⓘ
Why (✓All 17)(Urgent 3)(Over 3 days 4)(Not started 15)   Younger 0–1 day 0  2–3 days 14̲
✓Clear no reminder due · no L2 return to answer
Most pressing owner first. Tickets are not started unless marked In progress. Team average 3.7 open, High load above 5.5.
┌Owner──────────────────┬Needs action today──────────────────────────────────────────────┬Open┐
│[AE] Abdellah EL Bahli │#31905̲ UNIT-T · Duct / Cable Operations     [✕Urgent·overdue]  3d│  7̲ │
│     [◷High load]      │#31898̲ YUNGO · Export / Schemes  [◷Over 3 days][•In progress]   6d│    │
│                       │#31903̲ HETA · YAML / Import Error            [◷Over 3 days]      4d│    │
│                       │3 not started, 3 days or less  #31906̲ #31907̲ #31908̲              │    │
│[IE] Issam El-farissi  │#70072̲ ALPHATELECOM · Application / …        [✕Urgent·overdue]  2d│  9̲ │
│     [◷High load]      │#90030̲ FIFTHNET · Other  [◷Over 3 days] … 4 not started #90036̲ … │    │
│[A]  Admin             │#000005̲ ALPHATELECOM · Application / …       [✕Urgent·overdue]  2d│  1̲ │
│[MA] Mohamed amin H.   │#90024̲ … [◷Over 3 days][•In progress] 5d · 2 not started #90035̲ #90037̲│ 3̲│
│[ZM] zafivavaly m. d.  │Not started, 3 days or less  #80107̲                               │  2̲ │
│[ME] Morad ELferdousy  │Nothing needs action                                               │  0 │
└───────────────────────┴───────────────────────────────────────────────────────────────────┴────┘
Closing for good tonight 5   #80092̲ ZTE Younesse Ait Ouarab   #90032̲ BESIX Mohamed amin HAJJOUM …
```

**Risks.** *Deviation from ia.md:* it merges R1 + R2, collapses routine tickets to numbers, and inverts the status
encoding. The Architect must confirm, and research assumption 1 must be retested with this model. *Global order:* the 3
urgent tickets sit in 3 different blocks (first line of each, the only red). With 6 engineers all are on the first
screen at 1440, but with 8 people and a long weekend that may not hold. Mitigation: blocks show escalated lines only,
plus one routine line. *Sensitivity:* a person-centred page leans toward the "per-engineer scoreboard" research warns against.
It is admin-only, uses the neutral "High load" wording, and has no ranking language. Don't screen-share it in a team stand-up without
thinking. *"Admin" as owner:* rendered as a person here, which misleads if Admin means unassigned (open question). It
should become an "Unassigned" row at the top. *A11y:* routine numbers show partner/topic only on hover. In the build,
give each link `sr-only` text ("UNIT-T, Other, 3 business days") and use a DS `Tooltip`, not `title`. *Build cost:* medium.
It needs a `groupByOwner` transform, a Table cell `vertical-align` rule, and per-person mobile Lists.

### Preview C
```
C · Roster: every ticket under the person who must move it; workload on the same row
Fonts  Figtree (DS text) · JetBrains Mono (numbers, ages, counts)
Tokens surface-000 #fff/#152c34 · surface-200 #f3ebcf/#183139 · tile-teal #3e778a (avatar tiles)
       status-no on -subtle (3×) · status-partly on -subtle · tile-teal-subtle #e3eef0/#163842 (In progress)
Signature  [AE] Abdellah EL Bahli [High load] │ urgent · late · "3 not started #31906 #31907 #31908" │ 7 open
  Why (✓All 17)(Urgent 3)(Over 3 days 4)(Not started 15)   Younger 0–1 d 0 · 2–3 d 14
  [AE] Abdellah  │#31905 UNIT-T [✕Urgent·overdue] 3d · #31898 [◷Over 3 days][In progress] 6d│ 7
  [IE] Issam     │#70072 ALPHATELECOM [✕Urgent·overdue] 2d · 4 not started #90036 …   │ 9
  [ME] Morad     │Nothing needs action                                                    │ 0
Specimen  .ux-forge/daily-ops/directions/roster.html
Shots     .ux-forge/daily-ops/directions/shots/roster/{1440x900,390x844}-{light,dark}@2x.png, full/…
```

---

## Contrast (both themes, `KIT/scripts/contrast.mjs`)

The main area of the app is `surface-000`; MASTER only documents contrast on `surface-100/200`. I checked the pairs these
directions put on `surface-000`, and the ones they introduce:

| Pair | Light | Dark | Result |
|---|---|---|---|
| `ink` on `surface-000` | 11.24:1 | 12.20:1 | pass |
| `ink-muted` on `surface-000` (topic, captions, Clear line) | 5.63:1 | 7.37:1 | pass |
| `brand-strong` on `surface-000` (links, numbers) | 7.02:1 | 6.34:1 | pass |
| `ink-muted` on `surface-200` (table head, List header rule text) | 4.72:1 | 6.92:1 | pass |
| `ink` on `surface-200` (band titles B) | 9.42:1 | 11.45:1 | pass |
| `status-no` on `status-no-subtle` (Urgent · overdue) | 5.06:1 | 5.62:1 | pass |
| `status-partly` on `status-partly-subtle` (Over 3 days, High load) | 5.18:1 | 6.74:1 | pass |
| `brand-strong` on `tile-teal-subtle` (selected chip, In progress) | 5.93:1 | 5.45:1 | pass |
| `line-strong` on `surface-000` (chip / secondary-button border, UI) | 3.98:1 | 4.08:1 | pass (≥ 3:1 UI) |
| `tile-teal` on `surface-000` (selected-chip border, UI) | 4.99:1 | **2.92:1** | **dark fails 3:1**. The selected state is still conveyed by the check icon (`brand-strong` on `tile-teal-subtle` 5.45:1) and `aria-pressed`, so 1.4.11 holds. This is a DS issue (see For other roles); no direction depends on that border alone. |

No direction introduces a new colour, so no pair was changed. 390 px: no horizontal scroll in any direction (Tabs scroll
inside their own strip, as the DS does).

## Tells audit

Self-review prompt [anti-generic], run on the plan and on the 1440/390 screenshots.

**A · Calm ledger.** *Cover the logo: could it be any helpdesk?* Partly, yes. It is the most interchangeable of the three.
What makes it this product: reason pills worded as the job, business-day ages, "Closing for good tonight".
- Badges that encode little: 15 × "Not started" pills. **Kept, justified:** ia.md keeps them so the Not started filter matches what the rows say. B and C remove them.
- Middle-dot strings ("Updated 09:43 · 2 min ago", "no reminder due · no L2 return to answer", "#80092 · ZTE"): **kept**, because they separate data values, not slogans.
- Identical rounded cards: **removed**. There are no cards, only section headings and DS tables.
- Eyebrows, gradients, glass, emoji, side-tabs, icon-tile triads, decorative dividers: none.

**B · Triage bands.** *Interchangeable?* No. The severity band with its rule on the same line is specific to a team with a
same-day rule and a 3-day promise.
- Repeated `user` icon on every row: **kept**, because it labels the owner when there are no column headers (it encodes information).
- Band pill word next to the band title ("Overdue" + "Urgent, not picked up"): **kept**. The pill is the state (and the only red), the title is the rule. They answer different questions.
- Repeated structure (three similar headers): **justified**. It is a true sequence of severity, and density drops band by band, so the sections are not equal-weight blocks.
- Middle dots in the summary line: kept, for data separation.

**C · Roster.** *Interchangeable?* No. A support queue regrouped as the lead's stand-up, with workload on the same row, is
specific to the lead's job.
- `Avatar` initials on every person: borderline decoration. **Kept, with a reason:** they are the scan anchor for 6–8 blocks and are DS identity tiles. Drop them if the build feels busy. Nothing depends on them.
- Inner 1 px rules between ticket lines: **kept**. They track wide lines across to the age; ruled ledger lines carry the reading path.
- One emphasised word / copy tells: none. Captions are plain sentences.

Specimen sheets (below each page) use an eyebrow ("Specimen sheet · not part of the product") to separate them from the
product. This does not apply to the page itself.

## Recommendation

**Recommend C · Roster, with B · Triage bands as the fallback if the lead tests queue-first. Not A.**

Reasons, tied to research.md:
1. **The success action includes "by whom".** The page must answer "what needs action now, **by whom**" in under 60 s
   (brief, research §Success). In A and B "who" is a column the lead must assemble across rows. In C it is the row. The lead
   reads "Abdellah: one urgent, two late, three waiting, high load" in one fixation. That is the conversation they are
   about to have (JTBD 2, hand-off).
2. **It removes the most UI.** The user's complaint is redundancy and pointless UI. C deletes a whole region (Who has room
   is now the Open column), 15 repeated pills, and a second table. Counts appear once: chips, Open, the routine line and Closing.
3. **It answers "who has room" with no extra glance.** The lead decides reassignment on the same screen: Morad (0 open,
   nothing needs action) at the bottom, Issam (9, High load) above. In A and B the lead cross-references a side panel.
4. **First screen at 1440 holds every escalated ticket (7) and every owner who has one.** A shows about 7 rows, B shows bands
   1–2 (also 7), C shows those 7 *plus* the 10 routine tickets as numbers, so the full queue sits above the fold.
5. **It beats a filtered ticket list (research Value risk).** No ticket list can group by owner with workload and
   exceptions-only tags. A is the one most likely to make the lead think "I could use Tickets with a filter".

Conditions before Design Systems/Front-end start: the Architect confirms the R1+R2 merge. Resolve "Admin = unassigned?"
first, because with C it decides whether the top block is a person or an "Unassigned" row. Run research's think-aloud #1
as **C vs B** ("Find what you would act on first, and who you'd talk to"). If leads look for severity before people, ship B.
B's band header is also the right treatment for C's mobile List headers, should the lead ask for a severity view later.

## Assumptions
- The before-screenshot data (16/12 09:43) is representative: 10–30 tickets, 5–8 engineers.
- "3 days or less" for routine not-started tickets (B band 3, C routine line) uses today's `agingEdgeHigh` (Over 3 days =
  4+). If day 3 is already late, only the wording and grouping change.
- The app's main area is `surface-000` (globals.css `.tf-shell__main`), so contrast was checked there.
- No primary button and no text input exist on this page (ia.md), so the specimen state strip shows the page's real controls
  (filter chip, Reminder sent, ghost refresh, ticket link) instead of inventing them.

## For other roles
- **Design system (M.Design package owner):** in dark mode the selected `Tag` filter chip border (`tile-teal` on
  `surface-000`) is 2.92:1 and its ground (`tile-teal-subtle` #163842 on #152c34) is nearly invisible. Only the check icon
  carries the state. Suggest `border-color: var(--brand-strong)` for `.md-tag--filter.is-selected` in dark mode.
- **Architect:** C merges R1 and R2, uses "In progress as the exception" instead of a "Not started" tag per row, and collapses
  routine tickets to number links per owner. B drops the filter chips (the bands replace them) and moves the 3+ count into band
  2's header. Both need sign-off against ia §1/§2.
- **Writer (copy.md):** strings to confirm: B band titles and rules ("Urgent, not picked up" / "Same-day rule: start on the day
  it arrives"; "Over 3 business days" / "Past the 3-day promise, oldest first"; "Not started, 3 days or less" / "Inside the
  promise; get them started"; pills Overdue / Late / Waiting). C caption ("Most pressing owner first. Tickets are not started
  unless marked In progress. Team average 3.7 open, High load above 5.5."), routine line ("3 not started, 3 days or less"),
  "Nothing needs action". Age unit "d" with sr text "business days".
- **Front-end:** C needs `className` on the DS `Table` + one `globals.css` rule (`td { vertical-align: top }`), because the DS
  exposes no cell class. B's whole-row `ListItem href` replaces both the Table and the mobile List (one markup). Routine
  number links need sr-only partner/topic/age and a DS `Tooltip`, not `title`. `_render.mjs` shows exact DS props for every element.
- **Accessibility:** check the whole-row link names in B (verbose) and the heading outline in B (`h3` inside `List` header).
