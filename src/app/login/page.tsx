'use client'

import { useState } from 'react'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Checkbox, PasswordField, TextField, TilePattern } from '@mdesign-solutions/ui'
import TicketFlowLogo from '@/components/ui/TicketFlowLogo'
import './login.css'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [capsLock, setCapsLock] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const res = await signIn('credentials', { email, password, remember: String(remember), redirect: false })
    setLoading(false)
    if (res?.error) setError("That email and password don't match. Check both and try again.")
    else router.push('/dashboard')
  }

  function trackCapsLock(e: React.KeyboardEvent<HTMLInputElement>) {
    setCapsLock(e.getModifierState('CapsLock'))
  }

  const capsMessage = 'Check your password: Caps Lock is on.'

  return (
    <div className="tf-login">
      <main className="tf-login__main">
        <header className="tf-login__top">
          <span className="tf-login__brand">
            <TicketFlowLogo size={28} />
            <span className="tf-login__sep" aria-hidden="true" />
            <span className="body-ui" style={{ color: 'var(--ink-muted)' }}>L1 Support</span>
          </span>
          <p className="body-sm tf-login__note">Internal tool · staff only</p>
        </header>

        <div className="tf-pass">
          <section className="tf-pass__body">
            <div className="tf-pass__meta">
              <p className="eyebrow uppercase" style={{ margin: 0, color: 'var(--brand-strong)' }}>Access ticket</p>
              <p className="font-mono body-sm" style={{ margin: 0, color: 'var(--ink-muted)' }}>
                No. {error ? '0000-ERR' : '0000'}
              </p>
            </div>

            <h1 className="tf-pass__title">Sign in to start your shift</h1>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {error && <Alert tone="danger">{error}</Alert>}

              <div className="tf-pass__fields">
                <TextField
                  label="Work email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  autoFocus
                />
                <PasswordField
                  label="Password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  onKeyDown={trackCapsLock}
                  onKeyUp={trackCapsLock}
                  onBlur={() => setCapsLock(false)}
                  required
                  autoComplete="current-password"
                  error={capsLock && error ? capsMessage : undefined}
                  hint={capsLock && !error ? capsMessage : undefined}
                />
              </div>

              <Checkbox
                label="Keep me signed in on this device"
                checked={remember}
                onChange={e => setRemember(e.target.checked)}
              />

              <div className="tf-pass__actions">
                <Button type="submit" variant="primary" iconEnd="arrow-right" loading={loading}>
                  {loading ? 'Signing in…' : 'Sign in'}
                </Button>
              </div>
            </form>
          </section>

          <aside className="tf-pass__stub" aria-hidden="true">
            <p className="eyebrow uppercase" style={{ margin: 0 }}>Admit one</p>
            <TilePattern cols={3} rows={3} module={48} hero={[1, 1]} accents={[[0, 0, 'cream'], [2, 0, 'mist']]} />
            <p className="font-mono label" style={{ margin: 0, textTransform: 'uppercase' }}>L1 Support team</p>
          </aside>
        </div>

        <p className="body-sm text-center" style={{ color: 'var(--ink-muted)', margin: 0 }}>
          No account yet, or locked out? Ask a TicketFlow admin to add or unlock you in User management.
        </p>
      </main>
    </div>
  )
}
