# Design critique, round 2: Admin › Internal dashboard › Daily operations (B · Triage bands)     VERDICT: PASS     CONFIDENCE: high

Evidence: `screenshots/review3/{1440,768,390}-{light,dark}.png` (full page, 2x, live dev data, Updated 10:59). I also
looked at 2x crops of the 1440 header and Urgent band, the Late band, the rail and a Closing row, the 1440 dark Late
band, and the 390 page in three segments (light) plus one dark segment. I sampled pixels for the band-header and pill
grounds. I read the code in `DailyOpsTab.tsx`, `bands.ts`, `ReminderSentButton.tsx`, `focusAfterRefresh.ts` and the
Daily operations block of `globals.css` (lines 359–447).

The Reminder due, Back from L2 and Answer due bands are still empty in the data, so I checked those from code only.
I could not see hover, focus or pressed states in static shots.

This round fixes the problems that held the page back. The summary no longer repeats the bands. The signature is back:
Urgent rows are 56px and bold, Late rows 48px and regular, Waiting rows 40px and light, and the Overdue header is the
only red ground on the page. The 390 rows are two lines, the rail is calm, and the Back from L2 copy reads as a job.
The items still open are small: one ragged Late row at 1440, a pill without a ground, a font slip in Closing, and a
few 768/390 wraps. They go to the polish round and do not block.

## Round-1 follow-up

### Majors
| # | Round-1 finding | Status | Evidence |
|---|---|---|---|
| F1 | "Inbox 15 not started" repeats the bands | **Fixed** | The Inbox item and its HowCounted sentence are gone. The summary is now Clear plus "Open inside the promise". |
| F2 | "Younger" contradicts the band count and is jargon | **Fixed** | "Open inside the promise **15** aged 2–3 days": figure first, the 0 bucket is hidden, Clear comes first, and HowCounted says that in-progress tickets are included. Two residual nits (units, overlap) are in Polish. |
| F3 | The "severity drops band by band" signature is lost | **Fixed** | Measured at 2x: Urgent rows are about 56px with 600-weight owners, Late rows 48px at 400, Waiting rows 40px with a 400 number and partner. The Overdue header is on `--status-no-subtle`, with ink text because ink-muted only reaches 4.45:1 there. Accepted. |
| F4 | 390 rows run to 3–4 lines | **Fixed** | Line 1 is "#31898 YUNGO [In progress]" with the age top-right. Line 2 is the owner, then the topic truncated with an ellipsis. |
| F5 | 768 rows wrap unevenly | **Partly** | Urgent and Late rows are now all two lines. In the Waiting band, the rows with no topic (#31906 WKF, #70068 BESIX, #80107 CAS-VOS) are one line among two-line rows. See Polish. |
| F6 | Back from L2 says the same words three times | **Fixed (code)** | The returned band is "Partner not answered yet" with the rule "Answer the partner with what L2 said". answerDue is "Partner answer due". The row note is "Returned N d ago", and the pill is the only place "Back from L2" appears. |
| F7 | Owner names wrap in the 220px column | **Fixed** | nowrap plus ellipsis with a `title`, in a 240px column. "zafivavaly mahaligny durnaud" fits at 1440 and truncates cleanly at 768 ("zafivavaly mahaligny dur…"). |

### Round-1 Polish list
| Item | Status |
|---|---|
| Band titles at three x positions | **Fixed**: every title and partner starts at the same x (pill slot `--tf-lead: 7.5rem`). |
| Waiting pill has no ground | **Fixed** (`--surface-000`). **But the Late pill now has the same problem in light**: warning-subtle `#f8ecc4` on the header's `#f3ebcf`. See Polish. |
| Linked counts in the text face | **Fixed**: `.tf-countlink` is mono and the rail's "10" shows a slashed zero. |
| Rail caption dangling "·" (1440, 768, 390) | **Fixed**: two lines, no dots, `&nbsp;` before the number. |
| Closing rows too tight | **Fixed**: default density, even padding. |
| Rail 288px, High load inline | **Fixed**. |
| Who has room names bold | **Fixed** (400). |
| "Updated 10:48 · just now" | **Fixed**: it now shows "Updated 10:59" only. |
| Mixed units in band titles | **Fixed**: "Not started, up to 3 business days". |
| Rule stated three times | **Fixed**: "Start on the day it arrives", "Oldest first", "Get them started". |
| Middle dots (rail caption, Closing) | **Fixed**. The Clear-line dot is kept on purpose. The 390 topic "·" was added on my advice, and I now withdraw that advice (see Polish). |
| Age has no unit explanation | **Fixed (code)**: `title={age.full}` on `.tf-age`. |
| 390 icon group gap | **Fixed**: the H2, "Updated", refresh and info fit on one line at 390. |
| 390 rule vs pill text edge | **Partly**: Waiting and Overdue are aligned. The Late pill has no visible ground, so its icon starts about 9px to the right of "Oldest first". |
| Rail starts about 10px below the first band | **Accepted**: still about 11px at 1440. That is fine, as round 1 said. |
| Page subtitle under H1 | **Rejected with reason** (shell, outside this tab). I accept the reason. It stays a For-other-roles item. |
| "Not started" pill contrast in dark | **Fixed / accepted**: the pill ground is quiet but its text reads clearly on the row. |
| Reminder band button at 390 | **Partly (code only)**: `.md-list__actions { flex-basis: 100% }` is present, but the button is not full width, and I can't see it because the band is empty today. |
| "0" for Morad | **Fixed**: mono, muted, aligned on the figure column. |

## Scores

| # | Dimension | Score | Evidence |
|---|---|---|---|
| 1 | Brief fit | 5 | It answers "what needs action, by whom" above the fold at 1440: three bands in severity order, the owner on every row, and Who has room beside them. Reminder sent is wired with toasts and moves focus after the refresh. Nothing on the page repeats anything else. |
| 2 | Five-second clarity | 5 | "Needs action today", then a red Overdue band, then Late, then Waiting. The summary line now reads plainly ("Clear: No reminder due · no L2 return to answer"). No count contradicts a band. |
| 3 | Hierarchy & layout | 4 | One focal column, with severity carried by ground, row height and weight. Two rhythm breaks remain: #90024 at 1440 is 66px among 48px rows (its pill wraps), and at 768 the Who has room list starts about 50px below the Closing list. |
| 4 | Usability | 4 | Rows are links, counts open `/tickets?ids=`, there is one definitions popover with a Settings link, aria-disabled while busy, and focus is restored after Reminder sent. Truncated owners rely on `title`, but the full name is also in Who has room. Hover and focus states could not be seen. |
| 5 | Craft | 4 | At 2x the page now reads as finished: shared title edge, concentric bands, mono figures, balanced rail. Small slips remain: the Late pill has no ground (light), "EQUANS/ZTE" is set in mono in Closing but in the text face in the queue, the 390 Waiting title wraps and pushes "10" to the far edge, and the 390 topic dot has uneven spacing. |
| 6 | Distinctiveness | 4 | Matches the triage-bands specimen, and the signature now survives: 56/48/40 rows, weight dropping band by band, the only red ground on Overdue. No gradients, glass, eyebrows or KPI tiles. |
| 7 | Responsive & themes | 4 | 390 is two-line and about 2,470 CSS px tall (it was 2,880). 768 is mostly even. Dark looks designed rather than inverted. In dark, though, the Late and Waiting header ground (`#183139`) is only about 1.07:1 against the rows (`#152c34`), so the hairline does all the work. Nothing overflows. |
| 8 | States & content | 4 | Empty states and the Clear line are honest, and the L2 copy is fixed. "aged 2–3 days" breaks the "business days" unit used everywhere else, and 10 of the 15 "inside the promise" tickets are the Waiting rows on screen. |

Average **4.25**. No blocker, every dimension is 3 or higher, Craft is 4 and Distinctiveness is 4: **PASS**. The one
Major below should still go into the polish round.

## Findings

### [Major] 1440: a long topic pushes the Late status pill onto its own line
Where: 1440 light and dark, Late band, row #90024 ("EQUANS Sheath / Cable Connectivity" + "In progress"). `.tf-qrow__what` (flex-wrap: wrap) in `globals.css`.
Saw: The pill drops under the partner, so the row is about 66px among 48px rows. The pills on the other Late rows also sit at three different x positions (after "Export / Schemes", "Other" and "YAML / Import Error"). This recurs whenever partner, topic and pill together are wider than about 340px.
Violates: rhythm and similarity [Refactoring UI, Gestalt]; polish ("truncation is deliberate"). It is also inconsistent with 768 and 390, where the pill already follows the partner.
Fix: at ≥1280 put the status right after the partner and let the topic truncate. `@media (min-width:1280px){ .tf-band--late .tf-qrow__what { flex-wrap: nowrap; } .tf-qrow__status { order: 2; flex: none; } .tf-band--late .tf-qrow__topic { order: 3; flex: 0 1 auto; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; } }`. Put `title={t.topic}` on `.tf-qrow__topic` so a cut topic stays readable on hover. Scope it to the Late band, because only Late rows carry a status and the other bands need the note to wrap.

## Polish list

- [daily 1440/768/390 light] Late band pill: its warning-subtle ground (`#f8ecc4`) disappears on the header's `#f3ebcf`, so the clock icon floats about 9px in from the band edge and from "Oldest first" at 390 → give every header pill the same ground: replace the selector `.tf-band--waiting .tf-band__pill .md-pill, .tf-band--overdue .tf-band__pill .md-pill` with `.tf-band__pill .md-pill { background: var(--surface-000); }` (Late's text stays `--status-partly`).
- [daily all all] Closing for good tonight title: the partner ("ZTE", "BESIX", "EQUANS") renders in the mono face, while the queue sets partners in the text face → `.tf-closing__title > span:last-child { font-family: var(--font-text); }`, or remove whatever ancestor gives the title the mono face. Only the `#80092` span should carry `font-mono`.
- [daily 390 all] Waiting band header: "Not started, up to 3 business / days" wraps, and the count "10" is pushed to the far right edge, away from the title → `.tf-band__title { display: block; text-wrap: balance; }` and `.tf-band__count { display: inline; margin-inline-start: var(--space-2); white-space: nowrap; }`, so the count follows the last word. Under 768, also set `.tf-band__pill { align-self: start; }` so the pill lines up with the first title line, not the middle of two.
- [daily 390 all] row line 2: the topic separator has uneven spacing (about 12px before "·" from the 8px gap plus the glyph side-bearing, and about 4px after). The queue at ≥768 separates partner and topic by space and colour alone → delete `.tf-qrow__topic::before { content: "· " / ""; }` and set `.tf-qrow__main { column-gap: var(--space-3); }` under 768. The owner (ink, with icon) and the topic (ink-muted) already read as two things. This removes one middle-dot tell.
- [daily 768 all] Waiting band: rows without a topic (#31906 WKF, #70068 BESIX, #80107 CAS-VOS) are one line among two-line rows → in `@media (min-width:768px) and (max-width:1279px)` keep Waiting rows on one line with the topic truncated: `.tf-band--waiting .tf-qrow__what { flex-wrap: nowrap; } .tf-band--waiting .tf-qrow__topic { flex: 0 1 auto; order: 2; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }`. This also restores the light 40px Waiting density at 768.
- [daily 768 all] rail in two columns: the Who has room list starts about 50px below the Closing list (two-line caption on one side, none on the other) → `.tf-daily__rail { grid-template-rows: auto auto 1fr; } .tf-daily__railsec { display: grid; grid-row: span 3; grid-template-rows: subgrid; align-content: start; }` in the 768–1279 block. Also give Closing a one-line caption so the row isn't empty: `<p class="body-sm text-ink-muted tf-daily__caption">Their reopen window ends today</p>` (it is useful in its own right: it says why they're listed).
- [daily all all] summary unit: "aged 2–3 days" while every band and rule says "business days" → change the bucket labels in `getDailyOpsData.ts` to "2–3 business days" / "0–1 business day", or render `aged {b.label} business days`.
- [daily all all] summary overlap: "Open inside the promise 15" contains the 10 Waiting rows already on screen. Its count link therefore re-opens 10 listed tickets, which brushes the user's no-redundancy rule → count only the tickets not on the page: `In progress inside the promise 5` (in progress + reopened, aged ≤ `agingEdgeHigh`), and update the HowCounted entry to "In progress or reopened tickets aged 3 business days or less. Not-started ones are in the bands." If the Director prefers to keep the total, keep it as built, because HowCounted explains it. This one is optional.
- [daily 1440/768 dark] Late and Waiting band headers: the ground `--surface-200` `#183139` is only about 1.07:1 against the rows' `--surface-000` `#152c34`, so the bands lose their header slab in dark → `[data-theme="dark"] .tf-band:not(.tf-band--overdue) .md-list__header { background: var(--surface-100); }` (`#10232a`, a recessed step that reads as a header). Or accept it: the hairline plus the bold title still mark the head.
- [daily 1440 all] band header: the rule ("Start on the day it arrives", "Oldest first") sits about 1 CSS px above the title baseline, because label and body-sm are centred, not baseline-aligned → `.tf-band__title, .tf-band__rule { align-self: baseline; }` (keep the pill `align-self: center`).
- [daily 390 all, code] Reminder band: the actions slot is full-basis, but the button is not full width, so it will sit left-aligned under the row → `.tf-band--reminder .md-list__actions .md-button { inline-size: 100%; justify-content: center; }` under 768. Verify on a seeded "Reminder due" ticket before shipping.
- [daily all all, code] `bands.ts` `clearPhrases` doc comment still uses a middle-dot example ("Inbox empty · no reminder due"). This is fine because the Clear line is a list. No change needed; it is noted only so nobody "fixes" the Clear separator.

## Protect

1. **One ticket, one row, in the band of its worst reason, and the severity drop**: 56/48/40 rows, bold owners only where they act today, and the single red Overdue ground. This is the direction's signature, and it is finally visible.
2. **The summary line as it is now**: Clear first, then one figure-first count. No Inbox total, no repeated counts, no drawer. Rows open `/tickets/<id>` and counts open `/tickets?ids=`.
3. **The 390 two-line row** ("#31898 YUNGO [In progress]" / owner · topic, age top-right). It cut the page by about 400px without hiding anything.

## Tells count

1. Middle-dot meta: the Clear line (justified, it is a list), the 390 topic separator (remove it, see Polish), and "Updated hh:mm · N min ago" after a minute (justified, it is a timestamp pair).
2. Identical rounded bordered panels for bands and rail lists: justified now, because the bands are visibly unequal (ground, height, weight).
3. Badges that encode little: none left. The Waiting pill has a ground and names the triage level. The Late pill needs its ground back (Polish).

No gradient, glass, emoji, eyebrow, hero or KPI-tile tells.

## For other roles

- The hard rule is still open app-wide: `Drilldown` (side drawer) remains in `src/app/(app)/admin/internal-dashboard/l2/L2Section.tsx`, `src/app/(app)/admin/reporting/[id]/ReportFigures.tsx` and `src/components/dashboard/CompareTile.tsx`.
- The page subtitle "Operational metrics overview — admin access only" (shell) is still noise on every tab.
- "Admin" still appears as an engineer in Who has room and as the owner of #000005. The decision's open question about it is unresolved.
