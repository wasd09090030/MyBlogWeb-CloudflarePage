import type {
  GalleryHeroConfiguration,
  GalleryImage,
  GalleryMonthGroup
} from './gallery-data.ts'

export type GalleryHeroSections = GalleryHeroConfiguration['sections']

export type GalleryYearGroup<T extends GalleryImage = GalleryImage> = {
  year: string
  label: string
  months: Array<GalleryMonthGroup<T> & { shortLabel: string }>
  peakCount: number
}

export type GalleryPoint = { x: number; y: number }
export type GallerySize = { width: number; height: number }

const emptySections = (): GalleryHeroSections => ({
  fade: [],
  preview: [],
  accordion: [],
  coverflow: []
})

const getImageKey = (image: GalleryImage | null | undefined): string => {
  if (!image) return ''
  const id = Number(image.id)
  if (Number.isFinite(id) && id > 0) return `id:${id}`
  const source = image.thumbnailUrl || image.heroUrl || image.lightboxUrl || ''
  return source ? `url:${source}` : ''
}

const dedupeImages = (images: unknown): GalleryImage[] => {
  if (!Array.isArray(images)) return []
  const seen = new Set<string>()
  const result: GalleryImage[] = []
  for (const value of images) {
    const image = value && typeof value === 'object' ? value as GalleryImage : null
    const key = getImageKey(image)
    if (!image || !key || seen.has(key)) continue
    seen.add(key)
    result.push(image)
  }
  return result
}

export const normalizeGalleryHero = (
  hero: GalleryHeroConfiguration | {
    isConfigured?: boolean
    sections?: Partial<Record<keyof GalleryHeroSections, unknown>>
  } | null | undefined
): GalleryHeroConfiguration => {
  if (!hero || hero.isConfigured !== true) {
    return { isConfigured: false, sections: emptySections() }
  }
  const sections = hero.sections || {}
  return {
    isConfigured: true,
    sections: {
      fade: dedupeImages(sections.fade),
      preview: dedupeImages(sections.preview),
      accordion: dedupeImages(sections.accordion),
      coverflow: dedupeImages(sections.coverflow)
    }
  }
}

const getMonthShortLabel = (group: GalleryMonthGroup): string => {
  if (group.key === 'unknown') return '未归档'
  const match = /^(\d{4})-(\d{2})$/.exec(group.key)
  if (!match) return group.label
  return `${Number(match[2])}月`
}

export const groupGalleryMonthsByYear = <T extends GalleryImage>(
  groups: readonly GalleryMonthGroup<T>[]
): GalleryYearGroup<T>[] => {
  const years = new Map<string, GalleryYearGroup<T>>()
  for (const group of groups) {
    const year = /^(\d{4})-/.exec(group.key)?.[1] || 'unknown'
    let target = years.get(year)
    if (!target) {
      target = {
        year,
        label: year === 'unknown' ? '未归档' : `${year}年`,
        months: [],
        peakCount: 0
      }
      years.set(year, target)
    }
    target.months.push({ ...group, shortLabel: getMonthShortLabel(group) })
    target.peakCount = Math.max(target.peakCount, group.items.length)
  }
  return [...years.values()]
}

export const getGalleryImageAspectRatio = (
  image: Partial<GalleryImage> | null | undefined,
  fallback = 4 / 3
): number => {
  const width = Number(image?.imageWidth)
  const height = Number(image?.imageHeight)
  return Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0
    ? width / height
    : fallback
}

export const clampGalleryZoom = (zoom: number): number => {
  if (!Number.isFinite(zoom)) return 1
  return Math.min(3, Math.max(1, zoom))
}

export const clampGalleryPan = (
  offset: GalleryPoint,
  zoom: number,
  stage: GallerySize,
  image: GallerySize
): GalleryPoint => {
  const safeZoom = clampGalleryZoom(zoom)
  if (
    stage.width <= 0 || stage.height <= 0
    || image.width <= 0 || image.height <= 0
  ) {
    return { x: 0, y: 0 }
  }
  const fitScale = Math.min(stage.width / image.width, stage.height / image.height)
  const renderedWidth = image.width * fitScale * safeZoom
  const renderedHeight = image.height * fitScale * safeZoom
  const maxX = Math.max(0, (renderedWidth - stage.width) / 2)
  const maxY = Math.max(0, (renderedHeight - stage.height) / 2)
  return {
    x: Math.min(maxX, Math.max(-maxX, offset.x)),
    y: Math.min(maxY, Math.max(-maxY, offset.y))
  }
}
