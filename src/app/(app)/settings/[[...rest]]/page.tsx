import { redirect } from 'next/navigation'

/** Settings is now the Library (/library); keep old links and bookmarks, sub-pages included, working. */
export default async function SettingsRedirect({ params }: { params: Promise<{ rest?: string[] }> }) {
  const { rest } = await params
  redirect(['/library', ...(rest ?? []).map(encodeURIComponent)].join('/'))
}
