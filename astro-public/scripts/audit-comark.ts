import { renderArticleMarkdown } from '../src/lib/article-renderer.ts'
import { findActiveHtmlPatterns } from '../src/lib/content-safety.ts'

type ArticleSummary = {
  id: number
  title?: string
}

type ArticlePage = {
  data?: ArticleSummary[]
  total?: number
  totalPages?: number
}

type ArticleDetail = ArticleSummary & {
  contentMarkdown?: string | null
}

const apiBase = (process.env.BLOG_API_BASE || 'https://wasd09090030.top/api').replace(/\/$/, '')
const concurrency = 8

const fetchJson = async <T>(url: string): Promise<T> => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status} while fetching ${url}`)
  return await response.json() as T
}

const fetchArticleSummaries = async (): Promise<ArticleSummary[]> => {
  const firstPage = await fetchJson<ArticlePage | ArticleSummary[]>(`${apiBase}/articles?summary=true&page=1&limit=100`)
  if (Array.isArray(firstPage)) return firstPage

  const articles = [...(firstPage.data || [])]
  const totalPages = firstPage.totalPages || 1
  for (let page = 2; page <= totalPages; page += 1) {
    const nextPage = await fetchJson<ArticlePage>(`${apiBase}/articles?summary=true&page=${page}&limit=100`)
    articles.push(...(nextPage.data || []))
  }
  return articles
}

const mapWithConcurrency = async <T, R>(
  items: T[],
  limit: number,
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

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run))
  return results
}

const countDirectives = (markdown: string): Map<string, number> => {
  const counts = new Map<string, number>()
  for (const match of markdown.matchAll(/^\s*::([a-zA-Z][\w-]*)/gm)) {
    const name = match[1].toLowerCase()
    counts.set(name, (counts.get(name) || 0) + 1)
  }
  return counts
}

const summaries = await fetchArticleSummaries()
const details = await mapWithConcurrency(summaries, concurrency, async (summary) => (
  await fetchJson<ArticleDetail>(`${apiBase}/articles/${summary.id}`)
))

const directiveCounts = new Map<string, number>()
const warningCounts = new Map<string, number>()
const warningArticles: Array<{ id: number; title: string; warning: string }> = []
const failures: Array<{ id: number; title: string; error: string }> = []
const activeHtmlFindings: Array<{ id: number; title: string; pattern: string }> = []
let mermaidArticles = 0
let renderedCharacters = 0
const startedAt = performance.now()

for (const article of details) {
  const markdown = article.contentMarkdown?.trim() || ''
  if (/^```mermaid\b/m.test(markdown)) mermaidArticles += 1

  for (const [name, count] of countDirectives(markdown)) {
    directiveCounts.set(name, (directiveCounts.get(name) || 0) + count)
  }

  try {
    const result = await renderArticleMarkdown(markdown)
    renderedCharacters += result.html.length
    for (const pattern of findActiveHtmlPatterns(result.html)) {
      activeHtmlFindings.push({
        id: article.id,
        title: article.title || '(untitled)',
        pattern
      })
    }
    for (const warning of result.warnings) {
      warningCounts.set(warning, (warningCounts.get(warning) || 0) + 1)
      warningArticles.push({
        id: article.id,
        title: article.title || '(untitled)',
        warning
      })
    }
  } catch (error) {
    failures.push({
      id: article.id,
      title: article.title || '(untitled)',
      error: error instanceof Error ? error.message : String(error)
    })
  }
}

const report = {
  apiBase,
  articleCount: details.length,
  mermaidArticles,
  renderedCharacters,
  durationMs: Math.round(performance.now() - startedAt),
  directiveCounts: Object.fromEntries([...directiveCounts.entries()].sort((a, b) => b[1] - a[1])),
  warnings: [...warningCounts.entries()].map(([warning, count]) => ({ warning, count })),
  warningArticles,
  activeHtmlFindings,
  failures
}

console.log(JSON.stringify(report, null, 2))

if (failures.length > 0 || activeHtmlFindings.length > 0 || (process.argv.includes('--strict') && warningCounts.size > 0)) {
  process.exitCode = 1
}
