import assert from 'node:assert/strict'
import test from 'node:test'

import { renderArticleMarkdown } from '../src/lib/article-renderer.ts'

test('renders an MDC alert with title and default slots as static semantic HTML', async () => {
  const result = await renderArticleMarkdown(`::alert{type="info"}
#title
Notice
#default
Read **this** carefully.
::
`)

  assert.match(result.html, /<aside[^>]*class="content-alert[^>]*-info[^>]*role="note"/)
  assert.match(result.html, /content-alert__title[^>]*>Notice<\/p>/)
  assert.match(result.html, /Read <strong>this<\/strong> carefully\./)
  assert.deepEqual(result.warnings, [])
})

test('renders MDC tabs with YAML props and named slots', async () => {
  const result = await renderArticleMarkdown(`::tabs
---
labels: ["First", "Second"]
---
#tab-0
First content
#tab-1
Second content
::
`)

  assert.match(result.html, /data-content-tabs/)
  assert.match(result.html, />First</)
  assert.match(result.html, />Second</)
  assert.match(result.html, /First content/)
  assert.match(result.html, /Second content/)
})

test('renders steps, collapse, images and embeds without a framework runtime', async () => {
  const result = await renderArticleMarkdown(`::steps{current="1" status="process"}
---
steps:
  - title: "First step"
  - title: "Second step"
---
::

::collapse{title="More content"}
Collapsed **body**
::

::image-enhanced{src="https://cfimg.wasd09090030.top/example.webp" caption="Caption" width="800" height="600" zoomable}
::

::web-embed{url="https://www.youtube.com/watch?v=dQw4w9WgXcQ" aspectRatio="16/9"}
::
`)

  assert.match(result.html, /<ol[^>]*class="content-steps"/)
  assert.match(result.html, /First step/)
  assert.match(result.html, /Second step/)
  assert.match(result.html, /<details[^>]*class="content-collapse"/)
  assert.match(result.html, /<summary[^>]*>More content<\/summary>/)
  assert.match(result.html, /<figure[^>]*class="content-image"/)
  assert.match(result.html, /width="800"[^>]*height="600"/)
  assert.match(result.html, /data-zoomable/)
  assert.match(result.html, /data-content-embed/)
  assert.match(result.html, /youtube\.com/)
})

test('sanitizes active HTML while preserving code samples', async () => {
  const result = await renderArticleMarkdown(`<img src="https://example.com/x.png" onerror="alert(1)">
<script>alert('bad')</script>

\`\`\`html
<script>alert('sample')</script>
\`\`\`
`)

  assert.doesNotMatch(result.html, /onerror=/i)
  assert.doesNotMatch(result.html, /<script>/i)
  assert.match(result.html, /&lt;[\s\S]*script[\s\S]*&gt;[\s\S]*sample[\s\S]*&lt;\/[\s\S]*script[\s\S]*&gt;/)
})

test('reports unsupported content components instead of silently accepting them', async () => {
  const result = await renderArticleMarkdown(`::info-card{title="Legacy"}
Legacy content
::
`)

  assert.ok(result.warnings.some(warning => warning.includes('info-card')))
  assert.doesNotMatch(result.html, /::info-card/)
})

test('does not classify raw HTML-like generic syntax as an unsupported MDC component', async () => {
  const result = await renderArticleMarkdown('Use `HashSet<T>` in code, or HashSet<T> in prose.')

  assert.deepEqual(result.warnings, [])
})

test('preserves Mermaid fences when build-time rendering is disabled', async () => {
  const result = await renderArticleMarkdown(`\`\`\`mermaid
flowchart LR
  A --> B
\`\`\`
`, { renderMermaid: false })

  assert.match(result.html, /data-language="mermaid"/)
  assert.match(result.html, /flowchart LR/)
})

test('replaces Mermaid fences with dual-theme inline SVG variants', async () => {
  const result = await renderArticleMarkdown(`\`\`\`mermaid
flowchart LR
  A --> B
\`\`\`
`, {
    mermaidRenderer: async sources => sources.map((_, index) => ({
      light: `<svg data-theme="light" data-index="${index}"></svg>`,
      dark: `<svg data-theme="dark" data-index="${index}"></svg>`
    }))
  })

  assert.match(result.html, /class="mermaid-diagram"/)
  assert.match(result.html, /mermaid-diagram__variant--light/)
  assert.match(result.html, /mermaid-diagram__variant--dark/)
  assert.match(result.html, /data-theme="light"/)
  assert.match(result.html, /data-theme="dark"/)
  assert.doesNotMatch(result.html, /data-language="mermaid"/)
})

test('renders code playgrounds as escaped semantic code with native controls', async () => {
  const result = await renderArticleMarkdown(`::code-playground{lang="javascript" title="Example" runnable}
const value = a < b && c > 0
::
`)

  assert.match(result.html, /class="content-playground"/)
  assert.match(result.html, /data-runnable/)
  assert.match(result.html, /content-playground__title[^>]*>Example<\/span>/)
  assert.match(result.html, /content-playground__lang[^>]*>javascript<\/span>/)
  assert.match(result.html, /<pre class="content-playground__code"><code class="language-javascript">/)
  assert.match(result.html, /const value = a &lt; b &amp;&amp; c &gt; 0/)
  assert.match(result.html, /data-playground-run/)
  assert.match(result.html, /data-playground-copy/)
})

test('returns article headings with stable anchors for the table of contents', async () => {
  const result = await renderArticleMarkdown(`## First section

Text.

### Child section

More text.
`)

  assert.deepEqual(result.headings, [
    { depth: 2, id: 'first-section', text: 'First section' },
    { depth: 3, id: 'child-section', text: 'Child section' }
  ])
})
