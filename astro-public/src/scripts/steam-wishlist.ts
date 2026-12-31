import { formatSteamNumber, type SteamWishlistItem, type SteamWishlistPage } from '../lib/steam-data.ts'
import {
  createStateNotice,
  getApiBase,
  readApiJson,
  renderWishlistGrid
} from './steam-common.ts'

const PAGE_SIZE = 24

const initWishlist = (root: HTMLElement) => {
  const base = getApiBase(root)
  const loading = root.querySelector<HTMLElement>('[data-steam-loading]')
  const state = root.querySelector<HTMLElement>('[data-steam-state]')
  const content = root.querySelector<HTMLElement>('[data-steam-content]')
  const list = root.querySelector<HTMLElement>('[data-steam-list]')
  const meta = root.querySelector<HTMLElement>('[data-steam-meta]')
  const loadBox = root.querySelector<HTMLElement>('[data-steam-load]')
  const loadHint = root.querySelector<HTMLElement>('[data-steam-load-hint]')
  const loadButton = root.querySelector<HTMLButtonElement>('[data-steam-load-button]')
  if (!state || !content || !list) return

  let items: SteamWishlistItem[] = []
  let total = 0
  let loadingMore = false

  const updateControls = () => {
    if (meta) meta.textContent = total > 0 ? `共 ${formatSteamNumber(total)} 款 · 按加入时间排序` : ''
    if (!loadBox || !loadHint || !loadButton) return
    loadBox.hidden = total === 0
    loadHint.textContent = `已显示 ${formatSteamNumber(items.length)} / ${formatSteamNumber(total)}`
    const remaining = Math.max(0, total - items.length)
    loadButton.hidden = remaining === 0
    loadButton.disabled = loadingMore
    loadButton.textContent = loadingMore ? '加载中…' : `再加载 ${Math.min(PAGE_SIZE, remaining)} 条`
  }

  const showNotice = (kind: 'empty' | 'error') => {
    state.replaceChildren(createStateNotice(kind, () => { void loadPage(true) }))
    state.hidden = false
    content.hidden = true
  }

  const loadPage = async (reset: boolean) => {
    if (!reset && (loadingMore || items.length >= total)) return
    if (reset) {
      items = []
      total = 0
      if (loading) loading.hidden = false
      state.hidden = true
      content.hidden = true
    } else {
      loadingMore = true
    }
    updateControls()

    try {
      const offset = reset ? 0 : items.length
      const page = await readApiJson<SteamWishlistPage>(base, `/steam/wishlist?offset=${offset}&limit=${PAGE_SIZE}`)
      const incoming = Array.isArray(page.items) ? page.items : []
      items = reset ? incoming : [...items, ...incoming]
      total = Number(page.total) || 0
      if (loading) loading.hidden = true
      if (total === 0) return showNotice('empty')

      list.replaceChildren(renderWishlistGrid(items, 'detail'))
      content.hidden = false
      state.hidden = true
    } catch {
      if (loading) loading.hidden = true
      if (reset) return showNotice('error')
    } finally {
      loadingMore = false
      updateControls()
    }
  }

  loadButton?.addEventListener('click', () => { void loadPage(false) })
  void loadPage(true)
}

const root = document.querySelector<HTMLElement>('[data-steam-wishlist]')
if (root) initWishlist(root)
