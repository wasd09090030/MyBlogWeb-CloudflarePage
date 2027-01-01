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
  assert.match(result.html, /content-alert__title[^>]*>Notice<\/h4>/)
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

  assert.match(result.html, /data-content-steps/)
  assert.match(result.html, /class="content-steps__list"/)
  assert.match(result.html, /First step/)
  assert.match(result.html, /Second step/)
  assert.match(result.html, /<details[^>]*class="content-collapse"/)
  assert.match(result.html, /content-collapse__title[^>]*>More content</)
  assert.match(result.html, /<figure[^>]*class="content-image(?:\s|")/)
  assert.match(result.html, /max-width:800px/)
  assert.match(result.html, /height:600px/)
  assert.match(result.html, /data-image-frame/)
  assert.match(result.html, /aspect-ratio:800\/600/)
  assert.match(result.html, /data-zoomable/)
  assert.match(result.html, /data-content-embed/)
  assert.match(result.html, /youtube-nocookie\.com/)
})

test('wraps markdown images in stable frames and keeps explicit dimensions', async () => {
  const markdownImage = await renderArticleMarkdown('![正文图片](/content/example.webp)')
  assert.match(markdownImage.html, /data-content-image/)
  assert.match(markdownImage.html, /data-image-frame/)
  assert.match(markdownImage.html, /data-zoomable/)
  assert.match(markdownImage.html, /aspect-ratio:4\/3/)
  assert.match(markdownImage.html, /content-image__fallback/)

  const sizedImage = await renderArticleMarkdown('<img src="/content/sized.webp" alt="尺寸图片" width="1200" height="800">')
  assert.match(sizedImage.html, /aspect-ratio:1200\/800/)
  assert.match(sizedImage.html, /content-image__fallback/)

  const linkedImage = await renderArticleMarkdown('[![链接图片](/content/linked.webp)](https://example.com)')
  assert.match(linkedImage.html, /data-image-frame/)
  assert.doesNotMatch(linkedImage.html, /data-zoomable/)

  const nestedImages = await renderArticleMarkdown(`<ul>
  <li><img src="/content/list.webp" alt="列表图片"></li>
  <li><a href="https://example.com"><img src="/content/list-link.webp" alt="列表链接图片"></a></li>
</ul>

<table><tbody><tr><td><img src="/content/table.webp" alt="表格图片"></td></tr></tbody></table>`)
  assert.equal((nestedImages.html.match(/data-image-frame/g) || []).length, 3)
  assert.equal((nestedImages.html.match(/data-zoomable/g) || []).length, 2)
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

test('renders half-star ratings with labels, scores and interactive controls', async () => {
  const readonly = await renderArticleMarkdown(`::star-rating{rating="1.5" maxStars="5" label="主线剧情" showScore}
::`)
  assert.match(readonly.html, /class="content-star-rating[^"]*"/)
  assert.match(readonly.html, /data-rating="1\.5"/)
  assert.match(readonly.html, /data-max-stars="5"/)
  assert.match(readonly.html, /主线剧情:/)
  assert.match(readonly.html, /data-star-fill="100"/)
  assert.match(readonly.html, /data-star-fill="50"/)
  assert.match(readonly.html, />1\.5 \/ 5</)
  assert.doesNotMatch(readonly.html, /data-star-input/)

  const interactive = await renderArticleMarkdown(`::star-rating{rating="3" maxStars="5" readonly=false}
::`)
  assert.match(interactive.html, /data-star-input="1"/)
  assert.match(interactive.html, /data-star-input="5"/)
  assert.match(interactive.html, /role="radio"/)

  const sized = await renderArticleMarkdown(`::star-rating{rating="2" size="large"}
::`)
  assert.match(sized.html, /content-star-rating--size-large/)
  assert.match(sized.html, /data-size="large"/)
})

test('renders steps with descriptions, state and native controls', async () => {
  const result = await renderArticleMarkdown(`::steps{current="2" status="process" vertical showControls clickable}
---
steps:
  - title: "安装依赖"
    description: "npm install"
  - title: "运行测试"
    description: "npm test"
---
::`)

  assert.match(result.html, /data-content-steps/)
  assert.match(result.html, /data-current="2"/)
  assert.match(result.html, /data-vertical="true"/)
  assert.match(result.html, /安装依赖/)
  assert.match(result.html, /npm install/)
  assert.match(result.html, /运行测试/)
  assert.match(result.html, /npm test/)
  assert.match(result.html, /aria-current="step"/)
  assert.match(result.html, /data-step-select="1"/)
  assert.match(result.html, /data-steps-prev/)
  assert.match(result.html, /data-steps-next/)
  assert.match(result.html, /data-steps-complete/)
})

test('supports collapse defaultOpen and a named title slot', async () => {
  const result = await renderArticleMarkdown(`::collapse{defaultOpen}
#title
Custom **title**
#default
Collapsed **body**
::`)

  assert.match(result.html, /<details[^>]*class="content-collapse"[^>]*open/)
  assert.match(result.html, /content-collapse__title[^>]*>\s*Custom <strong>title<\/strong>/)
  assert.match(result.html, /content-collapse__body[^>]*>\s*Collapsed <strong>body<\/strong>/)

  const defaults = await renderArticleMarkdown(`::collapse
Default body
::`)
  assert.match(defaults.html, /content-collapse__title[^>]*>点击展开</)
})

test('renders image-enhanced defaults and explicit presentation props', async () => {
  const defaults = await renderArticleMarkdown(`::image-enhanced{src="https://example.com/default.webp" caption="Default"}
::`)
  assert.match(defaults.html, /<img[^>]+loading="lazy"/)
  assert.match(defaults.html, /data-zoomable/)

  const styled = await renderArticleMarkdown(`::image-enhanced{src="https://example.com/styled.webp" alt="Styled" caption="Styled caption" title="Hover" width="300" height="200" align="right" shadow border rounded zoomable=false lazy=false}
::`)
  assert.match(styled.html, /content-image--align-right/)
  assert.match(styled.html, /content-image--shadow/)
  assert.match(styled.html, /content-image--border/)
  assert.match(styled.html, /content-image--rounded/)
  assert.match(styled.html, /max-width:300px/)
  assert.match(styled.html, /height:200px/)
  assert.match(styled.html, /<img[^>]+loading="eager"/)
  assert.match(styled.html, /<img[^>]+title="Hover"/)
  assert.doesNotMatch(styled.html, /data-zoomable/)
})

test('renders image comparison with a keyboard-accessible slider and labels', async () => {
  const result = await renderArticleMarkdown(`::image-comparison{before="https://example.com/before.webp" after="https://example.com/after.webp" aspectRatio="16/9" beforeLabel="优化前" afterLabel="优化后"}
::`)

  assert.match(result.html, /data-content-image-comparison/)
  assert.doesNotMatch(result.html, /content-image__frame/)
  assert.match(result.html, /data-comparison-position="50"/)
  assert.match(result.html, /role="slider"/)
  assert.match(result.html, /aria-valuenow="50"/)
  assert.match(result.html, /aria-valuemin="0"/)
  assert.match(result.html, /aria-valuemax="100"/)
  assert.match(result.html, /优化前/)
  assert.match(result.html, /优化后/)
  assert.match(result.html, /aspect-ratio:16\/9/)
  assert.match(result.html, /https:\/\/example\.com\/before\.webp/)
  assert.match(result.html, /https:\/\/example\.com\/after\.webp/)
})

test('renders typewriter text from props or default slot with animation metadata', async () => {
  const fromProp = await renderArticleMarkdown(`::type-writer{text="Hello world" speed="25" delay="10" cursor loop}
::`)
  assert.match(fromProp.html, /data-content-typewriter/)
  assert.match(fromProp.html, /data-speed="25"/)
  assert.match(fromProp.html, /data-delay="10"/)
  assert.match(fromProp.html, /data-cursor="true"/)
  assert.match(fromProp.html, /data-loop="true"/)
  assert.match(fromProp.html, /Hello world/)

  const fromSlot = await renderArticleMarkdown(`::type-writer{speed="40"}
你好，Astro
::`)
  assert.match(fromSlot.html, /data-content-typewriter/)
  assert.match(fromSlot.html, /data-cursor="true"/)
  assert.match(fromSlot.html, /data-typewriter-cursor/)
  assert.match(fromSlot.html, /你好，Astro/)
})

test('renders whitelisted web embeds and safe fallback links', async () => {
  const urlEmbed = await renderArticleMarkdown(`::web-embed{url="https://www.bilibili.com/video/BV1woZjBaE9U" aspectRatio="16/9" title="示例视频"}
::`)
  assert.match(urlEmbed.html, /<iframe[^>]+data-content-embed-frame[^>]+src="https:\/\/player\.bilibili\.com\/player\.html\?bvid=BV1woZjBaE9U/)
  assert.match(urlEmbed.html, /loading="lazy"/)
  assert.match(urlEmbed.html, /sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"/)
  assert.match(urlEmbed.html, /title="示例视频"/)

  const platformEmbed = await renderArticleMarkdown(`::web-embed{platform="youtube" vid="dQw4w9WgXcQ" aspectRatio="4/3"}
::`)
  assert.match(platformEmbed.html, /<iframe[^>]+src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/)
  assert.match(platformEmbed.html, /aspect-ratio:4\/3/)

  const fallback = await renderArticleMarkdown(`::web-embed{url="https://example.com/unsupported"}
::`)
  assert.doesNotMatch(fallback.html, /<iframe/)
  assert.match(fallback.html, /href="https:\/\/example\.com\/unsupported"/)
  assert.match(fallback.html, /rel="noopener noreferrer"/)

  const fixedSize = await renderArticleMarkdown(`::web-embed{url="https://www.bilibili.com/video/BV1woZjBaE9U" aspectRatio="" width="640" height="360"}
::`)
  assert.match(fixedSize.html, /width:640px;height:360px/)
  assert.doesNotMatch(fixedSize.html, /aspect-ratio:/)
})

test('renders link-card icons and defaults code playgrounds to javascript', async () => {
  const custom = await renderArticleMarkdown(`::link-card{url="https://example.com" text="查看示例" icon="mdi:cloud"}
::`)
  assert.match(custom.html, /data-icon="mdi:cloud"/)
  assert.match(custom.html, /content-link-card__icon/)

  const fallback = await renderArticleMarkdown(`::link-card{url="https://example.com" text="查看示例"}
::`)
  assert.match(fallback.html, /data-icon="fa6-solid:cloud-arrow-down"/)
})

test('defaults code playgrounds to javascript and adds github-card metadata containers', async () => {
  const playground = await renderArticleMarkdown(`::code-playground
console.log('hello')
::`)
  assert.match(playground.html, /data-lang="javascript"/)
  assert.match(playground.html, /language-javascript/)
  assert.doesNotMatch(playground.html, /data-playground-run/)

  const github = await renderArticleMarkdown(`::github-card{repo="vuejs/core"}
::`)
  assert.match(github.html, /data-content-github-card/)
  assert.match(github.html, /data-repo="vuejs\/core"/)
  assert.match(github.html, /href="https:\/\/github\.com\/vuejs\/core"/)
  assert.match(github.html, /data-github-card-body/)
})

test('renders spoilers as native expandable details with configured labels', async () => {
  const result = await renderArticleMarkdown(`::spoiler{label="剧情剧透" clickText="点击揭晓" open}
隐藏的 **结局**
::`)
  assert.match(result.html, /<details[^>]*class="content-spoiler"[^>]*open/)
  assert.match(result.html, /data-content-spoiler/)
  assert.match(result.html, /data-click-text="点击揭晓"/)
  assert.match(result.html, /剧情剧透/)
  assert.match(result.html, /隐藏的 <strong>结局<\/strong>/)
})
