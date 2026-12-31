import type { Loader } from 'astro/loaders'

import { BLOG_API_BASE } from '../config/site.ts'
import { fetchDiaryEntries } from '../lib/diary-api.ts'

export function diaryLoader(): Loader {
  return {
    name: 'blog-api-diary',
    async load({ store, logger, parseData }) {
      const entries = await fetchDiaryEntries({ apiBase: BLOG_API_BASE })
      store.clear()

      for (const entry of entries) {
        const id = entry.entryDate
        const data = await parseData({ id, data: entry })
        store.set({ id, data })
      }

      logger.info(`Loaded ${entries.length} diary entries from ${BLOG_API_BASE}`)
    }
  }
}
