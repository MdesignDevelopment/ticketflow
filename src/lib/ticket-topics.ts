/**
 * Ticket type = issue topic. A ticket's `issueTopic` can hold several topics joined by ", " (the forms write
 * them that way). In every type-based figure each topic counts: a ticket with two topics counts once in each.
 */

/** The distinct topics of a ticket, trimmed, in their stored order. Empty when none is set. */
export function splitTopics(issueTopic: string | null | undefined): string[] {
  const out: string[] = []
  for (const raw of (issueTopic ?? '').split(',')) {
    const topic = raw.trim()
    if (topic && !out.includes(topic)) out.push(topic)
  }
  return out
}

/** Label used in type-based figures for tickets that have no topic yet. */
export const NO_TOPIC = 'No topic'

/** Topics for counting: the ticket's topics, or [NO_TOPIC] when it has none (so every ticket is counted once at least). */
export function topicsForCounting(issueTopic: string | null | undefined): string[] {
  const topics = splitTopics(issueTopic)
  return topics.length ? topics : [NO_TOPIC]
}
