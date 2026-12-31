import type { BlogArticleSnapshot } from './blog-api.ts'
import { formatArticleDate } from './article-routes.ts'
import { resolveMediaUrl } from './media.ts'

const categoryLabels: Record<string, string> = {
  study: '学习',
  game: '游戏',
  work: '个人作品',
  resource: '资源分享',
  other: '其他'
}

export const getCategoryLabel = (category: string): string => categoryLabels[category] || '其他'

export const getArticleDescription = (
  article: Pick<BlogArticleSnapshot, 'title' | 'aiSummary'>,
  maxLength = 180
): string => {
  const summary = (article.aiSummary || '').replace(/\s+/g, ' ').trim()
  if (summary) return summary.length > maxLength ? `${summary.slice(0, maxLength).trimEnd()}…` : summary
  return `阅读《${article.title}》的完整内容。`
}

export const getArticleCoverUrl = (article: BlogArticleSnapshot, mediaOrigin: string): string => (
  resolveMediaUrl(
    article.coverImageUrl || article.thumbnailUrl || article.coverImage,
    mediaOrigin
  )
)

const toTimestamp = (value: string): number => {
  if (!value) return 0
  const normalized = value.trim().replace(' ', 'T').replace(/(\.\d{3})\d+/, '$1')
  const timestamp = Date.parse(normalized)
  return Number.isNaN(timestamp) ? 0 : timestamp
}

export const getArticleSortTimestamp = (
  article: Pick<BlogArticleSnapshot, 'createdAt' | 'updatedAt'>
): number => Math.max(toTimestamp(article.updatedAt), toTimestamp(article.createdAt))

export const toStructuredDate = (value: string): string | undefined => {
  const date = formatArticleDate(value)
  return date ? `${date}T00:00:00.000Z` : undefined
}
