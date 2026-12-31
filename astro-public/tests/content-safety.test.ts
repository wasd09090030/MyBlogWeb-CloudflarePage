import assert from 'node:assert/strict'
import test from 'node:test'

import { findActiveHtmlPatterns } from '../src/lib/content-safety.ts'

test('allows only the renderer-tagged, sandboxed WebEmbed iframe', () => {
  const safeEmbed = '<div class="content-embed" data-content-embed><iframe data-content-embed-frame src="https://player.bilibili.com/player.html?bvid=BV1woZjBaE9U" loading="lazy" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>'
  assert.deepEqual(findActiveHtmlPatterns(safeEmbed), [])
})

test('reports untrusted iframe, script and inline event handlers', () => {
  assert.deepEqual(findActiveHtmlPatterns('<iframe src="https://example.com"></iframe>'), ['iframe element'])
  assert.deepEqual(findActiveHtmlPatterns('<script>alert(1)</script>'), ['script element'])
  assert.deepEqual(findActiveHtmlPatterns('<img src="x" onerror="alert(1)">'), ['inline event handler'])
})
