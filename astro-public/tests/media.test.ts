import assert from 'node:assert/strict'
import test from 'node:test'

import { resolveMediaUrl } from '../src/lib/media.ts'

test('resolves relative media URLs against the configured media origin', () => {
  assert.equal(resolveMediaUrl('/images/a.webp', 'https://wasd09090030.top/'), 'https://wasd09090030.top/images/a.webp')
  assert.equal(resolveMediaUrl('images/a.webp', 'https://wasd09090030.top'), 'https://wasd09090030.top/images/a.webp')
})

test('keeps absolute media URLs and handles empty values', () => {
  assert.equal(resolveMediaUrl('https://cfimg.wasd09090030.top/a.webp', 'https://wasd09090030.top'), 'https://cfimg.wasd09090030.top/a.webp')
  assert.equal(resolveMediaUrl('', 'https://wasd09090030.top'), '')
  assert.equal(resolveMediaUrl(null, 'https://wasd09090030.top'), '')
})
