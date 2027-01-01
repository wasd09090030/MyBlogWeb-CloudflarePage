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

root.dataset.imageEnhancement = 'on'

const syncImageState = (image: HTMLImageElement) => {
  const frame = image.closest<HTMLElement>('[data-image-frame]')
  if (!frame) return
  const finish = (failed: boolean) => {
    frame.dataset.imageState = failed ? 'error' : 'loaded'
    image.classList.toggle('is-image-loaded', !failed)
    image.classList.toggle('is-image-error', failed)
  }
  if (image.complete && image.naturalWidth > 0) {
    finish(false)
    return
  }
  if (image.complete && image.loading !== 'lazy') finish(true)
  if (!frame.dataset.imageState) frame.dataset.imageState = 'loading'
  image.addEventListener('load', () => finish(false), { once: true })
  image.addEventListener('error', () => finish(true), { once: true })
}
document.querySelectorAll<HTMLImageElement>('[data-image-frame] img').forEach(syncImageState)

const searchDialog = document.querySelector<HTMLDialogElement>('[data-search-dialog]')
const drawer = document.querySelector<HTMLDialogElement>('[data-site-drawer]')
const searchInput = document.querySelector<HTMLInputElement>('[data-search-input]')
let dialogTrigger: HTMLElement | null = null

const syncDialogBodyState = () => {
  document.body.classList.toggle('site-dialog-open', Boolean(searchDialog?.open || drawer?.open))
}

const openDialog = (dialog: HTMLDialogElement | null, trigger: HTMLElement | null) => {
  if (!dialog || dialog.open) return
  dialogTrigger = trigger
  dialog.showModal()
  syncDialogBodyState()
}

const closeDialog = (dialog: HTMLDialogElement | null) => {
  if (!dialog?.open) return
  dialog.close()
}

for (const dialog of [searchDialog, drawer]) {
  dialog?.addEventListener('close', () => {
    syncDialogBodyState()
    if (searchDialog?.open || drawer?.open) return
    if (dialogTrigger?.isConnected) dialogTrigger.focus({ preventScroll: true })
    dialogTrigger = null
  })
  dialog?.addEventListener('click', (event) => {
    if (event.target === dialog) closeDialog(dialog)
  })
}

const menuTrigger = document.querySelector<HTMLButtonElement>('[data-menu-open]')
menuTrigger?.addEventListener('click', () => openDialog(drawer, menuTrigger))
drawer?.querySelector('[data-drawer-close]')?.addEventListener('click', () => closeDialog(drawer))

document.querySelectorAll<HTMLElement>('[data-search-open]').forEach((trigger) => {
  trigger.addEventListener('click', () => {
    if (drawer?.open) {
      closeDialog(drawer)
      openDialog(searchDialog, menuTrigger)
    } else {
      openDialog(searchDialog, trigger)
    }
    searchInput?.focus()
  })
})

searchDialog?.querySelector('[data-dialog-close]')?.addEventListener('click', () => closeDialog(searchDialog))
searchDialog?.querySelectorAll<HTMLButtonElement>('[data-search-suggestion]').forEach((button) => {
  button.addEventListener('click', () => {
    if (!searchInput) return
    searchInput.value = button.dataset.searchSuggestion || button.textContent || ''
    searchInput.focus()
  })
})

searchDialog?.querySelector<HTMLFormElement>('[data-search-form]')?.addEventListener('submit', (event) => {
  event.preventDefault()
  const query = searchInput?.value.trim() || ''
  if (!query) {
    searchInput?.focus()
    return
  }
  const url = new URL('/', window.location.origin)
  url.searchParams.set('search', query)
  window.location.assign(url.href)
})

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (searchDialog?.open) closeDialog(searchDialog)
    else if (drawer?.open) closeDialog(drawer)
    return
  }
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || searchDialog?.open || drawer?.open) return
  const target = event.target as HTMLElement | null
  if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
  event.preventDefault()
  openDialog(searchDialog, document.activeElement instanceof HTMLElement ? document.activeElement : null)
  searchInput?.focus()
})

const routeProgress = document.querySelector<HTMLElement>('[data-route-progress]')
document.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const link = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href]')
  if (!link || link.target === '_blank' || link.hasAttribute('download')) return
  const destination = new URL(link.href, window.location.href)
  if (destination.origin !== window.location.origin) return
  if (destination.pathname === window.location.pathname && destination.search === window.location.search) return
  routeProgress?.classList.add('is-active')
})
window.addEventListener('pageshow', () => routeProgress?.classList.remove('is-active'))

const syncPageVisibility = () => {
  document.documentElement.dataset.pageVisibility = document.hidden ? 'hidden' : 'visible'
}
document.addEventListener('visibilitychange', syncPageVisibility)
syncPageVisibility()

const prefetchedPaths = new Set<string>()
const prefetchArticleLink = (target: EventTarget | null) => {
  const link = (target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href]')
  if (!link || link.target === '_blank' || link.hasAttribute('download')) return
  const destination = new URL(link.href, window.location.href)
  if (destination.origin !== window.location.origin || !destination.pathname.startsWith('/article/')) return
  if (prefetchedPaths.has(destination.pathname)) return
  prefetchedPaths.add(destination.pathname)
  const prefetch = document.createElement('link')
  prefetch.rel = 'prefetch'
  prefetch.href = destination.href
  document.head.append(prefetch)
}
document.addEventListener('pointerover', event => prefetchArticleLink(event.target), { passive: true })
document.addEventListener('focusin', event => prefetchArticleLink(event.target))
