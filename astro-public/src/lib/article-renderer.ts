import { renderHtmlFromDocument } from '@comark/html'
import shiki from '@comark/plugin-shiki'
import { createMarkdownParser, type ElementNode, type MarkdownDocument, type Node } from 'comark'
import security from 'comark/plugins/security'
import { fromHtml } from 'hast-util-from-html'
import { toHtml } from 'hast-util-to-html'
import type { Element, ElementContent, Root } from 'hast'

import type { MermaidRenderer, MermaidVariant } from './mermaid.ts'

type RenderContext = {
  render: (nodes: Node[] | ElementNode) => Promise<string>
}

type ComponentRenderer = (element: ElementNode, context: RenderContext) => string | Promise<string>

export type RenderedArticle = {
  html: string
  warnings: string[]
  headings: ArticleHeading[]
}

export type ArticleHeading = {
  depth: number
  id: string
  text: string
}

export type RenderArticleOptions = {
  renderMermaid?: boolean
  mermaidRenderer?: MermaidRenderer
}

const BLOCKED_HTML_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'meta',
  'link',
  'base'
]

const HTML_TAGS = new Set([
  'a', 'abbr', 'address', 'article', 'aside', 'audio', 'b', 'bdi', 'bdo', 'blockquote', 'br',
  'caption', 'cite', 'code', 'col', 'colgroup', 'data', 'dd', 'del', 'details', 'dfn', 'div',
  'dl', 'dt', 'em', 'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'header', 'hr', 'i', 'img', 'ins', 'kbd', 'li', 'main', 'mark', 'nav', 'ol', 'p', 'picture',
  'pre', 'q', 'rp', 'rt', 'ruby', 's', 'samp', 'section', 'small', 'span', 'strong', 'sub',
  'summary', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'time', 'tr', 'u', 'ul',
  'var', 'video', 'wbr'
])

const SUPPORTED_COMPONENTS = new Set([
  'alert',
  'code-playground',
  'collapse',
  'github-card',
  'image-comparison',
  'image-enhanced',
  'link-card',
  'spoiler',
  'star-rating',
  'steps',
  'tabs',
  'type-writer',
  'web-embed'
])

const parser = createMarkdownParser({
  plugins: [
    shiki(),
    security({
      blockedTags: BLOCKED_HTML_TAGS
    })
  ]
})

const escapeHtml = (value: unknown): string => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;')

const nodeText = (node: Node): string => {
  if (typeof node === 'string') return node
  if (!Array.isArray(node) || node[0] === null) return ''
  const children = node.slice(2) as Node[]
  return children.map(nodeText).join('')
}

const readProp = (attrs: ElementNode[1], name: string): unknown => {
  if (name in attrs) return attrs[name]
  const boundName = `:${name}`
  if (boundName in attrs) return attrs[boundName]
  return undefined
}

const asString = (value: unknown, fallback = ''): string => {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return fallback
}

const asBoolean = (value: unknown): boolean => value === true || value === '' || value === 'true'

const asPositiveInteger = (value: unknown): number | undefined => {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

const asStringArray = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.map(item => asString(item)).filter(Boolean)
  if (typeof value !== 'string') return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.map(item => asString(item)).filter(Boolean) : []
  } catch {
    return []
  }
}

const safeUrl = (value: unknown, { allowMailto = false } = {}): string => {
  const raw = asString(value).trim()
  if (!raw) return ''
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw

  try {
    const url = new URL(raw)
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href
    if (allowMailto && url.protocol === 'mailto:') return url.href
  } catch {
    return ''
  }

  return ''
}

const splitComponentChildren = (children: Node[]): { named: Map<string, Node[]>; defaultNodes: Node[] } => {
  const named = new Map<string, Node[]>()
  const defaultNodes: Node[] = []

  for (const child of children) {
    if (Array.isArray(child) && child[0] === 'template') {
      const name = asString(child[1].name, 'default')
      named.set(name, child.slice(2) as Node[])
    } else {
      defaultNodes.push(child)
    }
  }

  if (defaultNodes.length > 0 && !named.has('default')) named.set('default', defaultNodes)
  if (defaultNodes.length > 0 && named.has('default')) named.get('default')!.push(...defaultNodes)

  return { named, defaultNodes }
}

const stripSingleParagraph = (html: string): string => html.trim().replace(/^<p>([\s\S]*)<\/p>$/, '$1')

/**
 * Comark's render() treats an array whose first item is a string as one element tuple.
 * Slot contents often start with text, so wrap the nodes in a template element to force
 * node-list rendering and then remove the inert wrapper.
 */
const renderNodes = async (context: RenderContext, nodes: Node[]): Promise<string> => {
  if (nodes.length === 0) return ''
  const wrapped = await context.render([['template', {}, ...nodes]])
  return wrapped.trim().replace(/^<template>([\s\S]*)<\/template>$/, '$1')
}

const renderNamedSlot = async (
  context: RenderContext,
  slots: Map<string, Node[]>,
  name: string
): Promise<string> => {
  const nodes = slots.get(name)
  return nodes?.length ? await renderNodes(context, nodes) : ''
}

const renderDefaultSlot = async (context: RenderContext, slots: Map<string, Node[]>, defaultNodes: Node[]): Promise<string> => {
  if (slots.has('default')) return await renderNodes(context, slots.get('default')!)
  return defaultNodes.length ? await renderNodes(context, defaultNodes) : ''
}

const renderAlert: ComponentRenderer = async (node, context) => {
  const [, attrs, ...children] = node
  const slots = splitComponentChildren(children)
  const type = asString(readProp(attrs, 'type'), 'info').replace(/[^a-z0-9-]/gi, '').toLowerCase() || 'info'
  const titleHtml = await renderNamedSlot(context, slots.named, 'title')
  const bodyHtml = await renderDefaultSlot(context, slots.named, slots.defaultNodes)
  const title = titleHtml
    ? `<p class="content-alert__title">${stripSingleParagraph(titleHtml)}</p>`
    : ''

  return `<aside class="content-alert content-alert--${escapeHtml(type)}" role="note" data-content-alert>${title}<div class="content-alert__body">${bodyHtml}</div></aside>`
}

const renderTabs: ComponentRenderer = async (node, context) => {
  const [, attrs, ...children] = node
  const slots = splitComponentChildren(children)
  const tabSlots = [...slots.named.entries()].filter(([name]) => name.startsWith('tab-'))
  const configuredLabels = asStringArray(readProp(attrs, 'labels'))
  const labels = tabSlots.length > 0
    ? tabSlots.map(([name], index) => configuredLabels[index] || `Tab ${index + 1}`)
    : configuredLabels
  const panels = tabSlots.length > 0
    ? tabSlots
    : labels.map((_, index) => [`tab-${index}`, slots.named.get(`tab-${index}`) ?? []] as const)

  const labelHtml = labels.map((label, index) => (
    `<button type="button" class="content-tabs__tab" role="tab" aria-selected="${index === 0 ? 'true' : 'false'}" data-content-tab="${index}">${escapeHtml(label)}</button>`
  )).join('')
  const panelHtml: string[] = []
  for (const [index, [, nodes]] of panels.entries()) {
    const content = await renderNodes(context, nodes)
    panelHtml.push(`<section class="content-tabs__panel" role="tabpanel" data-content-tab-panel="${index}">${content}</section>`)
  }

  return `<div class="content-tabs" data-content-tabs data-enhanced="false"><div class="content-tabs__tabs" role="tablist" aria-label="Content tabs">${labelHtml}</div><div class="content-tabs__panels">${panelHtml.join('')}</div></div>`
}

const renderSteps: ComponentRenderer = (node) => {
  const [, attrs] = node
  const stepsValue = readProp(attrs, 'steps')
  const steps = Array.isArray(stepsValue) ? stepsValue : []
  const current = asPositiveInteger(readProp(attrs, 'current'))
  const status = asString(readProp(attrs, 'status')).replace(/[^a-z0-9-]/gi, '').toLowerCase()
  const items = steps.map((step, index) => {
    const title = typeof step === 'object' && step !== null
      ? asString((step as Record<string, unknown>).title, `Step ${index + 1}`)
      : asString(step, `Step ${index + 1}`)
    const state = current === index + 1 ? status || 'current' : index + 1 < (current ?? 0) ? 'done' : 'pending'
    return `<li class="content-steps__item content-steps__item--${escapeHtml(state)}">${escapeHtml(title)}</li>`
  }).join('')

  return `<ol class="content-steps" data-content-steps>${items}</ol>`
}

const renderCollapse: ComponentRenderer = async (node, context) => {
  const [, attrs, ...children] = node
  const title = asString(readProp(attrs, 'title'), 'More content')
  return `<details class="content-collapse" data-content-collapse><summary class="content-collapse__summary">${escapeHtml(title)}</summary><div class="content-collapse__body">${await renderNodes(context, children)}</div></details>`
}

const renderImageEnhanced: ComponentRenderer = (node) => {
  const [, attrs] = node
  const src = safeUrl(readProp(attrs, 'src'))
  if (!src) return ''
  const caption = asString(readProp(attrs, 'caption'))
  const alt = asString(readProp(attrs, 'alt'), caption)
  const width = asPositiveInteger(readProp(attrs, 'width'))
  const height = asPositiveInteger(readProp(attrs, 'height'))
  const zoomable = asBoolean(readProp(attrs, 'zoomable'))
  const dimensions = `${width ? ` width="${width}"` : ''}${height ? ` height="${height}"` : ''}`
  const captionHtml = caption ? `<figcaption class="content-image__caption">${escapeHtml(caption)}</figcaption>` : ''
  const zoomAttr = zoomable ? ' data-zoomable' : ''

  return `<figure class="content-image" data-content-image${zoomAttr}><img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}"${dimensions} loading="lazy" decoding="async">${captionHtml}</figure>`
}

const renderWebEmbed: ComponentRenderer = (node) => {
  const [, attrs] = node
  const url = safeUrl(readProp(attrs, 'url'))
  if (!url) return ''
  const aspectRatio = asString(readProp(attrs, 'aspectRatio'), '16/9').replace(/[^0-9/.]/g, '')
  let host = 'External content'
  try {
    host = new URL(url).hostname
  } catch {
    return ''
  }

  return `<div class="content-embed" data-content-embed data-url="${escapeHtml(url)}" data-aspect-ratio="${escapeHtml(aspectRatio)}"><a class="content-embed__link" href="${escapeHtml(url)}" rel="noopener noreferrer" target="_blank">${escapeHtml(host)}</a></div>`
}

const renderLinkCard: ComponentRenderer = (node) => {
  const [, attrs] = node
  const url = safeUrl(readProp(attrs, 'url'))
  if (!url) return ''
  const title = asString(readProp(attrs, 'title') ?? readProp(attrs, 'text'), url)
  const description = asString(readProp(attrs, 'description'))
  const descriptionHtml = description ? `<span class="content-link-card__description">${escapeHtml(description)}</span>` : ''
  return `<a class="content-link-card" href="${escapeHtml(url)}" rel="noopener noreferrer" target="_blank" data-content-link-card><span class="content-link-card__title">${escapeHtml(title)}</span>${descriptionHtml}</a>`
}

const renderGithubCard: ComponentRenderer = (node) => {
  const [, attrs] = node
  const repo = asString(readProp(attrs, 'repo')).replace(/^\/+|\/+$/g, '')
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) return ''
  const branch = asString(readProp(attrs, 'branch'))
  const href = `https://github.com/${repo}${branch ? `/tree/${encodeURIComponent(branch)}` : ''}`
  return `<a class="content-github-card" href="${escapeHtml(href)}" rel="noopener noreferrer" target="_blank" data-content-github-card data-repo="${escapeHtml(repo)}">${escapeHtml(repo)}</a>`
}

const renderStarRating: ComponentRenderer = (node) => {
  const [, attrs] = node
  const rating = Math.max(0, Math.min(5, Number(readProp(attrs, 'rating')) || 0))
  const label = asString(readProp(attrs, 'label'), `${rating} out of 5 stars`)
  const stars = '★'.repeat(Math.round(rating)) + '☆'.repeat(5 - Math.round(rating))
  return `<div class="content-star-rating" role="img" aria-label="${escapeHtml(label)}" data-content-star-rating><span aria-hidden="true">${stars}</span></div>`
}

const renderCodePlayground: ComponentRenderer = (node) => {
  const [, attrs, ...children] = node
  const lang = asString(readProp(attrs, 'lang'), 'text').replace(/[^a-z0-9#+-]/gi, '')
  const title = asString(readProp(attrs, 'title'), 'Code Playground')
  const runnable = asBoolean(readProp(attrs, 'runnable'))
    && ['javascript', 'js', 'node'].includes(lang.toLowerCase())
  const code = children.map(nodeText).join('').replace(/\r\n/g, '\n').trim()
  return `<div class="content-playground" data-content-playground data-lang="${escapeHtml(lang)}"${runnable ? ' data-runnable' : ''} data-title="${escapeHtml(title)}"><div class="content-playground__header"><div class="content-playground__meta"><span class="content-playground__title">${escapeHtml(title)}</span><span class="content-playground__lang">${escapeHtml(lang)}</span></div><div class="content-playground__actions">${runnable ? '<button type="button" class="content-playground__run" data-playground-run>运行</button>' : ''}<button type="button" class="content-playground__copy" data-playground-copy>复制代码</button></div></div><pre class="content-playground__code"><code class="language-${escapeHtml(lang)}">${escapeHtml(code)}</code></pre><div class="content-playground__output" data-playground-output role="status" aria-live="polite" hidden></div></div>`
}

const renderImageComparison: ComponentRenderer = (node) => {
  const [, attrs] = node
  const before = safeUrl(readProp(attrs, 'before'))
  const after = safeUrl(readProp(attrs, 'after'))
  if (!before || !after) return ''
  const alt = asString(readProp(attrs, 'alt'), 'Image comparison')
  return `<div class="content-image-comparison" data-content-image-comparison><img src="${escapeHtml(before)}" alt="Before: ${escapeHtml(alt)}" loading="lazy" decoding="async"><img src="${escapeHtml(after)}" alt="After: ${escapeHtml(alt)}" loading="lazy" decoding="async"></div>`
}

const renderSpoiler: ComponentRenderer = async (node, context) => {
  const [, attrs, ...children] = node
  const label = asString(readProp(attrs, 'label'), 'Spoiler')
  return `<details class="content-spoiler" data-content-spoiler><summary>${escapeHtml(label)}</summary><div class="content-spoiler__body">${await renderNodes(context, children)}</div></details>`
}

const renderTypeWriter: ComponentRenderer = (node) => {
  const [, attrs] = node
  const text = asString(readProp(attrs, 'text'))
  const speed = asPositiveInteger(readProp(attrs, 'speed')) ?? 60
  return `<span class="content-typewriter" data-content-typewriter data-speed="${speed}">${escapeHtml(text)}</span>`
}

const contentComponents: Record<string, ComponentRenderer> = {
  alert: renderAlert,
  'code-playground': renderCodePlayground,
  collapse: renderCollapse,
  'github-card': renderGithubCard,
  'image-comparison': renderImageComparison,
  'image-enhanced': renderImageEnhanced,
  'link-card': renderLinkCard,
  spoiler: renderSpoiler,
  'star-rating': renderStarRating,
  steps: renderSteps,
  tabs: renderTabs,
  'type-writer': renderTypeWriter,
  'web-embed': renderWebEmbed
}

const collectUnsupportedComponents = (nodes: Node[], warnings: string[]): void => {
  for (const node of nodes) {
    if (!Array.isArray(node)) continue
    const [tag, attrs, ...children] = node
    if (!tag) continue

    const isRawHtml = attrs?.$?.html === 1
    if (!isRawHtml && !HTML_TAGS.has(tag) && tag !== 'template' && !SUPPORTED_COMPONENTS.has(tag)) {
      warnings.push(`Unsupported content component: ${tag}`)
    }

    collectUnsupportedComponents(children, warnings)
  }
}

const collectHeadings = (nodes: Node[], headings: ArticleHeading[]): void => {
  for (const node of nodes) {
    if (!Array.isArray(node) || node[0] === null) continue
    const tag = node[0]
    const attrs = node[1]
    const children = node.slice(2) as Node[]
    const depth = /^h([2-4])$/.exec(tag)?.[1]
    if (depth && typeof attrs.id === 'string') {
      headings.push({
        depth: Number(depth),
        id: attrs.id,
        text: children.map(nodeText).join('').trim()
      })
    }
    collectHeadings(children, headings)
  }
}

const transformUnsupportedComponents = ({ tag, node }: { tag: string; node: ElementNode }) => {
  if (node[1]?.$?.html === 1 || HTML_TAGS.has(tag) || tag === 'template' || SUPPORTED_COMPONENTS.has(tag)) return undefined
  return {
    tag: 'div',
    props: {
      class: 'content-unsupported',
      'data-unsupported-component': tag
    }
  }
}

const renderDocument = async (document: MarkdownDocument): Promise<string> => {
  return await renderHtmlFromDocument(document, {
    components: contentComponents,
    transformNode: transformUnsupportedComponents
  })
}

const hasMermaidBlocks = (nodes: Node[]): boolean => {
  for (const node of nodes) {
    if (!Array.isArray(node) || node[0] === null) continue
    if (node[0] === 'pre' && node[1].language === 'mermaid') return true
    if (hasMermaidBlocks(node.slice(2) as Node[])) return true
  }
  return false
}

const textContent = (node: ElementContent): string => {
  if (node.type === 'text') return node.value
  if (node.type === 'element') return node.children.map(textContent).join('')
  return ''
}

const createMermaidWrapper = (variant: MermaidVariant): Element => ({
  type: 'element',
  tagName: 'div',
  properties: { className: ['mermaid-diagram'] },
  children: [
    {
      type: 'element',
      tagName: 'div',
      properties: { className: ['mermaid-diagram__variant', 'mermaid-diagram__variant--light'] },
      children: fromHtml(variant.light, { fragment: true }).children as ElementContent[]
    },
    {
      type: 'element',
      tagName: 'div',
      properties: { className: ['mermaid-diagram__variant', 'mermaid-diagram__variant--dark'] },
      children: fromHtml(variant.dark, { fragment: true }).children as ElementContent[]
    }
  ]
})

const applyMermaidDiagrams = async (
  html: string,
  renderer: MermaidRenderer
): Promise<{ html: string; failed: boolean }> => {
  const tree = fromHtml(html, { fragment: true }) as Root
  const blocks: Array<{ parent: Root | Element; index: number; source: string }> = []

  const walk = (parent: Root | Element) => {
    parent.children.forEach((child, index) => {
      if (child.type !== 'element') return
      const languageValue = child.properties.dataLanguage ?? child.properties.language
      const language = typeof languageValue === 'string' ? languageValue : ''
      if (child.tagName === 'pre' && language === 'mermaid') {
        const source = textContent(child).trim()
        if (source) blocks.push({ parent, index, source })
        return
      }
      walk(child)
    })
  }

  walk(tree)
  if (blocks.length === 0) return { html, failed: false }

  try {
    const variants = await renderer(blocks.map(block => block.source))
    let failed = false
    blocks.forEach((block, index) => {
      const variant = variants[index]
      if (!variant) {
        failed = true
        return
      }
      block.parent.children[block.index] = createMermaidWrapper(variant)
    })
    return { html: toHtml(tree), failed }
  } catch {
    return { html, failed: true }
  }
}

export async function renderArticleMarkdown(
  markdown: string,
  options: RenderArticleOptions = {}
): Promise<RenderedArticle> {
  const document = await parser(markdown)
  const warnings: string[] = []
  const headings: ArticleHeading[] = []
  collectUnsupportedComponents(document.nodes, warnings)
  collectHeadings(document.nodes, headings)
  let html = await renderDocument(document)

  if (options.renderMermaid !== false && hasMermaidBlocks(document.nodes)) {
    const renderer = options.mermaidRenderer || (await import('./mermaid.ts')).renderMermaidVariants
    const result = await applyMermaidDiagrams(html, renderer)
    html = result.html
    if (result.failed) warnings.push('Mermaid build-time rendering fell back to a code block')
  }

  return { html, warnings, headings }
}
