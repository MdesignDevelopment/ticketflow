'use client'

import { RadioGroup, useTheme } from '@mdesign-solutions/ui'

export default function ThemeChoice() {
  const { resolvedTheme, setTheme } = useTheme()
  return (
    <RadioGroup
      label="Theme"
      orientation="horizontal"
      value={resolvedTheme === 'dark' ? 'dark' : 'light'}
      onChange={v => setTheme(v === 'dark' ? 'dark' : 'light')}
      options={[
        { value: 'light', label: 'Light' },
        { value: 'dark', label: 'Dark' },
      ]}
    />
  )
}
