import { formatArticleDate } from './article-routes.ts'
import { HOME_CATEGORIES } from './home-browser.ts'

export interface HomeSidebarArticle {
  category: string
  tags: string[]
  createdAt?: string | null
  updatedAt?: string | null
}

export interface HomeSidebarCategory {
  key: string
  label: string
  count: number
}

export interface HomeSidebarMonth {
  key: string
  label: string
  count: number
  href: string
}

export interface HomeSidebarSummary {
  articleCount: number
  tagCount: number
  categories: HomeSidebarCategory[]
  monthArchives: HomeSidebarMonth[]
}

const CATEGORY_LABELS: Record<string, string> = {
  study: '学习笔记',
  game: '游戏评测',
  work: '个人作品',
  resource: '资源分享'
}

export const buildHomeSidebarSummary = (
  articles: readonly HomeSidebarArticle[],
  archiveLimit = 5
): HomeSidebarSummary => {
  const categoryCounts = new Map<string, number>(HOME_CATEGORIES.map(key => [key, 0]))
  const monthCounts = new Map<string, number>()
  const tags = new Set<string>()

  for (const article of articles) {
    const category = article.category.trim().toLowerCase()
    if (categoryCounts.has(category)) {
      categoryCounts.set(category, (categoryCounts.get(category) || 0) + 1)
    }

    for (const tag of article.tags) {
      const normalized = tag.trim()
      if (normalized) tags.add(normalized)
    }

    const date = formatArticleDate(article.createdAt || article.updatedAt)
    if (!date) continue
    const key = date.slice(0, 7)
    monthCounts.set(key, (monthCounts.get(key) || 0) + 1)
  }

  const monthArchives = [...monthCounts.entries()]
    .sort(([left], [right]) => right.localeCompare(left))
    .slice(0, Math.max(0, archiveLimit))
    .map(([key, count]) => ({
      key,
      label: `${key.slice(0, 4)} 年 ${Number(key.slice(5, 7))} 月`,
      count,
      href: '/archive'
    }))

  return {
    articleCount: articles.length,
    tagCount: tags.size,
    categories: HOME_CATEGORIES.map(key => ({
      key,
      label: CATEGORY_LABELS[key] || key,
      count: categoryCounts.get(key) || 0
    })),
    monthArchives
  }
}
