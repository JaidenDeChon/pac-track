/**
 * Reader settings, saved in the browser only (no account). Shared links still carry their own state in the URL.
 * The server never has them, so it draws every page with the defaults. The browser's first pass has to match that
 * page, so the saved settings take over once it is done.
 */
export function useSettings() {
  const settings = useState<ReaderSettings>('pt-settings', () => parseSettings(null))
  const loaded = useState('pt-settings-loaded', () => false)

  function load() {
    try {
      settings.value = parseSettings(localStorage.getItem(SETTINGS_KEY))
    } catch {
      // Storage can be unavailable (private mode, blocked site data). Defaults stay in place.
    }
  }

  if (import.meta.client && !loaded.value) {
    loaded.value = true
    whenHydrated(load)
  }

  function save(next: Partial<ReaderSettings>) {
    settings.value = parseSettings(JSON.stringify({ ...settings.value, ...next }))
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings.value))
    } catch {
      // See above.
    }
  }

  function reset() {
    save(parseSettings(null))
  }

  return { settings: readonly(settings), save, reset }
}
