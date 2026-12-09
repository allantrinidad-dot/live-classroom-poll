import { useSyncExternalStore } from 'react'
import { Moon, Sun } from 'lucide-react'
import { currentTheme, selectTheme, subscribeTheme } from './theme.js'

export default function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeTheme, currentTheme)
  const nextTheme = theme === 'dark' ? 'light' : 'dark'
  const label = 'Switch to ' + nextTheme + ' mode'
  const Icon = nextTheme === 'dark' ? Moon : Sun

  return (
    <button className="theme-toggle" type="button" aria-label={label} title={label} onClick={() => selectTheme(nextTheme)}>
      <Icon size={18} aria-hidden="true" />
    </button>
  )
}
