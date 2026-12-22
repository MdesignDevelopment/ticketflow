import { redirect } from 'next/navigation'

/** The archive now lives at /tickets?view=archive; keep old links and bookmarks working. */
export default function ArchiveRedirect() {
  redirect('/tickets?view=archive')
}
