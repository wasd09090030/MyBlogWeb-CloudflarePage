import assert from 'node:assert/strict'
import test from 'node:test'

import { findActiveHtmlPatterns } from '../src/lib/content-safety.ts'

const safeEmbed = '<div class="content-embed" data-content-embed><div class="content-embed__frame"><iframe data-content-embed-frame src="https://player.bilibili.com/player.html?bvid=BV1woZjBaE9U" title="嵌入内容" loading="lazy" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" referrerpolicy="strict-origin-when-cross-origin"></iframe></div></div>'

test('allows only the renderer-tagged, sandboxed WebEmbed iframe in its expected wrapper', () => {
  assert.deepEqual(findActiveHtmlPatterns(safeEmbed), [])
})

test('reports untrusted iframe, script and inline event handlers', () => {
  assert.deepEqual(findActiveHtmlPatterns('<iframe src="https://example.com"></iframe>'), ['iframe element'])
  assert.deepEqual(findActiveHtmlPatterns('<script>alert(1)</script>'), ['script element'])
  assert.deepEqual(findActiveHtmlPatterns('<img src="x" onerror="alert(1)">'), ['inline event handler'])
})

test('does not trust forged embed markers, untrusted hosts or extra active attributes', () => {
  const untrustedHost = safeEmbed.replace('player.bilibili.com', 'evil.example')
  assert.deepEqual(findActiveHtmlPatterns(untrustedHost), ['iframe element'])

  const extraHandler = safeEmbed.replace('<iframe ', '<iframe onload="alert(1)" ')
  assert.deepEqual(findActiveHtmlPatterns(extraHandler), ['iframe element', 'inline event handler'])

  const wrongWrapper = safeEmbed.replace('content-embed__frame', 'content-embed__other')
  assert.deepEqual(findActiveHtmlPatterns(wrongWrapper), ['iframe element'])

  const missingContainerMarker = safeEmbed.replace(' data-content-embed', '')
  assert.deepEqual(findActiveHtmlPatterns(missingContainerMarker), ['iframe element'])

  const extraAttribute = safeEmbed.replace(' title="嵌入内容"', ' title="嵌入内容" data-extra="1"')
  assert.deepEqual(findActiveHtmlPatterns(extraAttribute), ['iframe element'])

  const duplicateSrc = safeEmbed.replace('src="https://player.bilibili.com', 'src="https://evil.example" src="https://player.bilibili.com')
  assert.deepEqual(findActiveHtmlPatterns(duplicateSrc), ['iframe element'])
})
