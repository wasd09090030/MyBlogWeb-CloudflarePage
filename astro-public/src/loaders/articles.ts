import type { Loader } from 'astro/loaders'

import { fetchAllArticles } from '../lib/blog-api.ts'
import { BLOG_API_BASE } from '../config/site.ts'

export function articleLoader(): Loader {
  return {
    name: 'blog-api-articles',
    async load({ store, logger, parseData }) {
      const articles = await fetchAllArticles({ apiBase: BLOG_API_BASE })
      store.clear()

      for (const article of articles) {
        const id = String(article.id)
        const data = await parseData({ id, data: article })
        store.set({ id, data })
      }

      logger.info(`Loaded ${articles.length} articles from ${BLOG_API_BASE}`)
    }
  }
}
