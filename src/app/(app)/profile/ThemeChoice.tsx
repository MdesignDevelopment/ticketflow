'use client'

import { ToggleButtonGroup, useTheme } from '@mdesign-solutions/ui'

export default function ThemeChoice() {
  const { resolvedTheme, setTheme } = useTheme()
  return (
    <ToggleButtonGroup
      label="Theme"
      value={resolvedTheme === 'dark' ? 'dark' : 'light'}
      onChange={v => { if (v) setTheme(v === 'dark' ? 'dark' : 'light') }}
      items={[
        { value: 'light', label: 'Light', icon: 'sun' },
        { value: 'dark', label: 'Dark', icon: 'moon' },
      ]}
    />
  )
}
