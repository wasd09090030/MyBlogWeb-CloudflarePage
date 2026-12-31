export type SteamGame = {
  appid: number
  name: string
  headerUrl: string | null
  minutesTotal: number
  minutes2Weeks: number
  lastPlayedAt: string | null
  achievementsUnlocked: number | null
  achievementsTotal: number | null
}

export type SteamRankedGame = SteamGame & { share: number }

export type SteamRating = {
  score: number
  comment: string | null
}

export type SteamRatedGame = SteamGame & SteamRating

export type SteamFavoriteGame = SteamGame & { rating: SteamRating | null }

export type SteamRatingBucket = {
  key: string
  label: string
  count: number
}

export type SteamRatingData = {
  items: SteamRatedGame[]
  total: number
  average: number
  best: { name: string; score: number } | null
  distribution: SteamRatingBucket[]
  peakCount: number
}

export type SteamAchievement = {
  appid: number
  game: string
  apiName: string
  displayName: string
  description: string | null
  percent: number | null
  unlockedAt: string | null
  iconUrl: string | null
}

export type SteamWishlistItem = {
  appid: number
  name: string
  headerUrl: string | null
  addedAt: string
  daysWaiting: number
}

export type SteamCollectorData = {
  gameCount: number
  totalMinutes: number
  averageMinutes: number
  perfectCount: number
  recent: SteamGame[]
}

export type SteamProfile = {
  personaName: string
  avatarUrl: string | null
  profileUrl: string | null
  level: number | null
  gameCount: number
  totalMinutes: number
  minutes2Weeks: number
  achievementsUnlocked: number
  achievementsTotal: number
}

export type SteamShowcase = {
  type: 'favorite' | 'rating' | 'recent' | 'collector' | 'top-playtime' | 'completionist' | 'rarest-achievement' | 'wishlist'
  label: string
  span: number
  config: { limit?: number; sort?: 'total' | 'recent'; appid?: number; more?: boolean }
  empty: boolean
  total: number
  data: unknown
}

export type SteamOverview = {
  status: 'ok' | 'stale' | 'privacy_blocked' | 'unconfigured' | 'empty' | 'error'
  syncedAt: string | null
  stale: boolean
  profile: SteamProfile | null
  showcases: SteamShowcase[]
  freshnessWindowMinutes: number
}

export type SteamPlaytimePage = {
  games: SteamRankedGame[]
  totalMinutes: number
  total: number
  offset: number
  limit: number
}

export type SteamWishlistPage = {
  items: SteamWishlistItem[]
  total: number
  offset: number
  limit: number
}

export type SteamArtworkVariant = 'hero' | 'capsule' | 'poster'

const STEAM_CDN_ROOT = 'https://cdn.cloudflare.steamstatic.com/steam/apps'
const STEAM_ARTWORK_FILES: Record<SteamArtworkVariant, string> = {
  hero: 'library_hero.jpg',
  capsule: 'capsule_616x353.jpg',
  poster: 'library_600x900.jpg'
}
const STEAM_ARTWORK_CHAINS: Record<SteamArtworkVariant, Array<'hero' | 'capsule' | 'poster' | 'header'>> = {
  hero: ['hero', 'header'],
  capsule: ['capsule', 'header'],
  poster: ['poster', 'capsule', 'header']
}

const getSteamCdnArtwork = (appid: number, variant: 'hero' | 'capsule' | 'poster' | 'header'): string =>
  variant === 'header'
    ? `${STEAM_CDN_ROOT}/${appid}/header.jpg`
    : `${STEAM_CDN_ROOT}/${appid}/${STEAM_ARTWORK_FILES[variant]}`

export const getSteamArtworkCandidates = (
  appid: number | null | undefined,
  variant: SteamArtworkVariant,
  fallbackUrl?: string | null
): string[] => {
  const urls: string[] = []
  const id = Number(appid)
  if (Number.isSafeInteger(id) && id > 0) {
    urls.push(...STEAM_ARTWORK_CHAINS[variant].map(item => getSteamCdnArtwork(id, item)))
  }

  if (fallbackUrl) {
    try {
      const parsed = new URL(fallbackUrl)
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        const isSteamCdn = parsed.hostname === 'steamstatic.com' || parsed.hostname.endsWith('.steamstatic.com')
        if (isSteamCdn) {
          if (!urls.includes(parsed.href)) urls.push(parsed.href)
        } else {
          urls.unshift(parsed.href)
        }
      }
    } catch {
      // Ignore malformed fallback artwork URLs.
    }
  }

  return [...new Set(urls)]
}

export const formatSteamNumber = (value: number | null | undefined): string =>
  (Number(value) || 0).toLocaleString('en-US')

export const formatSteamHours = (minutes: number | null | undefined): string => {
  const value = Math.max(0, Number(minutes) || 0)
  const hours = value / 60
  if (hours >= 1000) return Math.round(hours).toLocaleString('en-US')
  return hours >= 100 ? String(Math.round(hours)) : hours.toFixed(1)
}

export const achievementsPercent = (
  unlocked: number | null | undefined,
  total: number | null | undefined
): number => {
  if (!total || total <= 0) return 0
  return Math.min(100, Math.round(((unlocked || 0) / total) * 100))
}

export const getSteamStoreUrl = (appid: number | null | undefined): string => {
  if (!appid || !Number.isInteger(appid) || appid <= 0) return ''
  return `https://store.steampowered.com/app/${appid}/`
}

export const relativeSteamTime = (value: string | null | undefined): string => {
  if (!value) return '未知'
  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) return '未知'
  const diff = Date.now() - timestamp
  if (diff < 60_000) return '刚刚'
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 60) return `${minutes} 分钟前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} 小时前`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days} 天前`
  return new Date(timestamp).toLocaleDateString('zh-CN')
}

export const formatRatingScore = (score: number): string => {
  const value = Number(score)
  return Number.isFinite(value) ? value.toFixed(1) : '0.0'
}

export const formatWishlistAddedOn = (value: string | null | undefined): string =>
  value ? value.slice(0, 10).replaceAll('-', '.') : '未知'
