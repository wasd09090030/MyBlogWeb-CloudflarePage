const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const initBackButton = () => {
  const button = document.querySelector<HTMLButtonElement>('[data-article-back]')
  if (!button) return
  button.addEventListener('click', () => {
    let referrerOrigin = ''
    try {
      referrerOrigin = document.referrer ? new URL(document.referrer).origin : ''
    } catch {
      referrerOrigin = ''
    }
    if (referrerOrigin === window.location.origin && window.history.length > 1) {
      window.history.back()
      return
    }
    window.location.assign('/')
  })
}

const initArticleToc = () => {
  const root = document.querySelector<HTMLElement>('[data-article-toc]')
  if (!root) return

  const articleBody = document.querySelector<HTMLElement>('.article-body')
  const toggle = root.querySelector<HTMLButtonElement>('[data-toc-toggle]')
  const toggleLabel = root.querySelector<HTMLElement>('[data-toc-toggle-label]')
  const panel = root.querySelector<HTMLElement>('[data-toc-panel]')
  const links = [...root.querySelectorAll<HTMLAnchorElement>('[data-toc-link]')]
  const progress = document.querySelector<HTMLElement>('[data-reading-progress]')
  const progressFill = document.querySelector<HTMLElement>('[data-reading-progress-fill]')
  const progressValue = document.querySelector<HTMLElement>('[data-reading-progress-value]')
  const headings = links
    .map(link => document.getElementById(link.dataset.tocLink || ''))
    .filter((heading): heading is HTMLElement => heading !== null)

  const setActive = (id: string) => {
    links.forEach((link) => {
      const active = link.dataset.tocLink === id
      link.classList.toggle('is-active', active)
      if (active) link.setAttribute('aria-current', 'location')
      else link.removeAttribute('aria-current')
    })
  }

  const updateProgress = () => {
    if (!articleBody) return
    const rect = articleBody.getBoundingClientRect()
    const viewportHeight = window.innerHeight
    const start = window.scrollY + rect.top - 120
    const end = window.scrollY + rect.bottom - viewportHeight
    const ratio = end > start
      ? Math.min(1, Math.max(0, (window.scrollY - start) / (end - start)))
      : window.scrollY >= end ? 1 : 0
    const percent = Math.round(ratio * 100)
    if (progressFill) progressFill.style.width = `${percent}%`
    if (progressValue) progressValue.textContent = `${percent}%`
    if (progress) progress.setAttribute('aria-valuenow', String(percent))
  }

  const updateActiveHeading = () => {
    if (headings.length === 0) return
    let activeId = ''
    for (const heading of headings) {
      if (heading.getBoundingClientRect().top <= 150) activeId = heading.id
      else break
    }
    if (activeId) setActive(activeId)
  }

  let frameRequested = false
  const scheduleUpdate = () => {
    if (frameRequested) return
    frameRequested = true
    window.requestAnimationFrame(() => {
      frameRequested = false
      updateActiveHeading()
      updateProgress()
    })
  }

  toggle?.addEventListener('click', () => {
    if (!panel) return
    const expanded = toggle.getAttribute('aria-expanded') !== 'false'
    const nextExpanded = !expanded
    toggle.setAttribute('aria-expanded', String(nextExpanded))
    panel.hidden = !nextExpanded
    root.classList.toggle('is-collapsed', !nextExpanded)
    if (toggleLabel) toggleLabel.textContent = nextExpanded ? '收起' : '展开'
  })

  links.forEach((link) => {
    link.addEventListener('click', (event) => {
      const id = link.dataset.tocLink
      if (!id) return
      const heading = document.getElementById(id)
      if (!heading) return
      event.preventDefault()
      const top = window.scrollY + heading.getBoundingClientRect().top - 120
      window.scrollTo({
        top: Math.max(0, top),
        behavior: prefersReducedMotion() ? 'auto' : 'smooth'
      })
      window.history.replaceState(null, '', `#${encodeURIComponent(id)}`)
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1')
      heading.focus({ preventScroll: true })
      heading.classList.add('is-heading-highlighted')
      window.setTimeout(() => heading.classList.remove('is-heading-highlighted'), 1500)
      setActive(id)
      scheduleUpdate()
    })
  })

  const syncFromHash = () => {
    const id = decodeURIComponent(window.location.hash.slice(1))
    if (id) setActive(id)
  }

  window.addEventListener('scroll', scheduleUpdate, { passive: true })
  window.addEventListener('resize', scheduleUpdate)
  window.addEventListener('hashchange', syncFromHash)
  syncFromHash()
  scheduleUpdate()
}

const initArticleReading = () => {
  initBackButton()
  initArticleToc()
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initArticleReading, { once: true })
else initArticleReading()
