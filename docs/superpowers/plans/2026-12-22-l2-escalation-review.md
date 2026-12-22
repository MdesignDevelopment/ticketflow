# L2 Escalation Review Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put a gate at L1 in front of L2: engineers *request* L2, an engine scores the request, a reviewer decides, and each verdict feeds one admin-only credibility score per engineer.

**Architecture:** A new `EscalationRequest` table (plus an append-only `EscalationVerdictEntry` table) sits beside `Ticket`; the ticket's status only becomes `ESCALATED_TO_L2` when a request is approved. All scoring, routing and verdict rules are pure functions in `src/lib/escalation/` (unit-tested), fed by thin Prisma loaders. UI is a request dialog on the ticket page, a review queue at `/review`, an "Escalation quality" tab on the internal dashboard and an engineer record page — all built from `@mdesign-solutions/ui`.

**Tech Stack:** Next.js 16 App Router, React 19, Prisma 6 / Postgres (Neon), next-auth v5, Vitest, `@mdesign-solutions/ui` 1.3.2.

**Spec:** "L2 escalation review design" artifact — https://claude.ai/artifact/5RbQpikNaA6KH8wTzxDiqV (read it with the claude-artifacts `read_artifact` tool). Brainstorm with the rejected Option A: https://claude.ai/artifact/YHvrk56LNYCTbEKrpyfV4q.

## Global Constraints

- UI: DS components only, per `design-system/MASTER.md` (no hex, no Tailwind palette colours, Tailwind for layout only, one `primary` button per view, status always with a word, ticket numbers in mono, light + dark). **No side drawers anywhere**; never show the same data twice on one screen.
- Engineers never see a credibility score, confidence or verdict wording. They see the *action* and the reviewer's *note* on their own requests.
- Owner never moves: "Assign" and "Solve" add a co-engineer; credit for a solved ticket stays with whoever marks it solved (`src/lib/co-engineers.ts`).
- Nobody decides a request they made, or one on a ticket where they are owner or co-engineer.
- Verdicts are never edited in place: every change is a new `EscalationVerdictEntry` row.
- No auto-release: a request never moves a ticket to L2 without a decision (reviewer, or fast lane in Phase 2).
- Escalations made before launch are not scored and not backfilled.
- Engine constants (evidence points, k = 5, half-life 90 days, band limits) live in code with `ENGINE_VERSION = 1`; thresholds below live in Admin › Settings.
- Business hours = Belgian business days (`src/lib/be-calendar.ts`) between the "working day starts/ends" settings (default 09:00–17:00 Brussels), no lunch break.
- Copy: plain English, sentence case, 24-hour times, `en-GB` dates.
- Database: `.env` points at the Neon **dev** branch. Never touch the prod URLs in `.env.prod.backup`.
- Tests: Vitest runs only from an upper-case drive cwd. Run them from PowerShell: `Set-Location 'C:\Users\HamzaBouhali\Documents\projects\ticketflow'; npx vitest run <path>`.
- Git fails with "dubious ownership". Pass `-c safe.directory=C:/Users/HamzaBouhali/Documents/projects/ticketflow` on each git command; never change global git config.
- Stop `next dev` before running `prisma migrate`/`generate`, or the engine DLL rename fails (EPERM). The user restarts their own dev server.

## Review Focus

1. **Two pending requests at once.** Two quick clicks (or two co-engineers) must not create two `PENDING` requests for one ticket. Expect a 409 on the second. Tested in Task 6.
2. **A reviewer acting on a request that is no longer pending**, e.g. it was withdrawn, decided by someone else, or auto-withdrawn because the ticket was solved. Expect a 409 and no change. Tested in Task 7.
3. **Direct L2 status writes from old UI or stale tabs.** PATCH/POST with `status: 'ESCALATED_TO_L2'` must be refused even when the ticket is already open in an old client. A ticket already at L2 must still save other field edits. Tested in Task 5.
4. **Ticket without a topic, or with several topics.** No crash. Topic bonuses follow the settled rule. Tested in Task 3.
5. **Business-hours edge cases.** A request on a weekend, a holiday, before 09:00 or after 17:00 must count 0 hours outside the window. Tested in Task 2.

---

## File map

| File | Responsibility |
|---|---|
| `prisma/schema.prisma`, `prisma/migrations/20261222100000_add_escalation_review/` | Enums, `User.canReviewEscalations`, `EscalationRequest`, `EscalationVerdictEntry`, new `NotificationType`s |
| `src/lib/dashboard-settings.ts` (+ test) | New "Escalation review" settings |
| `src/lib/business-hours.ts` (+ test) | Business hours between two instants |
| `src/lib/escalation/evidence.ts` (+ test) | Per-reason evidence validation, evidence score |
| `src/lib/escalation/credibility.ts` (+ test) | Effective verdicts, credibility, confidence, band, team rate |
| `src/lib/escalation/routing.ts` (+ test) | Route matrix, allowed verdicts per action, overdue/late/contest-window rules |
| `src/lib/escalation/facts.server.ts` | Prisma loaders that build engine inputs |
| `src/lib/escalation/actions.server.ts` | Approve / withdraw / ticket-change hooks (shared by APIs) |
| `src/lib/escalation/reviewers.server.ts` | Who may decide a request |
| `src/app/api/tickets/[id]/escalation-request/route.ts` | Create (POST) / withdraw (DELETE) |
| `src/app/api/escalation-requests/[id]/decision/route.ts` | Reviewer decision |
| `src/app/api/escalation-requests/[id]/verdict/route.ts` | Verdict-only (sampled fast lane, outcome review) |
| `src/app/api/escalation-requests/[id]/contest/route.ts` | Contest (POST) and settle (PUT) |
| `src/app/api/tickets/route.ts`, `src/app/api/tickets/[id]/route.ts` | Gate + hooks |
| `src/components/ui/TicketPills.tsx` | `CHOOSABLE_STATUS_OPTIONS` |
| `src/app/(app)/tickets/[id]/EscalationRequestDialog.tsx`, `EscalationRequestPanel.tsx` | Request UI on the ticket page |
| `src/app/(app)/review/page.tsx`, `src/app/(app)/review/[id]/page.tsx`, `DecisionForm.tsx` | Review queue and decision page |
| `src/lib/notification-keys.ts`, `src/components/layout/NotificationBell*.tsx`, `src/lib/notifications.server.ts` | Bell items |
| `src/app/(app)/admin/internal-dashboard/quality/*`, `src/app/api/admin/escalation-quality/route.ts` | Escalation quality tab |
| `src/app/(app)/admin/escalation-record/[userId]/page.tsx` | Engineer escalation record |
| `src/app/(app)/admin/users/*`, `src/app/api/users/[id]/route.ts` | "Can review escalations" flag |

---

### Task 1: Schema and migration

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20261222100000_add_escalation_review/migration.sql` (generated)

**Interfaces:**
- Produces (Prisma client):
  - enum `EscalationRequestState`: `PENDING APPROVED ASSIGNED SOLVED_BY_REVIEWER SENT_BACK WITHDRAWN`.
  - enum `EscalationRoute`: `FAST_LANE REVIEW REWORK`.
  - enum `EscalationVerdict`: `VALID VALID_WRONG_ROUTE PARTLY_VALID NOT_VALID`.
  - enum `VerdictSource`: `REVIEWER OUTCOME CONTEST`.
  - `NotificationType` gains `ESCALATION_REQUESTED` and `ESCALATION_DECIDED`.
  - `User.canReviewEscalations Boolean @default(false)`.
  - `model EscalationRequest` has the fields in the spec's schema sketch, plus:
    - `autoWithdrawn Boolean @default(false)`
    - `overrideNote String? @db.Text`
    - `whatChanged String? @db.Text`
    - `needsAdminVerdict Boolean @default(false)`
    - `contestResolvedById String?`
    - `contestResolvedAt DateTime?`
    - relations to `Ticket`, requester, decider, assignee and `Solution`
    - indexes `[ticketId]`, `[requestedById, createdAt]`, `[state]`
  - `model EscalationVerdictEntry` (`requestId`, `verdict`, `source`, `weight Float @default(1)`, `byId String?`, `note`, `createdAt`), with index `[requestId, createdAt]` and cascade on request delete.
  - Back-relations on `User` and `Ticket` with named relations: `EscalationRequester`, `EscalationDecider`, `EscalationAssignee`, `EscalationContestResolver`, `EscalationVerdictBy`.

- [ ] **Step 1:** Add the enums, field and models above to `prisma/schema.prisma`. Give each new model a `///` doc comment in the file's style.
- [ ] **Step 2:** Run `npx prisma validate`. Expected: "The schema at prisma/schema.prisma is valid".
- [ ] **Step 3:** With `next dev` stopped, run `npx prisma migrate dev --name add_escalation_review`. Then rename the folder to `20261222100000_add_escalation_review` if Prisma timestamped it differently (keep `migration_lock.toml` untouched). Expected: migration applied to the dev branch, client generated.
- [ ] **Step 4:** Run `npx tsc --noEmit`. Expected: no new errors.
- [ ] **Step 5: Commit** `feat(db): escalation requests and verdicts`.

---

### Task 2: Settings and business hours

**Files:**
- Modify: `src/lib/dashboard-settings.ts`, `src/lib/dashboard-settings.test.ts`, `src/app/(app)/admin/settings/SettingsForm.tsx` (and `previews.ts` only if its kinds are exhaustive)
- Create: `src/lib/business-hours.ts`, `src/lib/business-hours.test.ts`

**Interfaces:**
- Produces:
  - `SettingUnit` gains `'business hours' | 'percent' | 'hour of day' | 'off / on'`.
  - `SETTING_GROUPS` gains `'Escalation review'`.
  - New keys:

    | Key | Default | Min–max | Unit |
    |---|---|---|---|
    | `escMinL1Hours` | 2 | 0–40 | business hours |
    | `escTopicL1Percent` | 60 | 1–100 | percent |
    | `escOverdueHours` | 4 | 1–40 | business hours |
    | `escLateDays` | 10 | 1–60 | business days |
    | `escSampleRatePercent` | 20 | 0–100 | percent |
    | `escContestDays` | 5 | 1–30 | business days |
    | `escEnforceRouting` | 0 | 0–1 | off / on |
    | `escDayStartHour` | 9 | 0–23 | hour of day |
    | `escDayEndHour` | 17 | 1–24 | hour of day |

  - Cross rule: `escDayStartHour` < `escDayEndHour`, via the existing `rule()` helper.
  - `businessHoursBetween(from: Date, to: Date, startHour: number, endHour: number): number` (fractional hours, ≥ 0, `from > to` → 0).

- [ ] **Step 1: Write failing tests.**
  - `dashboard-settings.test.ts`:
    - `validateSettings({ escDayStartHour: 18 }, DEFAULT_SETTINGS)` → `ok: false` with an error on `escDayStartHour`.
    - `DEFAULT_SETTINGS.escSampleRatePercent === 20`.
  - `business-hours.test.ts`:
    - Mon 2026-12-21 10:00 → 12:30 Brussels = `2.5`.
    - Fri 16:00 → Mon 10:00 = `2`.
    - Christmas 2026-12-25 counts 0, so Thu 24th 16:00 → Mon 28th 09:30 = `1.5`.
    - Sat → Sun = `0`.
    - Mon 07:00 → 08:30 = `0`.
    - Mon 16:00 → Tue 18:00 = `9`.
    - Reversed inputs → `0`.
    - A custom window of 8–16 is respected.
- [ ] **Step 2:** Run `npx vitest run src/lib/dashboard-settings.test.ts src/lib/business-hours.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `businessHoursBetween`. Walk the days with `be-calendar` (`isBusinessDay`, `brusselsStartOfDay`), clip each business day to `[start+startHour, start+endHour]` in Brussels time, and sum the overlaps. Add the settings defs and the cross rule.
- [ ] **Step 4:** Add an "Escalation review" item group in `SettingsForm.tsx`. Pair `escDayStartHour`/`escDayEndHour` in `PAIRS` and use a neutral preview kind. If `PreviewKind` has none, add `'none'`, which renders nothing.
- [ ] **Step 5:** Run the tests again. Expected: PASS. Then run `npx vitest run src/app/(app)/admin/settings`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(settings): escalation review settings and business hours`.

---

### Task 3: Evidence validation and evidence score (pure)

**Files:**
- Create: `src/lib/escalation/evidence.ts`, `src/lib/escalation/evidence.test.ts`

**Interfaces:**
- Consumes: `EscalationReason`, `isEscalationReason` (`src/lib/escalation-reasons.ts`).
- Produces:
  ```ts
  export const ENGINE_VERSION = 1
  export type Evidence = {
    tried: string
    missingPermission?: string          // NEEDS_L2_RIGHTS
    tool?: string; toolNeed?: string    // NEEDS_L2_TOOLING
    steps?: string; expectedActual?: string // SYSTEM_BUG
    recordId?: string                   // MARLIN_DATA_ISSUE
    justification?: string              // OTHER, ≥ 120 chars trimmed
    solutionLookedAt?: string | null
  }
  export function evidenceErrors(reason: EscalationReason, e: Evidence): Partial<Record<keyof Evidence, string>>
  export interface EvidenceFacts {
    reason: EscalationReason; evidenceComplete: boolean; l1Hours: number; minL1Hours: number; urgent: boolean
    topicL1Rates: Array<{ topic: string; rate: number | null }> // null = no closed tickets in 90 days
    topicL1Percent: number; solutionExistsForTopic: boolean; helpAsked: boolean
  }
  export type EvidencePart = 'complete' | 'l1Time' | 'uncommonAtL1' | 'noSolution' | 'helpAsked' | 'otherCap'
  export function evidenceScore(f: EvidenceFacts): { score: number; parts: EvidencePart[] }
  ```
- Rules:

  | Condition | Points |
  |---|---|
  | Evidence complete | +35 |
  | `l1Hours ≥ minL1Hours` or urgent | +20 |
  | Topics non-empty and every topic has `rate === null` or `rate*100 < topicL1Percent` | +20 |
  | Topics non-empty and `!solutionExistsForTopic` | +10 |
  | `helpAsked` | +15 |

  If the reason is `OTHER`, the score is `min(score, 60)` and `'otherCap'` is added to `parts` when the cap bites.
- Required fields:

  | Reason | Required |
  |---|---|
  | All reasons | `tried` |
  | `NEEDS_L2_RIGHTS` | `missingPermission` |
  | `NEEDS_L2_TOOLING` | `tool`, `toolNeed` |
  | `SYSTEM_BUG` | `steps`, `expectedActual` |
  | `MARLIN_DATA_ISSUE` | `recordId` |
  | `OTHER` | `justification` (≥ 120 chars) |

  Blank means empty after trim.

- [ ] **Step 1: Write failing tests.**
  - **"Sam" example from the spec:** rights reason, complete, `l1Hours 0.4` (25 minutes), `minL1Hours 2`, not urgent, topics `[{ topic: 'Partner role sync', rate: 0.82 }]`, `topicL1Percent 60`, solution exists, no help. Expect `{ score: 35, parts: ['complete'] }`.
  - **Strong case:** the same facts with `l1Hours 3` and `helpAsked: true`. Expect 70.
  - **No topics:** empty topics → neither the +20 nor the +10.
  - **Two topics:** rates `0.3` and `0.7` → no +20. Rates `0.3` and `null` → +20.
  - **Other cap:** `OTHER` with every condition met → 60, with `'otherCap'` in parts.
  - **Urgent:** urgent with `l1Hours 0` → the +20 applies.
  - **`evidenceErrors`:**
    - `OTHER` with a 119-character justification → error on `justification`.
    - `SYSTEM_BUG` missing `steps` → error on `steps`.
    - Blank `tried` → error on `tried`.
- [ ] **Step 2:** Run `npx vitest run src/lib/escalation/evidence.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement both functions in `evidence.ts`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(escalation): evidence validation and score`.

---

### Task 4: Credibility, routing and verdict rules (pure)

**Files:**
- Create: `src/lib/escalation/credibility.ts`, `credibility.test.ts`, `routing.ts`, `routing.test.ts`

**Interfaces:**
- Produces (`credibility.ts`):
  ```ts
  export const K = 5, HALF_LIFE_DAYS = 90, TEAM_FALLBACK = 0.75, TEAM_MIN_VERDICTS = 10
  export const VERDICT_VALUE: Record<'VALID'|'PARTLY_VALID'|'NOT_VALID', number> // 1, 0.5, 0
  export interface ScoredRequest {
    requestId: string; engineerId: string; requestedAt: Date; selfApproved: boolean; state: string
    contestedAt: Date | null; entries: Array<{ verdict: string; source: string; weight: number; createdAt: Date }>
  }
  /** Latest entry; null when withdrawn, self-approved, no entries, VALID_WRONG_ROUTE, or a contest is open (contestedAt after the latest entry and no CONTEST entry after it). */
  export function effectiveVerdict(r: ScoredRequest): { value: number; weight: number } | null
  export function decayedWeight(weight: number, requestedAt: Date, now: Date): number // weight × 0.5^(days/90)
  export function teamRate(all: ScoredRequest[], now: Date): number // last 365 days; < 10 counted → 0.75
  export type Band = 'high' | 'normal' | 'low' | 'notEnough'
  export interface Credibility { score: number; confidence: number; band: Band; counted: number }
  export function credibilityOf(mine: ScoredRequest[], team: number, now: Date): Credibility
  ```
  - `score = (Σw·v + K·team) / (Σw + K)`
  - `confidence = Σw / (Σw + K)`
  - Band:

    | Condition | Band |
    |---|---|
    | `confidence < 0.5` | `notEnough` |
    | `score ≥ 0.75` | `high` |
    | `score < 0.5` | `low` |
    | Otherwise | `normal` |

- Produces (`routing.ts`):
  ```ts
  export type Action = 'APPROVE' | 'ASSIGN' | 'SOLVE' | 'SEND_BACK'
  export const ALLOWED_VERDICTS: Record<Action, readonly EscalationVerdict[]>
  // APPROVE: VALID, PARTLY_VALID · ASSIGN: VALID_WRONG_ROUTE, PARTLY_VALID, NOT_VALID
  // SOLVE: all four · SEND_BACK: PARTLY_VALID, NOT_VALID
  export const ACTION_STATE: Record<Action, EscalationRequestState> // APPROVED, ASSIGNED, SOLVED_BY_REVIEWER, SENT_BACK
  export function routeFor(evidence: number, band: Band, urgent: boolean): EscalationRoute
  export function isOverdue(createdAt: Date, now: Date, overdueHours: number, startHour: number, endHour: number): boolean
  export function isLate(l1Since: Date, requestedAt: Date, lateDays: number): boolean // businessDaysBetween > lateDays
  export function canContest(decidedAt: Date, now: Date, contestDays: number, alreadyContested: boolean): boolean
  ```
  - `routeFor` matrix (`band` `notEnough` behaves as `normal`):

    | Band | Evidence ≥ 70 | Evidence 40–69 | Evidence < 40 |
    |---|---|---|---|
    | `high` | `FAST_LANE` | `FAST_LANE` | `REVIEW` |
    | `normal` | `FAST_LANE` | `REVIEW` | `REWORK` |
    | `low` | `REVIEW` | `REVIEW` | `REWORK` |

  - When `urgent`, `REWORK` becomes `REVIEW`.

- [ ] **Step 1: Write failing tests.**
  - **`credibilityOf`:** four fresh REVIEWER verdicts VALID, NOT_VALID, NOT_VALID, PARTLY_VALID (weight 1, age 0), `team 0.78`. Expect `score ≈ 0.6` (`toBeCloseTo(0.6, 3)`), `confidence ≈ 0.444`, `band 'notEnough'`.
  - **No verdicts:** `score === team`, `confidence 0`.
  - **`decayedWeight`:** at 90 days → 0.5. At 180 days with weight 0.5 → 0.125.
  - **`effectiveVerdict`:**
    - Latest entry wins.
    - A CONTEST entry overrides a REVIEWER entry.
    - `contestedAt` after the latest entry and no CONTEST entry → `null`.
    - `selfApproved` → `null`.
    - `VALID_WRONG_ROUTE` → `null`.
  - **`teamRate`:** 9 verdicts → 0.75. 10 VALID → 1.
  - **`routeFor`:** every cell of the matrix, plus `routeFor(35, 'normal', true) === 'REVIEW'`.
  - **`ALLOWED_VERDICTS`:** `APPROVE` excludes `NOT_VALID`. `SEND_BACK` excludes `VALID`.
  - **`isOverdue`:** Mon 09:00 → Mon 13:30 with 4 hours → true.
  - **`canContest`:** day 5 → true, day 6 → false, already contested → false.
- [ ] **Step 2:** Run `npx vitest run src/lib/escalation`. Expected: FAIL.
- [ ] **Step 3:** Implement `credibility.ts` and `routing.ts`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(escalation): credibility and routing rules`.

---

### Task 5: Gate the existing status paths

**Files:**
- Modify: `src/components/ui/TicketPills.tsx`, `src/app/api/tickets/route.ts` (POST), `src/app/api/tickets/[id]/route.ts` (PATCH), `src/components/tickets/TicketCreateForm.tsx`, `src/app/(app)/tickets/StatusDialog.tsx`, `src/app/(app)/tickets/[id]/TicketEditForm.tsx`, `src/app/(app)/tickets/InlineCells.tsx`
- Create: `src/lib/escalation/gate.ts`, `src/lib/escalation/gate.test.ts`

**Interfaces:**
- Produces:
  - `isDirectEscalation(from: string | null, to: string | undefined): boolean`. True when `to === 'ESCALATED_TO_L2'` and `from !== 'ESCALATED_TO_L2'`.
  - `GATE_MESSAGE = 'Use "Request L2" on the ticket page: escalations are reviewed before they reach L2.'`
  - `CHOOSABLE_STATUS_OPTIONS(current: string)`: `TICKET_STATUS_OPTIONS` without `ESCALATED_TO_L2`, unless `current === 'ESCALATED_TO_L2'`.
- Behaviour:
  - POST with status `ESCALATED_TO_L2` → 400 `GATE_MESSAGE`.
  - PATCH where `isDirectEscalation(current.status, data.status)` → 400 `GATE_MESSAGE`.
  - A PATCH on a ticket already at L2 that sends `status: 'ESCALATED_TO_L2'` unchanged still saves.
  - The existing L2 validation blocks (reason, Jira link) stay, because the approval path reuses them (Task 6).
  - The four UIs use `CHOOSABLE_STATUS_OPTIONS`. Escalation-reason fields disappear from the create form.

- [ ] **Step 1:** Write failing tests in `gate.test.ts`:
  - `isDirectEscalation('IN_PROGRESS','ESCALATED_TO_L2') === true`
  - `isDirectEscalation('ESCALATED_TO_L2','ESCALATED_TO_L2') === false`
  - `isDirectEscalation(null,'ESCALATED_TO_L2') === true`
  - `isDirectEscalation('IN_PROGRESS', undefined) === false`
- [ ] **Step 2:** Run `npx vitest run src/lib/escalation/gate.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `gate.ts`. Wire it into the POST and PATCH handlers before any other status validation, and switch the four UIs.
- [ ] **Step 4:** Run the tests, then `npx tsc --noEmit` and `npx vitest run`. Expected: PASS, with no type errors.
- [ ] **Step 5: Commit** `feat(escalation): gate direct L2 status changes`.

---

### Task 6: Create and withdraw a request (server)

**Files:**
- Create: `src/lib/escalation/facts.server.ts`, `src/lib/escalation/reviewers.server.ts`, `src/lib/escalation/actions.server.ts`, `src/app/api/tickets/[id]/escalation-request/route.ts`
- Modify: `src/lib/notifications.server.ts`

**Interfaces:**
- Consumes: Tasks 2–5.
- Produces:
  - `loadEvidenceFacts(ticketId: string, reason, evidence, settings): Promise<EvidenceFacts & { l1Since: Date }>`
    - `l1Since = assignedAt ?? receivedAt ?? createdAt`.
    - Topic rates come from tickets with `solvedAt` in the last 90 days, `DONE` vs `DONE_BY_L2`, per `splitTopics`.
    - `solutionExistsForTopic`: another ticket with a shared topic has `solutionId`.
    - `helpAsked`: `helpRequestedAt` set, or any co-engineer, or a `TicketHistory` row with `field 'helpRequestedAt'` and a non-null `newValue`.
  - `loadCredibility(engineerId: string, now: Date): Promise<Credibility>`. It reads all non-withdrawn requests with their entries, then applies `teamRate` and `credibilityOf`.
  - `eligibleReviewerIds(ticket: { engineerId: string; coEngineerIds: string[] }, requesterId: string): Promise<string[]>`. Returns active users with `role ADMIN` or `canReviewEscalations`, minus the requester, the owner and the co-engineers.
  - `approveRequest(tx, request, actorId: string | null)`:
    - Sets the ticket's `status 'ESCALATED_TO_L2'` and `escalationReason` from the request.
    - Writes `TicketHistory` rows for `status` and `escalationReason` with `userId = actorId`.
    - Sets the request to `APPROVED`.
  - `withdrawRequest(tx, requestId, auto: boolean)`.
  - `notifyEscalation(type: 'ESCALATION_REQUESTED' | 'ESCALATION_DECIDED', ticketId, actorId, userIds: string[])`, in `notifications.server.ts`. It never notifies the actor.
- `POST /api/tickets/[id]/escalation-request`:
  - Body: `{ reason, evidence: Evidence, whatChanged?: string, override?: string }`.

  | Check | Response |
  |---|---|
  | Not signed in | 401 |
  | Role not `ENGINEER`/`ADMIN`, or caller not owner/co-engineer | 403 |
  | Ticket archived or solved, or status `ESCALATED_TO_L2` | 409 |
  | A `PENDING` request already exists | 409 "A request is already waiting for review." |
  | No `atlassian.net` link in the description | 400 (existing message) |
  | `evidenceErrors` non-empty | 400 `{ errors }` |
  | Latest request on the ticket is `SENT_BACK` and `whatChanged` is blank | 400 |

  - Then compute `evidenceScore`, `loadCredibility` → `suggestedRoute = routeFor(...)`, and `route`:
    - Phase 1 (`escEnforceRouting = 0`): `REVIEW`.
    - Phase 2: the suggestion.
  - Phase 2 `REWORK` without `override` → 422 `{ rework: true, parts, solutionHint }`, and nothing is saved. With `override` (≥ 20 chars), the note is stored in a new `overrideNote String? @db.Text` field (add it in Task 1) and the route becomes `REVIEW`.
  - `FAST_LANE`: `sampled = Math.random() < escSampleRatePercent/100`, then `approveRequest` in the same transaction.
  - `REVIEW` with no eligible reviewer → approve with `selfApproved: true`.
  - Store `late`, `urgent`, `engineVersion: ENGINE_VERSION`, `settingsSnap` (the escalation settings) and `evidenceParts`.
  - Create inside a transaction that re-checks there is no `PENDING` request, so the second of two concurrent calls gets 409.
  - Notify eligible reviewers (`ESCALATION_REQUESTED`) when the route is `REVIEW`.
  - Response: `{ id, state, route }`.
- `DELETE /api/tickets/[id]/escalation-request`: the requester, the owner or an admin withdraws the `PENDING` request. Otherwise 403. No pending request → 404.

- [ ] **Step 1:** Implement the three server modules and the route.
- [ ] **Step 2:** Run `npx tsc --noEmit`. Expected: clean.
- [ ] **Step 3:** Manual check against the dev DB (`npm run dev` started by the user), with `curl`/browser as an engineer on an `IN_PROGRESS` ticket that has a Jira link:
  - POST once → 201, `state PENDING`.
  - POST again → 409.
  - DELETE → 200, `state WITHDRAWN`.
- [ ] **Step 4: Commit** `feat(escalation): request and withdraw API`.

---

### Task 7: Decide, verdict-only, contest (server)

**Files:**
- Create: `src/app/api/escalation-requests/[id]/decision/route.ts`, `.../verdict/route.ts`, `.../contest/route.ts`
- Modify: `src/lib/escalation/actions.server.ts`

**Interfaces:**
- Consumes: `ALLOWED_VERDICTS`, `ACTION_STATE`, `canContest`, `approveRequest`, `eligibleReviewerIds`, `notifyEscalation`, `notifyAssignments`.
- `POST /decision`:
  - Body: `{ action: Action, verdict: EscalationVerdict, note: string (≥ 5 chars), assigneeId?: string, solutionId?: string }`.
  - 403 if the caller is not in `eligibleReviewerIds`.
  - 409 if the request is not `PENDING`.
  - 400 if the verdict is not in `ALLOWED_VERDICTS[action]`, or `ASSIGN` has no active engineer `assigneeId` (not the owner, not already on the ticket).
  - Transaction:
    - Update the request: `state`, `decidedById`, `decidedAt`, `decisionNote`, `assignedToId`, `solutionId`.
    - Insert a `REVIEWER` entry with weight 1.
    - `APPROVE` → `approveRequest`.
    - `ASSIGN` → connect the assignee as co-engineer, write a `coEngineers` history row (`idsForHistory`), then `notifyAssignments({ coEngineersAdded: [assigneeId] })`.
    - `SOLVE` → connect the reviewer as co-engineer.
    - `SEND_BACK` → nothing on the ticket.
  - Then `notifyEscalation('ESCALATION_DECIDED', …, [requestedById])`.
- `POST /verdict` (admin only):
  - Allowed only for an `APPROVED` request that is `sampled` or `needsAdminVerdict` and has no `REVIEWER` entry yet. Otherwise 409.
  - Body: `{ verdict, note }`. Any verdict.
  - Inserts a `REVIEWER` entry and clears `needsAdminVerdict`.
- `POST /contest` (requester only):
  - Body: `{ note ≥ 10 chars }`.
  - 409 unless the request is decided and `canContest(decidedAt, now, escContestDays, !!contestedAt)`.
  - Sets `contestedAt` and `contestNote`.
  - Notifies admins other than the decider (`ESCALATION_DECIDED` type is fine; the bell text distinguishes them in Task 10).
- `PUT /contest` (admin, not `decidedById`):
  - Body: `{ verdict, note }`. Any verdict.
  - Inserts a `CONTEST` entry and sets `contestResolvedById` and `contestResolvedAt`.
  - 409 if there is no open contest.

- [ ] **Step 1:** Implement the three routes.
- [ ] **Step 2:** Run `npx tsc --noEmit`. Expected: clean.
- [ ] **Step 3:** Manual check on the dev DB:
  - Decide `SEND_BACK`/`NOT_VALID` → 200.
  - Decide again → 409.
  - `APPROVE`/`NOT_VALID` → 400.
  - Contest as the requester → 200, and contest again → 409.
  - Settle as the deciding admin → 403.
- [ ] **Step 4: Commit** `feat(escalation): decisions, verdicts and contests`.

---

### Task 8: Ticket-change hooks (auto-withdraw, outcome verdicts)

**Files:**
- Modify: `src/lib/escalation/actions.server.ts`, `src/app/api/tickets/[id]/route.ts`
- Create: `src/lib/escalation/outcome.ts`, `src/lib/escalation/outcome.test.ts`

**Interfaces:**
- Produces:
  - Pure `outcomeAction(input): 'withdraw' | 'outcomeValid' | 'flagAdmin' | null`.
    - Input: `{ from: string; to: string; archiving: boolean; request: { state: string; sampled: boolean; hasReviewerEntry: boolean } | null; wasAtL2Since: boolean }`.
    - `withdraw`: the request is `PENDING` and (`to` is `DONE`/`DONE_BY_L2` or `archiving`).
    - `outcomeValid`: `to === 'DONE_BY_L2'`, the request is `APPROVED`, `!sampled` and `!hasReviewerEntry`.
    - `flagAdmin`: `to === 'DONE'`, the latest request is `APPROVED`, `wasAtL2Since` (the ticket left L2 after approval) and `!hasReviewerEntry`.
  - `applyTicketChangeHooks(tx, ticketId, from, to, archiving)`. It runs inside the PATCH after the update:
    - `withdraw` → `withdrawRequest(auto=true)`.
    - `outcomeValid` → insert an `OUTCOME` `VALID` entry with weight 0.5.
    - `flagAdmin` → set `needsAdminVerdict = true`.

- [ ] **Step 1:** Write failing tests in `outcome.test.ts`, one per branch:
  - `PENDING` + `DONE` → `withdraw`
  - `PENDING` + archiving → `withdraw`
  - `PENDING` + `ON_HOLD` → `null`
  - `APPROVED` unsampled + `DONE_BY_L2` → `outcomeValid`
  - sampled → `null`
  - `APPROVED` + `DONE` after leaving L2 → `flagAdmin`
- [ ] **Step 2:** Run `npx vitest run src/lib/escalation/outcome.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `outcome.ts` and `applyTicketChangeHooks`, and call it from PATCH when `status` or `archivedAt` changes.
- [ ] **Step 4:** Run the tests and `npx tsc --noEmit`. Expected: PASS and clean.
- [ ] **Step 5: Commit** `feat(escalation): ticket change hooks`.

---

### Task 9: Request UI on the ticket page

**Files:**
- Create: `src/app/(app)/tickets/[id]/EscalationRequestDialog.tsx`, `src/app/(app)/tickets/[id]/EscalationRequestPanel.tsx`
- Modify: `src/app/(app)/tickets/[id]/page.tsx`, `src/app/(app)/tickets/[id]/TicketActions.tsx` (the `TicketHeaderActions` menu)

**Interfaces:**
- Consumes: `POST`/`DELETE /api/tickets/[id]/escalation-request`, `POST /api/escalation-requests/[id]/contest`, `evidenceErrors`, `ESCALATION_REASON_OPTIONS`.
- `page.tsx` loads the ticket's latest request (state, route, decision note, `decidedAt`, `contestedAt`, decider name, linked solution title, `autoWithdrawn`) and passes plain props.
- **"Request L2" action:**
  - It is a header action (DS `Button`, `iconStart="arrow-up-right"`) shown to the owner and co-engineers when the ticket is not solved, not archived, not `ESCALATED_TO_L2` and has no `PENDING` request.
- **Dialog, in order:**
  1. A `Callout tone="tip"` with "Only need an answer from L2? Put the ticket On hold · Waiting L2 and keep it." and a `Button` that closes the dialog and opens the existing status dialog preset to `ON_HOLD`/`WAITING_L2`.
  2. A reason `Select`.
  3. The per-reason fields (`TextField`/`Textarea`) and "What I already tried".
  4. "What changed since it was sent back?" when the last request was `SENT_BACK`.
  5. A link to the topic's Solution when one exists.
  - Primary button: "Send request".
  - A 422 rework response replaces the footer with an `Alert tone="warning"` listing the missing parts and the solution hint, and a `Textarea` "Why it still needs L2". Sending with that note posts `override`.
  - Field-level errors come from `evidenceErrors` before submit.
- **Panel:**
  - Under the ticket header, shows the latest request as one DS `Card`:

    | Request state | Pill (tone) |
    |---|---|
    | `PENDING` | "L2 request pending" (info), plus a "Withdraw request" ghost button |
    | `APPROVED` | "Approved for L2" (success) |
    | `ASSIGNED` | "Assigned to <name>" (info) |
    | `SOLVED_BY_REVIEWER` | "Taken over by <name>" (neutral) |
    | `SENT_BACK` | "Sent back" (warning) |
    | `WITHDRAWN` | "Withdrawn" (neutral), or "Withdrawn: solved at L1" when `autoWithdrawn` |

  - It also shows the decision note and linked solution, plus a "Contest decision" button for the requester while it is allowed. The contest opens a DS `Dialog` with a `Textarea`.
  - It never shows the score, the route or the verdict.
  - Show the pending pill next to the status pill too. Don't repeat it inside the card.

- [ ] **Step 1:** Build the dialog and panel, wire them into `page.tsx` and `TicketHeaderActions`.
- [ ] **Step 2:** Run `npx tsc --noEmit` and `npm run lint`. Expected: clean.
- [ ] **Step 3:** In the running app, as an engineer:
  - Request L2 on a ticket.
  - Check the pending pill, withdraw, and request again.
  - As an admin, send it back. As the engineer, check the note shows and "Contest decision" works once.
  - Check light and dark.
- [ ] **Step 4: Commit** `feat(escalation): request L2 from the ticket page`.

---

### Task 10: Review queue, decision page, bell

**Files:**
- Create: `src/app/(app)/review/page.tsx`, `src/app/(app)/review/[id]/page.tsx`, `src/app/(app)/review/[id]/DecisionForm.tsx`, `src/app/(app)/review/loading.tsx`
- Modify: `src/components/layout/AppShell.tsx`, `src/lib/notification-keys.ts` (+ test), `src/components/layout/NotificationBell.tsx`, `src/components/layout/NotificationBellClient.tsx`, `src/app/api/notifications/read/route.ts` (accept the new key), `src/lib/auth*` session type only if `canReviewEscalations` must reach the client.

**Interfaces:**
- Produces:
  - `overdueKey(requestId: string, createdAt: Date | string) => 'l2req:<id>:<ms>'`.
  - `isComputedKey` accepts the `l2req` prefix.
  - `BellItem.kind` gains `'review' | 'decided' | 'overdue'`.
- `/review`:
  - Visible to admins and `canReviewEscalations` users; others redirect to `/dashboard`.
  - `PageHeader` "Review L2 requests".
  - DS `Table` of `PENDING` requests, sorted urgent first then oldest first. Columns:
    - Ticket (mono, linked)
    - Requested by
    - Reason
    - Evidence score
    - Suggested route
    - Waiting (business hours, with an "Overdue" `StatusPill tone="warning"` when `isOverdue`)
  - Rows where the viewer is not eligible show "You can't decide this one" instead of a link.
  - For admins, a second `Card` "Needs a verdict" lists `APPROVED` requests that are `sampled` or `needsAdminVerdict` without a reviewer entry.
  - No credibility anywhere on these pages.
- `/review/[id]`:
  - Full page.
  - Left column: ticket key facts (status, urgency, partner, topic, L1 time), reason, evidence fields, evidence parts as `Badge`s, suggested route, request history on this ticket.
  - Right column: `DecisionForm`.
    - `RadioGroup` action.
    - Verdict `Select` limited to `ALLOWED_VERDICTS[action]`.
    - Required note.
    - Assignee `Select` for `ASSIGN`, with the engineers' open counts the way `AssignEngineerDialog` shows them.
    - Optional Solution `Combobox`.
    - Primary button text by action: "Approve for L2" / "Assign engineer" / "Take it over" / "Send back".
  - The verdict-only variant is used for the "Needs a verdict" rows.
- Nav: an item "L2 review" (`icon: 'list-checks'`) in the main section for reviewers, with a `Badge` count of pending requests they may decide.
- Bell:

  | Kind | Who | Text |
  |---|---|---|
  | `review` | Eligible reviewers (stored `ESCALATION_REQUESTED`) | "<name> requests L2" |
  | `decided` | Requester (stored `ESCALATION_DECIDED`) | "<decider> decided your L2 request" |
  | `overdue` | Admins (computed) | Each `PENDING` request past `escOverdueHours` |

- [ ] **Step 1:** Write failing tests in `notification-keys.test.ts`:
  - `overdueKey('r1', '2026-12-22T10:00:00Z') === 'l2req:r1:' + Date.parse('2026-12-22T10:00:00Z')`
  - `isComputedKey('l2req:r1:1') === true`
- [ ] **Step 2:** Run `npx vitest run src/lib/notification-keys.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the key, the bell items, the nav item and both pages.
- [ ] **Step 4:** Run the tests, `npx tsc --noEmit` and `npm run lint`. Expected: PASS and clean.
- [ ] **Step 5:** In the running app:
  - As engineer A, request L2.
  - As reviewer B, check the bell item and the nav count, then decide each action once (on four requests).
  - Confirm the ticket state after each action: approved → status "Escalated to L2"; assign → co-engineer added and owner unchanged; solve → B is a co-engineer; send back → unchanged.
  - Confirm A cannot open `/review/[id]` for their own request.
- [ ] **Step 6: Commit** `feat(escalation): review queue and decisions UI`.

---

### Task 11: "Can review escalations" flag

**Files:**
- Modify: `src/app/api/users/[id]/route.ts`, `src/app/api/users/route.ts` (GET select), `src/app/(app)/admin/users/UsersTable.tsx`, `src/app/(app)/admin/users/UserActions.tsx`

**Interfaces:**
- PATCH accepts `canReviewEscalations: boolean`, for admins only (the existing check).
- The table shows a "Reviews L2" `Badge` for flagged users. `UserActions` gets a menu item "Allow L2 review" / "Stop L2 review". Admins don't need the flag (admins always review), so hide the item for them.

- [ ] **Step 1:** Implement the flag in the API and UI.
- [ ] **Step 2:** Run `npx tsc --noEmit`. Expected: clean.
- [ ] **Step 3:** Toggle the flag on an engineer, then confirm `/review` opens for them and the nav item appears.
- [ ] **Step 4: Commit** `feat(users): allow L2 review per user`.

---

### Task 12: Escalation quality tab

**Files:**
- Create: `src/app/(app)/admin/internal-dashboard/quality/build.ts`, `build.test.ts`, `QualityView.tsx`, `src/app/api/admin/escalation-quality/route.ts`
- Modify: `src/app/(app)/admin/internal-dashboard/InternalDashboardClient.tsx` (tab `'Escalation quality'`, ADMIN only; not in the `EXTERN_PLUS` list)

**Interfaces:**
- Produces:
  ```ts
  export interface QualityInput { requests: Array<ScoredRequest & { reason: string; state: string; route: string; suggestedRoute: string; late: boolean; autoWithdrawn: boolean; decidedById: string | null; createdAt: Date; contestResolvedAt: Date | null; overturned: boolean }>; users: Array<{ id: string; name: string }>; now: Date; from: Date; to: Date; overdueHours: number; startHour: number; endHour: number }
  export interface QualityData {
    totals: { requests: number; approved: number; sentBack: number; assigned: number; solvedByReviewer: number; withdrawn: number; solvedWhilePending: number; pending: number; overdue: number; validRate: number | null }
    byReason: Array<{ reason: string; requests: number; valid: number; partly: number; notValid: number }>
    engineers: Array<{ id: string; name: string; credibility: number; confidence: number; band: Band; requests: number; valid: number; partly: number; notValid: number; late: number; reRequests: number }> // sorted by name
    reviewers: Array<{ id: string; name: string; decisions: number; valid: number; partly: number; notValid: number; wrongRoute: number; overturned: number }>
    routeMatch: { compared: number; matched: number } // Phase 1 calibration: suggestedRoute 'REVIEW' counts as matched by any decision; FAST_LANE matched by APPROVE; REWORK matched by SEND_BACK
  }
  export function buildQuality(input: QualityInput): QualityData
  ```
  - A verdict is `overturned` when its CONTEST entry's verdict differs from the REVIEWER entry it replaced.
  - Credibility uses all-time data with decay. The counts use the period `[from, to]` on `createdAt`.
- The view uses the existing period header pattern of the other tabs, with:
  - `Stat` row: requests, valid rate, pending, overdue.
  - `BarChart` by reason.
  - Engineers `Table`: credibility shows "Not enough data" for `notEnough`, and the name links to the record page.
  - Reviewers `Table`.
  - Route-match `Stat` with the caption "Phase 1 calibration".

- [ ] **Step 1:** Write failing tests in `build.test.ts`:
  - A fixture of 6 requests across 2 engineers and 2 reviewers gives the exact `totals`, `byReason`, the `engineers` order by name, `reviewers.overturned === 1` for the reviewer whose verdict was contested and changed, and `routeMatch`.
  - A withdrawn request counts in `withdrawn` only.
- [ ] **Step 2:** Run `npx vitest run src/app/(app)/admin/internal-dashboard/quality`. Expected: FAIL.
- [ ] **Step 3:** Implement `buildQuality`, the API route (ADMIN only; 403 for `EXTERN_PLUS`) and the view.
- [ ] **Step 4:** Run the tests, `npx tsc --noEmit` and `npm run lint`. Expected: PASS and clean.
- [ ] **Step 5: Commit** `feat(dashboard): escalation quality tab`.

---

### Task 13: Engineer escalation record page

**Files:**
- Create: `src/app/(app)/admin/escalation-record/[userId]/page.tsx`, `src/lib/escalation/history.ts`, `src/lib/escalation/history.test.ts`

**Interfaces:**
- Produces: `credibilityOverTime(mine: ScoredRequest[], all: ScoredRequest[], monthEnds: Date[]): Array<{ month: string; score: number | null; confidence: number }>`.
  - Each point uses only requests created up to that month end.
  - `score` is `null` when `band === 'notEnough'`.
- Page (ADMIN only; others redirect):
  - `PageHeader` "Escalation record · <name>".
  - `Stat`s: credibility (or "Not enough data"), confidence, requests.
  - `LineChart` "Credibility by month" over the last 12 month ends.
  - DS `Table` of every request, newest first. Columns:
    - Ticket (mono, linked)
    - Date
    - Reason
    - Evidence score
    - Action
    - Verdict (`StatusPill`)
    - Source
    - Note
    - Contest (none / open / settled: changed / settled: kept)
    - Flags (late, self-approved, auto-withdrawn)
  - A caption under the stats: "Use only when confidence is 0.5 or more."
  - No export (Phase 2).

- [ ] **Step 1:** Write failing tests in `history.test.ts`:
  - With 3 verdicts in Oct and 5 in Nov, the Oct point is `null` (not enough) and the Nov point equals `credibilityOf` over all 8.
- [ ] **Step 2:** Run `npx vitest run src/lib/escalation/history.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the function and the page.
- [ ] **Step 4:** Run the tests and `npx tsc --noEmit`. Expected: PASS and clean.
- [ ] **Step 5: Commit** `feat(escalation): engineer escalation record`.

---

### Task 14: End-to-end check and docs

**Files:**
- Modify: `design-system/MASTER.md` (section 2: add `EscalationRequestPanel` to the shared helpers only if it is reused; otherwise no change), `README.md` (feature list, only if it lists features)

- [ ] **Step 1:** Run the full suite: `npx vitest run`, `npx tsc --noEmit`, `npm run lint`, `npm run build`. Expected: all pass.
- [ ] **Step 2:** Walk through Phase 1 on the dev DB:
  - Request → review → each action.
  - Contest → settle.
  - Solve a pending ticket at L1 → auto-withdrawn.
  - `DONE_BY_L2` on an approved request → an outcome entry exists.
  - The quality tab and the record page show the expected numbers.
  - The settings page saves the new group.
- [ ] **Step 3:** Set `escEnforceRouting = 1` on the dev DB. Check that a weak request gets the rework prompt, an override goes to review, and a strong request from a high-credibility engineer is fast-laned. Then set it back to 0.
- [ ] **Step 4: Commit** any doc changes with `docs: escalation review`.
