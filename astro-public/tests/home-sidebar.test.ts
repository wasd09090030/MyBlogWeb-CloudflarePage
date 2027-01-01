import assert from 'node:assert/strict'
import test from 'node:test'

import { buildHomeSidebarSummary } from '../src/lib/home-sidebar.ts'

test('builds category counts, unique tag count, and recent month archives', () => {
  const summary = buildHomeSidebarSummary([
    { category: 'study', tags: ['Astro', '前端'], createdAt: '2026-08-04' },
    { category: 'study', tags: ['Astro', '笔记'], createdAt: '2026-08-01' },
    { category: 'game', tags: ['Steam'], createdAt: '2026-07-20' },
    { category: 'unknown', tags: ['其他'], createdAt: '' }
  ], 2)

  assert.equal(summary.articleCount, 4)
  assert.equal(summary.tagCount, 5)
  assert.deepEqual(
    summary.categories.map(category => [category.key, category.count, category.label]),
    [
      ['study', 2, '学习笔记'],
      ['game', 1, '游戏评测'],
      ['work', 0, '个人作品'],
      ['resource', 0, '资源分享']
    ]
  )
  assert.deepEqual(summary.monthArchives, [
    { key: '2026-08', label: '2026 年 8 月', count: 2, href: '/archive' },
    { key: '2026-07', label: '2026 年 7 月', count: 1, href: '/archive' }
  ])
})

test('returns empty, stable sidebar data when there are no articles', () => {
  const summary = buildHomeSidebarSummary([], 4)

  assert.equal(summary.articleCount, 0)
  assert.equal(summary.tagCount, 0)
  assert.deepEqual(summary.monthArchives, [])
  assert.equal(summary.categories.length, 4)
  assert.ok(summary.categories.every(category => category.count === 0))
})
