export type ArticleRouteRecord = {
  id: number
  slug?: string | null
}

export type ParsedArticleParam = {
  id: number
  slug: string
}

export const buildArticlePath = (article: ArticleRouteRecord): string => (
  article.slug?.trim()
    ? `/article/${article.id}-${article.slug.trim()}`
    : `/article/${article.id}`
)

export const parseArticleParam = (param: string): ParsedArticleParam | null => {
  const match = /^(\d+)(?:-(.+))?$/.exec(param)
  if (!match) return null
  return {
    id: Number(match[1]),
    slug: match[2] || ''
  }
}

export const formatArticleDate = (value?: string | null): string => {
  if (!value) return ''
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value)
  return match?.[1] || ''
}
