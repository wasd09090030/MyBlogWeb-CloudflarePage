import { getCollection } from 'astro:content'

import { buildArticlePath } from '../lib/article-routes.ts'

export async function GET(): Promise<Response> {
  const articles = await getCollection('articles')
  const entries = articles.map(({ data }) => ({
    href: buildArticlePath(data),
    text: [
      data.title,
      data.aiSummary || '',
      data.category,
      ...data.tags,
      data.contentMarkdown
    ].join(' ').replace(/\s+/g, ' ').toLowerCase()
  }))

  return new Response(JSON.stringify({ entries }), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600'
    }
  })
}
