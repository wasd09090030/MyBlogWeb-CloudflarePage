import assert from 'node:assert/strict'
import test from 'node:test'

import { buildArticlePath, formatArticleDate, parseArticleParam } from '../src/lib/article-routes.ts'

test('builds the canonical article path with and without a slug', () => {
  assert.equal(buildArticlePath({ id: 100, slug: 'docx-mcp' }), '/article/100-docx-mcp')
  assert.equal(buildArticlePath({ id: 101, slug: null }), '/article/101')
})

test('parses the dynamic article route param', () => {
  assert.deepEqual(parseArticleParam('100-docx-mcp'), { id: 100, slug: 'docx-mcp' })
  assert.deepEqual(parseArticleParam('101'), { id: 101, slug: '' })
  assert.equal(parseArticleParam('invalid'), null)
})

test('formats database and ISO dates deterministically', () => {
  assert.equal(formatArticleDate('2026-05-20 05:46:58.1014451'), '2026-05-20')
  assert.equal(formatArticleDate('2026-08-04T05:57:09.265Z'), '2026-08-04')
  assert.equal(formatArticleDate(null), '')
})
