/** The Library's tabs. A plain module (not 'use client') so the server page can read ?tab= with isTab. */
export const TAB_IDS = ['issues', 'popzones', 'partners', 'solutions', 'documentation', 'professional-requests'] as const
export type Tab = (typeof TAB_IDS)[number]
export const isTab = (v: unknown): v is Tab => (TAB_IDS as readonly unknown[]).includes(v)
