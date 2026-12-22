'use client'

import { Avatar, Badge, StatusPill, Table, type TableColumn } from '@mdesign-solutions/ui'
import UserActions from './UserActions'
import { roleLabel } from './roles'

export type UserRow = {
  id: string
  name: string
  email: string
  role: string
  engineerPrefix: number | null
  active: boolean
  canReviewEscalations: boolean
  ticketCount: number
  /** Already formatted on the server. */
  joined: string
}

const ROLE_BADGE: Record<string, 'teal' | 'neutral' | 'outline'> = {
  ADMIN: 'teal',
  ENGINEER: 'neutral',
  EXTERN: 'outline',
  EXTERN_PLUS: 'outline',
}

const columns: Array<TableColumn<UserRow>> = [
  {
    key: 'name',
    header: 'Name',
    render: u => (
      <span className="flex items-center gap-2 min-w-0">
        <Avatar name={u.name} size="sm" />
        <span className="truncate" style={{ color: u.active ? 'var(--ink)' : 'var(--ink-muted)' }}>{u.name}</span>
      </span>
    ),
  },
  { key: 'email', header: 'Email', render: u => <span style={{ color: 'var(--ink-muted)' }}>{u.email}</span> },
  {
    key: 'role',
    header: 'Role',
    render: u => (
      <span className="flex items-center gap-2">
        <Badge variant={ROLE_BADGE[u.role] ?? 'neutral'}>{roleLabel(u.role)}</Badge>
        {u.canReviewEscalations && u.role === 'ENGINEER' && <Badge variant="outline">Reviews L2</Badge>}
      </span>
    ),
  },
  { key: 'engineerPrefix', header: 'Prefix', mono: true, render: u => u.engineerPrefix ?? '—' },
  { key: 'ticketCount', header: 'Tickets', align: 'end', mono: true },
  {
    key: 'active',
    header: 'Status',
    render: u => <StatusPill tone={u.active ? 'success' : 'neutral'}>{u.active ? 'Active' : 'Inactive'}</StatusPill>,
  },
  { key: 'joined', header: 'Joined', render: u => <span className="whitespace-nowrap">{u.joined}</span> },
  {
    key: 'actions',
    header: <span className="sr-only">Actions</span>,
    align: 'end',
    width: 56,
    render: u => (
      <UserActions
        userId={u.id}
        userName={u.name}
        isActive={u.active}
        user={{ id: u.id, name: u.name, email: u.email, role: u.role, engineerPrefix: u.engineerPrefix, active: u.active, canReviewEscalations: u.canReviewEscalations }}
      />
    ),
  },
]

export default function UsersTable({ users }: { users: UserRow[] }) {
  return <Table columns={columns} rows={users} empty="No users found." />
}
