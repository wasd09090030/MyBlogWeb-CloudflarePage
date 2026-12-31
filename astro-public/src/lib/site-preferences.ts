export type ThemePreference = 'light' | 'dark' | null
export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'wyrmkk-theme'
export const ATMOSPHERE_STORAGE_KEY = 'wyrmkk-atmosphere'

export const normalizeThemePreference = (value: unknown): ThemePreference => {
  if (typeof value !== 'string') return null
  const normalized = value.trim().toLowerCase()
  return normalized === 'light' || normalized === 'dark' ? normalized : null
}

export const resolveTheme = (
  preference: ThemePreference,
  systemDark: boolean
): ResolvedTheme => preference ?? (systemDark ? 'dark' : 'light')

export const getNextTheme = (current: ResolvedTheme): ResolvedTheme =>
  current === 'dark' ? 'light' : 'dark'

export const getThemeToggleLabel = (current: ResolvedTheme): string =>
  current === 'dark' ? '切换到浅色模式' : '切换到深色模式'

export const normalizeAtmospherePreference = (value: unknown): boolean => {
  if (typeof value !== 'string') return true
  return value.trim().toLowerCase() !== 'off'
}
