# Accessibility review — Daily operations (WCAG 2.2 AA) · VERDICT: FIX REQUIRED (0 blocker, 3 serious, 7 minor)
(Report returned by the Accessibility specialist; saved by the director.)

## Serious
1. **Refresh button unmounted while refreshing → focus lost; "Refreshing" may not be announced** (4.1.3, 2.4.3).
   Fix: keep the IconButton mounted (aria-disabled while pending), spinner visual only, one persistent `role="status"` sr-only region
   announcing "Refreshing" then "Updated HH:MM".
2. **"How this is counted" Popover has no max-height** (1.4.10, 1.4.4): ~600–750 px tall, clipped at 200 % zoom.
   Fix: scope `max-height: calc(100dvh - var(--space-4)); overflow-y: auto; overscroll-behavior: contain` to this popover.
3. **Focus lost after "Reminder sent" removes the row** (2.4.3). Fix: after refresh, focus the next row link, else the band h3 (tabIndex -1).

## Minor
4. Row link name lacks "Owner:" context; separators depend on blockification → add sr-only "Owner: " and sr-only separators; Icon aria-hidden.
5. `aria-label` on plain spans ignored (band count, zero count) → sr-only text instead.
6. `<aside aria-label="Team">` mislabelled → plain div (sections already labelled).
7. Sticky header may cover focused rows → `html { scroll-padding-top: 80px }` (verify header height).
8. "Younger 0–1 day 0 · 2–3 days 14" cryptic → put figure first: "0 aged 0–1 day · 14 aged 2–3 days"; consider `<abbr title="business days">d</abbr>`.
9. Generated "·" separator in Clear list → `content: "\00a0·\00a0" / ""`.
10. Age reads without context → sr-only "Age: 3 business days".
11. "Reminder sent" loading state: keep focusable (aria-busy) if DS disables it.

## Passes
Heading outline h1→h2→h3; whole-row links via DS ListItem (title only in link name; meta/actions outside; no nested interactives);
label-in-name for "Reminder sent for ticket #N" and count links; status never colour-only; age aria-hidden + sr-only pattern; dl/dt/dd;
targets ≥ 32 px; Popover is role=dialog with focus management; focus ring survives forced-colors; 390 reflow OK; no drawers.

## Contrast (contrast.mjs) — all pass AA both themes
ink-muted on surface-200 4.72 / 6.92 · ink-muted on surface-000 5.63 / 7.37 · ink-muted on surface-100 5.30 / 8.20 · ink on surface-200
9.42 / 11.45 · brand-strong on surface-000 7.02 / 6.34 · focus ring on surface-200 5.88 / 5.95 · info pill 5.93 / 5.45 · warning pill
5.18 / 6.74 · danger pill 5.06 / 5.62 · neutral pill 4.72 / 6.92.

## Not testable without a live AT pass
Screen-reader read-out of row names/popover/toasts; 320 px reflow with a Reminder row; forced-colors; text spacing on the 84 px number
column; Esc in the popover.
