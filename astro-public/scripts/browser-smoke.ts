import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { access, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium, type Browser, type Page } from 'playwright'

import { renderArticleMarkdown } from '../src/lib/article-renderer.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = join(root, 'dist')
const fixturePath = join(dist, '__component-smoke.html')

const fixtureMarkdown = `::star-rating{rating="3.5" maxStars="5" label="交互评分" readonly=false showScore}
::

::steps{current="1" status="process" vertical showControls clickable}
---
steps:
  - title: "第一步"
    description: "第一段说明"
  - title: "第二步"
    description: "第二段说明"
  - title: "第三步"
    description: "第三段说明"
---
::

::image-comparison{before="/icon/logo.webp" after="/icon/logo.webp" aspectRatio="16/9" beforeLabel="优化前" afterLabel="优化后"}
::

::type-writer{text="Typing works" speed="30" delay="10" cursor}
::

::github-card{repo="vuejs/core"}
::

::spoiler{label="剧情剧透" clickText="点击揭晓"}
隐藏内容 **结局**
::

::collapse{title="折叠测试"}
折叠正文
::

::tabs
---
labels: ["标签一", "标签二"]
---
#tab-0
第一页
#tab-1
第二页
::

::code-playground{lang="javascript" title="计算" runnable}
console.log(6 * 7)
::

<pre data-language="lua"><code class="language-lua">return function(conf, ctx) local core = require("apisix.core") local authorization = core.request.header(ctx, "Authorization") return authorization end</code></pre>

::image-enhanced{src="/icon/logo.webp" caption="灯箱测试" zoomable}
::

::web-embed{url="https://www.bilibili.com/video/BV1woZjBaE9U" aspectRatio="16/9"}
::

![正文回退图片](/content-slow.webp)

<ul>
  <li><img src="/icon/logo.webp" alt="列表图片"></li>
  <li><a href="https://example.com"><img src="/icon/logo.webp" alt="列表链接图片"></a></li>
</ul>

<table><tbody><tr><td><img src="/icon/logo.webp" alt="表格图片"></td></tr></tbody></table>
`

const githubFixture = {
  full_name: 'vuejs/core',
  html_url: 'https://github.com/vuejs/core',
  description: 'Vue core repository',
  stargazers_count: 1200,
  forks_count: 340,
  open_issues_count: 12,
  language: 'TypeScript',
  license: { spdx_id: 'MIT' },
  updated_at: new Date().toISOString()
}

const galleryFixture = [
  {
    id: 1,
    thumbnailUrl: '/icon/logo.webp',
    heroUrl: '/icon/logo.webp',
    lightboxUrl: '/icon/logo.webp',
    imageWidth: 1600,
    imageHeight: 900,
    createdAt: '2026-01-02T00:00:00Z',
    tag: 'artwork'
  },
  {
    id: 2,
    thumbnailUrl: '/icon/logo.webp',
    heroUrl: '/icon/logo.webp',
    lightboxUrl: '/icon/logo.webp',
    createdAt: '2025-12-31T00:00:00Z',
    tag: 'artwork'
  },
  {
    id: 3,
    thumbnailUrl: '/broken.webp',
    heroUrl: '/broken.webp',
    lightboxUrl: '/broken.webp',
    createdAt: '2025-12-31T00:00:00Z',
    tag: 'game'
  }
]

const emptyHeroFixture = {
  isConfigured: false,
  sections: { fade: [], accordion: [], coverflow: [], preview: [] }
}

const configuredHeroFixture = {
  isConfigured: true,
  sections: {
    fade: [galleryFixture[0], galleryFixture[1]],
    preview: [galleryFixture[0], galleryFixture[1]],
    accordion: [galleryFixture[0], galleryFixture[1]],
    coverflow: [galleryFixture[0], galleryFixture[1]]
  }
}

let commentListRequests = 0
let galleryHeroMode: 'configured' | 'empty' = 'configured'
let galleryFailNext = false
let commentLikeShouldFail = false

const steamOverviewFixture = {
  status: 'ok',
  syncedAt: new Date().toISOString(),
  stale: false,
  freshnessWindowMinutes: 1440,
  profile: {
    personaName: 'Review Tester',
    avatarUrl: null,
    profileUrl: 'https://steamcommunity.com/id/review-tester',
    level: 12,
    gameCount: 2,
    totalMinutes: 120,
    minutes2Weeks: 30,
    achievementsUnlocked: 5,
    achievementsTotal: 10
  },
  showcases: [
    {
      type: 'collector',
      label: '收藏概览',
      span: 12,
      config: {},
      empty: false,
      total: 2,
      data: {
        gameCount: 2,
        totalMinutes: 120,
        averageMinutes: 60,
        perfectCount: 0,
        recent: []
      }
    }
  ]
}

const findPort = (): Promise<number> => new Promise((resolve, reject) => {
  const server = createServer()
  server.once('error', reject)
  server.listen(0, '127.0.0.1', () => {
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0
    server.close(() => resolve(port))
  })
})

const waitForServer = async (url: string): Promise<void> => {
  let lastError: unknown
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(url)
      if (response.ok) return
      lastError = new Error(`HTTP ${response.status}`)
    } catch (error) {
      lastError = error
    }
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  throw lastError instanceof Error ? lastError : new Error('Preview server did not start')
}

const stopPreview = async (child: ChildProcess): Promise<void> => {
  if (child.exitCode !== null) return
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      resolve()
    }, 2000)
    child.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
    child.kill('SIGTERM')
  })
}

interface BuiltArticleSample {
  file: string
  html: string
}

let articleSamplesPromise: Promise<BuiltArticleSample[]> | undefined

const readArticleSamples = (): Promise<BuiltArticleSample[]> => {
  articleSamplesPromise ??= readdir(join(dist, 'article')).then(async (entries) => {
    const files = entries.filter(entry => entry.endsWith('.html')).sort()
    return await Promise.all(files.map(async file => ({
      file,
      html: await readFile(join(dist, 'article', file), 'utf8')
    })))
  })
  return articleSamplesPromise
}

const readBuiltAssets = async (): Promise<{ styles: string[]; scripts: string[] }> => {
  const [sample] = await readArticleSamples()
  if (!sample) throw new Error('dist/article must contain at least one built article')
  const styles = [...sample.html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)]
    .map(match => match[1])
    .filter(href => href.startsWith('/_astro/'))
  const scripts = [...sample.html.matchAll(/<script[^>]+type="module"[^>]+src="([^"]+\.js)"/g)]
    .map(match => match[1])
  if (scripts.length === 0) throw new Error('Could not locate the built article scripts')
  return { styles, scripts }
}

const findInteractiveArticleRoute = async (): Promise<string> => {
  const samples = await readArticleSamples()
  const sample = samples.find(article => (
    article.html.includes('class="mermaid-diagram')
    && article.html.includes('data-comments-status')
    && article.html.includes('article-header__summary')
    && (article.html.match(/class="article-toc__item/g) || []).length >= 2
  ))
  if (!sample) throw new Error('No built article contains Mermaid output, a summary, a TOC, and the comments mount')
  return `/article/${encodeURIComponent(sample.file.replace(/\.html$/, ''))}`
}

const createFixtureHtml = async (): Promise<string> => {
  const rendered = await renderArticleMarkdown(fixtureMarkdown, { renderMermaid: false })
  const assets = await readBuiltAssets()
  const links = assets.styles.map(href => `<link rel="stylesheet" href="${href}">`).join('')
  const scripts = assets.scripts.map(src => `<script type="module" src="${src}"></script>`).join('')
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Component smoke</title>${links}</head><body><main class="site-main"><article class="article-page"><div class="article-body"><div class="article-prose">${rendered.html}</div></div></article></main>${scripts}</body></html>`
}

const installRoutes = async (context: Awaited<ReturnType<Browser['newContext']>>, port: number): Promise<void> => {
  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname === '/content-slow.webp') {
      await new Promise(resolve => setTimeout(resolve, 500))
      return route.fulfill({ status: 200, contentType: 'image/png', body: 'invalid image data' })
    }
    if (url.hostname === '127.0.0.1' && url.port === String(port)) {
      if (!url.pathname.startsWith('/api/')) return route.continue()
      if (url.pathname === '/api/gallery') {
        if (galleryFailNext) {
          galleryFailNext = false
          return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"gallery failed"}' })
        }
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(galleryFixture) })
      }
      if (url.pathname === '/api/gallery/hero') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(galleryHeroMode === 'configured' ? configuredHeroFixture : emptyHeroFixture)
        })
      }
      if (url.pathname === '/api/steam/overview') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(steamOverviewFixture) })
      }
      if (url.pathname.startsWith('/api/comments/article/')) {
        commentListRequests += 1
        await new Promise(resolve => setTimeout(resolve, 350))
        const comments = commentListRequests === 1
          ? []
          : [{
              id: 1,
              content: '一条用于验证点赞失败恢复的评论',
              author: '测试访客',
              website: null,
              parentId: null,
              likes: 2,
              createdAt: '2026-01-02T03:04:00.000Z'
            }]
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(comments) })
      }
      if (url.pathname === '/api/comments/1/like') {
        if (commentLikeShouldFail) {
          return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"like failed"}' })
        }
        return route.fulfill({ status: 200, contentType: 'application/json', body: '{"likes":3}' })
      }
      if (url.pathname === '/api/comments' && request.method() === 'POST') {
        const payload = request.postDataJSON() as { content?: string } | null
        if ((payload?.content || '').includes('触发失败')) {
          return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"提交服务暂时不可用"}' })
        }
        return route.fulfill({ status: 201, contentType: 'application/json', body: '{"id":2}' })
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
    }

    if (url.hostname === 'api.github.com') {
      return route.fulfill({
        status: 200,
        headers: {
          'content-type': 'application/json',
          'access-control-allow-origin': '*'
        },
        body: JSON.stringify(githubFixture)
      })
    }

    if (url.hostname === 'player.bilibili.com') {
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>embed</title>' })
    }

    if (url.pathname === '/broken.webp') {
      return route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing image' })
    }
    if (request.resourceType() === 'image') {
      return route.fulfill({
        status: 200,
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>'
      })
    }
    if (request.resourceType() === 'font') return route.fulfill({ status: 200, contentType: 'font/woff2', body: '' })
    if (request.resourceType() === 'stylesheet') return route.fulfill({ status: 200, contentType: 'text/css', body: '' })
    return route.fulfill({ status: 204, body: '' })
  })
}

const trackErrors = (page: Page): string[] => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`)
  })
  return errors
}

const main = async (): Promise<void> => {
  await access(join(dist, 'index.html')).catch(() => {
    throw new Error('dist/index.html is missing; run `npm run build` before `npm run test:browser`')
  })

  const fixtureHtml = await createFixtureHtml()
  const interactiveArticleRoute = await findInteractiveArticleRoute()
  await writeFile(fixturePath, fixtureHtml, 'utf8')

  const port = await findPort()
  const baseUrl = `http://127.0.0.1:${port}`
  const preview = spawn(
    process.execPath,
    [join(root, 'node_modules', 'astro', 'bin', 'astro.mjs'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--force'],
    { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }
  )
  let previewError = ''
  preview.stderr?.on('data', chunk => { previewError += String(chunk) })

  let browser: Browser | undefined
  try {
    await waitForServer(baseUrl)
    browser = await chromium.launch({ headless: true })
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await installRoutes(context, port)

    const componentPage = await context.newPage()
    const componentErrors = trackErrors(componentPage)
    await componentPage.goto(`${baseUrl}/__component-smoke.html`, { waitUntil: 'domcontentloaded' })
    assert.match(
      await componentPage.locator('.content-playground__lang').evaluate(element => getComputedStyle(element).fontFamily),
      /JetBrains Mono/
    )

    const articleCode = componentPage.locator('.article-prose .article-code-block').first()
    assert.equal(await articleCode.count(), 1)
    const codeCopyButton = articleCode.locator('[data-code-copy]')
    assert.equal(await codeCopyButton.isVisible(), true)
    const codeBlockLayout = await articleCode.evaluate((wrapper) => {
      const pre = wrapper.querySelector('pre')!
      const button = wrapper.querySelector<HTMLElement>('[data-code-copy]')!
      const wrapperBox = wrapper.getBoundingClientRect()
      const buttonBox = button.getBoundingClientRect()
      return {
        overflowing: wrapper.classList.contains('is-scrollable'),
        scrollbarWidth: getComputedStyle(pre).scrollbarWidth,
        role: pre.getAttribute('role'),
        tabIndex: pre.tabIndex,
        topDistance: buttonBox.top - wrapperBox.top,
        rightDistance: wrapperBox.right - buttonBox.right,
        buttonBottom: buttonBox.bottom - wrapperBox.top,
        contentTop: Number.parseFloat(getComputedStyle(pre).paddingTop)
      }
    })
    assert.equal(codeBlockLayout.overflowing, true)
    assert.equal(codeBlockLayout.scrollbarWidth, 'none')
    assert.equal(codeBlockLayout.role, 'region')
    assert.equal(codeBlockLayout.tabIndex, 0)
    assert.ok(codeBlockLayout.topDistance <= 16, `copy button is ${codeBlockLayout.topDistance}px from the top`)
    assert.ok(codeBlockLayout.rightDistance <= 16, `copy button is ${codeBlockLayout.rightDistance}px from the right`)
    assert.ok(codeBlockLayout.buttonBottom <= codeBlockLayout.contentTop + 1, 'copy button must not overlap code content')
    const codeText = await articleCode.locator('pre').textContent()
    await codeCopyButton.click()
    await componentPage.waitForFunction(() => document.querySelector('[data-code-copy]')?.textContent?.includes('已复制'))
    assert.equal(await componentPage.evaluate(() => navigator.clipboard.readText()), codeText)

    await componentPage.waitForFunction(() => document.querySelector('[data-code-copy]')?.textContent?.trim() === '复制')
    await articleCode.evaluate((wrapper) => { (wrapper as HTMLElement).style.display = 'none' })
    await componentPage.waitForFunction(() => {
      const wrapper = document.querySelector('.article-code-block')
      const pre = wrapper?.querySelector('pre')
      return wrapper && !wrapper.classList.contains('is-scrollable') && !pre?.getAttribute('aria-label')?.includes('可横向滚动')
    })
    await articleCode.evaluate((wrapper) => { (wrapper as HTMLElement).style.display = '' })
    await componentPage.waitForFunction(() => {
      const wrapper = document.querySelector('.article-code-block')
      const pre = wrapper?.querySelector('pre')
      return wrapper?.classList.contains('is-scrollable') && pre?.getAttribute('aria-label')?.includes('可横向滚动')
    })

    await componentPage.evaluate(`(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: function () { return Promise.reject(new Error('clipboard denied')) } }
      });
      Object.defineProperty(document, 'execCommand', {
        configurable: true,
        value: function () { return true }
      });
    })()`)
    await codeCopyButton.click()
    await componentPage.waitForFunction(() => document.querySelector('[data-code-copy]')?.textContent?.includes('已复制'))
    assert.equal(await componentPage.evaluate(() => document.activeElement?.hasAttribute('data-code-copy')), true)
    await componentPage.waitForFunction(() => document.querySelector('[data-code-copy]')?.textContent?.trim() === '复制')
    await componentPage.evaluate(`(() => {
      Object.defineProperty(document, 'execCommand', {
        configurable: true,
        value: function () { return false }
      });
    })()`)
    await codeCopyButton.click()
    await componentPage.waitForFunction(() => document.querySelector('[data-code-copy]')?.textContent?.includes('复制失败'))
    assert.equal(await componentPage.evaluate(() => document.activeElement?.hasAttribute('data-code-copy')), true)

    const slowContentFrame = componentPage.locator('[data-image-frame]:has(img[src="/content-slow.webp"])')
    assert.equal(await slowContentFrame.count(), 1)
    assert.equal(await componentPage.locator('[data-image-frame]:has(img[alt="列表图片"])').count(), 1)
    assert.equal(await componentPage.locator('[data-image-frame]:has(img[alt="表格图片"])').count(), 1)
    assert.equal(
      await componentPage.locator('img[alt="列表链接图片"]').evaluate(image => image.closest('[data-content-image]')?.hasAttribute('data-zoomable')),
      false
    )
    const slowContentBefore = await slowContentFrame.boundingBox()
    assert.ok(slowContentBefore)
    assert.ok(Math.abs(slowContentBefore!.width / slowContentBefore!.height - 4 / 3) < 0.08)

    const rating = componentPage.locator('[data-content-star-rating]')
    assert.equal(await rating.getAttribute('data-rating'), '3.5')
    await rating.locator('[data-star-input="1"]').focus()
    await componentPage.keyboard.press('ArrowRight')
    await componentPage.waitForFunction(() => document.querySelector('[data-content-star-rating]')?.getAttribute('data-rating') === '4')
    assert.match((await rating.locator('[data-star-score]').textContent()) || '', /4\.0 \/ 5/)
    await componentPage.keyboard.press('End')
    await componentPage.waitForFunction(() => document.querySelector('[data-content-star-rating]')?.getAttribute('data-rating') === '5')

    const steps = componentPage.locator('[data-content-steps]')
    assert.equal(await steps.getAttribute('data-vertical'), 'true')
    const stepTops = await steps.locator('[data-step-index]').evaluateAll(elements => (
      elements.map(element => element.getBoundingClientRect().top)
    ))
    assert.ok(stepTops[1] > stepTops[0], 'vertical steps must stack instead of laying out in one row')
    await steps.locator('[data-step-select="3"]').click()
    assert.equal(await steps.getAttribute('data-current'), '3')
    assert.equal(await steps.locator('[data-step-index="3"]').getAttribute('aria-current'), 'step')
    assert.equal(await steps.locator('[data-steps-next]').isHidden(), true)
    assert.equal(await steps.locator('[data-steps-complete]').isVisible(), true)
    await steps.locator('[data-steps-prev]').click()
    assert.equal(await steps.getAttribute('data-current'), '2')

    const comparison = componentPage.locator('[data-content-image-comparison]')
    const box = await comparison.boundingBox()
    assert.ok(box)
    await componentPage.mouse.click(box.x + box.width * 0.25, box.y + box.height / 2)
    await componentPage.waitForFunction(() => {
      const value = Number(document.querySelector<HTMLElement>('[data-content-image-comparison]')?.dataset.comparisonPosition)
      return value >= 23 && value <= 27
    })
    const comparisonHandle = comparison.locator('[data-comparison-handle]')
    await comparisonHandle.focus()
    await componentPage.keyboard.press('End')
    assert.equal(await comparison.getAttribute('data-comparison-position'), '100')
    assert.equal(await comparisonHandle.getAttribute('aria-valuenow'), '100')
    await componentPage.keyboard.press('Home')
    assert.equal(await comparison.getAttribute('data-comparison-position'), '0')

    await componentPage.waitForFunction(() => document.querySelector('[data-typewriter-text]')?.textContent === 'Typing works')
    assert.equal(await componentPage.locator('[data-typewriter-cursor]').count(), 1)

    await componentPage.waitForFunction(() => document.querySelector('.content-github-card__description')?.textContent?.includes('Vue core repository'))
    assert.match((await componentPage.locator('[data-github-card-body]').textContent()) || '', /1\.2k/)
    assert.match((await componentPage.locator('[data-github-card-body]').textContent()) || '', /TypeScript/)

    const spoiler = componentPage.locator('[data-content-spoiler]')
    assert.equal(await spoiler.getAttribute('open'), null)
    await spoiler.locator('summary').click()
    assert.equal(await spoiler.getAttribute('open'), '')
    assert.equal(await spoiler.locator('[data-spoiler-hint]').textContent(), '点击隐藏')

    const collapse = componentPage.locator('[data-content-collapse]')
    const collapseToggle = collapse.locator('.content-collapse__toggle')
    assert.equal((await collapseToggle.textContent())?.trim(), '')
    const collapsedIcon = await collapseToggle.evaluate((element) => ({
      before: getComputedStyle(element, '::before').content,
      after: getComputedStyle(element, '::after').content
    }))
    assert.notEqual(collapsedIcon.before, 'none')
    assert.notEqual(collapsedIcon.after, 'none')
    const collapseTransition = await collapse.evaluate(element => getComputedStyle(element, '::details-content').transitionDuration)
    assert.notEqual(collapseTransition, '0s')
    await collapse.locator('summary').click()
    assert.equal(await collapse.getAttribute('open'), '')
    await componentPage.waitForTimeout(320)
    assert.equal(await collapseToggle.evaluate(element => getComputedStyle(element, '::after').opacity), '0')

    await componentPage.locator('[data-content-tab="1"]').click()
    assert.equal(await componentPage.locator('[data-content-tab-panel="0"]').isHidden(), true)
    assert.equal(await componentPage.locator('[data-content-tab-panel="1"]').isVisible(), true)

    await componentPage.locator('[data-playground-run]').click()
    await componentPage.waitForFunction(() => document.querySelector('[data-playground-output]')?.textContent?.includes('42'))

    await componentPage.locator('[data-content-image][data-zoomable] img[alt="灯箱测试"]').click()
    assert.equal(await componentPage.locator('dialog.content-lightbox').getAttribute('open'), '')
    await componentPage.keyboard.press('Escape')
    await componentPage.waitForFunction(() => !document.querySelector('dialog.content-lightbox')?.hasAttribute('open'))

    await componentPage.waitForFunction(() => (
      document.querySelector<HTMLImageElement>('img[src="/content-slow.webp"]')
        ?.closest('[data-image-frame]')
        ?.getAttribute('data-image-state') === 'error'
    ))
    const slowContentAfter = await slowContentFrame.boundingBox()
    assert.ok(slowContentAfter)
    assert.ok(Math.abs(slowContentAfter!.height - slowContentBefore!.height) <= 1)
    assert.equal(await slowContentFrame.locator('.content-image__fallback').isVisible(), true)

    assert.equal(await componentPage.locator('.content-embed iframe').count(), 1)
    assert.match((await componentPage.locator('.content-embed iframe').getAttribute('src')) || '', /player\.bilibili\.com/)

    await componentPage.setViewportSize({ width: 390, height: 844 })
    const overflow = await componentPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert.ok(overflow <= 1, `component fixture overflows mobile viewport by ${overflow}px`)
    assert.deepEqual(componentErrors, [])

    const welcomePage = await context.newPage()
    const welcomeErrors = trackErrors(welcomePage)
    await welcomePage.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' })
    assert.equal(await welcomePage.locator('[data-home-welcome] h1').getAttribute('aria-label'), '你好，我是 WyrmKk')
    assert.match(
      await welcomePage.locator('.hero-title').evaluate(element => getComputedStyle(element).fontFamily),
      /Space Grotesk/
    )
    assert.equal(await welcomePage.locator('.peach-card').count(), 3)
    await welcomePage.locator('[data-random-article]').click()
    await welcomePage.waitForURL(/\/article\//, { waitUntil: 'load' })
    await welcomePage.waitForTimeout(350)
    await welcomePage.close()
    assert.deepEqual(welcomeErrors, [])

    const filteredWelcomePage = await context.newPage()
    await filteredWelcomePage.goto(`${baseUrl}/?category=study`, { waitUntil: 'domcontentloaded' })
    assert.equal(await filteredWelcomePage.locator('[data-home-welcome]').isHidden(), true)
    await filteredWelcomePage.close()

    const shellPage = await context.newPage()
    const shellErrors = trackErrors(shellPage)
    await shellPage.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' })
    assert.equal((await shellPage.locator('.site-nav__link[aria-current="page"]').textContent())?.trim(), '首页')
    assert.equal(await shellPage.locator('.site-brand .site-logo').count(), 1)
    assert.equal(await shellPage.locator('.site-brand img').count(), 0)
    assert.equal(await shellPage.locator('[data-quick-actions] a[href="/"]').count(), 0)
    const lightBrandIdentity = await shellPage.evaluate(() => {
      const brand = document.querySelector<HTMLElement>('.site-brand')!
      const logo = document.querySelector<SVGElement>('.site-brand .site-logo')!
      const body = document.body
      return {
        brandFont: getComputedStyle(brand).fontFamily,
        bodyFont: getComputedStyle(body).fontFamily,
        logoBackground: getComputedStyle(logo).backgroundColor,
        logoColor: getComputedStyle(logo).color
      }
    })
    assert.match(lightBrandIdentity.brandFont, /Bricolage Grotesque/)
    assert.match(lightBrandIdentity.bodyFont, /Space Grotesk/)
    assert.equal(lightBrandIdentity.logoBackground, 'rgba(0, 0, 0, 0)')
    assert.equal(await shellPage.evaluate(() => getComputedStyle(document.querySelector('.site-atmosphere__sakura')!).display), 'block')
    await shellPage.locator('[data-theme-toggle]').click()
    await shellPage.waitForFunction(() => document.documentElement.classList.contains('dark'))
    const darkLogoColor = await shellPage.locator('.site-brand .site-logo').evaluate(element => getComputedStyle(element).color)
    assert.notEqual(darkLogoColor, lightBrandIdentity.logoColor)
    assert.equal(await shellPage.evaluate(() => getComputedStyle(document.querySelector('.site-atmosphere__stars')!).display), 'block')
    assert.equal(await shellPage.evaluate(() => getComputedStyle(document.querySelector('.site-atmosphere__sakura')!).display), 'none')
    await shellPage.locator('[data-atmosphere-toggle]').click()
    assert.equal(await shellPage.locator('html').getAttribute('data-atmosphere'), 'off')
    await shellPage.reload({ waitUntil: 'domcontentloaded' })
    assert.equal(await shellPage.locator('html').getAttribute('data-atmosphere'), 'off')
    assert.equal(await shellPage.evaluate(() => document.documentElement.classList.contains('dark')), true)

    await shellPage.keyboard.press('/')
    const searchDialog = shellPage.locator('[data-search-dialog]')
    assert.equal(await searchDialog.getAttribute('open'), '')
    assert.equal(await shellPage.evaluate(() => document.activeElement?.hasAttribute('data-search-input')), true)
    const searchDialogBox = await searchDialog.boundingBox()
    const shellViewport = shellPage.viewportSize()
    assert.ok(searchDialogBox)
    assert.ok(shellViewport)
    assert.ok(Math.abs(searchDialogBox!.x + searchDialogBox!.width / 2 - shellViewport!.width / 2) <= 8, 'search dialog must be horizontally centered')
    assert.ok(Math.abs(searchDialogBox!.y + searchDialogBox!.height / 2 - shellViewport!.height / 2) <= 8, 'search dialog must be vertically centered')
    await shellPage.locator('[data-search-input]').fill('devflow')
    await shellPage.keyboard.press('Enter')
    await shellPage.waitForURL(url => url.searchParams.get('search') === 'devflow')
    await shellPage.waitForFunction(() => document.querySelectorAll('[data-home-card]:not([hidden])').length === 1)
    await shellPage.close()
    assert.deepEqual(shellErrors, [])

    const mobileShellPage = await context.newPage()
    const mobileShellErrors = trackErrors(mobileShellPage)
    await mobileShellPage.setViewportSize({ width: 390, height: 844 })
    await mobileShellPage.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' })
    assert.equal(await mobileShellPage.locator('.site-brand .site-logo').isVisible(), true)
    assert.equal(await mobileShellPage.locator('.site-brand span').isHidden(), true)
    const mobileShellOverflow = await mobileShellPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert.ok(mobileShellOverflow <= 1, `mobile shell overflows viewport by ${mobileShellOverflow}px`)
    const menuTrigger = mobileShellPage.locator('[data-menu-open]')
    await menuTrigger.click()
    assert.equal(await mobileShellPage.locator('[data-site-drawer]').getAttribute('open'), '')
    assert.equal(await mobileShellPage.evaluate(() => document.body.classList.contains('site-dialog-open')), true)
    await mobileShellPage.keyboard.press('Escape')
    await mobileShellPage.waitForFunction(() => !document.querySelector('[data-site-drawer]')?.hasAttribute('open'))
    assert.equal(await mobileShellPage.evaluate(() => document.activeElement?.hasAttribute('data-menu-open')), true)
    await mobileShellPage.waitForFunction(() => !document.body.classList.contains('site-dialog-open'))
    assert.equal(await mobileShellPage.evaluate(() => document.body.classList.contains('site-dialog-open')), false)
    await mobileShellPage.close()
    assert.deepEqual(mobileShellErrors, [])

    const homePage = await context.newPage()
    const homeErrors = trackErrors(homePage)
    await homePage.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' })
    await homePage.locator('[data-home-controls]').waitFor({ state: 'visible' })
    assert.equal(await homePage.locator('[data-home-search], [data-article-search]').count(), 0)
    assert.equal(await homePage.locator('[data-home-card]:visible').count(), 8)
    assert.equal(await homePage.locator('[data-home-article-grid]').getAttribute('data-view'), 'list')
    const homePagination = homePage.locator('[data-home-pagination]')
    assert.equal(await homePagination.locator('[data-home-pagination-label]').textContent(), '第 1 / 10 页')
    const paginationStyle = await homePagination.evaluate(element => {
      const style = getComputedStyle(element)
      return { display: style.display, borderRadius: style.borderRadius, boxShadow: style.boxShadow }
    })
    assert.equal(paginationStyle.display, 'flex')
    assert.ok(Number.parseFloat(paginationStyle.borderRadius) > 0)
    assert.notEqual(paginationStyle.boxShadow, 'none')
    const firstPageHref = await homePage.locator('[data-home-card]:visible .article-card__title a').first().getAttribute('href')
    const moreLink = homePage.locator('[data-home-card]:visible .article-card__more').first()
    assert.equal(await moreLink.isVisible(), true)
    assert.match((await moreLink.textContent()) || '', /阅读全文/)
    const moreBefore = await moreLink.evaluate(element => ({
      width: Number.parseFloat(getComputedStyle(element, '::before').width),
      color: getComputedStyle(element.querySelector('.article-card__more-text')!).color
    }))
    await moreLink.hover()
    await homePage.waitForTimeout(500)
    const moreAfter = await moreLink.evaluate(element => ({
      width: Number.parseFloat(getComputedStyle(element, '::before').width),
      color: getComputedStyle(element.querySelector('.article-card__more-text')!).color
    }))
    assert.ok(moreAfter.width > moreBefore.width + 20, 'article action background must expand on hover')
    assert.notEqual(moreAfter.color, moreBefore.color)

    await homePagination.getByRole('button', { name: '2', exact: true }).click()
    await homePage.waitForURL(url => url.searchParams.get('page') === '2')
    await homePage.waitForFunction(() => document.querySelector('[data-home-pagination-label]')?.textContent === '第 2 / 10 页')
    const secondPageHref = await homePage.locator('[data-home-card]:visible .article-card__title a').first().getAttribute('href')
    assert.notEqual(secondPageHref, firstPageHref)
    await homePage.goBack()
    await homePage.waitForFunction(() => !new URLSearchParams(location.search).has('page'))
    assert.equal(await homePage.locator('[data-home-card]:visible .article-card__title a').first().getAttribute('href'), firstPageHref)

    await homePage.locator('[data-home-view="grid"]').click()
    assert.equal(await homePage.locator('[data-home-article-grid]').getAttribute('data-view'), 'grid')
    assert.equal(new URL(homePage.url()).searchParams.get('view'), 'grid')

    await homePage.goto(`${baseUrl}/?search=devflow`, { waitUntil: 'domcontentloaded' })
    await homePage.waitForTimeout(300)
    await homePage.waitForFunction(() => document.querySelectorAll('[data-home-card]:not([hidden])').length === 1)
    assert.equal(new URL(homePage.url()).searchParams.get('search'), 'devflow')
    assert.match((await homePage.locator('[data-home-filter-label]').textContent()) || '', /devflow/)

    await homePage.locator('[data-home-clear]').click()
    await homePage.waitForFunction(() => document.querySelectorAll('[data-home-card]:not([hidden])').length === 8)
    assert.equal(await homePage.locator('[data-home-welcome]').isVisible(), true)

    await homePage.locator('[data-home-category="study"]').click()
    await homePage.waitForFunction(() => new URLSearchParams(location.search).get('category') === 'study')
    const studyCategories = await homePage.locator('[data-home-card]:visible').evaluateAll(cards => cards.map(card => (card as HTMLElement).dataset.category))
    assert.ok(studyCategories.length > 0)
    assert.ok(studyCategories.every(category => category === 'study'))

    const sidebarPage = await context.newPage()
    const sidebarErrors = trackErrors(sidebarPage)
    await sidebarPage.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' })
    const homeSidebar = sidebarPage.locator('[data-home-sidebar]')
    assert.equal(await homeSidebar.isVisible(), true)
    assert.equal(await homeSidebar.locator('.home-sidebar__category').count(), 5)
    await sidebarPage.evaluate(() => window.scrollTo(0, 1400))
    await sidebarPage.waitForFunction(() => window.scrollY > 1000)
    const pinnedSidebarTop = await homeSidebar.locator('.home-sidebar__sticky').evaluate(element => element.getBoundingClientRect().top)
    assert.ok(pinnedSidebarTop >= 94 && pinnedSidebarTop <= 98, `sidebar must stay pinned while scrolling, got top ${pinnedSidebarTop}`)
    await sidebarPage.evaluate(() => {
      const layout = document.querySelector<HTMLElement>('.home-browser__layout')!
      const bottom = layout.getBoundingClientRect().bottom + window.scrollY
      window.scrollTo(0, Math.max(0, bottom - window.innerHeight + 80))
    })
    await sidebarPage.waitForFunction(() => {
      const sticky = document.querySelector('.home-sidebar__sticky')!.getBoundingClientRect()
      const aside = document.querySelector('[data-home-sidebar]')!.getBoundingClientRect()
      return sticky.bottom <= aside.bottom + 1
    })
    const sidebarStudyLink = homeSidebar.locator('[data-home-sidebar-category="study"]')
    await sidebarStudyLink.click()
    await sidebarPage.waitForFunction(() => new URLSearchParams(location.search).get('category') === 'study')
    assert.equal(await sidebarStudyLink.getAttribute('aria-current'), 'page')
    assert.equal(await sidebarPage.locator('[data-home-welcome]').isHidden(), true)
    const sidebarCategories = await sidebarPage.locator('[data-home-card]:visible').evaluateAll(cards => cards.map(card => (card as HTMLElement).dataset.category))
    assert.ok(sidebarCategories.length > 0)
    assert.ok(sidebarCategories.every(category => category === 'study'))
    assert.deepEqual(sidebarErrors, [])
    await sidebarPage.close()

    await homePage.locator('[data-search-open]').first().click()
    await homePage.locator('[data-search-input]').fill('no-such-article-keyword-xyz')
    await homePage.keyboard.press('Enter')
    await homePage.waitForURL(url => url.searchParams.get('search') === 'no-such-article-keyword-xyz')
    await homePage.waitForFunction(() => !document.querySelector('[data-home-empty]')?.hasAttribute('hidden'))
    assert.equal(await homePage.locator('[data-home-card]:visible').count(), 0)

    await homePage.locator('[data-home-clear]').click()
    await homePage.waitForFunction(() => document.querySelectorAll('[data-home-card]:not([hidden])').length === 8)
    const firstHomeImage = homePage.locator('[data-image-frame] img').first()
    if (await firstHomeImage.count() > 0) await firstHomeImage.scrollIntoViewIfNeeded()
    await homePage.waitForFunction(() => document.querySelector('[data-image-frame][data-image-state="loaded"] img'))
    const failedImage = homePage.locator('[data-image-frame][data-image-state="loaded"] img').first()
    await failedImage.evaluate((image) => { (image as HTMLImageElement).src = 'data:image/png;base64,AAAA' })
    await homePage.waitForFunction(() => document.querySelector('[data-image-frame][data-image-state="error"]'))
    assert.deepEqual(homeErrors, [])

    const mobileHomePage = await context.newPage()
    const mobileHomeErrors = trackErrors(mobileHomePage)
    await mobileHomePage.setViewportSize({ width: 390, height: 844 })
    await mobileHomePage.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' })
    await mobileHomePage.locator('[data-home-controls]').waitFor({ state: 'visible' })
    assert.equal(await mobileHomePage.locator('[data-home-article-grid]').getAttribute('data-view'), 'grid')
    assert.equal(await mobileHomePage.locator('[data-home-view="grid"]').isVisible(), false)
    assert.equal(await mobileHomePage.locator('[data-home-sidebar]').isHidden(), true)
    assert.equal(await mobileHomePage.locator('.article-card__more').first().isHidden(), true)
    const homeOverflow = await mobileHomePage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert.ok(homeOverflow <= 1, `home page overflows mobile viewport by ${homeOverflow}px`)
    await mobileHomePage.close()
    assert.deepEqual(mobileHomeErrors, [])

    commentListRequests = 0
    const articlePage = await context.newPage()
    const articleErrors = trackErrors(articlePage)
    await articlePage.goto(`${baseUrl}${interactiveArticleRoute}`, { waitUntil: 'domcontentloaded' })
    assert.equal(await articlePage.locator('[data-comments-skeleton]').isVisible(), true)
    assert.ok(await articlePage.locator('.mermaid-diagram svg').count() >= 1)

    const summary = articlePage.locator('[data-ai-summary]')
    assert.equal(await summary.count(), 1)
    const summaryText = (await summary.textContent())?.trim() || ''
    assert.ok(summaryText.length > 20, 'AI summary must be rendered in full immediately')
    assert.equal(await summary.getAttribute('data-typewriter'), null)

    const coverFrame = articlePage.locator('[data-article-cover][data-image-frame]')
    assert.equal(await coverFrame.count(), 1)
    const coverRatio = await coverFrame.evaluate((element) => {
      const rect = element.getBoundingClientRect()
      return rect.width / rect.height
    })
    assert.ok(Math.abs(coverRatio - 16 / 9) < 0.08, `article cover ratio is ${coverRatio}`)
    await articlePage.waitForFunction(() => {
      const state = document.querySelector('[data-article-cover]')?.getAttribute('data-image-state')
      return state === 'loaded' || state === 'error'
    })

    await articlePage.waitForFunction(() => document.querySelector('[data-comments-status]')?.textContent === '还没有评论')

    assert.equal(await articlePage.locator('[data-toc-toggle]').count(), 0)
    assert.equal(await articlePage.locator('[data-toc-panel]').isVisible(), true)

    const tocLinks = articlePage.locator('.article-toc__link')
    assert.ok(await tocLinks.count() >= 2)
    const targetId = await tocLinks.nth(1).getAttribute('href')
    assert.ok(targetId?.startsWith('#'))
    await tocLinks.nth(1).click()
    await articlePage.waitForFunction(id => document.querySelector(`.article-toc__link[aria-current="location"]`)?.getAttribute('href') === `#${id}`, targetId!.slice(1))
    await articlePage.waitForFunction(id => document.getElementById(id)?.classList.contains('is-heading-highlighted'), targetId!.slice(1))
    await articlePage.waitForFunction(() => Number.parseInt(document.querySelector('[data-reading-progress-value]')?.textContent || '0', 10) > 0)
    assert.match(await articlePage.locator('[data-reading-progress-value]').textContent() || '', /^[1-9]\d?%$/)

    const related = articlePage.locator('[data-related-articles]')
    assert.ok(await related.locator('[data-related-article]').count() >= 1)
    assert.ok(await related.locator('[data-related-article]').count() <= 3)
    assert.equal(await related.locator(`a[href="${interactiveArticleRoute}"]`).count(), 0)

    const content = articlePage.locator('[name="content"]')
    await content.fill('这是一条评论')
    assert.equal((await articlePage.locator('[data-comment-char-count]').textContent())?.trim(), '6 / 1000')
    await articlePage.locator('[name="author"]').fill('测试员')
    await content.fill('触发失败')
    await articlePage.locator('[data-comment-submit]').click()
    await articlePage.waitForFunction(() => (document.querySelector('[data-comment-message]')?.textContent || '').includes('提交服务暂时不可用'))
    assert.equal(await articlePage.locator('[data-comment-submit]').isEnabled(), true)

    await content.fill('提交成功')
    await articlePage.locator('[data-comment-submit]').click()
    await articlePage.waitForFunction(() => (document.querySelector('[data-comment-message]')?.textContent || '').includes('评论已提交'))

    const refreshButton = articlePage.locator('[data-comments-refresh]')
    const requestsBeforeRefresh = commentListRequests
    await refreshButton.click()
    assert.equal(await articlePage.locator('[data-comments-skeleton]').isVisible(), true)
    await articlePage.waitForFunction(() => (document.querySelector('[data-comments-status]')?.textContent || '').includes('1 条评论'))
    assert.ok(commentListRequests > requestsBeforeRefresh)

    const likeButton = articlePage.locator('[data-comment-like]')
    assert.equal((await likeButton.textContent())?.trim(), '赞 2')
    commentLikeShouldFail = false
    await likeButton.click()
    await articlePage.waitForFunction(() => {
      const button = document.querySelector<HTMLButtonElement>('[data-comment-like]')
      return button && !button.disabled && button.textContent?.trim() === '赞 3'
    })
    commentLikeShouldFail = true
    await likeButton.click()
    await articlePage.waitForFunction(() => {
      const button = document.querySelector<HTMLButtonElement>('[data-comment-like]')
      return button && !button.disabled && button.textContent?.trim() === '赞 3'
    })
    assert.equal(await articlePage.locator('[data-comments-like-status]').textContent(), '点赞失败，请稍后重试')

    const backPage = await context.newPage()
    await backPage.goto(`${baseUrl}${interactiveArticleRoute}`, { waitUntil: 'domcontentloaded' })
    await backPage.locator('[data-article-back]').click()
    await backPage.waitForURL(url => new URL(url).pathname === '/')
    await backPage.close()

    assert.deepEqual(
      articleErrors.filter(error => !error.includes('status of 500 (Internal Server Error)')),
      []
    )

    const galleryPage = await context.newPage()
    const galleryErrors = trackErrors(galleryPage)
    await galleryPage.goto(`${baseUrl}/gallery`, { waitUntil: 'domcontentloaded' })
    await galleryPage.waitForFunction(() => (document.querySelector('[data-gallery-status]')?.textContent || '').includes('2 张图片'))

    assert.equal(await galleryPage.locator('[data-site-header]').count(), 0)
    assert.equal(await galleryPage.locator('[data-site-footer]').count(), 0)
    const galleryHero = galleryPage.locator('[data-gallery-hero]')
    await galleryHero.waitFor({ state: 'visible' })
    for (const section of ['fade', 'preview', 'accordion', 'coverflow']) {
      assert.equal(await galleryPage.locator(`[data-hero-panel="${section}"]`).count(), 1)
    }
    await galleryPage.waitForFunction(() => document.querySelector('[data-gallery-hero]')?.getAttribute('data-hero-auto') === 'fade')

    const fadePanel = galleryPage.locator('[data-hero-panel="fade"]')
    const fadeBefore = await fadePanel.locator('[data-fade-slide][data-active="true"]').getAttribute('data-fade-slide')
    await fadePanel.focus()
    await galleryPage.keyboard.press('ArrowRight')
    await galleryPage.waitForFunction(index => document.querySelector('[data-fade-slide][data-active="true"]')?.getAttribute('data-fade-slide') !== index, fadeBefore)
    await galleryPage.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur() })
    await galleryPage.waitForFunction(() => document.querySelector('[data-gallery-hero]')?.getAttribute('data-hero-auto') === 'fade')

    const coverflowStage = galleryPage.locator('.gallery-coverflow__stage')
    await coverflowStage.scrollIntoViewIfNeeded()
    const coverflowBefore = await coverflowStage.locator('[data-coverflow-item][data-active="true"]').getAttribute('data-coverflow-item')
    const coverflowBox = await coverflowStage.boundingBox()
    assert.ok(coverflowBox)
    await galleryPage.mouse.move(coverflowBox!.x + coverflowBox!.width * 0.68, coverflowBox!.y + coverflowBox!.height * 0.5)
    await galleryPage.mouse.down()
    await galleryPage.mouse.move(coverflowBox!.x + coverflowBox!.width * 0.36, coverflowBox!.y + coverflowBox!.height * 0.5, { steps: 6 })
    await galleryPage.mouse.up()
    await galleryPage.waitForFunction(index => document.querySelector('[data-coverflow-item][data-active="true"]')?.getAttribute('data-coverflow-item') !== index, coverflowBefore)
    await galleryPage.mouse.move(5, 5)

    await galleryPage.locator('[data-coverflow-item]').first().focus()
    await galleryPage.waitForFunction(() => document.querySelector('[data-gallery-hero]')?.getAttribute('data-hero-auto') === 'coverflow')
    const coverflowPanel = galleryPage.locator('[data-hero-panel="coverflow"]')
    await coverflowPanel.hover()
    await galleryPage.locator('[data-coverflow-item]').first().focus()
    await galleryPage.mouse.move(5, 5)
    assert.equal(await galleryHero.getAttribute('data-hero-auto'), 'coverflow')
    const accordionPanel = galleryPage.locator('[data-hero-panel="accordion"]')
    await accordionPanel.scrollIntoViewIfNeeded()
    await accordionPanel.hover()
    await galleryPage.locator('[data-accordion-item]').first().focus()
    await galleryPage.waitForFunction(() => document.querySelector('[data-gallery-hero]')?.getAttribute('data-hero-auto') === 'accordion')
    await galleryPage.mouse.move(5, 5)
    assert.equal(await galleryHero.getAttribute('data-hero-auto'), 'accordion')
    await galleryPage.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur() })
    await galleryPage.waitForFunction(() => document.querySelector('[data-gallery-hero]')?.getAttribute('data-hero-auto') === 'fade')

    await galleryPage.locator('[data-preview-card]').first().click()
    await galleryPage.waitForFunction(() => document.querySelector('[data-gallery-lightbox]')?.hasAttribute('open'))
    await galleryPage.keyboard.press('Escape')
    await galleryPage.waitForFunction(() => !document.querySelector('[data-gallery-lightbox]')?.hasAttribute('open'))

    await galleryPage.evaluate(() => {
      const spacer = document.createElement('div')
      spacer.dataset.testSpacer = ''
      spacer.style.height = '1800px'
      document.querySelector('[data-gallery-root]')?.append(spacer)
      window.scrollTo(0, document.body.scrollHeight)
    })
    await galleryPage.waitForFunction(() => document.querySelector('[data-gallery-hero]')?.getAttribute('data-hero-visible') === 'false')
    assert.equal(await galleryHero.getAttribute('data-hero-auto'), 'none')
    await galleryPage.evaluate(() => {
      window.scrollTo(0, 0)
      document.querySelector('[data-test-spacer]')?.remove()
    })
    await galleryPage.waitForFunction(() => {
      const hero = document.querySelector('[data-gallery-hero]')
      return hero?.getAttribute('data-hero-visible') === 'true' && hero?.getAttribute('data-hero-auto') === 'fade'
    })

    await galleryPage.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await galleryPage.waitForFunction(() => document.querySelector('[data-gallery-hero]')?.getAttribute('data-hero-auto') === 'none')
    await galleryPage.evaluate(() => {
      Reflect.deleteProperty(document, 'hidden')
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await galleryPage.waitForFunction(() => document.querySelector('[data-gallery-hero]')?.getAttribute('data-hero-auto') === 'fade')

    const rail = galleryPage.locator('[data-gallery-rail]')
    await rail.scrollIntoViewIfNeeded()
    assert.equal(await rail.locator('[data-rail-month]').count(), 2)
    const secondMonth = rail.locator('[data-rail-month="2025-12"]')
    await secondMonth.click()
    await galleryPage.waitForFunction(() => document.querySelector('[data-rail-month="2025-12"]')?.getAttribute('aria-current') === 'true')
    await galleryPage.waitForFunction(() => {
      const month = document.getElementById('gallery-month-2025-12')
      if (!month || window.scrollY <= 0) return false
      const rect = month.getBoundingClientRect()
      return rect.top >= 50 && rect.top < window.innerHeight - 100
    })

    const firstCard = galleryPage.locator('[data-gallery-image-id="1"]')
    await firstCard.scrollIntoViewIfNeeded()
    assert.match(await firstCard.locator('img').evaluate(image => image.style.aspectRatio), /^1\.777/)
    assert.match(
      await galleryPage.locator('[data-gallery-image-id="2"] img').evaluate(image => image.style.aspectRatio),
      /^1\.333/
    )

    await firstCard.click()
    await galleryPage.locator('[data-gallery-lightbox]').waitFor({ state: 'visible' })
    assert.equal(await galleryPage.evaluate(() => getComputedStyle(document.body).overflow), 'hidden')
    assert.equal(await galleryPage.locator('[data-lightbox-zoom-level]').textContent(), '100%')
    await galleryPage.locator('[data-lightbox-zoom-in]').click()
    await galleryPage.locator('[data-lightbox-zoom-in]').click()
    await galleryPage.waitForFunction(() => document.querySelector('[data-lightbox-zoom-level]')?.textContent === '150%')

    const viewportBox = await galleryPage.locator('[data-lightbox-viewport]').boundingBox()
    assert.ok(viewportBox)
    await galleryPage.mouse.move(viewportBox!.x + viewportBox!.width / 2, viewportBox!.y + viewportBox!.height / 2)
    await galleryPage.mouse.down()
    await galleryPage.mouse.move(viewportBox!.x + viewportBox!.width / 2 + 120, viewportBox!.y + viewportBox!.height / 2 + 90, { steps: 5 })
    await galleryPage.mouse.up()
    const panState = await galleryPage.evaluate(() => {
      const image = document.querySelector<HTMLImageElement>('[data-lightbox-image]')
      const viewport = document.querySelector<HTMLElement>('[data-lightbox-viewport]')
      if (!image || !viewport) return null
      const rect = viewport.getBoundingClientRect()
      const scale = Number(image.dataset.lightboxScale)
      const fit = Math.min(rect.width / 1600, rect.height / 900)
      return {
        x: Number(image.dataset.lightboxPanX),
        y: Number(image.dataset.lightboxPanY),
        maxX: Math.max(0, (1600 * fit * scale - rect.width) / 2),
        maxY: Math.max(0, (900 * fit * scale - rect.height) / 2)
      }
    })
    assert.ok(panState)
    assert.ok(panState!.x > 0 && panState!.y > 0)
    assert.ok(Math.abs(panState!.x) <= panState!.maxX + 1)
    assert.ok(Math.abs(panState!.y) <= panState!.maxY + 1)

    await galleryPage.locator('[data-lightbox-reset]').click()
    await galleryPage.waitForFunction(() => document.querySelector('[data-lightbox-zoom-level]')?.textContent === '100%')
    await galleryPage.locator('[data-lightbox-next]').click()
    await galleryPage.waitForFunction(() => document.querySelector('[data-lightbox-counter]')?.textContent === '2 / 2')
    assert.equal(await galleryPage.locator('[data-lightbox-image]').getAttribute('data-lightbox-scale'), '1')
    await galleryPage.keyboard.press('Escape')
    await galleryPage.waitForFunction(() => !document.querySelector('[data-gallery-lightbox]')?.hasAttribute('open'))
    await galleryPage.waitForFunction(() => getComputedStyle(document.body).overflow !== 'hidden')
    assert.notEqual(await galleryPage.evaluate(() => getComputedStyle(document.body).overflow), 'hidden')
    await galleryPage.waitForFunction(() => document.activeElement?.getAttribute('data-gallery-image-id') === '1')

    const gameTab = galleryPage.locator('[data-gallery-tab="game"]')
    await gameTab.scrollIntoViewIfNeeded()
    await galleryPage.evaluate(() => {
      document.querySelector<HTMLButtonElement>('[data-gallery-tab="game"]')?.click()
      document.querySelector<HTMLButtonElement>('[data-gallery-tab="artwork"]')?.click()
    })
    await galleryPage.waitForTimeout(220)
    assert.equal(await galleryPage.locator('[data-gallery-archive]').getAttribute('data-active-tag'), 'artwork')
    assert.equal(await galleryPage.locator('[data-gallery-tab="artwork"]').getAttribute('aria-selected'), 'true')
    await gameTab.click()
    await galleryPage.waitForFunction(() => (document.querySelector('[data-gallery-status]')?.textContent || '').includes('1 张图片'))
    await galleryPage.waitForFunction(() => document.querySelector('[data-gallery-timeline]')?.getAttribute('data-transition') === 'entering')
    assert.equal(await galleryPage.locator('[data-gallery-archive]').getAttribute('data-active-tag'), 'game')
    assert.equal(await galleryPage.locator('.gallery-masonry').evaluate(element => getComputedStyle(element).display), 'grid')
    const brokenCard = galleryPage.locator('[data-gallery-image-id="3"]')
    await galleryPage.waitForFunction(() => document.querySelector('[data-gallery-image-id="3"]')?.getAttribute('data-image-state') === 'error')
    assert.equal(await brokenCard.locator('.gallery-image-fallback').isVisible(), true)
    assert.match(await brokenCard.locator('img').evaluate(image => image.style.aspectRatio), /^1\.333/)

    const mobileGalleryPage = await context.newPage()
    await mobileGalleryPage.setViewportSize({ width: 390, height: 844 })
    await mobileGalleryPage.goto(`${baseUrl}/gallery`, { waitUntil: 'domcontentloaded' })
    await mobileGalleryPage.waitForFunction(() => (document.querySelector('[data-gallery-status]')?.textContent || '').includes('2 张图片'))
    const galleryOverflow = await mobileGalleryPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert.ok(galleryOverflow <= 1, `gallery overflows mobile viewport by ${galleryOverflow}px`)
    await mobileGalleryPage.close()

    galleryHeroMode = 'empty'
    const emptyHeroPage = await context.newPage()
    await emptyHeroPage.goto(`${baseUrl}/gallery`, { waitUntil: 'domcontentloaded' })
    await emptyHeroPage.waitForFunction(() => (document.querySelector('[data-gallery-status]')?.textContent || '').includes('2 张图片'))
    assert.equal(await emptyHeroPage.locator('[data-gallery-hero]').isHidden(), true)
    assert.equal(await emptyHeroPage.locator('[data-gallery-archive]').isVisible(), true)
    await emptyHeroPage.close()
    galleryHeroMode = 'configured'

    galleryFailNext = true
    const retryGalleryPage = await context.newPage()
    await retryGalleryPage.goto(`${baseUrl}/gallery`, { waitUntil: 'domcontentloaded' })
    await retryGalleryPage.locator('[data-gallery-error]').waitFor({ state: 'visible' })
    assert.equal(await retryGalleryPage.locator('[data-gallery-hero]').isHidden(), true)
    await retryGalleryPage.locator('[data-gallery-retry]').click()
    await retryGalleryPage.waitForFunction(() => (document.querySelector('[data-gallery-status]')?.textContent || '').includes('2 张图片'))
    assert.equal(await retryGalleryPage.locator('[data-gallery-error]').isHidden(), true)
    assert.equal(await retryGalleryPage.locator('[data-gallery-hero]').isVisible(), true)
    await retryGalleryPage.close()

    assert.deepEqual(
      galleryErrors.filter(error => !/status of (404|500)/.test(error)),
      []
    )

    const archivePage = await context.newPage()
    const archiveErrors = trackErrors(archivePage)
    await archivePage.goto(`${baseUrl}/archive`, { waitUntil: 'domcontentloaded' })
    const archiveTagButton = archivePage.locator('[data-archive-tag]').first()
    await archiveTagButton.waitFor({ state: 'visible' })
    assert.equal(await archiveTagButton.evaluate(element => element.tagName), 'BUTTON')
    const archiveTag = await archiveTagButton.getAttribute('data-archive-tag')
    assert.ok(archiveTag)
    const archiveTagCount = Number((await archiveTagButton.locator('small').textContent())?.trim() || 0)
    assert.ok(archiveTagCount > 0)
    await archiveTagButton.click()
    await archivePage.waitForFunction(tag => new URLSearchParams(window.location.search).get('tag') === tag, archiveTag)
    await archivePage.waitForFunction(tag => {
      const button = [...document.querySelectorAll<HTMLButtonElement>('[data-archive-tag]')]
        .find(item => item.dataset.archiveTag === tag)
      return button?.getAttribute('aria-pressed') === 'true'
    }, archiveTag)
    assert.ok((await archivePage.locator('[data-archive-status]').textContent() || '').includes(`#${archiveTag}`))
    assert.equal(await archivePage.locator('[data-archive-entry]:visible').count(), archiveTagCount)
    await archivePage.reload({ waitUntil: 'domcontentloaded' })
    await archivePage.waitForFunction(tag => {
      const button = [...document.querySelectorAll<HTMLButtonElement>('[data-archive-tag]')]
        .find(item => item.dataset.archiveTag === tag)
      return button?.getAttribute('aria-pressed') === 'true'
    }, archiveTag)
    assert.equal(await archivePage.locator('[data-archive-entry]:visible').count(), archiveTagCount)
    await archivePage.locator('[data-archive-tag]').first().click()
    await archivePage.waitForFunction(() => !new URLSearchParams(window.location.search).get('tag'))
    assert.equal(await archivePage.locator('[data-archive-entry]:visible').count(), await archivePage.locator('[data-archive-entry]').count())
    await archivePage.goBack({ waitUntil: 'domcontentloaded' })
    await archivePage.waitForFunction(tag => new URLSearchParams(window.location.search).get('tag') === tag, archiveTag)
    await archivePage.waitForFunction(tag => {
      const button = [...document.querySelectorAll<HTMLButtonElement>('[data-archive-tag]')]
        .find(item => item.dataset.archiveTag === tag)
      return button?.getAttribute('aria-pressed') === 'true'
    }, archiveTag)
    await archivePage.locator('[data-archive-clear]').click()
    await archivePage.waitForFunction(() => !new URLSearchParams(window.location.search).get('tag'))
    assert.deepEqual(archiveErrors, [])
    await archivePage.close()

    const diaryPage = await context.newPage()
    const diaryErrors = trackErrors(diaryPage)
    await diaryPage.goto(`${baseUrl}/archive/diary`, { waitUntil: 'domcontentloaded' })
    const firstYearButton = diaryPage.locator('[data-diary-year]:not([data-diary-year=""])').first()
    await firstYearButton.waitFor({ state: 'visible' })
    assert.equal(await firstYearButton.evaluate(element => element.tagName), 'BUTTON')
    const selectedYear = await firstYearButton.getAttribute('data-diary-year')
    assert.ok(selectedYear)
    await firstYearButton.click()
    await diaryPage.waitForFunction(year => new URLSearchParams(window.location.search).get('year') === year, selectedYear)
    await diaryPage.locator('[data-diary-month-row]').waitFor({ state: 'visible' })
    const firstMonthButton = diaryPage.locator('[data-diary-month]:not([data-diary-month=""]):visible').first()
    await firstMonthButton.waitFor({ state: 'visible' })
    const selectedMonth = await firstMonthButton.getAttribute('data-diary-month')
    assert.ok(selectedMonth)
    await firstMonthButton.click()
    await diaryPage.waitForFunction(({ year, month }) => {
      const params = new URLSearchParams(window.location.search)
      return params.get('year') === year && params.get('month') === month
    }, { year: selectedYear!, month: selectedMonth! })
    const expectedPrefix = `${selectedYear}-${selectedMonth!.padStart(2, '0')}`
    const diaryVisibleCount = await diaryPage.locator('[data-diary-entry]:visible').count()
    assert.ok(diaryVisibleCount > 0)
    assert.match(await diaryPage.locator('[data-diary-status]').textContent() || '', new RegExp(`${selectedYear}年${selectedMonth}月`))
    const diaryVisibleDates = await diaryPage.locator('[data-diary-entry]:visible').evaluateAll(elements => (
      elements.map(element => element.getAttribute('data-entry-date') || '')
    ))
    assert.ok(diaryVisibleDates.every(date => date.startsWith(expectedPrefix)))
    await diaryPage.goBack({ waitUntil: 'domcontentloaded' })
    await diaryPage.waitForFunction(year => {
      const params = new URLSearchParams(window.location.search)
      return params.get('year') === year && !params.get('month')
    }, selectedYear)
    assert.match(await diaryPage.locator('[data-diary-status]').textContent() || '', /年 · 共 \d+ 篇/)
    await diaryPage.locator('[data-diary-year=""]').click()
    await diaryPage.waitForFunction(() => !new URLSearchParams(window.location.search).get('year'))
    assert.equal(await diaryPage.locator('[data-diary-entry]:visible').count(), await diaryPage.locator('[data-diary-entry]').count())
    await diaryPage.goto(`${baseUrl}/archive/diary?year=1999&month=2`, { waitUntil: 'domcontentloaded' })
    await diaryPage.waitForFunction(() => (document.querySelector('[data-diary-status]')?.textContent || '').includes('共 0 篇'))
    assert.equal(await diaryPage.locator('[data-diary-empty]').isVisible(), true)
    assert.deepEqual(diaryErrors, [])
    await diaryPage.close()

    const aboutPage = await context.newPage()
    const aboutErrors = trackErrors(aboutPage)
    await aboutPage.goto(`${baseUrl}/about`, { waitUntil: 'domcontentloaded' })
    assert.ok(await aboutPage.locator('[data-about-reveal]').count() >= 9)
    assert.equal(await aboutPage.locator('[data-about-stat]').count(), 3)
    assert.equal(await aboutPage.locator('[data-about-avatar-reveal]').count(), 1)
    await aboutPage.waitForFunction(() => document.querySelector('[data-about-page]')?.getAttribute('data-about-motion') === 'on')
    assert.match(await aboutPage.locator('[data-about-avatar]').evaluate(image => getComputedStyle(image).animationName), /about-avatar-float/)
    assert.ok(await aboutPage.locator('[data-site-footer] .site-footer__nav a').count() >= 8)
    assert.equal(await aboutPage.locator('[data-site-footer] .site-footer__nav a[href="/sitemap-index.xml"]').count(), 1)
    assert.match(await aboutPage.locator('[data-site-footer]').evaluate(element => getComputedStyle(element).backdropFilter), /blur/)
    await aboutPage.emulateMedia({ reducedMotion: 'reduce' })
    await aboutPage.reload({ waitUntil: 'load' })
    assert.equal(await aboutPage.locator('[data-about-page]').getAttribute('data-about-motion'), null)
    assert.equal(await aboutPage.locator('[data-about-avatar]').evaluate(image => getComputedStyle(image).animationName), 'none')
    assert.equal(await aboutPage.locator('[data-about-reveal]').first().evaluate(element => getComputedStyle(element).opacity), '1')
    assert.deepEqual(aboutErrors, [])
    await aboutPage.close()

    const noJsContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } })
    await installRoutes(noJsContext, port)
    const noJsAboutPage = await noJsContext.newPage()
    await noJsAboutPage.goto(`${baseUrl}/about`, { waitUntil: 'domcontentloaded' })
    assert.equal(await noJsAboutPage.locator('[data-about-reveal]').first().isVisible(), true)
    assert.equal(await noJsAboutPage.locator('[data-about-reveal]').first().evaluate(element => getComputedStyle(element).opacity), '1')
    assert.equal(await noJsAboutPage.locator('[data-about-stat]').count(), 3)
    const noJsHomePage = await noJsContext.newPage()
    await noJsHomePage.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' })
    const noJsHomeImage = noJsHomePage.locator('[data-image-frame] img').first()
    assert.ok(await noJsHomeImage.count() > 0, 'home page must render cover images without JavaScript')
    assert.equal(await noJsHomeImage.evaluate(image => getComputedStyle(image).opacity), '1')
    await noJsContext.close()

    const gamesPage = await context.newPage()
    const gamesErrors = trackErrors(gamesPage)
    await gamesPage.goto(`${baseUrl}/games`, { waitUntil: 'domcontentloaded' })
    await gamesPage.waitForFunction(() => !document.querySelector('[data-steam-content]')?.hasAttribute('hidden'))
    assert.equal(await gamesPage.locator('.steam-rail').count(), 1)
    assert.deepEqual(gamesErrors, [])

    console.log(JSON.stringify({
      ok: true,
      checks: [
        'star-rating', 'steps', 'image-comparison', 'typewriter', 'github-card', 'spoiler',
        'collapse', 'tabs', 'code-playground', 'code-copy', 'image-lightbox', 'web-embed', 'mobile-overflow',
        'theme-atmosphere', 'navigation-search', 'home-welcome', 'home-browser', 'home-sidebar',
        'article-reading', 'gallery-hero-lightbox', 'archive-diary-filters', 'about-motion', 'games'
      ]
    }, null, 2))
  } catch (error) {
    if (previewError.trim()) console.error(previewError.trim())
    throw error
  } finally {
    await browser?.close()
    await stopPreview(preview)
    await rm(fixturePath, { force: true })
  }
}

await main()
