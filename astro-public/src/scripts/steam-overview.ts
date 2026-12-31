import {
  achievementsPercent,
  formatRatingScore,
  formatSteamHours,
  formatSteamNumber,
  relativeSteamTime,
  type SteamAchievement,
  type SteamCollectorData,
  type SteamFavoriteGame,
  type SteamGame,
  type SteamOverview,
  type SteamProfile,
  type SteamRankedGame,
  type SteamRatingData,
  type SteamShowcase,
  type SteamWishlistItem
} from '../lib/steam-data.ts'
import {
  createCover,
  createSectionHeader,
  createStateNotice,
  createStoreLink,
  element,
  getApiBase,
  readApiJson,
  renderRankingList,
  renderRatingRows,
  renderRatingSummary,
  renderWishlistGrid,
  resolveSteamArtwork,
  safeHttpUrl
} from './steam-common.ts'

const DETAIL_PATHS: Partial<Record<string, string>> = {
  rating: '/games/ratings',
  'top-playtime': '/games/playtime',
  wishlist: '/games/wishlist'
}

const shownCount = (showcase: SteamShowcase): number => {
  if (showcase.type === 'rating') return (showcase.data as SteamRatingData | null)?.items?.length ?? 0
  if (showcase.type === 'top-playtime') return (showcase.data as { games?: SteamGame[] } | null)?.games?.length ?? 0
  if (showcase.type === 'wishlist') return Array.isArray(showcase.data) ? showcase.data.length : 0
  return 0
}

const getMoreTo = (showcase: SteamShowcase): string => {
  const path = DETAIL_PATHS[showcase.type]
  if (!path || showcase.config.more === false || showcase.total <= shownCount(showcase)) return ''
  if (showcase.type === 'top-playtime' && showcase.config.sort === 'recent') return `${path}?sort=recent`
  return path
}

const renderProfile = (profile: SteamProfile, overview: SteamOverview): HTMLElement => {
  const rail = element('section', 'steam-rail')
  rail.setAttribute('aria-label', 'Steam 档案概览')

  const identity = element('div', 'steam-rail__identity')
  const avatar = element('div', 'steam-avatar')
  const avatarUrl = safeHttpUrl(profile.avatarUrl)
  if (avatarUrl) {
    const image = element('img')
    image.src = avatarUrl
    image.alt = profile.personaName
    image.loading = 'lazy'
    image.decoding = 'async'
    image.referrerPolicy = 'no-referrer'
    image.addEventListener('error', () => avatar.replaceChildren(element('span', undefined, profile.personaName.charAt(0) || 'V')), { once: true })
    avatar.append(image)
  } else {
    avatar.append(element('span', undefined, profile.personaName.charAt(0) || 'V'))
  }

  const name = element('div', 'steam-rail__name')
  name.append(element('strong', undefined, profile.personaName))
  if (profile.level) name.append(element('span', 'steam-level', `LV ${profile.level}`))
  identity.append(avatar, name)

  const stats = element('ul', 'steam-rail__stats')
  const stat = (value: string, label: string) => {
    const item = element('li')
    item.append(element('strong', undefined, value), element('span', undefined, label))
    return item
  }
  const totalHours = formatSteamNumber(Math.round(profile.totalMinutes / 60))
  const achievementRate = achievementsPercent(profile.achievementsUnlocked, profile.achievementsTotal)
  stats.append(
    stat(formatSteamNumber(profile.gameCount), '游戏'),
    stat(`${totalHours} h`, '总时长'),
    stat(`${formatSteamHours(profile.minutes2Weeks)} h`, '近两周'),
    stat(formatSteamNumber(profile.achievementsUnlocked), `成就 · ${achievementRate}%`)
  )

  const end = element('div', 'steam-rail__end')
  if (overview.syncedAt) {
    const stale = overview.stale || overview.status === 'stale'
    const sync = element('span', `steam-sync${stale ? ' steam-sync--stale' : ''}`)
    sync.append(element('i'), element('span', undefined, `${stale ? '快照过期' : '已同步'} · ${relativeSteamTime(overview.syncedAt)}`))
    end.append(sync)
  }
  const profileLink = safeHttpUrl(profile.profileUrl)
  if (profileLink) {
    const link = element('a', 'steam-profile-link', '在 Steam 查看 ↗')
    link.href = profileLink
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    end.append(link)
  }

  rail.append(identity, stats, end)
  return rail
}

const renderFavorite = (game: SteamFavoriteGame, profile: SteamProfile): HTMLElement => {
  const section = element('section', 'steam-favorite')
  section.dataset.span = '12'
  section.setAttribute('aria-labelledby', 'steam-favorite-title')

  const artwork = resolveSteamArtwork(game, 'hero')
  if (artwork) {
    const background = element('div', 'steam-favorite__backdrop')
    background.setAttribute('aria-hidden', 'true')
    const image = element('img')
    image.src = artwork
    image.alt = ''
    image.loading = 'lazy'
    image.decoding = 'async'
    image.referrerPolicy = 'no-referrer'
    background.append(image)
    section.append(background)
  }

  const content = element('div', 'steam-favorite__content')
  content.append(element('p', 'steam-eyebrow', `All-time Favorite · 从 ${formatSteamNumber(profile.gameCount)} 款里选出的这一款`))
  const title = element('h2', 'steam-favorite__title', game.name)
  title.id = 'steam-favorite-title'
  content.append(title)

  const score = game.rating?.score
  const quote = game.rating?.comment || (game.achievementsTotal
    ? `累计 ${formatSteamHours(game.minutesTotal)} 小时，集齐 ${game.achievementsUnlocked ?? 0} / ${game.achievementsTotal} 个成就。`
    : `累计 ${formatSteamHours(game.minutesTotal)} 小时的存档留在这里。`)
  content.append(element('p', 'steam-favorite__quote', quote))

  const art = element('div', 'steam-favorite__art')
  art.append(createCover(game, 'capsule', true))
  if (score !== undefined && score !== null) {
    const medal = element('div', 'steam-medal')
    medal.setAttribute('aria-label', `我的评分 ${formatRatingScore(score)} 分，满分 10 分`)
    medal.append(element('strong', undefined, formatRatingScore(score)), element('span', undefined, '/ 10'))
    art.append(medal)
  }
  content.append(art)

  const stats = element('ul', 'steam-favorite__stats')
  const addStat = (value: string, label: string) => {
    const item = element('li')
    item.append(element('strong', undefined, value), element('span', undefined, label))
    stats.append(item)
  }
  addStat(`${formatSteamHours(game.minutesTotal)} h`, '总时长')
  addStat(game.achievementsTotal ? `${game.achievementsUnlocked ?? 0} / ${game.achievementsTotal}` : '—', '成就')
  addStat(`${formatSteamHours(game.minutes2Weeks)} h`, '近两周')
  addStat(game.achievementsTotal ? `${achievementsPercent(game.achievementsUnlocked, game.achievementsTotal)}%` : '—', '完成度')
  content.append(stats)

  const chips = element('div', 'steam-chips')
  const share = profile.totalMinutes > 0 ? (game.minutesTotal / profile.totalMinutes) * 100 : 0
  if (share > 0) chips.append(element('span', 'steam-chip steam-chip--hot', `占总时长 ${share >= 10 ? Math.round(share) : Math.round(share * 10) / 10}%`))
  if (game.achievementsTotal && game.achievementsUnlocked === game.achievementsTotal) chips.append(element('span', 'steam-chip', '全部成就已集齐'))
  if (game.lastPlayedAt) chips.append(element('span', 'steam-chip', `上次游玩 ${relativeSteamTime(game.lastPlayedAt)}`))
  if (chips.childElementCount > 0) content.append(chips)

  section.append(content)
  return section
}

const renderRatingShowcase = (showcase: SteamShowcase): HTMLElement => {
  const data = showcase.data as SteamRatingData
  const section = element('section', 'steam-card steam-card--rating')
  section.dataset.span = String(showcase.span || 12)
  section.append(createSectionHeader('我的评分', `已评 ${formatSteamNumber(data.total)} 款 · 平均 ${formatRatingScore(data.average)} 分`, getMoreTo(showcase)))
  const body = element('div', 'steam-rating-layout')
  body.append(renderRatingSummary(data), renderRatingRows(data.items || []))
  section.append(body)
  return section
}

const renderRecent = (games: SteamGame[]): HTMLElement => {
  const section = element('section', 'steam-recent')
  section.dataset.span = '12'
  const totalMinutes = games.reduce((sum, game) => sum + (Number(game.minutes2Weeks) || 0), 0)
  const longest = Math.max(1, ...games.map(game => Number(game.minutes2Weeks) || 0))

  const header = element('div', 'steam-recent__header')
  const heading = element('div')
  heading.append(
    element('p', 'steam-eyebrow', 'Now Playing'),
    element('h2', undefined, '最近在玩'),
    element('p', 'steam-recent__subtitle', `近 14 天有游玩的游戏，按时长排序 · 共 ${formatSteamHours(totalMinutes)} 小时`)
  )
  header.append(heading, element('span', 'steam-chip', `${games.length} 款在玩`))

  const rail = element('div', 'steam-recent__rail')
  games.forEach((game, index) => {
    const card = createStoreLink(game, `steam-play${index === 0 ? ' steam-play--lead' : ''}`)
    card.append(createCover(game, index === 0 ? 'hero' : 'poster', index === 0))
    card.append(element('span', 'steam-play__index', String(index + 1).padStart(2, '0')))

    const body = element('div', 'steam-play__body')
    body.append(element('h3', undefined, game.name))
    const hours = element('p', 'steam-play__hours')
    hours.append(element('strong', undefined, formatSteamHours(game.minutes2Weeks)), element('span', undefined, '小时 · 本周'))
    const progress = element('span', 'steam-progress')
    const fill = element('i')
    fill.style.width = `${Math.max(2, Math.round(((Number(game.minutes2Weeks) || 0) / longest) * 100))}%`
    progress.append(fill)
    const meta = element('p', 'steam-play__meta')
    meta.textContent = game.achievementsTotal
      ? `成就 ${game.achievementsUnlocked ?? 0} / ${game.achievementsTotal} · ${achievementsPercent(game.achievementsUnlocked, game.achievementsTotal)}%`
      : '无成就'
    body.append(hours, progress, meta)
    card.append(body)
    rail.append(card)
  })

  section.append(header, rail)
  return section
}

const renderCollector = (showcase: SteamShowcase): HTMLElement => {
  const data = showcase.data as SteamCollectorData
  const section = element('section', 'steam-card')
  section.dataset.span = String(showcase.span || 12)
  section.append(createSectionHeader('游戏收藏家', `最近入库 ${data.recent?.length ?? 0} 款`))

  const layout = element('div', 'steam-collector')
  const total = element('div', 'steam-collector__total')
  total.append(
    element('strong', undefined, formatSteamNumber(data.gameCount)),
    element('span', undefined, `款游戏 · ${formatSteamNumber(Math.round(data.totalMinutes / 60))} 小时`)
  )

  const main = element('div', 'steam-collector__main')
  const rows = element('div', 'steam-collector__rows')
  const row = (label: string, value: string) => {
    const item = element('div', 'steam-collector__row')
    item.append(element('span', undefined, label), element('strong', undefined, value))
    rows.append(item)
  }
  row('平均单款', `${formatSteamHours(data.averageMinutes)} 小时`)
  row('完美通关', `${formatSteamNumber(data.perfectCount)} 款`)
  row('近两周', `${formatSteamHours((data.recent || []).reduce((sum, game) => sum + game.minutes2Weeks, 0))} 小时`)

  const shelf = element('div', 'steam-shelf')
  for (const game of (data.recent || []).slice(0, 6)) {
    const link = createStoreLink(game, 'steam-shelf__item')
    link.title = game.name
    link.append(createCover(game, 'capsule'), element('span', 'steam-shelf__name', game.name))
    shelf.append(link)
  }
  main.append(rows, shelf)
  layout.append(total, main)
  section.append(layout)
  return section
}

const renderPlaytime = (showcase: SteamShowcase): HTMLElement => {
  const data = showcase.data as { games: SteamRankedGame[]; totalMinutes: number }
  const section = element('section', 'steam-card')
  section.dataset.span = String(showcase.span || 12)
  const meta = `Top ${data.games?.length ?? 0} · ${formatSteamNumber(Math.round(data.totalMinutes / 60))} 小时`
  section.append(createSectionHeader('游玩时长', meta, getMoreTo(showcase)))
  section.append(renderRankingList(data.games || []))
  return section
}

const renderCompletionist = (showcase: SteamShowcase, gameCount: number): HTMLElement => {
  const games = showcase.data as SteamGame[]
  const section = element('section', 'steam-card')
  section.dataset.span = String(showcase.span || 12)
  section.append(createSectionHeader('完美通关', `${games.length} 款 100%`))

  const list = element('div', 'steam-perfect-list')
  for (const game of games) {
    const row = createStoreLink(game, 'steam-perfect-row')
    row.append(createCover(game, 'capsule'))
    const body = element('div', 'steam-perfect-row__body')
    body.append(
      element('strong', undefined, game.name),
      element('span', undefined, `${game.achievementsUnlocked ?? 0} / ${game.achievementsTotal ?? 0} · ${formatSteamHours(game.minutesTotal)} 小时`)
    )
    row.append(body, element('strong', 'steam-perfect-row__percent', '100%'))
    list.append(row)
  }
  const foot = element('p', 'steam-card__foot', `共 ${games.length} 款 · 占库 ${gameCount > 0 ? Math.round((games.length / gameCount) * 100) : 0}%`)
  section.append(list, foot)
  return section
}

const renderRarest = (showcase: SteamShowcase): HTMLElement => {
  const achievements = showcase.data as SteamAchievement[]
  const section = element('section', 'steam-card')
  section.dataset.span = String(showcase.span || 12)
  section.append(createSectionHeader('最稀有成就', '按全球解锁率'))

  const list = element('div', 'steam-rarest')
  achievements.forEach((achievement, index) => {
    const card = element('article', `steam-rare${index === 0 ? ' steam-rare--lead' : ''}`)
    const top = element('div', 'steam-rare__top')
    const badge = element('div', 'steam-rare__badge')
    const icon = safeHttpUrl(achievement.iconUrl)
    if (icon) {
      const image = element('img')
      image.src = icon
      image.alt = `${achievement.displayName} 图标`
      image.loading = 'lazy'
      image.decoding = 'async'
      image.referrerPolicy = 'no-referrer'
      badge.append(image)
    } else {
      badge.append(element('span', undefined, '★'))
    }
    const meta = element('div', 'steam-rare__meta')
    meta.append(element('span', undefined, achievement.game), element('h3', undefined, achievement.displayName))
    top.append(badge, meta)

    const description = element('p', 'steam-rare__description', achievement.description || '这个成就只有很少的玩家拿到。')
    const rarity = element('div', 'steam-rarity')
    const track = element('span', 'steam-rarity__track')
    const fill = element('i')
    fill.style.width = `${Math.max(3, Math.min(100, achievement.percent ?? 0))}%`
    track.append(fill)
    const percent = typeof achievement.percent === 'number' ? `${achievement.percent.toFixed(1)}%` : '—'
    rarity.append(track, element('span', 'steam-rarity__value', `${percent} 解锁`))
    card.append(top, description, rarity)
    list.append(card)
  })
  section.append(list)
  return section
}

const renderWishlist = (showcase: SteamShowcase): HTMLElement => {
  const items = showcase.data as SteamWishlistItem[]
  const section = element('section', 'steam-card')
  section.dataset.span = String(showcase.span || 12)
  const longest = Math.max(0, ...items.map(item => item.daysWaiting))
  section.append(createSectionHeader('愿望单', `${items.length} 款 · 最久等了 ${formatSteamNumber(longest)} 天`, getMoreTo(showcase)))
  section.append(renderWishlistGrid(items, 'preview'))
  return section
}

const renderShowcase = (showcase: SteamShowcase, profile: SteamProfile): HTMLElement | null => {
  switch (showcase.type) {
    case 'favorite': return renderFavorite(showcase.data as SteamFavoriteGame, profile)
    case 'rating': return renderRatingShowcase(showcase)
    case 'recent': return renderRecent(showcase.data as SteamGame[])
    case 'collector': return renderCollector(showcase)
    case 'top-playtime': return renderPlaytime(showcase)
    case 'completionist': return renderCompletionist(showcase, profile.gameCount)
    case 'rarest-achievement': return renderRarest(showcase)
    case 'wishlist': return renderWishlist(showcase)
    default: return null
  }
}

const initOverview = (root: HTMLElement) => {
  const base = getApiBase(root)
  const loading = root.querySelector<HTMLElement>('[data-steam-loading]')
  const state = root.querySelector<HTMLElement>('[data-steam-state]')
  const content = root.querySelector<HTMLElement>('[data-steam-content]')
  const profileContainer = root.querySelector<HTMLElement>('[data-steam-profile]')
  const showcaseContainer = root.querySelector<HTMLElement>('[data-steam-showcases]')
  const provenance = root.querySelector<HTMLElement>('[data-steam-provenance]')
  if (!state || !content || !profileContainer || !showcaseContainer) return

  const showNotice = (kind: 'empty' | 'privacy' | 'unconfigured' | 'error') => {
    state.replaceChildren(createStateNotice(kind, () => { void load() }))
    state.hidden = false
    content.hidden = true
  }

  const load = async () => {
    if (loading) loading.hidden = false
    state.hidden = true
    content.hidden = true
    try {
      const overview = await readApiJson<SteamOverview>(base, '/steam/overview')
      if (loading) loading.hidden = true
      if (overview.status === 'privacy_blocked') return showNotice('privacy')
      if (overview.status === 'unconfigured') return showNotice('unconfigured')
      if (overview.status === 'error') return showNotice('error')
      if (overview.status === 'empty') return showNotice('empty')

      const profile = overview.profile
      const showcases = (overview.showcases || []).filter(showcase => !showcase.empty)
      if (!profile || showcases.length === 0) return showNotice('empty')

      profileContainer.replaceChildren(renderProfile(profile, overview))
      showcaseContainer.replaceChildren()
      for (const showcase of showcases) {
        const node = renderShowcase(showcase, profile)
        if (node) showcaseContainer.append(node)
      }
      if (provenance) {
        const pieces = ['数据来源 · Steam Web API', '每天 05:00 自动同步一次，页面只读快照']
        if (overview.syncedAt) pieces.push(`最后成功同步 ${relativeSteamTime(overview.syncedAt)}`)
        provenance.textContent = pieces.join(' · ')
      }
      content.hidden = false
    } catch {
      if (loading) loading.hidden = true
      showNotice('error')
    }
  }

  void load()
}

const root = document.querySelector<HTMLElement>('[data-steam-overview]')
if (root) initOverview(root)
