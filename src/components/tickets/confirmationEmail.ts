/** The confirmation email an engineer pastes into a reply after logging a ticket. */
export function getEmailText(ticketNum: string): string {
  return `Hello,

Thank you for contacting LLD Support. We have received your request and registered it under ticket ${ticketNum}.

Response time: we aim to respond within 3 business days.

Replies: please keep [${ticketNum}] in the subject of all replies about this request, so it stays linked to your ticket.

New information only: please avoid sending extra mails unless you have new details. We will contact you if we need more.

Urgent cases: if the issue blocks your work on site or a delivery deadline, reply with [URGENT] in the subject and we will prioritise it.

After solving: you will have 3 business days to tell us if the issue persists. After that, the ticket is closed and a new request will get a new ticket.

Best regards,
LLD Support Team`
}

/** The reminder an engineer pastes into a mail to a partner who hasn't answered yet. */
export function getReminderText(ticketNum: string): string {
  return `Hello,

We are still waiting for your input on ticket ${ticketNum}. Could you send us the information we asked for, so we can continue?

Please keep [${ticketNum}] in the subject of your reply.

Best regards,
LLD Support Team`
}

/** The reply to the partner once L2 has sent the ticket back: what changed, and a request to check. */
export function getL2ReplyText(ticketNum: string, solution: string | null): string {
  return `Hello,

Our L2 team has worked on ticket ${ticketNum}${solution ? ` (${solution})` : ''}. Could you check on your side and tell us whether the issue is solved?

Please keep [${ticketNum}] in the subject of your reply.

Best regards,
LLD Support Team`
}

/** Copies text to the clipboard, with a fallback for plain HTTP on a local network. */
export async function copyText(text: string): Promise<void> {
  try {
    // Works on HTTPS / localhost
    await navigator.clipboard.writeText(text)
  } catch {
    // Fallback for HTTP on local network
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
  }
}
