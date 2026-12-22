import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'

/**
 * Library > Professional request: every signed-in user can read it; admins and engineers manage it.
 * Returns null when the caller may manage, else the error response to send.
 */
export async function forbidUnlessManager(): Promise<NextResponse | null> {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const role = (session.user as { role?: string } | undefined)?.role
  if (role !== 'ADMIN' && role !== 'ENGINEER') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  return null
}

/** Checks a link body; returns the clean fields or an error message. */
export function parseLink(body: unknown):
  | { ok: true; data: { title: string; url: string; description: string | null; order: number; sectionId: string } }
  | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>
  const title = typeof b.title === 'string' ? b.title.trim() : ''
  const url = typeof b.url === 'string' ? b.url.trim() : ''
  const sectionId = typeof b.sectionId === 'string' ? b.sectionId : ''
  if (!title) return { ok: false, error: 'Title is required' }
  if (!url) return { ok: false, error: 'URL is required' }
  try {
    const u = new URL(url)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, error: 'URL must start with http:// or https://' }
  } catch {
    return { ok: false, error: 'Invalid URL format' }
  }
  if (!sectionId) return { ok: false, error: 'Section is required' }
  const description = typeof b.description === 'string' && b.description.trim() ? b.description.trim() : null
  const order = typeof b.order === 'number' && Number.isFinite(b.order) ? Math.max(0, Math.trunc(b.order)) : 0
  return { ok: true, data: { title, url, description, order, sectionId } }
}

/** Prisma's unique-constraint error code. */
export const isUniqueViolation = (e: unknown) => (e as { code?: string } | null)?.code === 'P2002'
/** Prisma's "record not found" error code (update/delete of a missing row). */
export const isNotFound = (e: unknown) => (e as { code?: string } | null)?.code === 'P2025'
/** Prisma's foreign-key error code (e.g. a sectionId that does not exist). */
export const isBadReference = (e: unknown) => (e as { code?: string } | null)?.code === 'P2003'
