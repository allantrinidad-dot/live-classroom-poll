const key = 'classroom-poll-color-theme'
const query = '(prefers-color-scheme: dark)'
const listeners = new Set()
let sessionPreference

function savedTheme() {
  if (sessionPreference) return sessionPreference
  try {
    const saved = localStorage.getItem(key)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // The theme still works in memory if storage is unavailable.
  }
  return window.matchMedia(query).matches ? 'dark' : 'light'
}

export function currentTheme() {
  return document.documentElement.dataset.theme || 'light'
}

function applyTheme() {
  document.documentElement.dataset.theme = savedTheme()
  for (const listener of listeners) listener()
}

export function initializeTheme() {
  applyTheme()
  window.matchMedia(query).addEventListener('change', applyTheme)
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return
    sessionPreference = undefined
    applyTheme()
  })
}

export function subscribeTheme(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function selectTheme(theme) {
  sessionPreference = theme
  try {
    localStorage.setItem(key, theme)
  } catch {
    // A storage restriction does not prevent switching themes.
  }
  applyTheme()
}
