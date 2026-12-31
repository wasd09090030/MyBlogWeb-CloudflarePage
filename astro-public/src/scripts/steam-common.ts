import {
  formatRatingScore,
  formatSteamHours,
  formatSteamNumber,
  formatWishlistAddedOn,
  getSteamArtworkCandidates,
  getSteamStoreUrl,
  type SteamGame,
  type SteamRankedGame,
  type SteamRatedGame,
  type SteamRatingData,
  type SteamWishlistItem
} from '../lib/steam-data.ts'

export type SteamNoticeKind = 'empty' | 'privacy' | 'unconfigured' | 'error'

export const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

export const getApiBase = (root: HTMLElement): string =>
  (root.dataset.apiBase || '/api').replace(/\/$/, '')

export const readApiJson = async <T>(base: string, path: string): Promise<T> => {
  const response = await fetch(`${base}${path}`, { headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return await response.json() as T
}

export const safeHttpUrl = (value: string | null | undefined): string => {
  if (!value) return ''
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : ''
  } catch {
    return ''
  }
}

export const resolveSteamArtwork = (
  game: Pick<SteamGame, 'appid' | 'headerUrl'>,
  variant: 'hero' | 'capsule' | 'poster' = 'capsule'
): string => getSteamArtworkCandidates(game.appid, variant, game.headerUrl)[0] || ''

export const createCover = (
  game: Pick<SteamGame, 'appid' | 'name' | 'headerUrl'>,
  variant: 'capsule' | 'poster' | 'hero' = 'capsule',
  eager = false
): HTMLDivElement => {
  const cover = element('div', `steam-cover steam-cover--${variant}`)
  const candidates = getSteamArtworkCandidates(game.appid, variant, game.headerUrl)
  let candidateIndex = 0
  const fallback = () => {
    const letter = (game.name || '?').trim().charAt(0).toUpperCase() || '?'
    cover.replaceChildren(element('span', 'steam-cover__fallback', letter))
  }

  if (candidates.length === 0) {
    fallback()
    return cover
  }

  const image = element('img')
  const handleError = () => {
    candidateIndex += 1
    const next = candidates[candidateIndex]
    if (next) image.src = next
    else {
      image.removeEventListener('error', handleError)
      fallback()
    }
  }
  image.src = candidates[0]!
  image.alt = game.name || 'Steam 游戏封面'
  image.loading = eager ? 'eager' : 'lazy'
  image.decoding = 'async'
  image.referrerPolicy = 'no-referrer'
  if (eager) image.fetchPriority = 'high'
  image.addEventListener('error', handleError)
  cover.append(image)
  return cover
}

export const createStoreLink = (
  game: Pick<SteamGame, 'appid'>,
  className: string
): HTMLAnchorElement | HTMLDivElement => {
  const url = getSteamStoreUrl(game.appid)
  if (!url) return element('div', className)
  const link = element('a', className)
  link.href = url
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  return link
}

export const createSectionHeader = (
  title: string,
  meta = '',
  moreTo = ''
): HTMLDivElement => {
  const header = element('div', 'steam-section-header')
  const titleWrap = element('div', 'steam-section-header__title')
  titleWrap.append(element('h2', undefined, title))
  if (meta) titleWrap.append(element('span', undefined, meta))
  header.append(titleWrap)
  if (moreTo) {
    const more = element('a', 'steam-more-link', '查看全部 →')
    more.href = moreTo
    header.append(more)
  }
  return header
}

export const createStateNotice = (
  kind: SteamNoticeKind,
  onRetry?: () => void
): HTMLDivElement => {
  const copy = kind === 'privacy'
    ? {
        title: '数据因隐私设置不可读',
        body: 'Steam「游戏详情」当前为私密状态，接口无法返回库信息。把隐私设置改为公开后，下一轮同步会自动恢复。'
      }
    : kind === 'unconfigured'
      ? { title: '还没有接入 Steam', body: '站长尚未配置 Steam 凭证，这里暂时没有数据。' }
      : kind === 'error'
        ? { title: '这次没取到最新快照', body: '接口暂时不可用，可以稍后重试。' }
        : { title: '还没有可展示的游戏数据', body: 'Steam 账号里暂时没有游玩记录，或资料尚未公开。' }

  const notice = element('div', `steam-notice steam-notice--${kind}`)
  notice.setAttribute('role', 'status')
  const content = element('div')
  content.append(element('h2', undefined, copy.title), element('p', undefined, copy.body))

  if (kind === 'privacy') {
    const link = element('a', 'steam-notice__link', '打开 Steam 隐私设置')
    link.href = 'https://steamcommunity.com/my/edit/settings'
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    content.append(link)
  }
  if (kind === 'error' && onRetry) {
    const button = element('button', 'steam-retry', '重新加载')
    button.type = 'button'
    button.addEventListener('click', onRetry)
    content.append(button)
  }

  notice.append(content)
  return notice
}

export const renderRatingSummary = (data: SteamRatingData): HTMLElement => {
  const aside = element('aside', 'steam-rating-summary')
  const peak = element('div', 'steam-rating-summary__peak')
  const score = element('strong', undefined, formatRatingScore(data.best?.score ?? 0))
  score.append(element('span', undefined, ' / 10'))
  peak.append(element('span', 'steam-rating-summary__label', '最高分'), score)
  if (data.best?.name) peak.append(element('span', 'steam-rating-summary__game', data.best.name))

  const histogram = element('div', 'steam-histogram')
  const peakCount = Math.max(1, Number(data.peakCount) || 1)
  for (const bucket of data.distribution || []) {
    const row = element('div', 'steam-histogram__row')
    const track = element('span', 'steam-histogram__track')
    const fill = element('i')
    fill.style.width = `${Math.max(0, Math.min(100, Math.round((bucket.count / peakCount) * 100)))}%`
    track.append(fill)
    row.append(
      element('span', 'steam-histogram__label', bucket.label),
      track,
      element('span', 'steam-histogram__count', formatSteamNumber(bucket.count))
    )
    histogram.append(row)
  }

  aside.append(peak, histogram)
  return aside
}

export const renderRatingRows = (items: SteamRatedGame[]): HTMLElement => {
  const list = element('ol', 'steam-rating-list')
  for (const item of items) {
    const tier = item.score >= 9 ? 'top' : item.score >= 8 ? 'good' : 'mid'
    const row = element('li', 'steam-rating-row')
    row.dataset.tier = tier
    row.append(createCover(item, 'capsule'))

    const body = element('div', 'steam-rating-row__body')
    body.append(element('strong', undefined, item.name))
    const fallback = `${formatSteamHours(item.minutesTotal)} 小时 · 还没有写过短评`
    body.append(element('span', undefined, item.comment || fallback))

    const scale = element('div', 'steam-rating-scale')
    scale.setAttribute('aria-label', `${formatRatingScore(item.score)} 分，满分 10 分`)
    const lit = Math.max(0, Math.min(10, Math.round(item.score)))
    for (let index = 1; index <= 10; index += 1) {
      const cell = element('i', index <= lit ? 'is-on' : undefined)
      scale.append(cell)
    }
    row.append(body, scale, element('strong', 'steam-rating-row__score', formatRatingScore(item.score)))
    list.append(row)
  }
  return list
}

export const renderRankingList = (games: SteamRankedGame[]): HTMLElement => {
  const list = element('div', 'steam-ranking')
  const maximum = Math.max(1, ...games.map(game => Number(game.minutesTotal) || 0))
  games.forEach((game, index) => {
    const row = createStoreLink(game, 'steam-rank')
    row.append(element('span', 'steam-rank__number', String(index + 1).padStart(2, '0')))
    row.append(createCover(game, 'poster'))

    const body = element('div', 'steam-rank__body')
    const nameRow = element('div', 'steam-rank__name')
    nameRow.append(element('strong', undefined, game.name))
    if (Number.isFinite(game.share) && game.share > 0) {
      nameRow.append(element('span', undefined, `${Math.round(game.share * 100)}%`))
    }
    const track = element('span', 'steam-rank__track')
    const fill = element('i')
    fill.style.width = `${Math.max(2, Math.round(((Number(game.minutesTotal) || 0) / maximum) * 100))}%`
    track.append(fill)
    body.append(nameRow, track)

    const hours = element('span', 'steam-rank__hours')
    hours.append(element('strong', undefined, formatSteamHours(game.minutesTotal)), element('small', undefined, '小时'))
    row.append(body, hours)
    list.append(row)
  })
  return list
}

export const renderWishlistGrid = (
  items: SteamWishlistItem[],
  variant: 'preview' | 'detail' = 'preview'
): HTMLElement => {
  const grid = element('div', `steam-wishlist steam-wishlist--${variant}`)
  for (const item of items) {
    const card = createStoreLink(item, 'steam-wish')
    card.append(createCover(item, 'capsule'))
    card.append(element('span', 'steam-wish__wait', `等了 ${formatSteamNumber(item.daysWaiting)} 天`))
    const body = element('div', 'steam-wish__body')
    body.append(
      element('h3', 'steam-wish__name', item.name),
      element('span', 'steam-wish__date', `${formatWishlistAddedOn(item.addedAt)} 加入`)
    )
    card.append(body)
    grid.append(card)
  }
  return grid
}
