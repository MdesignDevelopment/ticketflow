'use client'

import { ThemeProvider, ToastProvider, type ThemeSetting } from '@mdesign-solutions/ui'
import { useSyncExternalStore } from 'react'
import { THEME_STORAGE_KEY } from '@/lib/theme'

// The saved theme lives in localStorage; this tiny store lets React read it without an effect.
const THEME_EVENT = 'tf-theme-change'

function subscribe(onChange: () => void) {
  window.addEventListener(THEME_EVENT, onChange)
  window.addEventListener('storage', onChange) // other tabs
  return () => {
    window.removeEventListener(THEME_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

const readTheme = (): ThemeSetting => (localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light')

function saveTheme(theme: ThemeSetting) {
  localStorage.setItem(THEME_STORAGE_KEY, theme)
  window.dispatchEvent(new Event(THEME_EVENT))
}

/** App-wide providers: M.Design theme (light/dark, remembered per browser) and toasts (useToast()). */
export default function Providers({ children }: { children: React.ReactNode }) {
  // Server render (and hydration) use 'light'; the browser then switches to the saved theme.
  const theme = useSyncExternalStore(subscribe, readTheme, () => 'light' as ThemeSetting)

  return (
    <ThemeProvider theme={theme} onThemeChange={saveTheme}>
      <ToastProvider>{children}</ToastProvider>
    </ThemeProvider>
  )
}
