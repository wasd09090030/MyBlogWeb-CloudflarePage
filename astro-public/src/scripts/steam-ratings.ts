import {
  formatRatingScore,
  formatSteamNumber,
  type SteamRatingData
} from '../lib/steam-data.ts'
import {
  createStateNotice,
  getApiBase,
  readApiJson,
  renderRatingRows,
  renderRatingSummary
} from './steam-common.ts'

const PAGE_SIZE = 24

const initRatings = (root: HTMLElement) => {
  const base = getApiBase(root)
  const loading = root.querySelector<HTMLElement>('[data-steam-loading]')
  const state = root.querySelector<HTMLElement>('[data-steam-state]')
  const content = root.querySelector<HTMLElement>('[data-steam-content]')
  const summary = root.querySelector<HTMLElement>('[data-steam-rating-summary]')
  const list = root.querySelector<HTMLElement>('[data-steam-rating-list]')
  const meta = root.querySelector<HTMLElement>('[data-steam-meta]')
  const loadBox = root.querySelector<HTMLElement>('[data-steam-load]')
  const loadHint = root.querySelector<HTMLElement>('[data-steam-load-hint]')
  const loadButton = root.querySelector<HTMLButtonElement>('[data-steam-load-button]')
  if (!state || !content || !summary || !list) return

  let data: SteamRatingData | null = null
  let visible = PAGE_SIZE

  const updateControls = () => {
    const items = data?.items ?? []
    if (!loadBox || !loadHint || !loadButton || !data) return
    loadBox.hidden = data.total === 0
    loadHint.textContent = `已显示 ${formatSteamNumber(Math.min(visible, items.length))} / ${formatSteamNumber(items.length)}`
    const remaining = Math.max(0, items.length - visible)
    loadButton.hidden = remaining === 0
    loadButton.textContent = `再加载 ${Math.min(PAGE_SIZE, remaining)} 条`
  }

  const render = () => {
    if (!data) return
    const items = data.items || []
    summary.replaceChildren(renderRatingSummary(data))
    list.replaceChildren(renderRatingRows(items.slice(0, visible)))
    updateControls()
  }

  const showNotice = (kind: 'empty' | 'error') => {
    state.replaceChildren(createStateNotice(kind, () => { void load() }))
    state.hidden = false
    content.hidden = true
  }

  const load = async () => {
    if (loading) loading.hidden = false
    state.hidden = true
    content.hidden = true
    try {
      const result = await readApiJson<SteamRatingData>(base, '/steam/ratings')
      data = result
      visible = PAGE_SIZE
      if (loading) loading.hidden = true
      if (!result || !result.total) return showNotice('empty')
      if (meta) meta.textContent = `已评 ${formatSteamNumber(result.total)} 款 · 平均 ${formatRatingScore(result.average)} 分`
      render()
      content.hidden = false
    } catch {
      if (loading) loading.hidden = true
      showNotice('error')
    }
  }

  loadButton?.addEventListener('click', () => {
    if (!data) return
    visible += PAGE_SIZE
    render()
  })
  void load()
}

const root = document.querySelector<HTMLElement>('[data-steam-ratings]')
if (root) initRatings(root)
