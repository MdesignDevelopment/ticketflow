import { redirect } from 'next/navigation'

/** History now lives at /tickets?view=history; keep old links and bookmarks working. */
export default async function HistoryRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const qs = new URLSearchParams({ view: 'history' })
  for (const [k, v] of Object.entries(params)) {
    if (k !== 'view' && typeof v === 'string' && v) qs.set(k, v)
  }
  redirect('/tickets?' + qs.toString())
}
