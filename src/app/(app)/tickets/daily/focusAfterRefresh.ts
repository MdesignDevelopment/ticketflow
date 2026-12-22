/**
 * Where keyboard focus should go once the tab has re-rendered after an action that removes the focused row
 * (e.g. "Reminder sent"). A list of CSS selectors tried in order (next row, its band heading, the queue heading),
 * consumed once by DailyOpsTab after the next data refresh.
 */
let pending: string[] | null = null

export function focusAfterRefresh(selectors: string[]) { pending = selectors }

/** Drop a pending target (e.g. when the action failed and no refresh will follow). */
export function clearPendingFocus() { pending = null }

/** Focus the first pending target that exists; returns whether something was focused. */
export function applyPendingFocus(): boolean {
  if (!pending) return false
  const targets = pending
  pending = null
  for (const sel of targets) {
    const el = document.querySelector<HTMLElement>(sel)
    if (el) { el.focus(); return true }
  }
  return false
}
