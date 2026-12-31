import {
  formatSteamNumber,
  type SteamPlaytimePage,
  type SteamRankedGame
} from '../lib/steam-data.ts'
import {
  createStateNotice,
  element,
  getApiBase,
  readApiJson,
  renderRankingList
} from './steam-common.ts'

const PAGE_SIZE = 24

const initPlaytime = (root: HTMLElement) => {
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

  const sort = new URLSearchParams(window.location.search).get('sort') === 'recent' ? 'recent' : 'total'
  let games: SteamRankedGame[] = []
  let total = 0
  let loadingMore = false

  const updateControls = () => {
    if (meta) {
      meta.textContent = total > 0
        ? `共 ${formatSteamNumber(total)} 款 · ${sort === 'recent' ? '按近两周时长排序' : '按总时长排序'}`
        : ''
    }
    if (!loadBox || !loadHint || !loadButton) return
    loadBox.hidden = total === 0
    loadHint.textContent = `已显示 ${formatSteamNumber(games.length)} / ${formatSteamNumber(total)}`
    const remaining = Math.max(0, total - games.length)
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
    if (!reset && (loadingMore || games.length >= total)) return
    if (reset) {
      games = []
      total = 0
      if (loading) loading.hidden = false
      state.hidden = true
      content.hidden = true
      updateControls()
    } else {
      loadingMore = true
      updateControls()
    }

    try {
      const offset = reset ? 0 : games.length
      const page = await readApiJson<SteamPlaytimePage>(
        base,
        `/steam/playtime?offset=${offset}&limit=${PAGE_SIZE}&sort=${sort}`
      )
      const incoming = Array.isArray(page.games) ? page.games : []
      games = reset ? incoming : [...games, ...incoming]
      total = Number(page.total) || 0
      if (loading) loading.hidden = true
      if (total === 0) return showNotice('empty')

      list.replaceChildren(renderRankingList(games))
      content.hidden = false
      state.hidden = true
      updateControls()
    } catch {
      if (loading) loading.hidden = true
      if (reset) return showNotice('error')
    } finally {
      loadingMore = false
      updateControls()
    }
  }

  loadButton?.addEventListener('click', () => { void loadPage(false) })
  document.querySelectorAll<HTMLAnchorElement>('[data-playtime-sort]').forEach((link) => {
    const isActive = link.dataset.playtimeSort === sort
    link.classList.toggle('is-active', isActive)
    if (isActive) link.setAttribute('aria-current', 'page')
  })
  void loadPage(true)
}

const root = document.querySelector<HTMLElement>('[data-steam-playtime]')
if (root) initPlaytime(root)
