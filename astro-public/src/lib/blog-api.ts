export type BlogApiArticleSummary = {
  id: number
  title?: string
  slug?: string | null
}

export type BlogArticleSnapshot = {
  id: number
  title: string
  slug: string | null
  coverImage: string | null
  coverImageAssetId: number | null
  coverImageAssetPublicId: string | null
  thumbnailUrl: string | null
  coverImageUrl: string | null
  category: string
  createdAt: string
  updatedAt: string
  tags: string[]
  aiSummary: string | null
  contentMarkdown: string
}

type ArticlePageResponse = {
  data?: unknown[]
  totalPages?: number
}

type FetchAllArticlesOptions = {
  apiBase: string
  fetchImpl?: typeof fetch
  concurrency?: number
}

const PAGE_SIZE = 100

const asRecord = (value: unknown): Record<string, unknown> => (
  value && typeof value === 'object' ? value as Record<string, unknown> : {}
)

const stringOrNull = (value: unknown): string | null => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed || null
}

const integerOrNull = (value: unknown): number | null => {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}

const parseTags = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.map(item => String(item).trim()).filter(Boolean)
  if (typeof value !== 'string' || !value.trim()) return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.map(item => String(item).trim()).filter(Boolean) : []
  } catch {
    return []
  }
}

const normalizeSummary = (value: unknown): BlogApiArticleSummary | null => {
  const record = asRecord(value)
  const id = integerOrNull(record.id)
  if (!id) return null
  return {
    id,
    title: stringOrNull(record.title) || undefined,
    slug: stringOrNull(record.slug)
  }
}

const normalizeArticle = (value: unknown): BlogArticleSnapshot => {
  const record = asRecord(value)
  const id = integerOrNull(record.id)
  if (!id) throw new Error('Blog API returned an article without a valid id')

  return {
    id,
    title: stringOrNull(record.title) || `Article ${id}`,
    slug: stringOrNull(record.slug),
    coverImage: stringOrNull(record.coverImage),
    coverImageAssetId: integerOrNull(record.coverImageAssetId),
    coverImageAssetPublicId: stringOrNull(record.coverImageAssetPublicId),
    thumbnailUrl: stringOrNull(record.thumbnailUrl),
    coverImageUrl: stringOrNull(record.coverImageUrl),
    category: stringOrNull(record.category) || 'other',
    createdAt: stringOrNull(record.createdAt) || '',
    updatedAt: stringOrNull(record.updatedAt) || '',
    tags: parseTags(record.tags),
    aiSummary: stringOrNull(record.aiSummary),
    contentMarkdown: stringOrNull(record.contentMarkdown) || ''
  }
}

const fetchJson = async (
  fetchImpl: typeof fetch,
  url: string
): Promise<unknown> => {
  const response = await fetchImpl(url)
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while fetching ${url}`)
  }
  return await response.json() as unknown
}

const mapWithConcurrency = async <T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> => {
  const results = new Array<R>(items.length)
  let nextIndex = 0

  const run = async () => {
    while (nextIndex < items.length) {
      const index = nextIndex
      nextIndex += 1
      results[index] = await worker(items[index])
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, run))
  return results
}

const fetchArticleSummaries = async (
  apiBase: string,
  fetchImpl: typeof fetch
): Promise<BlogApiArticleSummary[]> => {
  const firstPayload = await fetchJson(fetchImpl, `${apiBase}/articles?summary=true&page=1&limit=${PAGE_SIZE}`)
  if (Array.isArray(firstPayload)) {
    return firstPayload.map(normalizeSummary).filter((item): item is BlogApiArticleSummary => item !== null)
  }

  const firstPage = asRecord(firstPayload) as ArticlePageResponse
  const summaries = (firstPage.data || []).map(normalizeSummary).filter((item): item is BlogApiArticleSummary => item !== null)
  const totalPages = Number.isInteger(firstPage.totalPages) && (firstPage.totalPages || 0) > 1
    ? firstPage.totalPages!
    : 1

  for (let page = 2; page <= totalPages; page += 1) {
    const payload = await fetchJson(fetchImpl, `${apiBase}/articles?summary=true&page=${page}&limit=${PAGE_SIZE}`)
    const pageRecord = asRecord(payload) as ArticlePageResponse
    summaries.push(
      ...(pageRecord.data || [])
        .map(normalizeSummary)
        .filter((item): item is BlogApiArticleSummary => item !== null)
    )
  }

  return summaries
}

export async function fetchAllArticles(options: FetchAllArticlesOptions): Promise<BlogArticleSnapshot[]> {
  const fetchImpl = options.fetchImpl || fetch
  const apiBase = options.apiBase.replace(/\/$/, '')
  const concurrency = Math.max(1, options.concurrency || 8)
  const summaries = await fetchArticleSummaries(apiBase, fetchImpl)

  return await mapWithConcurrency(summaries, concurrency, async (summary) => {
    const payload = await fetchJson(fetchImpl, `${apiBase}/articles/${summary.id}`)
    return normalizeArticle(payload)
  })
}
