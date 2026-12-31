import type { APIRoute } from 'astro'
import { getCollection } from 'astro:content'

import { buildArticlePath } from '../lib/article-routes.ts'

export const GET: APIRoute = async () => {
  const articles = await getCollection('articles')
  const redirects = articles
    .filter(entry => Boolean(entry.data.slug))
    .sort((a, b) => a.data.id - b.data.id)
    .map(entry => `/article/${entry.data.id} ${buildArticlePath(entry.data)} 301`)

  return new Response(`# Canonical article redirects\n${redirects.join('\n')}\n`, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8'
    }
  })
}
