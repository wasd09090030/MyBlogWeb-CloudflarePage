import assert from 'node:assert/strict'
import test from 'node:test'

import { resolvePublicApiBase } from '../src/config/site.ts'

test('uses the same-origin /api base by default for browser API calls', () => {
  assert.equal(resolvePublicApiBase(''), '/api')
  assert.equal(resolvePublicApiBase(undefined), '/api')
})

test('trims a trailing slash from a configured public API base', () => {
  assert.equal(resolvePublicApiBase('https://example.test/api/'), 'https://example.test/api')
  assert.equal(resolvePublicApiBase('/api/'), '/api')
})
