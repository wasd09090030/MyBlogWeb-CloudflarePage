import {
  groupGalleryByMonth,
  normalizeGalleryTag,
  type GalleryHeroConfiguration,
  type GalleryImage
} from '../lib/gallery-data.ts'

type GalleryTag = 'artwork' | 'game'

const PAGE_SIZE = 12

const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

const resolveImageUrl = (value: string | null | undefined, mediaOrigin: string): string => {
  if (!value) return ''
  try {
    const url = new URL(value, mediaOrigin || window.location.origin)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : ''
  } catch {
    return ''
  }
}

const emptyHero = (): GalleryHeroConfiguration => ({
  isConfigured: false,
  sections: { fade: [], accordion: [], coverflow: [], preview: [] }
})

const getHeroImages = (hero: GalleryHeroConfiguration): GalleryImage[] => {
  if (!hero.isConfigured) return []
  const ordered = [
    ...(hero.sections.preview || []),
    ...(hero.sections.fade || []),
    ...(hero.sections.accordion || []),
    ...(hero.sections.coverflow || [])
  ]
  const seen = new Set<number>()
  return ordered.filter((image) => {
    if (!image || seen.has(image.id)) return false
    seen.add(image.id)
    return true
  }).slice(0, 8)
}

const readJson = async <T>(base: string, path: string): Promise<T> => {
  const response = await fetch(`${base}${path}`, { headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return await response.json() as T
}

const initGallery = (root: HTMLElement) => {
  const base = (root.dataset.apiBase || '/api').replace(/\/$/, '')
  const mediaOrigin = root.dataset.mediaOrigin || window.location.origin
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[data-gallery-tab]')]
  const timeline = root.querySelector<HTMLElement>('[data-gallery-timeline]')
  const featured = root.querySelector<HTMLElement>('[data-gallery-featured]')
  const status = root.querySelector<HTMLElement>('[data-gallery-status]')
  const loading = root.querySelector<HTMLElement>('[data-gallery-loading]')
  const errorBox = root.querySelector<HTMLElement>('[data-gallery-error]')
  const empty = root.querySelector<HTMLElement>('[data-gallery-empty]')
  const retry = root.querySelector<HTMLButtonElement>('[data-gallery-retry]')
  const tabsBar = root.querySelector<HTMLElement>('[data-gallery-tabs]')
  const lightbox = document.querySelector<HTMLDialogElement>('[data-gallery-lightbox]')
  const lightboxImage = lightbox?.querySelector<HTMLImageElement>('[data-lightbox-image]')
  const lightboxCounter = lightbox?.querySelector<HTMLElement>('[data-lightbox-counter]')
  const lightboxPrev = lightbox?.querySelector<HTMLButtonElement>('[data-lightbox-prev]')
  const lightboxNext = lightbox?.querySelector<HTMLButtonElement>('[data-lightbox-next]')
  const lightboxZoom = lightbox?.querySelector<HTMLButtonElement>('[data-lightbox-zoom]')
  const lightboxClose = lightbox?.querySelector<HTMLButtonElement>('[data-lightbox-close]')

  if (!timeline || !status) return

  let images: GalleryImage[] = []
  let hero = emptyHero()
  let activeTag: GalleryTag = 'artwork'
  let lightboxItems: GalleryImage[] = []
  let lightboxIndex = 0
  let zoomed = false

  const getFilteredImages = (): GalleryImage[] =>
    images.filter(image => normalizeGalleryTag(image.tag) === activeTag)

  const getImageSource = (image: GalleryImage, large = false): string => {
    const raw = large
      ? image.lightboxUrl || image.heroUrl || image.thumbnailUrl
      : image.thumbnailUrl || image.heroUrl || image.lightboxUrl
    return resolveImageUrl(raw, mediaOrigin)
  }

  const resetLightboxZoom = () => {
    zoomed = false
    if (lightboxImage) lightboxImage.style.transform = ''
    if (lightboxZoom) lightboxZoom.textContent = '放大'
  }

  const updateLightbox = () => {
    if (!lightboxImage || !lightboxCounter) return
    const item = lightboxItems[lightboxIndex]
    if (!item) return
    lightboxImage.src = getImageSource(item, true)
    lightboxImage.alt = `画廊图片 ${lightboxIndex + 1}`
    lightboxCounter.textContent = `${lightboxIndex + 1} / ${lightboxItems.length}`
    if (lightboxPrev) lightboxPrev.hidden = lightboxItems.length <= 1
    if (lightboxNext) lightboxNext.hidden = lightboxItems.length <= 1
    resetLightboxZoom()
  }

  const openLightbox = (image: GalleryImage, list: GalleryImage[]) => {
    if (!lightbox || !lightboxImage) return
    lightboxItems = list
    lightboxIndex = Math.max(0, list.findIndex(item => item.id === image.id))
    updateLightbox()
    lightbox.showModal()
    document.body.classList.add('gallery-lightbox-open')
  }

  const moveLightbox = (step: number) => {
    if (lightboxItems.length <= 1) return
    lightboxIndex = (lightboxIndex + step + lightboxItems.length) % lightboxItems.length
    updateLightbox()
  }

  if (lightbox) {
    lightboxClose?.addEventListener('click', () => lightbox.close())
    lightboxPrev?.addEventListener('click', () => moveLightbox(-1))
    lightboxNext?.addEventListener('click', () => moveLightbox(1))
    lightboxZoom?.addEventListener('click', () => {
      if (!lightboxImage) return
      zoomed = !zoomed
      lightboxImage.style.transform = zoomed ? 'scale(1.65)' : ''
      if (lightboxZoom) lightboxZoom.textContent = zoomed ? '重置缩放' : '放大'
    })
    lightbox.addEventListener('click', (event) => {
      if (event.target === lightbox) lightbox.close()
    })
    lightbox.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        moveLightbox(-1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        moveLightbox(1)
      }
    })
    lightbox.addEventListener('close', () => {
      document.body.classList.remove('gallery-lightbox-open')
      resetLightboxZoom()
    })
  }

  const createCard = (image: GalleryImage, list: GalleryImage[]): HTMLButtonElement => {
    const card = element('button', 'gallery-card')
    card.type = 'button'
    card.dataset.galleryImageId = String(image.id)
    card.setAttribute('aria-label', '查看画廊图片')

    const source = getImageSource(image)
    if (source) {
      const img = element('img', 'gallery-card__image')
      img.src = source
      img.alt = '画廊图片'
      img.loading = 'lazy'
      img.decoding = 'async'
      img.referrerPolicy = 'no-referrer'
      if (image.imageWidth && image.imageHeight && image.imageWidth > 0 && image.imageHeight > 0) {
        img.width = image.imageWidth
        img.height = image.imageHeight
        img.style.aspectRatio = `${image.imageWidth} / ${image.imageHeight}`
      }
      img.addEventListener('error', () => {
        img.remove()
        card.append(element('span', 'gallery-card__fallback', '图片暂不可用'))
      }, { once: true })
      card.append(img)
    } else {
      card.append(element('span', 'gallery-card__fallback', '图片暂不可用'))
    }

    card.addEventListener('click', () => openLightbox(image, list))
    return card
  }

  const renderFeatured = () => {
    if (!featured) return
    const featuredImages = getHeroImages(hero)
    featured.replaceChildren()
    if (featuredImages.length === 0) {
      featured.hidden = true
      return
    }

    const heading = element('div', 'gallery-section-heading')
    const headingTitle = element('h2', 'gallery-section-title', '精选画廊')
    headingTitle.id = 'gallery-featured-title'
    heading.append(element('p', 'gallery-eyebrow', 'Featured'), headingTitle)
    const grid = element('div', 'gallery-featured__grid')
    for (const image of featuredImages) {
      const button = element('button', 'gallery-featured__card')
      button.type = 'button'
      button.setAttribute('aria-label', '查看精选图片')
      const source = getImageSource(image)
      if (source) {
        const img = element('img')
        img.src = source
        img.alt = '精选画廊图片'
        img.loading = 'lazy'
        img.decoding = 'async'
        img.referrerPolicy = 'no-referrer'
        button.append(img)
      }
      button.addEventListener('click', () => openLightbox(image, featuredImages))
      grid.append(button)
    }
    featured.append(heading, grid)
    featured.hidden = false
  }

  const renderTimeline = () => {
    const filtered = getFilteredImages()
    timeline.replaceChildren()
    if (empty) empty.hidden = filtered.length > 0
    if (status) status.textContent = filtered.length > 0
      ? `${filtered.length} 张图片 · 按月份归档`
      : '这个分类暂时没有图片'

    const groups = groupGalleryByMonth(filtered)
    for (const group of groups) {
      const section = element('section', 'gallery-month')
      section.id = `gallery-month-${group.key}`

      const header = element('header', 'gallery-section-heading')
      header.append(
        element('p', 'gallery-eyebrow', group.key === 'unknown' ? 'Archive' : 'Timeline'),
        element('h2', 'gallery-section-title', group.label),
        element('span', 'gallery-section-count', `${group.items.length} 张`)
      )

      const grid = element('div', 'gallery-masonry')
      let shown = 0
      let loadMore: HTMLButtonElement | null = null

      const appendPage = () => {
        const next = group.items.slice(shown, shown + PAGE_SIZE)
        next.forEach(image => grid.append(createCard(image, filtered)))
        shown += next.length
        if (loadMore) {
          const remaining = group.items.length - shown
          if (remaining > 0) {
            loadMore.textContent = `再加载 ${Math.min(PAGE_SIZE, remaining)} 张`
          } else {
            loadMore.remove()
            loadMore = null
          }
        }
      }

      section.append(header, grid)
      if (group.items.length > PAGE_SIZE) {
        loadMore = element('button', 'gallery-load-more', `再加载 ${PAGE_SIZE} 张`)
        loadMore.type = 'button'
        loadMore.addEventListener('click', appendPage)
        section.append(loadMore)
      }
      timeline.append(section)
      appendPage()
    }
  }

  const renderTabs = () => {
    tabs.forEach((tab) => {
      const selected = tab.dataset.galleryTab === activeTag
      tab.classList.toggle('is-active', selected)
      tab.setAttribute('aria-selected', String(selected))
      tab.tabIndex = selected ? 0 : -1
    })
    const artworkCount = images.filter(image => normalizeGalleryTag(image.tag) === 'artwork').length
    const gameCount = images.filter(image => normalizeGalleryTag(image.tag) === 'game').length
    root.querySelector<HTMLElement>('[data-gallery-count="artwork"]')!.textContent = String(artworkCount)
    root.querySelector<HTMLElement>('[data-gallery-count="game"]')!.textContent = String(gameCount)
  }

  const setLoading = (value: boolean) => {
    if (loading) loading.hidden = !value
    if (tabsBar) tabsBar.hidden = value
    if (value) {
      timeline.replaceChildren()
      if (featured) featured.hidden = true
    }
  }

  const load = async () => {
    setLoading(true)
    if (errorBox) errorBox.hidden = true
    if (empty) empty.hidden = true
    status.textContent = '正在加载画廊…'
    try {
      const [galleryData, heroData] = await Promise.all([
        readJson<GalleryImage[]>(base, '/gallery'),
        readJson<GalleryHeroConfiguration>(base, '/gallery/hero').catch(emptyHero)
      ])
      if (!Array.isArray(galleryData)) throw new Error('画廊数据格式错误')
      images = galleryData
      hero = heroData || emptyHero()
      setLoading(false)
      renderTabs()
      renderFeatured()
      renderTimeline()
    } catch {
      setLoading(false)
      if (tabsBar) tabsBar.hidden = true
      status.textContent = '画廊暂时无法加载'
      if (errorBox) errorBox.hidden = false
    }
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      const tag = tab.dataset.galleryTab
      if (tag !== 'artwork' && tag !== 'game') return
      activeTag = tag
      renderTabs()
      renderTimeline()
    })
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      const nextIndex = (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
      tabs[nextIndex]?.focus()
      tabs[nextIndex]?.click()
    })
  })
  retry?.addEventListener('click', () => { void load() })
  void load()
}

const root = document.querySelector<HTMLElement>('[data-gallery-root]')
if (root) initGallery(root)
