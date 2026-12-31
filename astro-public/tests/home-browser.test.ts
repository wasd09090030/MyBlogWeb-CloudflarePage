import assert from 'node:assert/strict'
import test from 'node:test'

import {
  HOME_PAGE_SIZE,
  buildHomeQuery,
  getVisibleHomePage,
  matchesHomeArticle,
  normalizeHomeSearch,
  parseHomeQuery,
  tokenizeHomeSearch
} from '../src/lib/home-browser.ts'

test('normalizes and tokenizes search terms case-insensitively', () => {
  assert.equal(normalizeHomeSearch('  Astro   Cloudflare  '), 'Astro Cloudflare')
  assert.deepEqual(tokenizeHomeSearch('  Astro   Cloudflare '), ['astro', 'cloudflare'])
})

test('matches an article only when every search token is present', () => {
  const haystack = 'Astro cloudflare workers blog'
  assert.equal(matchesHomeArticle(haystack, tokenizeHomeSearch('astro workers')), true)
  assert.equal(matchesHomeArticle(haystack, tokenizeHomeSearch('astro vue')), false)
  assert.equal(matchesHomeArticle(haystack, []), true)
})

test('parses supported query values and falls back for invalid input', () => {
  const parsed = parseHomeQuery(new URLSearchParams('search=%20devflow%20&category=study&page=3&view=grid'))
  assert.deepEqual(parsed, { search: 'devflow', category: 'study', page: 3, view: 'grid' })
  assert.deepEqual(parseHomeQuery(new URLSearchParams('category=unknown&page=-2&view=tiles')), {
    search: '',
    category: '',
    page: 1,
    view: null
  })
})

test('builds a clean query string and omits defaults', () => {
  assert.equal(buildHomeQuery({ search: '', category: '', page: 1, view: null }), '')
  assert.equal(
    buildHomeQuery({ search: 'Astro 5', category: 'study', page: 2, view: 'list' }),
    '?search=Astro+5&category=study&page=2&view=list'
  )
})

test('clamps pagination to available pages', () => {
  const items = Array.from({ length: 17 }, (_, index) => index + 1)
  assert.equal(HOME_PAGE_SIZE, 8)
  assert.deepEqual(getVisibleHomePage(items, 2), {
    items: [9, 10, 11, 12, 13, 14, 15, 16],
    page: 2,
    totalPages: 3,
    start: 8,
    end: 16
  })
  assert.deepEqual(getVisibleHomePage(items, 99), {
    items: [17],
    page: 3,
    totalPages: 3,
    start: 16,
    end: 17
  })
  assert.deepEqual(getVisibleHomePage([], 4), {
    items: [],
    page: 1,
    totalPages: 1,
    start: 0,
    end: 0
  })
})
