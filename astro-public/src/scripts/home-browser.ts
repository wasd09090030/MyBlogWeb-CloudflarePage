import {
  HOME_CATEGORIES,
  buildHomeQuery,
  getVisibleHomePage,
  matchesHomeArticle,
  normalizeHomeSearch,
  parseHomeQuery,
  tokenizeHomeSearch,
  type HomeBrowseState,
  type HomeCategory,
  type HomeViewMode
} from '../lib/home-browser.ts'

interface HomeCard {
  element: HTMLElement
  href: string
  category: string
  fallbackText: string
}

const CATEGORY_LABELS: Record<Exclude<HomeCategory, ''> | '', string> = {
  '': '全部',
  study: '学习笔记',
  game: '游戏评测',
  work: '个人作品',
  resource: '资源分享'
}

const root = document.querySelector<HTMLElement>('[data-home-browser]')
if (root) {
  const grid = root.querySelector<HTMLElement>('[data-home-article-grid]')
  const controls = root.querySelector<HTMLElement>('[data-home-controls]')
  const categoryButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-home-category]')]
  const sidebarCategoryLinks = [...root.querySelectorAll<HTMLAnchorElement>('[data-home-sidebar-category]')]
  const viewButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-home-view]')]
  const notice = root.querySelector<HTMLElement>('[data-home-filter-notice]')
  const noticeLabel = root.querySelector<HTMLElement>('[data-home-filter-label]')
  const resultCount = root.querySelector<HTMLElement>('[data-home-result-count]')
  const clearButton = root.querySelector<HTMLButtonElement>('[data-home-clear]')
  const empty = root.querySelector<HTMLElement>('[data-home-empty]')
  const pagination = root.querySelector<HTMLElement>('[data-home-pagination]')
  const heading = root.querySelector<HTMLElement>('[data-home-heading]')

  if (grid && controls) {
    const cards: HomeCard[] = [...grid.querySelectorAll<HTMLElement>('[data-home-card]')].map((element) => {
      const link = element.querySelector<HTMLAnchorElement>('.article-card__title a, .article-card__more')
      return {
        element,
        href: link?.getAttribute('href') || '',
        category: element.dataset.category || '',
        fallbackText: element.dataset.searchText || ''
      }
    })

    let state: HomeBrowseState = parseHomeQuery(new URLSearchParams(window.location.search))
    let searchIndex: Map<string, string> | null = null
    let searchIndexPromise: Promise<void> | null = null
    const phoneQuery = window.matchMedia('(max-width: 768px)')

    const getEffectiveView = (): Exclude<HomeViewMode, null> =>
      state.view ?? (phoneQuery.matches ? 'grid' : 'list')

    const loadSearchIndex = async (): Promise<void> => {
      if (searchIndex || searchIndexPromise) return searchIndexPromise ?? Promise.resolve()
      searchIndexPromise = fetch('/search-index.json', { headers: { Accept: 'application/json' } })
        .then(response => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          return response.json() as Promise<{ entries?: Array<{ href?: string, text?: string }> }>
        })
        .then(payload => {
          searchIndex = new Map(
            (payload.entries || [])
              .filter(entry => typeof entry.href === 'string' && typeof entry.text === 'string')
              .map(entry => [entry.href as string, entry.text as string])
          )
        })
        .catch(() => {
          searchIndex = new Map()
        })
      return searchIndexPromise
    }

    const currentUrl = (): string => {
      const query = buildHomeQuery({ ...state, page: getVisibleHomePage(cards, state.page).page })
      return `${window.location.pathname}${query}${window.location.hash}`
    }

    const updateHistory = (mode: 'push' | 'replace' | 'none') => {
      if (mode === 'none') return
      const next = currentUrl()
      const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
      if (next === current) return
      window.history[mode === 'push' ? 'pushState' : 'replaceState']({}, '', next)
    }

    const appendPageButton = (
      label: string,
      page: number,
      options: { current?: boolean, disabled?: boolean, ariaLabel?: string } = {}
    ) => {
      if (!pagination) return
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'home-pagination__button'
      button.textContent = label
      button.dataset.homePage = String(page)
      button.disabled = Boolean(options.disabled)
      if (options.ariaLabel) button.setAttribute('aria-label', options.ariaLabel)
      if (options.current) button.setAttribute('aria-current', 'page')
      button.addEventListener('click', () => {
        state = { ...state, page }
        render({ animate: true, historyMode: 'push' })
        root.scrollIntoView({
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
          block: 'start'
        })
      })
      pagination.append(button)
    }

    const renderPagination = (page: number, totalPages: number) => {
      if (!pagination) return
      pagination.replaceChildren()
      pagination.hidden = totalPages <= 1
      if (totalPages <= 1) return

      const pageLabel = document.createElement('span')
      pageLabel.className = 'home-pagination__label'
      pageLabel.dataset.homePaginationLabel = ''
      pageLabel.textContent = `第 ${page} / ${totalPages} 页`
      pagination.append(pageLabel)

      appendPageButton('←', Math.max(1, page - 1), { disabled: page === 1, ariaLabel: '上一页' })
      const pageNumbers = totalPages <= 7
        ? Array.from({ length: totalPages }, (_, index) => index + 1)
        : [...new Set([1, totalPages, page - 1, page, page + 1])]
          .filter(value => value >= 1 && value <= totalPages)
          .sort((a, b) => a - b)

      let previous = 0
      for (const pageNumber of pageNumbers) {
        if (previous && pageNumber - previous > 1) {
          const gap = document.createElement('span')
          gap.className = 'home-pagination__gap'
          gap.textContent = '…'
          pagination.append(gap)
        }
        appendPageButton(String(pageNumber), pageNumber, { current: pageNumber === page })
        previous = pageNumber
      }
      appendPageButton('→', Math.min(totalPages, page + 1), { disabled: page === totalPages, ariaLabel: '下一页' })
    }

    const render = async (options: { animate?: boolean, historyMode?: 'push' | 'replace' | 'none' } = {}) => {
      const { animate = false, historyMode = 'none' } = options
      const tokens = tokenizeHomeSearch(state.search)
      if (tokens.length > 0 && !searchIndex) await loadSearchIndex()

      const normalizedState: HomeBrowseState = {
        ...state,
        search: normalizeHomeSearch(state.search),
        category: HOME_CATEGORIES.includes(state.category as typeof HOME_CATEGORIES[number]) ? state.category : ''
      }
      const filtered = cards.filter((card) => {
        if (normalizedState.category && card.category !== normalizedState.category) return false
        if (tokens.length === 0) return true
        const searchable = searchIndex?.get(card.href) || card.fallbackText
        return matchesHomeArticle(searchable, tokens)
      })
      const slice = getVisibleHomePage(filtered, normalizedState.page)
      state = { ...normalizedState, page: slice.page }

      const visible = new Set(slice.items)
      cards.forEach(card => { card.element.hidden = !visible.has(card) })

      const view = getEffectiveView()
      grid.dataset.view = view
      grid.hidden = filtered.length === 0
      if (empty) {
        empty.hidden = filtered.length > 0
        empty.textContent = normalizedState.search || normalizedState.category
          ? '没有找到匹配的文章，试试其他关键词或分类。'
          : '暂时没有公开文章。'
      }

      categoryButtons.forEach((button) => {
        const active = (button.dataset.homeCategory || '') === state.category
        button.classList.toggle('is-active', active)
        button.setAttribute('aria-pressed', String(active))
      })
      sidebarCategoryLinks.forEach((link) => {
        const active = (link.dataset.homeSidebarCategory || '') === state.category
        link.classList.toggle('is-active', active)
        if (active) link.setAttribute('aria-current', 'page')
        else link.removeAttribute('aria-current')
      })
      viewButtons.forEach((button) => {
        const active = button.dataset.homeView === view
        button.classList.toggle('is-active', active)
        button.setAttribute('aria-pressed', String(active))
      })

      const hasFilter = Boolean(state.search || state.category)
      document.documentElement.classList.toggle('home-filtered', hasFilter)
      if (notice) notice.hidden = !hasFilter
      if (noticeLabel) {
        const parts = []
        if (state.search) parts.push(`搜索“${state.search}”`)
        if (state.category) parts.push(`分类：${CATEGORY_LABELS[state.category]}`)
        noticeLabel.textContent = parts.join(' · ')
      }
      if (resultCount) resultCount.textContent = `${filtered.length} 篇结果`

      if (heading) {
        heading.textContent = state.category ? CATEGORY_LABELS[state.category] : state.search ? '搜索结果' : '全部文章'
      }
      document.title = hasFilter
        ? `${state.search ? `搜索：${state.search}` : CATEGORY_LABELS[state.category]} · WyrmKk`
        : '首页 · WyrmKk'

      renderPagination(slice.page, slice.totalPages)
      if (animate) {
        grid.classList.remove('is-refreshing')
        window.requestAnimationFrame(() => grid.classList.add('is-refreshing'))
      }
      updateHistory(historyMode)
    }

    controls.hidden = false
    if (notice) notice.hidden = true
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.documentElement.classList.add('home-motion-ready')
    }

    const selectCategory = (rawCategory: string) => {
      const category: HomeCategory = (HOME_CATEGORIES as readonly string[]).includes(rawCategory)
        ? rawCategory as HomeCategory
        : ''
      state = { ...state, category, page: 1 }
      void render({ animate: true, historyMode: 'push' })
      root.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start'
      })
    }

    categoryButtons.forEach((button) => {
      button.addEventListener('click', () => selectCategory(button.dataset.homeCategory || ''))
    })

    sidebarCategoryLinks.forEach((link) => {
      link.addEventListener('click', (event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        selectCategory(link.dataset.homeSidebarCategory || '')
      })
    })

    viewButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const view = button.dataset.homeView
        if (view !== 'list' && view !== 'grid') return
        state = { ...state, view }
        void render({ historyMode: 'push' })
      })
    })

    clearButton?.addEventListener('click', () => {
      state = { ...state, search: '', category: '', page: 1 }
      void render({ animate: true, historyMode: 'push' })
    })

    phoneQuery.addEventListener('change', () => {
      if (!state.view) void render()
    })

    window.addEventListener('popstate', () => {
      state = parseHomeQuery(new URLSearchParams(window.location.search))
      void render()
    })

    void render()
  }
}
