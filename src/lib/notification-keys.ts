/**
 * Keys for bell items computed from ticket state, as stored in NotificationRead. A key names the item and the moment it
 * started, so marking a help request read hides that request only: a new one on the same ticket shows again.
 */
export const helpKey = (ticketId: string, askedAt: Date | string) => `help:${ticketId}:${new Date(askedAt).getTime()}`
export const onHoldKey = (ticketId: string, onHoldAt: Date | string) => `hold:${ticketId}:${new Date(onHoldAt).getTime()}`
/** An L2 request still pending past the overdue limit (admins only). Named by the request, not the ticket. */
export const overdueKey = (requestId: string, createdAt: Date | string) => `l2req:${requestId}:${new Date(createdAt).getTime()}`

/** A key as sent by the client: `help:`, `hold:` or `l2req:`, an id, a time. */
export const isComputedKey = (v: unknown): v is string => typeof v === 'string' && /^(help|hold|l2req):[a-z0-9]+:\d+$/i.test(v)
