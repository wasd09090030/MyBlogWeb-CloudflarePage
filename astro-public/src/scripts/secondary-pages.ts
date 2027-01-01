import {
  buildArchiveQuery,
  buildDiaryQuery,
  filterDiaryEntries,
  getDiaryMonthsForYear,
  parseArchiveQuery,
  parseDiaryQuery,
  type DiaryFilterState
} from '../lib/secondary-filters.ts'

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const pulseFilteredContent = (element: HTMLElement) => {
  if (prefersReducedMotion()) return
  element.classList.remove('is-updating')
  void element.offsetWidth
  element.classList.add('is-updating')
  element.addEventListener('animationend', () => element.classList.remove('is-updating'), { once: true })
}

const updateHistory = (query: string, push: boolean) => {
  const nextUrl = `${window.location.pathname}${query}${window.location.hash}`
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`
  if (nextUrl === currentUrl) return
  if (push) window.history.pushState(null, '', nextUrl)
  else window.history.replaceState(null, '', nextUrl)
}

const initArchive = () => {
  const root = document.querySelector<HTMLElement>('[data-archive-page]')
  if (!root || root.dataset.enhanced === 'true') return
  root.dataset.enhanced = 'true'

  const entries = [...root.querySelectorAll<HTMLElement>('[data-archive-entry]')]
  const months = [...root.querySelectorAll<HTMLElement>('[data-archive-month]')]
  const tagButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-archive-tag]')]
  const status = root.querySelector<HTMLElement>('[data-archive-status]')
  const clear = root.querySelector<HTMLButtonElement>('[data-archive-clear]')
  const empty = root.querySelector<HTMLElement>('[data-archive-empty]')
  const timeline = root.querySelector<HTMLElement>('[data-archive-timeline]')
  if (!status || !timeline) return

  const total = Number(root.dataset.totalCount) || entries.length
  let selectedTag = parseArchiveQuery(new URLSearchParams(window.location.search))

  const getEntryTags = (entry: HTMLElement): string[] => {
    try {
      const parsed = JSON.parse(entry.dataset.entryTags || '[]') as unknown
      return Array.isArray(parsed) ? parsed.map(String) : []
    } catch {
      return []
    }
  }

  const render = (animate = true) => {
    let visibleCount = 0
    entries.forEach((entry) => {
      const visible = !selectedTag || getEntryTags(entry).includes(selectedTag)
      entry.hidden = !visible
      if (visible) visibleCount += 1
    })
    months.forEach((month) => {
      month.hidden = ![...month.querySelectorAll<HTMLElement>('[data-archive-entry]')].some(entry => !entry.hidden)
    })
    tagButtons.forEach((button) => {
      const active = Boolean(selectedTag) && button.dataset.archiveTag === selectedTag
      button.classList.toggle('is-active', active)
      button.setAttribute('aria-pressed', String(active))
    })
    if (clear) clear.hidden = !selectedTag
    if (empty) empty.hidden = visibleCount > 0
    status.textContent = selectedTag
      ? `正在查看 #${selectedTag} · ${visibleCount} 篇`
      : `全部文章 · ${total} 篇`
    if (animate) pulseFilteredContent(timeline)
  }

  const setTag = (tag: string, push = true) => {
    selectedTag = tag
    updateHistory(buildArchiveQuery(selectedTag), push)
    render()
  }

  tagButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const tag = button.dataset.archiveTag || ''
      setTag(tag === selectedTag ? '' : tag)
    })
  })
  clear?.addEventListener('click', () => setTag(''))
  window.addEventListener('popstate', () => {
    selectedTag = parseArchiveQuery(new URLSearchParams(window.location.search))
    render(false)
  })

  render(false)
}

const initDiary = () => {
  const root = document.querySelector<HTMLElement>('[data-diary-page]')
  if (!root || root.dataset.enhanced === 'true') return
  root.dataset.enhanced = 'true'

  const entries = [...root.querySelectorAll<HTMLElement>('[data-diary-entry]')]
  const yearButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-diary-year]')]
  const monthButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-diary-month]')]
  const monthRow = root.querySelector<HTMLElement>('[data-diary-month-row]')
  const status = root.querySelector<HTMLElement>('[data-diary-status]')
  const empty = root.querySelector<HTMLElement>('[data-diary-empty]')
  const feed = root.querySelector<HTMLElement>('[data-diary-feed]')
  if (!status || !feed) return

  const total = Number(root.dataset.totalCount) || entries.length
  const entryDates = entries.map(entry => ({ entryDate: entry.dataset.entryDate || '' }))
  let state = parseDiaryQuery(new URLSearchParams(window.location.search))

  const getLabel = () => {
    if (!state.year) return '全部时间'
    return state.month ? `${state.year}年${state.month}月` : `${state.year} 年`
  }

  const render = (animate = true) => {
    const visibleDates = new Set(
      filterDiaryEntries(entryDates, state).map(entry => entry.entryDate)
    )
    let visibleCount = 0
    entries.forEach((entry) => {
      const visible = visibleDates.has(entry.dataset.entryDate || '')
      entry.hidden = !visible
      if (visible) visibleCount += 1
    })

    yearButtons.forEach((button) => {
      const active = (button.dataset.diaryYear || '') === state.year
      button.classList.toggle('is-active', active)
      button.setAttribute('aria-pressed', String(active))
    })
    if (monthRow) monthRow.hidden = !state.year
    const availableMonths = state.year ? getDiaryMonthsForYear(entryDates, state.year) : []
    monthButtons.forEach((button) => {
      const value = button.dataset.diaryMonth || ''
      const active = value === state.month
      button.classList.toggle('is-active', active)
      button.setAttribute('aria-pressed', String(active))
      button.hidden = Boolean(value) && Boolean(state.year) && !availableMonths.includes(value) && value !== state.month
    })

    if (empty) empty.hidden = visibleCount > 0
    status.textContent = `当前显示：${getLabel()} · 共 ${visibleCount} 篇`
    if (animate) pulseFilteredContent(feed)
  }

  const setState = (next: DiaryFilterState, push = true) => {
    state = next
    updateHistory(buildDiaryQuery(state), push)
    render()
  }

  yearButtons.forEach((button) => {
    button.addEventListener('click', () => {
      setState({ year: button.dataset.diaryYear || '', month: '' })
    })
  })
  monthButtons.forEach((button) => {
    button.addEventListener('click', () => {
      if (!state.year) return
      setState({ year: state.year, month: button.dataset.diaryMonth || '' })
    })
  })
  window.addEventListener('popstate', () => {
    state = parseDiaryQuery(new URLSearchParams(window.location.search))
    render(false)
  })

  updateHistory(buildDiaryQuery(state), false)
  render(false)
}

const initAbout = () => {
  const root = document.querySelector<HTMLElement>('[data-about-page]')
  if (!root || root.dataset.motionEnhanced === 'true') return
  root.dataset.motionEnhanced = 'true'
  if (prefersReducedMotion() || typeof Element.prototype.animate !== 'function') return

  root.dataset.aboutMotion = 'on'
  const revealItems = [...root.querySelectorAll<HTMLElement>('[data-about-reveal]')]
  window.requestAnimationFrame(() => {
    revealItems.forEach((item, index) => {
      const avatarReveal = item.hasAttribute('data-about-avatar-reveal')
      const animation = item.animate(
        avatarReveal
          ? [
              { opacity: 0, transform: 'translateY(18px) scale(0.94) rotate(-2deg)' },
              { opacity: 1, transform: 'translateY(0) scale(1) rotate(0deg)' }
            ]
          : [
              { opacity: 0, transform: 'translateY(12px)' },
              { opacity: 1, transform: 'translateY(0)' }
            ],
        {
          duration: avatarReveal ? 620 : 520,
          delay: Math.min(index, 12) * 45,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'both'
        }
      )
      void animation.finished.then(() => animation.cancel()).catch(() => {})
    })
  })
}

const initSecondaryPages = () => {
  initArchive()
  initDiary()
  initAbout()
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initSecondaryPages, { once: true })
} else {
  initSecondaryPages()
}
