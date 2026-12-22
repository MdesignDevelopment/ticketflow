/** User roles: the values the API accepts and the words shown for them. */
export const ROLE_OPTIONS = [
  { value: 'ENGINEER', label: 'Engineer' },
  { value: 'ADMIN', label: 'Admin' },
  { value: 'EXTERN', label: 'Extern' },
  { value: 'EXTERN_PLUS', label: 'Extern+' },
]

export function roleLabel(role: string) {
  return ROLE_OPTIONS.find(r => r.value === role)?.label ?? role
}
