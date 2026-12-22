# Accessibility review, round 2: Daily operations tab        VERDICT: FIX REQUIRED (0 blocker, 1 serious, 5 minor)

## Summary
Round 1: 11 items. 10 fixed, 1 partly fixed (focus after "Reminder sent" fails when the band disappears). New issues from the fixes: 0 contrast failures, 1 minor (status pill has no separator in the row name), others are polish. EAA: no A/AA blocker left apart from the one focus-loss case.

## Round-1 verification
| # | Item | Status | Evidence |
|---|------|--------|----------|
| 1 | Refresh button unmounted / no announcement | Fixed | DailyOpsTab.tsx:284-289 IconButton always mounted, `aria-disabled={pending}`, onClick guards pending; persistent `role="status"` announces "Refreshing" then "Updated HH:MM". DS IconButton spreads `...rest`, so aria-disabled reaches the button; `.md-btn[aria-disabled="true"]` dims it. Spinner is aria-hidden. |
| 2 | Popover max-height | Fixed | globals.css:383 `max-height: calc(100dvh - var(--space-4)); overflow-y:auto; overscroll-behavior:contain`. DS positioning (`Je` in index.js) clamps `top` to `innerHeight - measuredHeight - pad`, so the capped popover stays fully on screen. Scroller contains a focusable footer link, so it is keyboard reachable. |
| 3 | Focus lost after Reminder sent | PARTLY | Next-row link and band h3 targets exist. See finding S1: when the removed row was the last ticket of the last-visible reminder band, the band (and h3) is unmounted, `querySelector` returns null, `applyPendingFocus` returns false and focus falls to body. |
| 4 | "Owner:" context / separators | Fixed | Row name reads "#N, partner, topic, owner Name"; Icon is aria-hidden by default (DS index.js:175). |
| 5 | aria-label on plain spans | Fixed | Count is aria-hidden digit + sr-only ", N tickets"; zero count has sr-only " open tickets". (Zero in `CountLink`, DailyOpsTab.tsx:244, has no sr-only text; see M3.) |
| 6 | aside aria-label | Fixed | `div.tf-daily__rail`, sections labelled. |
| 7 | Sticky header covers focus | Not verifiable from the files given | I did not find `scroll-padding-top` in the Daily block. Check `html { scroll-padding-top }` exists elsewhere in globals.css or that the header is not sticky (it is not visible as sticky in the screenshots at 1440/390). Minor, see M5. |
| 8 | Cryptic buckets | Fixed | "15 aged 2-3 days", link label "15 tickets aged 2-3 days, open in the ticket list" (label-in-name OK). |
| 9 | Generated "." separator | Fixed | `content: "\00a0·\00a0" / ""` (see M2 for a fallback). |
| 10 | Age without context | Fixed | `aria-hidden` visual + sr-only "Age: 3 business days" (in the meta slot, outside the link, read after it). |
| 11 | Reminder button loading state | Fixed | `aria-disabled` + `aria-busy`, stays focusable, double-submit guarded in `record()`. Label "Reminder sent for ticket N" contains the visible text (2.5.3 OK). |

## Findings

### [Serious] Focus is lost when "Reminder sent" removes the last row of the last band      WCAG 2.2 SC 2.4.3 Focus Order
Where: DailyOpsTab.tsx:113 (`focusTarget` falls back to `#daily-band-<key>`), focusAfterRefresh.ts:14-15.
Evidence: when the removed ticket was the only one in the reminder band, `buildBands` drops the band, so `#daily-band-reminder` no longer exists. `applyPendingFocus` returns false and nothing is focused; keyboard and screen-reader users restart from the top of the page. This is exactly the round-1 scenario and is the likeliest case (reminders are usually handled one by one until the band is empty). Also, `pending` is never cleared if the refresh fails or returns an unchanged `generatedAt`, so the next manual Refresh can steal focus (minor side effect).
Fix:
1. Make the queue heading a focus fallback: `<h2 id="daily-queue-title" className="tf-daily__h2" tabIndex={-1}>` and add `.tf-daily__h2:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 2px; border-radius: var(--radius-sm); }`.
2. In focusAfterRefresh.ts accept a fallback list, e.g.
```ts
export function applyPendingFocus(): boolean {
  if (!pending) return false
  const el = pending.map(s => document.querySelector<HTMLElement>(s)).find(Boolean) ?? null
  pending = null
  el?.focus()
  return !!el
}
```
with `focusAfterRefresh([next link, '#daily-band-reminder', '#daily-queue-title'])`, and in ReminderSentButton clear `pending` in the catch path (export `clearPendingFocus()`), or only set it right before `router.refresh()` as already done and clear it on a timeout.
When the whole queue empties, the EmptyState replaces the bands; the h2 fallback keeps focus in context.

### [Minor] M1 Status pill in the "Over N business days" row name has no separator      WCAG 1.3.1 Info and Relationships
Where: DailyOpsTab.tsx:141. Name reads "... Duct / Cable Operations In progress". Fix: wrap with `<span className="sr-only">, </span>` before the pill (as done for the topic and note).

### [Minor] M2 CSS generated separators lose their gap in browsers without the `content: ... / ""` alt syntax      WCAG 1.3.1 (visual), best practice
Where: globals.css:375 and :437. Browsers older than Chrome 77/Safari 17.4/Firefox 128 drop the whole declaration, so "No reminder due" and "no L2 return" run together and the mobile topic loses its "·". Fix: add a plain fallback line first, `content: "\00a0·\00a0";` then the `/ ""` line (modern browsers use the later one). Also add `role="list"` to `.tf-daily__clear` (`list-style: none` removes list semantics in Safari/VoiceOver).

### [Minor] M3 Zero count in `CountLink` has no unit for AT      WCAG 1.3.1
Where: DailyOpsTab.tsx:244. A bare "0" in the bucket sentence reads "0 aged 2-3 days"; fine, but this is the same CountLink used elsewhere. The Who-has-room zero already has the sr-only text. Low risk; add `<span className="sr-only"> tickets</span>` only if CountLink gets reused outside the sentence.

### [Minor] M4 Topic truncated with ellipsis on mobile, no way to see the rest on the page      WCAG 1.4.10 Reflow / 1.4.12 Text Spacing (borderline), usability
Where: globals.css:436 (`white-space: nowrap; text-overflow: ellipsis`), screenshot 390-light ("Duct / Cable Oper...", "Sheath / ...").
Evidence: assistive tech gets the full text (ellipsis is paint-only; the text stays in the DOM and in the link name). Sighted users see the truncated text and the full topic is on the ticket page one tap away, so this is not a failure. At 200% text size or with text-spacing overrides it truncates more, and there is no `title` or wrap fallback. Owner has `title` but that is pointer-only.
Fix (preferred): allow two lines instead of one: `.tf-qrow__topic { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }`, or drop truncation at <=767px since rows already wrap. Do not rely on `title` for the full text.

### [Minor] M5 Focus not obscured: confirm `scroll-padding-top`      WCAG 2.2 SC 2.4.11 Focus Not Obscured (Minimum)
Where: not found in the Daily block. The app header looks non-sticky in the screenshots, in which case no change is needed. If it is sticky, add `html { scroll-padding-top: 5rem }`. Also check the floating "N" dev badge in the screenshots (Next.js dev overlay, dev-only, ignore in production).

## New-feature checks (all pass unless listed above)
- Overdue band header ground `--status-no-subtle` and the surface-000 pill: pass in both themes (table below). `ink-muted` on that ground is 4.45:1, so the CSS switch to `ink` for count/rule is correct and needed.
- Band h3 `tabIndex=-1` and `:focus-visible` outline: fine. Ring is brand-strong, 5.55 (light) and 6.33 (dark) on the Overdue ground, with 8 px header padding so `.md-list { overflow: hidden }` does not clip it. Programmatic focus after a mouse click shows no ring (heuristic), after keyboard it does. The h3 is not in the tab order. Heading name reads "Urgent, not picked up, 3 tickets".
- `ul aria-labelledby` points at the whole header (pill + h3 + rule), so the list name is long ("Overdue Urgent, not picked up, 3 tickets Start on the day it arrives"). Acceptable; it is a DS behaviour.
- aria-disabled/aria-busy reminder button: correct pattern; busy state is not announced beyond the toast, which is acceptable. Check the toast uses a live region (not testable here).
- Persistent `role="status"`: correct, empty on mount (no spurious announcement). The "Updated HH:MM" text is announced once per refresh because "Refreshing" intervenes.
- sr-only separators inside the whole-row link name: correct; name reads "#31905, UNIT-T, Duct / Cable Operations, owner Abdellah EL Bahli". `sr-only` is a Tailwind v4 utility and resolves (classes present in source).
- CSS `content` with empty alt: correct for Chrome/Safari 17.4+/Firefox 128+; see M2 for fallback.
- Popover max-height rule: see item 2, good.
- Target size 2.5.8: count links in "Who has room" are standalone digits (about 10 px wide) but the rows are 40 px apart and have no neighbouring targets, so the spacing exception holds; the sentence count link is inline (exempt). Reminder button is size sm, at least 32 px.
- Reflow 390 px: no horizontal scroll in the screenshots; two-line rows read well.

## Contrast table (contrast.mjs)
| Pair | Light | Dark | Result |
|------|-------|------|--------|
| ink on Overdue ground (#f6e0da / #3d221c) | 8.88 | 12.19 | pass |
| ink-muted on Overdue ground | 4.45 | 7.36 | FAIL light (correctly avoided, `ink` used) |
| danger pill text status-no on surface-000 pill | 6.40 | 5.63 | pass |
| neutral pill: ink-muted on surface-000 | 5.63 | 7.37 | pass |
| warning pill status-partly on surface-000 (Waiting/Late not on Overdue) | 6.12 | n/a | pass |
| focus ring brand-strong on Overdue ground | 5.55 | 6.33 | pass |
| brand-strong on surface-000 | 7.02 | 6.34 | pass |
| Round-1 pairs (ink, ink-muted, pills on surface-100/200) | unchanged | unchanged | pass |

## Not testable here
Screen-reader read-out of row names, toast and status region, Esc and focus return in the popover with VoiceOver/NVDA, forced-colors, 200% zoom with a real Reminder row (the screenshots show no reminder band, so the wrapped actions row at <=767 px is unverified), 320 px reflow, text-spacing overrides on the 7.5rem number column, old-browser fallback for generated content.
