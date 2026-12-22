'use client'

import {
  AppHeader,
  Badge,
  Button,
  Drawer,
  Menu,
  SideNav,
  useTheme,
  type IconName,
  type SideNavItem,
} from '@mdesign-solutions/ui'
import NextLink from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { signOut } from 'next-auth/react'
import { useState, type ReactNode } from 'react'
import { useClientNav } from '@/components/ui/LinkButton'
import { ROLE_LABEL } from '@/lib/roles'
import LockIcon from '@/components/ui/LockIcon'
import ChangePasswordDialog from './ChangePasswordDialog'

/** sessionStorage key where the tickets page remembers its last filter (see TicketsFilterSaver). */
const TICKETS_FILTER_KEY = 'ticketsLastFilter'

type NavDef = { label: string; href: string; icon: IconName }

const MAIN_NAV: NavDef[] = [
  { label: 'Dashboard', href: '/dashboard', icon: 'layout-grid' },
  { label: 'Tickets', href: '/tickets', icon: 'clipboard-check' },
  { label: 'Library', href: '/library', icon: 'layers' },
]

/** Shown to admins and allowed reviewers only (see reviewCount). */
const REVIEW_NAV: NavDef = { label: 'L2 review', href: '/review', icon: 'list-checks' }

const ADMIN_NAV: NavDef[] = [
  { label: 'Internal dashboard', href: '/admin/internal-dashboard', icon: 'chart-column' },
  { label: 'Reporting', href: '/admin/reporting', icon: 'file-text' },
  { label: 'User management', href: '/admin/users', icon: 'users' },
  { label: 'Settings', href: '/admin/settings', icon: 'settings' },
]

interface AppShellProps {
  user: { name?: string | null; email?: string | null; role?: string }
  /** Extra tools in the header, before the account menu (e.g. the notification bell). */
  headerActions?: ReactNode
  /** Pending L2 requests the user may decide; null when they are not a reviewer (no "L2 review" item). */
  reviewCount?: number | null
  children: ReactNode
}

export default function AppShell({ user, headerActions, reviewCount = null, children }: AppShellProps) {
  const pathname = usePathname()
  const nav = useClientNav()
  const router = useRouter()
  const { resolvedTheme, setTheme } = useTheme()
  const [menuOpen, setMenuOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)

  const role = user.role ?? ''
  const isAdmin = role === 'ADMIN'
  const isExternLike = role === 'EXTERN' || role === 'EXTERN_PLUS'

  // The most specific nav href that matches the path is the active one
  // (so a nested route like /dashboard/partners still lights up only its own entry).
  const allHrefs = [...MAIN_NAV, REVIEW_NAV, ...ADMIN_NAV].map(n => n.href)
  const activeHref = allHrefs
    .filter(h => pathname === h || pathname.startsWith(h + '/'))
    .sort((a, b) => b.length - a.length)[0]

  const toItem = (n: NavDef): SideNavItem => ({
    label: n.label,
    href: n.href === '/tickets' && isAdmin ? '/tickets?view=daily' : n.href,
    icon: n.icon,
    active: activeHref === n.href,
    onClick: (e) => {
      // The Tickets link restores the last filter used on the tickets page.
      // Tickets: admins land on Daily operations (first tab); engineers get their last list filter back.
      const saved = n.href === '/tickets' && !isAdmin ? sessionStorage.getItem(TICKETS_FILTER_KEY) : null
      setMenuOpen(false) // close the mobile drawer
      nav(e, n.href === '/tickets' && isAdmin ? '/tickets?view=daily' : saved ? '/tickets' + saved : n.href)
    },
  })

  // External users get the dashboard plus the Library's read-only Professional request page.
  const mainItems = MAIN_NAV
    .filter(n => !isExternLike || n.href === '/dashboard' || n.href === '/library')
    .map(n => (isExternLike && n.href === '/library' ? { ...n, label: 'Professional request' } : n))
    .map(toItem)
  if (reviewCount !== null) {
    mainItems.push({
      ...toItem(REVIEW_NAV),
      ...(reviewCount > 0 ? { badge: <Badge>{reviewCount}</Badge> } : {}),
    })
  }
  const adminItems = ADMIN_NAV
    .filter(n => isAdmin || (role === 'EXTERN_PLUS' && n.href === '/admin/internal-dashboard'))
    .map(toItem)

  const sections = [
    { items: mainItems },
    ...(adminItems.length ? [{ title: 'Admin', items: adminItems }] : []),
  ]

  const sideNav = <SideNav sections={sections} label="Main navigation" />
  const isDark = resolvedTheme === 'dark'

  return (
    <div className="tf-shell">
      <AppHeader
        logoSrc="/brand/ticketflow-mark.svg"
        brand="TicketFlow"
        product="L1 Support"
        homeHref="/dashboard"
        onMenu={() => setMenuOpen(true)}
        renderLink={({ href, ...p }) => <NextLink href={href} {...p} />}
        className="tf-shell__header"
        actions={
          <div className="flex items-center gap-2">
            {headerActions}
            <Menu
              placement="bottom-end"
              label="Account"
              trigger={
                <Button variant="ghost" size="sm" iconStart="user" iconEnd="chevron-down">
                  <span className="hidden sm:inline">{user.name ?? 'Account'}</span>
                </Button>
              }
              items={[
                {
                  type: 'group',
                  label: ROLE_LABEL[role] ?? role,
                  items: [
                    {
                      id: 'profile',
                      label: 'My profile',
                      icon: 'user',
                      onSelect: () => router.push('/profile'),
                    },
                    {
                      id: 'change-password',
                      label: 'Change password',
                      icon: <LockIcon />,
                      onSelect: () => setPasswordOpen(true),
                    },
                  ],
                },
                { type: 'separator' },
                {
                  type: 'group',
                  label: 'Theme',
                  items: [
                    {
                      type: 'radio',
                      id: 'theme-light',
                      label: 'Light',
                      icon: 'sun',
                      checked: !isDark,
                      onSelect: () => setTheme('light'),
                    },
                    {
                      type: 'radio',
                      id: 'theme-dark',
                      label: 'Dark',
                      icon: 'moon',
                      checked: isDark,
                      onSelect: () => setTheme('dark'),
                    },
                  ],
                },
                { type: 'separator' },
                {
                  id: 'sign-out',
                  label: 'Sign out',
                  icon: 'log-out',
                  danger: true,
                  onSelect: () => signOut({ callbackUrl: '/login' }),
                },
              ]}
            />
          </div>
        }
      />

      <div className="tf-shell__body">
        <aside className="tf-shell__nav">{sideNav}</aside>
        <main className="tf-shell__main" id="main">
          {children}
        </main>
      </div>

      <Drawer
        open={menuOpen}
        onOpenChange={setMenuOpen}
        onClose={() => setMenuOpen(false)}
        side="start"
        size="sm"
        title="TicketFlow"
      >
        {sideNav}
      </Drawer>

      <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
    </div>
  )
}
