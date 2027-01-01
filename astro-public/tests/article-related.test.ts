import assert from 'node:assert/strict'
import test from 'node:test'

import { selectRelatedArticles } from '../src/lib/article-related.ts'

const article = (id: number, category: string, tags: string[], createdAt: string) => ({
  id,
  category,
  tags,
  createdAt,
  updatedAt: createdAt
})

test('selects related articles by shared category and tags without returning the current article', () => {
  const current = article(1, 'study', ['Astro', 'Cloudflare'], '2026-01-03')
  const candidates = [
    article(1, 'study', ['Astro'], '2026-01-05'),
    article(2, 'study', ['Cloudflare'], '2026-01-01'),
    article(3, 'game', ['Cloudflare', 'Astro'], '2026-01-02'),
    article(4, 'game', ['Steam'], '2026-01-04'),
    article(5, 'study', [], '2026-01-06')
  ]

  assert.deepEqual(
    selectRelatedArticles(current, candidates).map(item => item.id),
    [2, 3, 5]
  )
})

test('returns no recommendations when there is no category or tag overlap and respects the limit', () => {
  const current = article(10, 'resource', ['Writing'], '2026-02-01')
  assert.deepEqual(selectRelatedArticles(current, [
    article(11, 'game', ['Steam'], '2026-02-03'),
    article(12, 'work', ['Design'], '2026-02-02')
  ]), [])

  const candidates = Array.from({ length: 5 }, (_, index) => (
    article(index + 20, 'resource', ['Writing'], `2026-01-0${index + 1}`)
  ))
  assert.equal(selectRelatedArticles(current, candidates, 3).length, 3)
  assert.deepEqual(selectRelatedArticles(current, candidates, 0), [])
})
