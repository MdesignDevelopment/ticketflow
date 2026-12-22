/** The first Jira (atlassian.net) URL in a ticket's description, or null. Shared by Today, Daily operations and L2 views. */
export const JIRA_RE = /https?:\/\/[^\s)>\]"']*atlassian\.net[^\s)>\]"']*/

export function jiraUrl(text: string | null | undefined): string | null {
  const m = JIRA_RE.exec(text ?? '')
  return m ? m[0].replace(/[.,;:]+$/, '') : null
}
