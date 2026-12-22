import { redirect } from 'next/navigation'

/** Documentation links are managed in the Library's Documentation tab; keep old links working. */
export default function DocumentationRedirect() {
  redirect('/library?tab=documentation')
}
