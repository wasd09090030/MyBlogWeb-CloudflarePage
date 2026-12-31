export type GalleryImage = {
  id: number
  thumbnailUrl?: string | null
  heroUrl?: string | null
  lightboxUrl?: string | null
  imageWidth?: number | null
  imageHeight?: number | null
  tag?: string | null
  createdAt?: string | null
}

export type GalleryHeroConfiguration = {
  isConfigured: boolean
  sections: {
    fade: GalleryImage[]
    accordion: GalleryImage[]
    coverflow: GalleryImage[]
    preview: GalleryImage[]
  }
}

export type GalleryMonthGroup<T extends GalleryImage = GalleryImage> = {
  key: string
  label: string
  items: T[]
}

const UNKNOWN_MONTH = 'unknown'

export const normalizeGalleryTag = (value: unknown): string =>
  typeof value === 'string' ? value.trim().toLowerCase() : ''

export const getGalleryTimestamp = (image: GalleryImage | null | undefined): number => {
  const value = image?.createdAt
  if (!value) return 0

  const trimmed = value.trim()
  if (!trimmed) return 0
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
    const timestamp = Date.parse(trimmed)
    return Number.isFinite(timestamp) ? timestamp : 0
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?)?/.exec(trimmed)
  if (!match) return 0

  const milliseconds = (match[7] || '').slice(0, 3).padEnd(3, '0')
  const timestamp = Date.parse(
    `${match[1]}-${match[2]}-${match[3]}T${match[4] || '00'}:${match[5] || '00'}:${match[6] || '00'}.${milliseconds}Z`
  )
  return Number.isFinite(timestamp) ? timestamp : 0
}

const getMonthKey = (timestamp: number): string => {
  if (!timestamp) return UNKNOWN_MONTH
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return UNKNOWN_MONTH
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

const getMonthLabel = (monthKey: string): string => {
  if (monthKey === UNKNOWN_MONTH) return '未归档'
  const [year, month] = monthKey.split('-')
  return year && month ? `${year}年${Number(month)}月` : '未归档'
}

export const groupGalleryByMonth = <T extends GalleryImage>(images: T[]): GalleryMonthGroup<T>[] => {
  const groups = new Map<string, GalleryMonthGroup<T>>()
  const sorted = [...images].sort((a, b) => getGalleryTimestamp(b) - getGalleryTimestamp(a))

  for (const image of sorted) {
    const key = getMonthKey(getGalleryTimestamp(image))
    const existing = groups.get(key)
    if (existing) {
      existing.items.push(image)
    } else {
      groups.set(key, { key, label: getMonthLabel(key), items: [image] })
    }
  }

  return [...groups.values()].sort((a, b) => {
    if (a.key === UNKNOWN_MONTH && b.key !== UNKNOWN_MONTH) return 1
    if (a.key !== UNKNOWN_MONTH && b.key === UNKNOWN_MONTH) return -1
    return b.key.localeCompare(a.key)
  })
}
