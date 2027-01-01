import {
  clampGalleryPan,
  clampGalleryZoom,
  getGalleryImageAspectRatio,
  groupGalleryMonthsByYear,
  normalizeGalleryHero,
  type GalleryYearGroup
} from '../lib/gallery-layout.ts'
import {
  groupGalleryByMonth,
  normalizeGalleryTag,
  type GalleryHeroConfiguration,
  type GalleryImage,
  type GalleryMonthGroup
} from '../lib/gallery-data.ts'

type GalleryTag = 'artwork' | 'game'
type HeroMotionSection = 'fade' | 'accordion' | 'coverflow' | 'none'
type ManualHeroSection = 'accordion' | 'coverflow' | null

const PAGE_SIZE = 12
const FADE_INTERVAL = 4200
const COVERFLOW_INTERVAL = 3400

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

const emptyHero = (): GalleryHeroConfiguration => normalizeGalleryHero(null)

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
  const archive = root.querySelector<HTMLElement>('[data-gallery-archive]')
  const rail = root.querySelector<HTMLElement>('[data-gallery-rail]')
  const heroRoot = root.querySelector<HTMLElement>('[data-gallery-hero]')
  const heroGrid = root.querySelector<HTMLElement>('[data-gallery-hero-grid]')
  const status = root.querySelector<HTMLElement>('[data-gallery-status]')
  const loading = root.querySelector<HTMLElement>('[data-gallery-loading]')
  const errorBox = root.querySelector<HTMLElement>('[data-gallery-error]')
  const empty = root.querySelector<HTMLElement>('[data-gallery-empty]')
  const retry = root.querySelector<HTMLButtonElement>('[data-gallery-retry]')
  const tabsBar = root.querySelector<HTMLElement>('[data-gallery-tabs]')
  const lightbox = document.querySelector<HTMLDialogElement>('[data-gallery-lightbox]')
  const lightboxImage = lightbox?.querySelector<HTMLImageElement>('[data-lightbox-image]')
  const lightboxStage = lightbox?.querySelector<HTMLElement>('[data-lightbox-stage]')
  const lightboxViewport = lightbox?.querySelector<HTMLElement>('[data-lightbox-viewport]')
  const lightboxCounter = lightbox?.querySelector<HTMLElement>('[data-lightbox-counter]')
  const lightboxPrev = lightbox?.querySelector<HTMLButtonElement>('[data-lightbox-prev]')
  const lightboxNext = lightbox?.querySelector<HTMLButtonElement>('[data-lightbox-next]')
  const lightboxZoomIn = lightbox?.querySelector<HTMLButtonElement>('[data-lightbox-zoom-in]')
  const lightboxZoomOut = lightbox?.querySelector<HTMLButtonElement>('[data-lightbox-zoom-out]')
  const lightboxReset = lightbox?.querySelector<HTMLButtonElement>('[data-lightbox-reset]')
  const lightboxZoomLevel = lightbox?.querySelector<HTMLElement>('[data-lightbox-zoom-level]')
  const lightboxClose = lightbox?.querySelector<HTMLButtonElement>('[data-lightbox-close]')

  if (!timeline || !status) return
  if (root.dataset.enhanced === 'true') return
  root.dataset.enhanced = 'true'

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  let reducedMotion = motionQuery.matches

  let images: GalleryImage[] = []
  let hero = emptyHero()
  let activeTag: GalleryTag = 'artwork'
  let lightboxItems: GalleryImage[] = []
  let lightboxIndex = 0
  let lightboxTrigger: HTMLElement | null = null
  let zoom = 1
  let pan = { x: 0, y: 0 }
  let dragState: { pointerId: number; x: number; y: number; panX: number; panY: number } | null = null
  let categorySwitchTimer = 0
  let categoryEnterTimer = 0

  let heroVisible = false
  let hoveredHeroSection: ManualHeroSection = null
  let focusedHeroSection: ManualHeroSection = null
  let touchedHeroSection: ManualHeroSection = null
  let fadeHovered = false
  let fadeFocused = false
  let fadeTouched = false
  let fadeTouchTimer = 0
  let heroMotionTimer = 0
  let heroIntersectionObserver: IntersectionObserver | null = null
  let fadeController: { next: () => void } | null = null
  let coverflowController: { next: () => void } | null = null

  let monthSections: Array<{ key: string; element: HTMLElement }> = []
  let activeMonthKey = ''
  let railFill: HTMLElement | null = null
  let railButtons: HTMLButtonElement[] = []
  let scrollFrame = 0

  const getFilteredImages = (): GalleryImage[] =>
    images.filter(image => normalizeGalleryTag(image.tag) === activeTag)

  const getImageSource = (image: GalleryImage, large = false): string => {
    const raw = large
      ? image.lightboxUrl || image.heroUrl || image.thumbnailUrl
      : image.thumbnailUrl || image.heroUrl || image.lightboxUrl
    return resolveImageUrl(raw, mediaOrigin)
  }

  const configureImage = (
    imageElement: HTMLImageElement,
    image: GalleryImage,
    alt: string,
    loadingMode: 'eager' | 'lazy' = 'lazy'
  ) => {
    imageElement.alt = alt
    imageElement.loading = loadingMode
    imageElement.decoding = 'async'
    imageElement.referrerPolicy = 'no-referrer'
    imageElement.style.aspectRatio = String(getGalleryImageAspectRatio(image))
    if (image.imageWidth && image.imageHeight && image.imageWidth > 0 && image.imageHeight > 0) {
      imageElement.width = image.imageWidth
      imageElement.height = image.imageHeight
    }
  }

  const wireImageFrame = (frame: HTMLElement, imageElement: HTMLImageElement) => {
    const finish = (failed: boolean) => {
      frame.dataset.imageState = failed ? 'error' : 'loaded'
      imageElement.classList.toggle('is-image-loaded', !failed)
      imageElement.classList.toggle('is-image-error', failed)
    }
    if (imageElement.complete && imageElement.naturalWidth > 0) {
      finish(false)
      return
    }
    if (imageElement.complete && imageElement.loading !== 'lazy') {
      finish(true)
      return
    }
    frame.dataset.imageState = 'loading'
    imageElement.addEventListener('load', () => finish(false), { once: true })
    imageElement.addEventListener('error', () => finish(true), { once: true })
  }

  const appendImageToFrame = (
    frame: HTMLElement,
    image: GalleryImage,
    alt: string,
    loadingMode: 'eager' | 'lazy' = 'lazy'
  ) => {
    frame.setAttribute('data-image-frame', '')
    const fallback = element('span', 'gallery-image-fallback', '图片暂不可用')
    fallback.setAttribute('aria-hidden', 'true')
    const source = getImageSource(image)
    if (!source) {
      frame.dataset.imageState = 'error'
      frame.append(fallback)
      return
    }
    const imageElement = element('img')
    configureImage(imageElement, image, alt, loadingMode)
    imageElement.src = source
    frame.append(fallback, imageElement)
    wireImageFrame(frame, imageElement)
  }

  const resetLightboxZoom = () => {
    zoom = 1
    pan = { x: 0, y: 0 }
    dragState = null
    if (lightboxImage) {
      lightboxImage.style.transform = ''
      lightboxImage.dataset.lightboxScale = '1'
      lightboxImage.dataset.lightboxPanX = '0'
      lightboxImage.dataset.lightboxPanY = '0'
      lightboxImage.classList.remove('is-dragging')
    }
    if (lightboxZoomLevel) lightboxZoomLevel.textContent = '100%'
    if (lightboxZoomIn) lightboxZoomIn.disabled = false
    if (lightboxZoomOut) lightboxZoomOut.disabled = true
    if (lightboxReset) lightboxReset.disabled = true
  }

  const getLightboxImageSize = () => {
    const item = lightboxItems[lightboxIndex]
    const width = Number(item?.imageWidth)
    const height = Number(item?.imageHeight)
    if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) {
      return { width, height }
    }
    if (lightboxImage?.naturalWidth && lightboxImage.naturalHeight) {
      return { width: lightboxImage.naturalWidth, height: lightboxImage.naturalHeight }
    }
    return { width: 1600, height: 1000 }
  }

  const applyLightboxTransform = () => {
    if (!lightboxImage) return
    const viewportRect = lightboxViewport?.getBoundingClientRect()
    const imageSize = getLightboxImageSize()
    pan = clampGalleryPan(
      pan,
      zoom,
      {
        width: viewportRect?.width || window.innerWidth,
        height: viewportRect?.height || window.innerHeight
      },
      imageSize
    )
    lightboxImage.style.transform = `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`
    lightboxImage.dataset.lightboxScale = String(zoom)
    lightboxImage.dataset.lightboxPanX = String(Math.round(pan.x))
    lightboxImage.dataset.lightboxPanY = String(Math.round(pan.y))
    if (lightboxZoomLevel) lightboxZoomLevel.textContent = `${Math.round(zoom * 100)}%`
    if (lightboxZoomIn) lightboxZoomIn.disabled = zoom >= 3
    if (lightboxZoomOut) lightboxZoomOut.disabled = zoom <= 1
    if (lightboxReset) lightboxReset.disabled = zoom <= 1 && pan.x === 0 && pan.y === 0
  }

  const setLightboxZoom = (nextZoom: number) => {
    zoom = clampGalleryZoom(nextZoom)
    if (zoom === 1) pan = { x: 0, y: 0 }
    applyLightboxTransform()
  }

  const updateLightbox = () => {
    if (!lightboxImage || !lightboxCounter) return
    const item = lightboxItems[lightboxIndex]
    if (!item) return
    lightboxImage.src = getImageSource(item, true)
    lightboxImage.alt = `画廊图片 ${lightboxIndex + 1}`
    lightboxImage.dataset.lightboxImageId = String(item.id)
    lightboxCounter.textContent = `${lightboxIndex + 1} / ${lightboxItems.length}`
    if (lightboxPrev) lightboxPrev.hidden = lightboxItems.length <= 1
    if (lightboxNext) lightboxNext.hidden = lightboxItems.length <= 1
    resetLightboxZoom()
  }

  const openLightbox = (
    image: GalleryImage,
    list: GalleryImage[],
    trigger: HTMLElement | null = null
  ) => {
    if (!lightbox || !lightboxImage) return
    lightboxItems = list
    lightboxIndex = Math.max(0, list.findIndex(item => item.id === image.id))
    lightboxTrigger = trigger || (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    updateLightbox()
    lightbox.showModal()
    document.body.classList.add('gallery-lightbox-open')
    window.requestAnimationFrame(applyLightboxTransform)
  }

  const moveLightbox = (step: number) => {
    if (lightboxItems.length <= 1) return
    lightboxIndex = (lightboxIndex + step + lightboxItems.length) % lightboxItems.length
    updateLightbox()
  }

  const closeLightbox = () => {
    if (lightbox?.open) lightbox.close()
  }

  lightboxImage?.addEventListener('load', applyLightboxTransform)

  lightboxImage?.addEventListener('pointerdown', (event) => {
    if (zoom <= 1 || !lightboxImage) return
    event.preventDefault()
    dragState = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      panX: pan.x,
      panY: pan.y
    }
    lightboxImage.setPointerCapture(event.pointerId)
    lightboxImage.classList.add('is-dragging')
  })

  lightboxImage?.addEventListener('pointermove', (event) => {
    if (!dragState || dragState.pointerId !== event.pointerId) return
    pan = {
      x: dragState.panX + event.clientX - dragState.x,
      y: dragState.panY + event.clientY - dragState.y
    }
    applyLightboxTransform()
  })

  const finishLightboxDrag = (event: PointerEvent) => {
    if (!dragState || dragState.pointerId !== event.pointerId) return
    dragState = null
    lightboxImage?.classList.remove('is-dragging')
    if (lightboxImage?.hasPointerCapture(event.pointerId)) {
      lightboxImage.releasePointerCapture(event.pointerId)
    }
  }
  lightboxImage?.addEventListener('pointerup', finishLightboxDrag)
  lightboxImage?.addEventListener('pointercancel', finishLightboxDrag)

  lightboxViewport?.addEventListener('click', (event) => {
    if (event.target === lightboxViewport) closeLightbox()
  })
  lightboxStage?.addEventListener('click', (event) => {
    if (event.target === lightboxStage) closeLightbox()
  })
  lightboxViewport?.addEventListener('wheel', (event) => {
    event.preventDefault()
    setLightboxZoom(zoom + (event.deltaY < 0 ? 0.25 : -0.25))
  }, { passive: false })

  if (lightbox) {
    lightboxClose?.addEventListener('click', closeLightbox)
    lightboxPrev?.addEventListener('click', () => moveLightbox(-1))
    lightboxNext?.addEventListener('click', () => moveLightbox(1))
    lightboxZoomIn?.addEventListener('click', () => setLightboxZoom(zoom + 0.25))
    lightboxZoomOut?.addEventListener('click', () => setLightboxZoom(zoom - 0.25))
    lightboxReset?.addEventListener('click', resetLightboxZoom)
    lightbox.addEventListener('click', (event) => {
      if (event.target === lightbox) closeLightbox()
    })
    lightbox.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        moveLightbox(-1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        moveLightbox(1)
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault()
        setLightboxZoom(zoom + 0.25)
      } else if (event.key === '-') {
        event.preventDefault()
        setLightboxZoom(zoom - 0.25)
      } else if (event.key === '0') {
        event.preventDefault()
        resetLightboxZoom()
      }
    })
    lightbox.addEventListener('close', () => {
      document.body.classList.remove('gallery-lightbox-open')
      resetLightboxZoom()
      if (lightboxTrigger?.isConnected) lightboxTrigger.focus({ preventScroll: true })
      lightboxTrigger = null
    })
  }

  const clearHeroMotion = () => {
    if (heroMotionTimer) {
      window.clearInterval(heroMotionTimer)
      heroMotionTimer = 0
    }
  }

  const getHeroMotionSection = (): HeroMotionSection => {
    if (!heroRoot || heroRoot.hidden || !heroVisible || reducedMotion || document.hidden) return 'none'
    const manualSection = focusedHeroSection || touchedHeroSection || hoveredHeroSection
    if (manualSection) return manualSection
    if (fadeController) return fadeHovered || fadeFocused || fadeTouched ? 'none' : 'fade'
    if (coverflowController) return 'coverflow'
    return 'none'
  }

  const syncHeroMotion = () => {
    clearHeroMotion()
    if (!heroRoot) return
    const section = getHeroMotionSection()
    heroRoot.dataset.heroAuto = section
    if (section === 'fade' && fadeController) {
      heroMotionTimer = window.setInterval(() => fadeController?.next(), FADE_INTERVAL)
    } else if (section === 'coverflow' && coverflowController) {
      heroMotionTimer = window.setInterval(() => coverflowController?.next(), COVERFLOW_INTERVAL)
    }
  }

  const bindInteractivePanel = (
    panel: HTMLElement,
    section: Exclude<ManualHeroSection, null>
  ) => {
    panel.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch') return
      hoveredHeroSection = section
      syncHeroMotion()
    })
    panel.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'touch' || hoveredHeroSection !== section) return
      hoveredHeroSection = null
      syncHeroMotion()
    })
    panel.addEventListener('touchstart', () => {
      touchedHeroSection = section
      syncHeroMotion()
    }, { passive: true })
    panel.addEventListener('touchend', () => {
      window.setTimeout(() => {
        if (touchedHeroSection !== section) return
        touchedHeroSection = null
        syncHeroMotion()
      }, 120)
    }, { passive: true })
    panel.addEventListener('focusin', () => {
      focusedHeroSection = section
      syncHeroMotion()
    })
    panel.addEventListener('focusout', (event) => {
      const next = event.relatedTarget
      if ((next instanceof Node) && panel.contains(next)) return
      if (focusedHeroSection !== section) return
      focusedHeroSection = null
      syncHeroMotion()
    })
  }

  const createFadePanel = (panelImages: GalleryImage[]) => {
    const panel = element('section', 'gallery-hero__panel gallery-hero__panel--fade')
    panel.dataset.heroPanel = 'fade'
    panel.tabIndex = 0
    panel.setAttribute('aria-label', '精选图片轮播，按左右方向键切换')
    const slides = panelImages.map((image, index) => {
      const slide = element('button', 'gallery-hero__fade-slide')
      slide.type = 'button'
      slide.dataset.fadeSlide = String(index)
      slide.setAttribute('aria-label', `查看精选图片 ${index + 1}`)
      appendImageToFrame(slide, image, `精选图片 ${index + 1}`, index === 0 ? 'eager' : 'lazy')
      panel.append(slide)
      return slide
    })
    let activeIndex = 0
    let suppressClick = false
    let dragStartX: number | null = null
    const setActive = (next: number) => {
      activeIndex = (next + panelImages.length) % panelImages.length
      slides.forEach((slide, index) => {
        const active = index === activeIndex
        slide.classList.toggle('is-active', active)
        slide.dataset.active = String(active)
        slide.tabIndex = active ? 0 : -1
        slide.setAttribute('aria-hidden', String(!active))
      })
    }
    slides.forEach((slide, index) => {
      slide.addEventListener('click', () => {
        if (index === activeIndex && !suppressClick) openLightbox(panelImages[index], panelImages, slide)
      })
    })
    panel.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return
      dragStartX = event.clientX
      suppressClick = false
    })
    panel.addEventListener('pointerup', (event) => {
      if (dragStartX === null) return
      const delta = event.clientX - dragStartX
      dragStartX = null
      if (Math.abs(delta) > 36) {
        suppressClick = true
        setActive(activeIndex + (delta < 0 ? 1 : -1))
        window.setTimeout(() => { suppressClick = false }, 0)
      }
    })
    panel.addEventListener('pointercancel', () => { dragStartX = null })
    panel.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        setActive(activeIndex + (event.key === 'ArrowRight' ? 1 : -1))
      }
    })
    panel.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch') return
      fadeHovered = true
      syncHeroMotion()
    })
    panel.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'touch') return
      fadeHovered = false
      syncHeroMotion()
    })
    panel.addEventListener('touchstart', () => {
      fadeTouched = true
      window.clearTimeout(fadeTouchTimer)
      syncHeroMotion()
    }, { passive: true })
    panel.addEventListener('touchend', () => {
      window.clearTimeout(fadeTouchTimer)
      fadeTouchTimer = window.setTimeout(() => {
        fadeTouched = false
        syncHeroMotion()
      }, 120)
    }, { passive: true })
    panel.addEventListener('focusin', () => {
      fadeFocused = true
      syncHeroMotion()
    })
    panel.addEventListener('focusout', (event) => {
      const next = event.relatedTarget
      if ((next instanceof Node) && panel.contains(next)) return
      fadeFocused = false
      syncHeroMotion()
    })
    setActive(0)
    return {
      panel,
      controller: { next: () => setActive(activeIndex + 1) }
    }
  }

  const createPreviewPanel = (panelImages: GalleryImage[]) => {
    const panel = element('section', 'gallery-hero__panel gallery-hero__panel--preview')
    panel.dataset.heroPanel = 'preview'
    panel.setAttribute('aria-label', '双预览卡')
    panelImages.slice(0, 3).forEach((image, index) => {
      const button = element('button', 'gallery-hero__preview-card')
      button.type = 'button'
      button.dataset.previewCard = String(index)
      button.setAttribute('aria-label', `查看预览图片 ${index + 1}`)
      appendImageToFrame(button, image, `预览图片 ${index + 1}`, index < 2 ? 'eager' : 'lazy')
      button.addEventListener('click', () => openLightbox(image, panelImages, button))
      panel.append(button)
    })
    return panel
  }

  const createAccordionPanel = (panelImages: GalleryImage[]) => {
    const panel = element('section', 'gallery-hero__panel gallery-hero__panel--accordion')
    panel.dataset.heroPanel = 'accordion'
    panel.tabIndex = 0
    panel.setAttribute('aria-label', '手风琴画廊，按左右方向键切换，再次点击当前图片可放大')
    const items = panelImages.map((image) => {
      const button = element('button', 'gallery-hero__accordion-item')
      button.type = 'button'
      button.dataset.accordionItem = ''
      button.setAttribute('aria-label', '展开或查看图片')
      appendImageToFrame(button, image, '画廊图片', 'lazy')
      panel.append(button)
      return button
    })
    let expanded = 0
    const setExpanded = (next: number) => {
      expanded = (next + items.length) % items.length
      items.forEach((item, index) => {
        const active = index === expanded
        item.classList.toggle('is-expanded', active)
        item.setAttribute('aria-expanded', String(active))
      })
    }
    items.forEach((item, index) => {
      item.addEventListener('click', () => {
        if (index === expanded) openLightbox(panelImages[index], panelImages, item)
        else setExpanded(index)
      })
    })
    panel.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        const next = (expanded + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length
        setExpanded(next)
        items[next]?.focus()
      }
    })
    setExpanded(0)
    bindInteractivePanel(panel, 'accordion')
    return panel
  }

  const createCoverflowPanel = (panelImages: GalleryImage[]) => {
    const panel = element('section', 'gallery-hero__panel gallery-hero__panel--coverflow')
    panel.dataset.heroPanel = 'coverflow'
    panel.tabIndex = 0
    panel.setAttribute('aria-label', '封面流画廊，可拖拽或按左右方向键切换')
    const stage = element('div', 'gallery-coverflow__stage')
    panel.append(stage)

    const displayCount = Math.max(5, panelImages.length)
    const displayItems = Array.from({ length: displayCount }, (_, index) => panelImages[index % panelImages.length])
    const items = displayItems.map((image, index) => {
      const button = element('button', 'gallery-coverflow__item')
      button.type = 'button'
      button.dataset.coverflowItem = String(index)
      button.setAttribute('aria-label', `封面流图片 ${index + 1}`)
      appendImageToFrame(button, image, '封面流图片', 'lazy')
      stage.append(button)
      return button
    })

    let activeIndex = Math.floor(items.length / 2)
    let dragStartX: number | null = null
    let dragProgress = 0
    let suppressClick = false

    const applyStyles = (progress = 0) => {
      items.forEach((item, index) => {
        let offset = index - activeIndex
        if (offset > items.length / 2) offset -= items.length
        else if (offset < -items.length / 2) offset += items.length
        const effective = offset + progress
        const distance = Math.abs(effective)
        const scale = distance <= 1 ? 1.08 - distance * 0.18 : Math.max(0.62, 0.9 - (distance - 1) * 0.16)
        const translateX = effective * 68
        const translateZ = -distance * 120
        const opacity = distance > 2.8 ? 0 : Math.max(0.16, 1 - distance * 0.22)
        item.style.transform = `translateX(${translateX}%) translateZ(${translateZ}px) scale(${scale})`
        item.style.opacity = String(opacity)
        item.style.zIndex = String(100 - Math.round(distance * 10))
        item.dataset.active = String(index === activeIndex)
        item.setAttribute('aria-current', index === activeIndex ? 'true' : 'false')
      })
    }

    const moveTo = (next: number) => {
      activeIndex = (next + items.length) % items.length
      dragProgress = 0
      applyStyles(0)
    }

    items.forEach((item, index) => {
      item.addEventListener('click', () => {
        if (suppressClick) return
        if (index === activeIndex) openLightbox(displayItems[index], panelImages, item)
        else moveTo(index)
      })
    })

    stage.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return
      dragStartX = event.clientX
      dragProgress = 0
      suppressClick = false
      stage.classList.add('is-dragging')
      stage.setPointerCapture(event.pointerId)
    })
    stage.addEventListener('pointermove', (event) => {
      if (dragStartX === null) return
      const cardWidth = items[0]?.offsetWidth || 240
      dragProgress = (event.clientX - dragStartX) / cardWidth
      if (Math.abs(event.clientX - dragStartX) > 5) suppressClick = true
      applyStyles(dragProgress)
    })
    const finishDrag = (event: PointerEvent) => {
      if (dragStartX === null) return
      const steps = Math.round(dragProgress)
      dragStartX = null
      stage.classList.remove('is-dragging')
      if (steps !== 0) activeIndex = (activeIndex - steps + items.length) % items.length
      dragProgress = 0
      applyStyles(0)
      if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId)
      window.setTimeout(() => { suppressClick = false }, 0)
    }
    stage.addEventListener('pointerup', finishDrag)
    stage.addEventListener('pointercancel', finishDrag)
    panel.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        moveTo(activeIndex + (event.key === 'ArrowRight' ? 1 : -1))
      }
    })

    bindInteractivePanel(panel, 'coverflow')
    applyStyles(0)
    return {
      panel,
      controller: { next: () => moveTo(activeIndex + 1) }
    }
  }

  const destroyHero = () => {
    clearHeroMotion()
    heroIntersectionObserver?.disconnect()
    heroIntersectionObserver = null
    fadeController = null
    coverflowController = null
    hoveredHeroSection = null
    focusedHeroSection = null
    touchedHeroSection = null
    fadeHovered = false
    fadeFocused = false
    fadeTouched = false
    window.clearTimeout(fadeTouchTimer)
    heroVisible = false
    if (heroRoot) {
      heroRoot.dataset.heroVisible = 'false'
      heroRoot.dataset.heroAuto = 'none'
      heroRoot.hidden = true
    }
    heroGrid?.replaceChildren()
  }

  const renderHero = () => {
    destroyHero()
    if (!heroRoot || !heroGrid) return
    const sections = hero.sections
    const hasAnySection = Object.values(sections).some(list => list.length > 0)
    if (!hero.isConfigured || !hasAnySection) return

    if (sections.fade.length > 0) {
      const fade = createFadePanel(sections.fade)
      fadeController = fade.controller
      heroGrid.append(fade.panel)
    }
    if (sections.preview.length > 0) {
      heroGrid.append(createPreviewPanel(sections.preview))
    }
    if (sections.accordion.length > 0) {
      heroGrid.append(createAccordionPanel(sections.accordion))
    }
    if (sections.coverflow.length > 0) {
      const coverflow = createCoverflowPanel(sections.coverflow)
      coverflowController = coverflow.controller
      heroGrid.append(coverflow.panel)
    }

    heroRoot.hidden = false
    heroRoot.dataset.heroVisible = 'false'
    heroRoot.dataset.heroAuto = 'none'
    heroIntersectionObserver = new IntersectionObserver((entries) => {
      heroVisible = Boolean(entries[0]?.isIntersecting)
      if (heroRoot) heroRoot.dataset.heroVisible = String(heroVisible)
      syncHeroMotion()
    }, { threshold: 0.05 })
    heroIntersectionObserver.observe(heroRoot)
  }

  const setActiveMonth = (key: string) => {
    if (!key) return
    activeMonthKey = key
    railButtons.forEach((button) => {
      const active = button.dataset.railMonth === key
      button.classList.toggle('is-active', active)
      if (active) button.setAttribute('aria-current', 'true')
      else button.removeAttribute('aria-current')
    })
    if (!rail) return
    const year = key === 'unknown' ? 'unknown' : key.split('-')[0]
    rail.querySelectorAll<HTMLElement>('[data-rail-year]').forEach((yearElement) => {
      yearElement.classList.toggle('is-active', yearElement.dataset.railYear === year)
    })
  }

  const scrollToMonth = (key: string) => {
    const target = monthSections.find(section => section.key === key)?.element
    if (!target) return
    setActiveMonth(key)
    const top = window.scrollY + target.getBoundingClientRect().top - 100
    window.scrollTo({
      top: Math.max(0, top),
      behavior: reducedMotion ? 'auto' : 'smooth'
    })
  }

  const updateTimelineState = () => {
    scrollFrame = 0
    if (!timeline) return
    let currentKey = monthSections[0]?.key || ''
    for (const section of monthSections) {
      if (section.element.getBoundingClientRect().top <= 170) currentKey = section.key
      else break
    }
    if (currentKey && currentKey !== activeMonthKey) setActiveMonth(currentKey)

    if (railFill) {
      const rect = timeline.getBoundingClientRect()
      const total = Math.max(1, timeline.offsetHeight - window.innerHeight)
      const progress = Math.min(1, Math.max(0, -rect.top / total))
      railFill.style.transform = `scaleY(${progress})`
    }
  }

  const scheduleTimelineState = () => {
    if (scrollFrame) return
    scrollFrame = window.requestAnimationFrame(updateTimelineState)
  }

  const createRail = (groups: GalleryMonthGroup[]) => {
    if (!rail) return
    rail.replaceChildren()
    railButtons = []
    railFill = null
    const yearGroups: GalleryYearGroup[] = groupGalleryMonthsByYear(groups)
    rail.hidden = yearGroups.length <= 1
    if (yearGroups.length === 0) return

    const line = element('span', 'gallery-rail__line')
    line.setAttribute('aria-hidden', 'true')
    railFill = element('i', 'gallery-rail__line-fill')
    line.append(railFill)
    rail.append(line)

    for (const yearGroup of yearGroups) {
      const yearElement = element('section', 'gallery-rail__year')
      yearElement.dataset.railYear = yearGroup.year
      const yearLabel = element('span', 'gallery-rail__year-label', yearGroup.label)
      const months = element('div', 'gallery-rail__months')
      for (const month of yearGroup.months) {
        const button = element('button', 'gallery-rail__month')
        button.type = 'button'
        button.dataset.railMonth = month.key
        button.setAttribute('aria-label', `定位到 ${month.label}`)
        button.style.setProperty('--rail-fill', yearGroup.peakCount > 0
          ? String(month.items.length / yearGroup.peakCount)
          : '0')
        const dot = element('span', 'gallery-rail__dot')
        const label = element('span', 'gallery-rail__month-label', month.shortLabel)
        const fill = element('span', 'gallery-rail__month-fill')
        fill.setAttribute('aria-hidden', 'true')
        button.append(dot, label, fill)
        button.addEventListener('click', () => scrollToMonth(month.key))
        months.append(button)
        railButtons.push(button)
      }
      yearElement.append(yearLabel, months)
      rail.append(yearElement)
    }
  }

  const createCard = (image: GalleryImage, list: GalleryImage[]): HTMLButtonElement => {
    const card = element('button', 'gallery-card')
    card.type = 'button'
    card.dataset.galleryImageId = String(image.id)
    card.setAttribute('aria-label', '查看画廊图片')
    appendImageToFrame(card, image, '画廊图片', 'lazy')
    card.addEventListener('click', () => openLightbox(image, list, card))
    return card
  }

  const renderTimeline = () => {
    const filtered = getFilteredImages()
    timeline.replaceChildren()
    monthSections = []
    if (empty) empty.hidden = filtered.length > 0
    if (status) status.textContent = filtered.length > 0
      ? `${filtered.length} 张图片 · 按月份归档`
      : '这个分类暂时没有图片'

    const groups = groupGalleryByMonth(filtered)
    if (archive) {
      archive.hidden = groups.length === 0
      archive.dataset.activeTag = activeTag
    }
    createRail(groups)

    for (const group of groups) {
      const section = element('section', 'gallery-month')
      section.id = `gallery-month-${group.key}`
      section.dataset.galleryMonth = group.key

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
      monthSections.push({ key: group.key, element: section })
      appendPage()
    }

    activeMonthKey = ''
    const firstKey = groups[0]?.key
    if (firstKey) setActiveMonth(firstKey)
    scheduleTimelineState()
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
    const artworkCountNode = root.querySelector<HTMLElement>('[data-gallery-count="artwork"]')
    const gameCountNode = root.querySelector<HTMLElement>('[data-gallery-count="game"]')
    if (artworkCountNode) artworkCountNode.textContent = String(artworkCount)
    if (gameCountNode) gameCountNode.textContent = String(gameCount)
  }

  const setLoading = (value: boolean) => {
    if (loading) loading.hidden = !value
    if (tabsBar) tabsBar.hidden = value
    if (archive) archive.hidden = value || archive.hidden
    if (value) {
      timeline.replaceChildren()
      destroyHero()
    }
  }

  const resetCategoryTransition = () => {
    window.clearTimeout(categorySwitchTimer)
    window.clearTimeout(categoryEnterTimer)
    categorySwitchTimer = 0
    categoryEnterTimer = 0
    timeline.classList.remove('is-leaving', 'is-entering')
    delete timeline.dataset.transition
  }

  const switchCategory = (tag: GalleryTag) => {
    resetCategoryTransition()
    if (tag === activeTag && timeline.childElementCount > 0) return
    timeline.classList.add('is-leaving')
    timeline.dataset.transition = 'leaving'

    const finishSwitch = () => {
      timeline.classList.remove('is-leaving')
      activeTag = tag
      renderTabs()
      renderTimeline()
      timeline.dataset.transition = 'entering'
      timeline.classList.add('is-entering')
      categoryEnterTimer = window.setTimeout(() => {
        timeline.classList.remove('is-entering')
        delete timeline.dataset.transition
      }, reducedMotion ? 0 : 320)
    }

    if (reducedMotion) finishSwitch()
    else categorySwitchTimer = window.setTimeout(finishSwitch, 140)
  }

  const load = async () => {
    if (loading) loading.hidden = false
    if (tabsBar) tabsBar.hidden = true
    if (archive) archive.hidden = true
    if (errorBox) errorBox.hidden = true
    if (empty) empty.hidden = true
    if (heroRoot) heroRoot.hidden = true
    status.textContent = '正在加载画廊…'
    timeline.replaceChildren()
    destroyHero()
    try {
      const [galleryData, heroData] = await Promise.all([
        readJson<GalleryImage[]>(base, '/gallery'),
        readJson<GalleryHeroConfiguration>(base, '/gallery/hero').catch(emptyHero)
      ])
      if (!Array.isArray(galleryData)) throw new Error('画廊数据格式错误')
      images = galleryData
      hero = normalizeGalleryHero(heroData)
      setLoading(false)
      renderTabs()
      renderHero()
      renderTimeline()
    } catch {
      setLoading(false)
      if (tabsBar) tabsBar.hidden = true
      if (archive) archive.hidden = true
      status.textContent = '画廊暂时无法加载'
      if (errorBox) errorBox.hidden = false
    }
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      const tag = tab.dataset.galleryTab
      if (tag !== 'artwork' && tag !== 'game') return
      switchCategory(tag)
    })
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      const nextIndex = (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
      tabs[nextIndex]?.focus()
      tabs[nextIndex]?.click()
    })
  })

  window.addEventListener('scroll', scheduleTimelineState, { passive: true })
  window.addEventListener('resize', scheduleTimelineState)
  document.addEventListener('visibilitychange', syncHeroMotion)
  motionQuery.addEventListener('change', (event) => {
    reducedMotion = event.matches
    syncHeroMotion()
  })

  retry?.addEventListener('click', () => { void load() })
  void load()
}

const root = document.querySelector<HTMLElement>('[data-gallery-root]')
if (root) initGallery(root)
