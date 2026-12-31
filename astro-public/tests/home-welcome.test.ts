import assert from 'node:assert/strict'
import test from 'node:test'

import { pickRandomArticle } from '../src/lib/home-welcome.ts'

test('returns null when there are no articles to explore', () => {
  assert.equal(pickRandomArticle([], null), null)
})

test('picks from the available article paths', () => {
  const selected = pickRandomArticle(['/article/a', '/article/b'], null, () => 0.7)
  assert.equal(selected, '/article/b')
})

test('avoids immediately repeating the previous random article when alternatives exist', () => {
  assert.equal(
    pickRandomArticle(['/article/a', '/article/b', '/article/c'], '/article/a', () => 0),
    '/article/b'
  )
})

test('allows the only article to be picked again', () => {
  assert.equal(pickRandomArticle(['/article/a'], '/article/a', () => 0), '/article/a')
})
