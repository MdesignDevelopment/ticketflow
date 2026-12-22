// Single registry of dashboard thresholds. Pure (no prisma): safe to import from client components.
// Server-side loaders live in dashboard-settings.server.ts.

export type SettingUnit = 'business days' | 'weeks' | 'business hours' | 'percent' | 'hour of day' | 'off / on'

export const SETTING_GROUPS = ['Daily operations', 'Service promise', 'L2 escalations', 'Escalation review', 'Reports'] as const
export type SettingGroup = (typeof SETTING_GROUPS)[number]

export interface SettingDef {
  readonly key: string
  readonly label: string
  readonly description: string
  readonly unit: SettingUnit
  readonly group: SettingGroup
  readonly defaultValue: number
  readonly min: number
  readonly max: number
}

export const SETTING_DEFS = [
  { key: 'agingEdgeLow', label: 'Aging: first edge', description: 'Open team-controlled tickets up to this age are in the first aging bucket.', unit: 'business days', group: 'Daily operations', defaultValue: 1, min: 0, max: 10 },
  { key: 'agingEdgeHigh', label: 'Aging: old ticket', description: 'Open team-controlled tickets older than this are listed as old.', unit: 'business days', group: 'Daily operations', defaultValue: 3, min: 1, max: 30 },
  { key: 'reminderAfterDays', label: 'Reminder to partner after', description: 'A ticket waiting for partner input needs a reminder after this long without one.', unit: 'business days', group: 'Daily operations', defaultValue: 3, min: 1, max: 30 },
  { key: 'reopenWindowDays', label: 'Reopen window', description: 'A solved ticket can be reopened for this long; after that it is closed.', unit: 'business days', group: 'Daily operations', defaultValue: 3, min: 1, max: 30 },
  { key: 'l2ReturnedUnansweredDays', label: 'Back from L2, not answered', description: "A ticket returned by L2 is flagged when its status hasn't changed for longer than this.", unit: 'business days', group: 'Daily operations', defaultValue: 1, min: 0, max: 30 },
  { key: 'firstReplyPromiseDays', label: 'First-reply promise', description: 'Partners hear from us within this many business days.', unit: 'business days', group: 'Service promise', defaultValue: 3, min: 1, max: 30 },
  { key: 'l2AgeEdgeShort', label: 'L2 age: under a week', description: "Open escalations younger than this are 'under 1 week'.", unit: 'business days', group: 'L2 escalations', defaultValue: 5, min: 1, max: 60 },
  { key: 'l2AgeEdgeLong', label: 'L2 age: over a month', description: "Open escalations older than this are 'over a month'.", unit: 'business days', group: 'L2 escalations', defaultValue: 20, min: 2, max: 250 },
  { key: 'escMinL1Hours', label: 'Minimum L1 work before a request', description: 'A request made after less L1 work than this counts as thin evidence.', unit: 'business hours', group: 'Escalation review', defaultValue: 2, min: 0, max: 40 },
  { key: 'escTopicL1Percent', label: 'Topic solved at L1', description: 'A topic that L1 solves at least this often should not need L2.', unit: 'percent', group: 'Escalation review', defaultValue: 60, min: 1, max: 100 },
  { key: 'escOverdueHours', label: 'Review overdue after', description: 'A request still undecided after this long is flagged as overdue.', unit: 'business hours', group: 'Escalation review', defaultValue: 4, min: 1, max: 40 },
  { key: 'escLateDays', label: 'Ticket is late after', description: 'A ticket open longer than this is treated as late when a request is made.', unit: 'business days', group: 'Escalation review', defaultValue: 10, min: 1, max: 60 },
  { key: 'escSampleRatePercent', label: 'Sample rate', description: 'Share of fast-lane requests that is still sent to a reviewer.', unit: 'percent', group: 'Escalation review', defaultValue: 20, min: 0, max: 100 },
  { key: 'escContestDays', label: 'Contest window', description: 'How long an engineer can contest a verdict.', unit: 'business days', group: 'Escalation review', defaultValue: 5, min: 1, max: 30 },
  { key: 'escEnforceRouting', label: 'Enforce routing', description: 'When on, the routing decision is applied. When off, it is only recorded.', unit: 'off / on', group: 'Escalation review', defaultValue: 0, min: 0, max: 1 },
  { key: 'escDayStartHour', label: 'Working day starts', description: 'Start of the working day (Brussels time) for business-hour counts.', unit: 'hour of day', group: 'Escalation review', defaultValue: 9, min: 0, max: 23 },
  { key: 'escDayEndHour', label: 'Working day ends', description: 'End of the working day (Brussels time) for business-hour counts.', unit: 'hour of day', group: 'Escalation review', defaultValue: 17, min: 1, max: 24 },
  { key: 'trendWeeks', label: 'Weeks in trend charts', description: 'How many weeks the weekly charts show.', unit: 'weeks', group: 'Reports', defaultValue: 12, min: 4, max: 52 },
] as const satisfies readonly SettingDef[]

export type SettingKey = (typeof SETTING_DEFS)[number]['key']
export type DashboardSettings = Record<SettingKey, number>

export const DEFAULT_SETTINGS: DashboardSettings = Object.fromEntries(
  SETTING_DEFS.map(d => [d.key, d.defaultValue]),
) as DashboardSettings

const DEF_BY_KEY = new Map<string, SettingDef>(SETTING_DEFS.map(d => [d.key, d]))

export function isSettingKey(key: string): key is SettingKey {
  return DEF_BY_KEY.has(key)
}

/** True when `value` is an integer within the key's range. */
export function isValidSettingValue(key: string, value: unknown): value is number {
  const def = DEF_BY_KEY.get(key)
  return !!def && typeof value === 'number' && Number.isInteger(value) && value >= def.min && value <= def.max
}

export type ValidationResult =
  | { ok: true; values: Partial<DashboardSettings> }
  | { ok: false; errors: Partial<Record<SettingKey, string>> }

/** Validates submitted values against the registry; cross rules run on current + submitted. */
export function validateSettings(
  values: Partial<Record<string, unknown>>,
  current: DashboardSettings = DEFAULT_SETTINGS,
): ValidationResult {
  const errors: Partial<Record<SettingKey, string>> = {}
  const clean: Partial<DashboardSettings> = {}

  for (const [key, raw] of Object.entries(values)) {
    const def = DEF_BY_KEY.get(key)
    if (!def) {
      // No field to attach to: report under the key anyway so the caller sees it.
      ;(errors as Record<string, string>)[key] = 'Unknown setting.'
      continue
    }
    if (typeof raw !== 'number' || !Number.isInteger(raw)) {
      errors[def.key as SettingKey] = 'Enter a whole number.'
    } else if (raw < def.min || raw > def.max) {
      errors[def.key as SettingKey] = `Enter a value between ${def.min} and ${def.max}.`
    } else {
      clean[def.key as SettingKey] = raw
    }
  }

  const merged: DashboardSettings = { ...current, ...clean }
  const rule = (low: SettingKey, high: SettingKey, lowLabel: string, highLabel: string) => {
    if (errors[low] || errors[high] || merged[low] < merged[high]) return
    // Error goes on the field the user changed; if both (or neither), on the second.
    if (high in clean || !(low in clean)) errors[high] = `Must be higher than "${lowLabel}".`
    else errors[low] = `Must be lower than "${highLabel}".`
  }
  rule('agingEdgeLow', 'agingEdgeHigh', 'Aging: first edge', 'Aging: old ticket')
  rule('l2AgeEdgeShort', 'l2AgeEdgeLong', 'L2 age: under a week', 'L2 age: over a month')
  rule('escDayStartHour', 'escDayEndHour', 'Working day starts', 'Working day ends')

  if (Object.keys(errors).length) return { ok: false, errors }
  return { ok: true, values: clean }
}
