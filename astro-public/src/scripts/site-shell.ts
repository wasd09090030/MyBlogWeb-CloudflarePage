import { getNextTheme, normalizeAtmospherePreference, normalizeThemePreference, resolveTheme, THEME_STORAGE_KEY, ATMOSPHERE_STORAGE_KEY } from '../lib/site-preferences.ts'

const root = document.documentElement
const storage = {
  get(key: string): string | null {
    try { return window.localStorage.getItem(key) } catch { return null }
  },
  set(key: string, value: string): void {
    try { window.localStorage.setItem(key, value) } catch { /* storage unavailable */ }
  }
}

const systemDark = window.matchMedia('(prefers-color-scheme: dark)')
let storedTheme = normalizeThemePreference(storage.get(THEME_STORAGE_KEY))

const applyTheme = (theme: 'light' | 'dark') => {
  root.classList.remove('light', 'dark')
  root.classList.add(theme)
  root.dataset.theme = theme
  const button = document.querySelector<HTMLButtonElement>('[data-theme-toggle]')
  const icon = document.querySelector<HTMLElement>('[data-theme-icon]')
  const tip = document.querySelector<HTMLElement>('[data-theme-tip]')
  if (button) button.setAttribute('aria-label', theme === 'dark' ? '切换到浅色模式' : '切换到深色模式')
  if (icon) icon.textContent = theme === 'dark' ? '☀' : '☾'
  if (tip) tip.textContent = theme === 'dark' ? '浅色' : '深色'
}

const currentTheme = (): 'light' | 'dark' => resolveTheme(storedTheme, systemDark.matches)
applyTheme(currentTheme())
root.dataset.themePreference = storedTheme || 'system'

document.querySelector<HTMLButtonElement>('[data-theme-toggle]')?.addEventListener('click', () => {
  const next = getNextTheme(currentTheme())
  storedTheme = next
  storage.set(THEME_STORAGE_KEY, next)
  root.dataset.themePreference = next
  applyTheme(next)
})

systemDark.addEventListener('change', () => {
  if (!storedTheme) applyTheme(currentTheme())
})

const applyAtmosphere = (enabled: boolean) => {
  root.dataset.atmosphere = enabled ? 'on' : 'off'
  const button = document.querySelector<HTMLButtonElement>('[data-atmosphere-toggle]')
  const tip = document.querySelector<HTMLElement>('[data-atmosphere-tip]')
  if (button) {
    button.setAttribute('aria-pressed', String(enabled))
    button.setAttribute('aria-label', enabled ? '关闭背景动画' : '开启背景动画')
  }
  if (tip) tip.textContent = enabled ? '背景' : '已关闭'
}

let atmosphereEnabled = normalizeAtmospherePreference(storage.get(ATMOSPHERE_STORAGE_KEY))
applyAtmosphere(atmosphereEnabled)

document.querySelector<HTMLButtonElement>('[data-atmosphere-toggle]')?.addEventListener('click', () => {
  atmosphereEnabled = !atmosphereEnabled
  storage.set(ATMOSPHERE_STORAGE_KEY, atmosphereEnabled ? 'on' : 'off')
  applyAtmosphere(atmosphereEnabled)
})

document.querySelector<HTMLButtonElement>('[data-quick-top]')?.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
})

const header = document.querySelector<HTMLElement>('[data-site-header]')
let lastScrollY = window.scrollY
let ticking = false
const updateHeader = () => {
  const current = window.scrollY
  if (header) {
    header.classList.toggle('site-header--scrolled', current > 10)
    if (current > 80 && current - lastScrollY > 6) header.classList.add('site-header--hidden')
    else if (current < 80 || current - lastScrollY < -6) header.classList.remove('site-header--hidden')
  }
  lastScrollY = current
  ticking = false
}
window.addEventListener('scroll', () => {
  if (!ticking) {
    ticking = true
    window.requestAnimationFrame(updateHeader)
  }
}, { passive: true })
updateHeader()

const syncImageState = (image: HTMLImageElement) => {
  const frame = image.closest<HTMLElement>('[data-image-frame]')
  if (!frame) return
  const finish = () => {
    const failed = image.naturalWidth === 0
    frame.dataset.imageState = failed ? 'error' : 'loaded'
    image.classList.toggle('is-image-loaded', !failed)
    image.classList.toggle('is-image-error', failed)
  }
  if (image.complete) finish()
  else {
    image.addEventListener('load', finish, { once: true })
    image.addEventListener('error', finish, { once: true })
  }
}
document.querySelectorAll<HTMLImageElement>('[data-image-frame] img').forEach(syncImageState)
