export const HOME_PAGE_SIZE = 8
export const HOME_CATEGORIES = ['study', 'game', 'work', 'resource'] as const

export type HomeCategory = typeof HOME_CATEGORIES[number] | ''
export type HomeViewMode = 'list' | 'grid' | null

export interface HomeBrowseState {
  search: string
  category: HomeCategory
  page: number
  view: HomeViewMode
}

export interface HomePageSlice<T> {
  items: T[]
  page: number
  totalPages: number
  start: number
  end: number
}

export const normalizeHomeSearch = (value: unknown): string =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''

export const tokenizeHomeSearch = (value: unknown): string[] => {
  const normalized = normalizeHomeSearch(value).toLowerCase()
  return normalized ? normalized.split(' ') : []
}

export const matchesHomeArticle = (searchText: string, tokens: readonly string[]): boolean => {
  if (tokens.length === 0) return true
  const haystack = searchText.toLowerCase()
  return tokens.every(token => haystack.includes(token))
}

const normalizeCategory = (value: unknown): HomeCategory => {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return (HOME_CATEGORIES as readonly string[]).includes(normalized)
    ? normalized as HomeCategory
    : ''
}

const normalizePage = (value: unknown): number => {
  const parsed = typeof value === 'string' ? Number.parseInt(value, 10) : Number.NaN
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1
}

export const parseHomeQuery = (params: Pick<URLSearchParams, 'get'>): HomeBrowseState => {
  const viewValue = params.get('view')?.trim().toLowerCase()
  return {
    search: normalizeHomeSearch(params.get('search')),
    category: normalizeCategory(params.get('category')),
    page: normalizePage(params.get('page')),
    view: viewValue === 'list' || viewValue === 'grid' ? viewValue : null
  }
}

export const buildHomeQuery = (state: HomeBrowseState): string => {
  const params = new URLSearchParams()
  const search = normalizeHomeSearch(state.search)
  if (search) params.set('search', search)
  if (state.category) params.set('category', state.category)
  if (state.page > 1) params.set('page', String(state.page))
  if (state.view) params.set('view', state.view)
  const query = params.toString()
  return query ? `?${query}` : ''
}

export const getVisibleHomePage = <T>(
  items: readonly T[],
  requestedPage: number,
  pageSize = HOME_PAGE_SIZE
): HomePageSlice<T> => {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))
  const page = Math.min(totalPages, Math.max(1, Number.isFinite(requestedPage) ? Math.trunc(requestedPage) : 1))
  const start = (page - 1) * pageSize
  const pageItems = items.slice(start, start + pageSize)
  return {
    items: pageItems,
    page,
    totalPages,
    start,
    end: start + pageItems.length
  }
}
