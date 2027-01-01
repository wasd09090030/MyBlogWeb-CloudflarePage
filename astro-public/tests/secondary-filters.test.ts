import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildArchiveQuery,
  buildDiaryQuery,
  filterDiaryEntries,
  filterEntriesByTag,
  getDiaryMonthsForYear,
  getTagFrequencyWeight,
  parseArchiveQuery,
  parseDiaryQuery
} from '../src/lib/secondary-filters.ts'

test('parses and builds archive tag query state safely', () => {
  assert.equal(parseArchiveQuery(new URLSearchParams('tag=%20Astro%20')), 'Astro')
  assert.equal(parseArchiveQuery(new URLSearchParams('tag=%20%20')), '')
  assert.equal(buildArchiveQuery('Astro Cloud'), '?tag=Astro+Cloud')
  assert.equal(buildArchiveQuery(''), '')
})

test('filters archive entries by exact tag and derives a bounded tag weight', () => {
  const entries = [
    { id: 1, tags: ['Astro', 'Cloudflare'] },
    { id: 2, tags: ['Vue'] },
    { id: 3, tags: [] }
  ]
  assert.deepEqual(filterEntriesByTag(entries, 'Astro').map(entry => entry.id), [1])
  assert.equal(filterEntriesByTag(entries, '').length, 3)
  assert.equal(getTagFrequencyWeight(0, 10), 0)
  assert.equal(getTagFrequencyWeight(10, 10), 1)
  assert.ok(getTagFrequencyWeight(4, 10) < getTagFrequencyWeight(9, 10))
})

test('parses diary year and month filters with invalid values removed', () => {
  assert.deepEqual(parseDiaryQuery(new URLSearchParams('year=2026&month=3')), { year: '2026', month: '3' })
  assert.deepEqual(parseDiaryQuery(new URLSearchParams('year=2026&month=13')), { year: '2026', month: '' })
  assert.deepEqual(parseDiaryQuery(new URLSearchParams('month=4')), { year: '', month: '' })
  assert.deepEqual(parseDiaryQuery(new URLSearchParams('year=abc&month=4')), { year: '', month: '' })
})

test('builds diary queries and filters entries by year and month', () => {
  assert.equal(buildDiaryQuery({ year: '', month: '' }), '')
  assert.equal(buildDiaryQuery({ year: '2026', month: '' }), '?year=2026')
  assert.equal(buildDiaryQuery({ year: '2026', month: '3' }), '?year=2026&month=3')

  const entries = [
    { id: 1, entryDate: '2026-03-02' },
    { id: 2, entryDate: '2026-04-01' },
    { id: 3, entryDate: '2025-03-08' }
  ]
  assert.deepEqual(filterDiaryEntries(entries, { year: '2026', month: '3' }).map(entry => entry.id), [1])
  assert.deepEqual(filterDiaryEntries(entries, { year: '2026', month: '' }).map(entry => entry.id), [1, 2])
  assert.deepEqual(getDiaryMonthsForYear(entries, '2026'), ['3', '4'])
})
