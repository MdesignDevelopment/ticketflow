import { auth } from '@/lib/auth'
import { getTicketFormOptions } from '@/lib/ticket-form'
import PageHeader from '@/components/ui/PageHeader'
import NewTicketPageForm from './NewTicketPageForm'

export default async function NewTicketPage() {
  const session = await auth()
  const userId = (session?.user as { id?: string } | undefined)?.id ?? ''
  const options = await getTicketFormOptions(userId)

  return (
    <div className="tf-page">
      <PageHeader
        eyebrow="Tickets"
        title="New ticket"
        description="Required fields first; the rest has sensible defaults."
      />
      <NewTicketPageForm options={options} />
    </div>
  )
}
