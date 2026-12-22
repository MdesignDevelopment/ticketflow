# TicketFlow — Design System (MASTER)

TicketFlow uses the **M.Design design system**, `@mdesign-solutions/ui` (npm). This file says how
it is wired into this app and the conventions every page follows. The component docs and live
examples are on the docs site: https://mdesign-mdesign-ui.vercel.app. Every prop is typed and
documented in `node_modules/@mdesign-solutions/ui/dist/types/components/<Name>.d.ts`: read the
`.d.ts` of a component before using it.

> Rule one: **build UI from DS components.** No hand-rolled buttons, inputs, selects, tables,
> modals, dropdowns, badges, tabs, toasts or spinners. No hex colours, no Tailwind palette colours
> (`bg-red-50`, `text-slate-500`…), no box shadows on cards.

---

## 1. Wiring (already done)

| What | Where |
|---|---|
| Stylesheet (fonts, tokens, component CSS), imported into Tailwind's `components` layer | `src/app/globals.css` |
| `ThemeProvider` (light/dark, remembered in `localStorage`) + `ToastProvider` | `src/components/Providers.tsx`, `src/app/layout.tsx` |
| App shell: `AppHeader` + `SideNav` (desktop) / `Drawer` (narrow), theme toggle, account menu | `src/components/layout/AppShell.tsx` |
| On-hold reminders: `Popover` + `List` behind a bell `IconButton` | `src/components/layout/NotificationBellClient.tsx` |

Because the DS CSS sits in the `components` layer, **Tailwind utilities still win**: use them for
layout only (`flex`, `grid`, `gap-*`, `w-full`, `min-w-0`, responsive prefixes). Never use them to
restyle a DS component's colours, borders or type.

## 2. Shared app helpers (`src/components/ui/`)

| Helper | Use |
|---|---|
| `PageHeader` | The top of every page: `title`, `description`, `eyebrow`, `actions`, `back`. Server-safe. |
| `AppLink` | A DS `Link` that navigates with `next/link`, safe in Server Components: `<AppLink href="/tickets">All tickets</AppLink>` (takes the DS Link props: `variant`, `muted`…). |
| `LinkButton` | A DS `Button` that links to another app page with client-side navigation: `<LinkButton href="/tickets/new" variant="primary" iconStart="plus">New ticket</LinkButton>`. |
| `useClientNav()` | `onClick={(e) => nav(e, href)}` for any `<a href>` (SideNav items, ListItems, Menu `href` items) to navigate without a full page load. |
| `TicketStatusPill`, `UrgencyPill` | The one mapping of `TicketStatus` / `Urgency` to `StatusPill` tone, icon and words. Also `statusLabel()`, `urgencyLabel()`, `TICKET_STATUS_OPTIONS`, `URGENCY_OPTIONS`. Never re-map statuses locally. |
| `TicketFlowLogo`, `TicketFlowMark` | The app's logo (see below). |

### Logo

TicketFlow's logo is a **TF monogram** on a `tile-teal` tile (12/96 corner radius): the letters in
`on-tile-teal`, the F's middle arm in `saffron` (the "flow"). It is drawn from plain bars, so it
needs no font and reads at 16px. Wordmark: "Ticket" in `ink`, "Flow" in `brand-strong`, Figtree 700.
The M.Design logo files in the package are reserved for M.Design's own products (see the package's
`BRAND.md`); don't use them here.

| Asset | Where |
|---|---|
| Geometry (one source for the code copies) | `TF_MARK` in `src/lib/brand-mark.ts` |
| Inline mark / mark + wordmark | `TicketFlowMark` / `TicketFlowLogo` in `src/components/ui/TicketFlowLogo.tsx` |
| Mark as a file (when a URL is needed, e.g. `AppHeader logoSrc`) | `public/brand/ticketflow-mark.svg` |
| Favicon (the same mark) | `src/app/icon.svg` |
| PDF report header | `Mark` in `src/lib/report-pdf/ReportDocument.tsx` |

Rules: the mark is its own saffron accent, so don't place it next to another saffron element
(e.g. a `TilePattern` hero). It's a teal tile: put it on `surface-000`/`surface-100` (both themes),
never on a `tile-teal` fill, where its edge disappears. Don't recolour or redraw it; if the shape
changes, change `TF_MARK` and the two SVG files together.

Page frame: wrap page content in `<div className="tf-page">…</div>` (padding + 24px vertical
rhythm). Inside, put `PageHeader` first.

## 3. Tokens

Use tokens through DS components first; when you must style a plain element, use the CSS
variables (`style={{ color: 'var(--ink-muted)' }}`) or the Tailwind aliases from `globals.css`
(`text-ink`, `text-ink-muted`, `bg-surface-000`, `border-line`, `text-brand-strong`…).

| Purpose | Token |
|---|---|
| Page background | `--surface-100` |
| Cards, inputs, menus (on the page) | `--surface-000` + 1px `--line` border, **no shadow** |
| Raised panels, table headers | `--surface-200` |
| Body text / headings | `--ink` |
| Secondary text, captions | `--ink-muted` |
| Links, eyebrows, highlighted figures | `--brand-strong` |
| Primary fill | `--tile-teal` (text on it: `--on-tile-teal`) |
| Status text / ground | `--status-yes` / `-subtle`, `--status-partly` / `-subtle`, `--status-no` / `-subtle` |
| Chart series | `--chart-1` … `--chart-5`, in that fixed order |
| Spacing | `--space-1` 4 · `-2` 8 · `-3` 16 · `-4` 24 · `-5` 40 · `-6` 64 |
| Radius | `--radius-sm` 4 · `--radius-md` 12 · `--radius-pill` |

Legacy names (`--background`, `--card`, `--border`, `--primary`, `--muted-foreground`…) still
resolve to these tokens for code not yet migrated. **Don't use them in new code.**

Type: Figtree (text), JetBrains Mono (codes, ticket numbers, figures). Type classes from the DS:
`heading-md` (page H1, 26px), `heading-sm` (section/card titles, 20px), `label`, `body-ui`
(15px, the default), `body-sm` (captions), `caption`, `eyebrow`, `data` (mono). Use `font-mono` for
ticket numbers and codes, or the DS `Code` component when it should look like a chip.

## 4. Which component for what

| Need | Component |
|---|---|
| Action | `Button` (`primary` = the one main action of the view; `secondary` default; `ghost` quiet; `danger` destructive). `IconButton` for icon-only (needs `label`). |
| Link to another page | Text: in Client Components `<Link asChild><NextLink href="…">…</NextLink></Link>` (DS `Link` + `next/link`); in **Server Components** use `AppLink` (`src/components/ui/AppLink.tsx`): `asChild` there gets a lazy RSC child and `React.Children.only` throws during SSR. Button-shaped: `LinkButton`. |
| Text / number / password / search input | `TextField`, `NumberField`, `PasswordField`, `SearchField` |
| Long text | `Textarea` |
| One choice, short known list | `Select` (native; works in plain `<form method="GET">` with `name` + `defaultValue`) |
| One choice, long list / type to filter | `Combobox` (`allowCustom` for free text) |
| Several choices | `MultiSelect` (controlled `value: string[]`; add a hidden `<input>` if a form posts it) |
| On/off in a form | `Checkbox`; setting that applies immediately: `Switch` |
| Date / date range | `DatePicker` with `locale="en-GB"` (dd/mm/yyyy, English month names). Not nl-BE: the app is in English. |
| File upload | `FileDrop` |
| List of records to compare/act on | `Table` (sorting, selection, `empty`, `density="compact"` for dense lists) |
| Ticket number, codes | `font-mono` or `Code` |
| State of a thing | `StatusPill` (always with a word). For tickets: `TicketStatusPill` / `UrgencyPill`. |
| Property / count | `Badge`; removable keyword or filter chip: `Tag` / `TagGroup` |
| Group of content | `Card` (`title`, `actions`, `footer`) |
| Key figure | `Stat` (`delta`, `trend`, `source`; `highlight` = saffron, at most one per screen) |
| Charts | `BarChart`, `LineChart`, `DonutChart`, `Sparkline` (always a `title`; `hideTitle` inside a titled `Card`) |
| Confirm / short task | `Dialog` (`footer`: secondary first, primary or danger last). Dropdowns inside a Dialog (`MultiSelect`, `Combobox`, `Menu`, `DatePicker`) work thanks to a layering fix in `globals.css` (DS floating lists sit at z 1000, under the dialog at 1300); keep it until the package fixes it. |
| Side panel (filters, details) | `Drawer` |
| Actions behind a button / row actions | `Menu`, `OverflowMenu` (kebab for rows) |
| Extra info / a few controls beside a trigger | `Popover`; short hint on hover: `Tooltip` |
| Feedback after the user's own action | `useToast().toast({ tone, title, message })` |
| Message about the thing on screen | `Alert` (`tone`) |
| Nothing to show | `EmptyState` (why + next step) |
| Loading | `loading.tsx` files: `SkeletonGroup` + `Skeleton`; in buttons: `Button loading`; inline: `Spinner` |
| Switch between views | `Tabs` (+ `tabPanelProps`), or `ToggleButtonGroup` for a segmented control |
| Paging | `Pagination` |
| Rows of related things | `List` + `ListItem`; collapsible sections: `Accordion`; activity: `Timeline` |
| Layout | Tailwind `flex`/`grid`, or DS `Stack`, `Grid`; `Divider` between groups |

### Page with views (dashboard pattern)

Two bands, never one crowded row (no scope filter on the dashboard; Today is always the team view):

1. **Page header** = identity only: eyebrow, title, description (Today: the date + "last refresh N min ago" + a ghost refresh `IconButton`, `RefreshStatus.tsx`). No buttons, no filters.
2. **View bar** directly above the content = the view `Tabs` (their underline is the bar's baseline) and, on the same row at the right end, the page actions: the export of the *current* view, then the single primary (`New ticket`) last. Both are DS `Button`s with `iconStart` + a short label and the `tf-reveal` class (globals.css): icon-only at rest, the label slides out on hover / keyboard focus and is always read by screen readers. Layout: one grid cell, Tabs full width underneath, actions `justify-self-end self-center` on top.

Implemented in `src/app/(app)/dashboard/DashboardViewBar.tsx`, `RefreshStatus.tsx` and `HeaderActions.tsx`.

## 5. Server vs client components

DS components are client components (`"use client"` inside the package) and can be rendered
directly from Server Components **as long as every prop is serialisable**. Functions are not:
`Table` columns with `render`, `onRowClick`, `onClick`, `onChange`, `onSelect`, `Menu` items with
`onSelect`, chart `formatValue`… For those, put the interactive part in a small `'use client'`
component next to the page (e.g. `TicketsTable.tsx`) and pass it plain data (dates as ISO strings).
Plain `<form method="GET">` filters work in Server Components with `Select`/`TextField` +
`name` + `defaultValue`.

## 6. Usage rules (from the M.Design brand book)

- One `primary` button per view; at most **one** saffron accent per screen (`Button variant="accent"`, `Stat highlight`, `Badge variant="accent"`, `TilePattern` hero).
- Status always has a word, never colour alone.
- Codes, file names, ticket numbers go in mono.
- Charts use `--chart-1…5` in fixed order; a sixth series folds into "Other". Every chart has a title.
- Cards: `surface-000` + `line` border, no shadow. Shadows only on overlays (menus, dialogs, toasts) — the DS does that.
- Dialog titles are a question or a verb phrase ("Archive this ticket?"). Buttons say what they do ("Archive ticket", not "OK").
- Times are 24-hour.
- Works in light **and** dark: never hardcode colours; check both themes (toggle in the header).
