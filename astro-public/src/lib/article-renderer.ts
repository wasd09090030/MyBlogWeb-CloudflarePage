import { renderHtmlFromDocument } from '@comark/html'
import shiki from '@comark/plugin-shiki'
import { createMarkdownParser, type ElementNode, type MarkdownDocument, type Node } from 'comark'
import security from 'comark/plugins/security'
import { fromHtml } from 'hast-util-from-html'
import { toHtml } from 'hast-util-to-html'
import type { Element, ElementContent, Root } from 'hast'

import { isAllowedEmbedHost } from './content-safety.ts'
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

const asBoolean = (value: unknown, defaultValue = false): boolean => {
  if (value === undefined || value === null) return defaultValue
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  const normalized = String(value).trim().toLowerCase()
  if (['false', '0', 'no', 'off'].includes(normalized)) return false
  return value === '' || ['true', '1', 'yes', 'on'].includes(normalized)
}

const asPositiveInteger = (value: unknown): number | undefined => {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

const asNonNegativeInteger = (value: unknown, fallback = 0): number => {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback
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

const normalizeCssLength = (value: unknown): string => {
  const raw = asString(value).trim()
  if (!raw) return ''
  if (/^\d+(?:\.\d+)?$/.test(raw)) return `${raw}px`
  return /^\d+(?:\.\d+)?(?:px|%|rem|em|vw|vh)$/i.test(raw) ? raw : ''
}

const toPositivePixels = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null
  const match = /^(\d+(?:\.\d+)?)(?:px)?$/i.exec(asString(value).trim())
  if (!match) return null
  const parsed = Number(match[1])
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

const getContentImageAspectRatio = (width: unknown, height: unknown): string => {
  const widthPixels = toPositivePixels(width)
  const heightPixels = toPositivePixels(height)
  return widthPixels && heightPixels ? `${widthPixels}/${heightPixels}` : '4/3'
}

const normalizeAspectRatio = (value: unknown, fallback = '16/9'): string => {
  const raw = asString(value, fallback).replace(/\s+/g, '')
  const match = /^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(raw)
  if (!match || Number(match[1]) <= 0 || Number(match[2]) <= 0) return fallback
  return `${match[1]}/${match[2]}`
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
  const rawType = asString(readProp(attrs, 'type'), 'info').replace(/[^a-z0-9-]/gi, '').toLowerCase()
  const type = ['info', 'success', 'warning', 'error'].includes(rawType)
    ? rawType
    : rawType === 'danger'
      ? 'error'
      : 'info'
  const titleHtml = await renderNamedSlot(context, slots.named, 'title')
  const bodyHtml = await renderDefaultSlot(context, slots.named, slots.defaultNodes)
  const title = titleHtml
    ? `<h4 class="content-alert__title">${stripSingleParagraph(titleHtml)}</h4>`
    : ''

  return `<aside class="content-alert content-alert--${escapeHtml(type)}" role="note" data-content-alert data-alert-type="${escapeHtml(type)}"><span class="content-alert__icon" aria-hidden="true"></span><div class="content-alert__content">${title}<div class="content-alert__body">${bodyHtml}</div></div></aside>`
}

const renderTabs: ComponentRenderer = async (node, context) => {
  const [, attrs, ...children] = node
  const slots = splitComponentChildren(children)
  const tabSlots = [...slots.named.entries()].filter(([name]) => name.startsWith('tab-'))
  const configuredLabels = asStringArray(readProp(attrs, 'labels'))
  const labels = tabSlots.length > 0
    ? tabSlots.map(([,], index) => configuredLabels[index] || `Tab ${index + 1}`)
    : configuredLabels.length > 0
      ? configuredLabels
      : ['Tab 1', 'Tab 2', 'Tab 3']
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
  const total = steps.length
  const requestedCurrent = asPositiveInteger(readProp(attrs, 'current')) ?? 1
  const current = total > 0 ? Math.min(requestedCurrent, total) : 1
  const rawStatus = asString(readProp(attrs, 'status'), 'process').replace(/[^a-z0-9-]/gi, '').toLowerCase()
  const status = ['process', 'finish', 'error', 'wait'].includes(rawStatus) ? rawStatus : 'process'
  const vertical = asBoolean(readProp(attrs, 'vertical'), false)
  const size = asString(readProp(attrs, 'size'), 'medium').toLowerCase() === 'small' ? 'small' : 'medium'
  const clickable = asBoolean(readProp(attrs, 'clickable'), false)
  const showControls = asBoolean(readProp(attrs, 'showControls'), false)

  const items = steps.map((step, index) => {
    const record = typeof step === 'object' && step !== null ? step as Record<string, unknown> : {}
    const stepNumber = index + 1
    const title = escapeHtml(typeof step === 'object' && step !== null ? asString(record.title, `Step ${stepNumber}`) : asString(step, `Step ${stepNumber}`))
    const descriptionValue = typeof step === 'object' && step !== null ? asString(record.description) : ''
    const description = descriptionValue ? `<span class="content-steps__description">${escapeHtml(descriptionValue)}</span>` : ''
    const state = stepNumber === current ? status : stepNumber < current ? 'finish' : 'wait'
    const currentAttr = stepNumber === current ? ' aria-current="step"' : ''
    const content = `<span class="content-steps__indicator" aria-hidden="true">${stepNumber}</span><span class="content-steps__body"><strong class="content-steps__title">${title}</strong>${description}</span>`
    return clickable
      ? `<li class="content-steps__item content-steps__item--${escapeHtml(state)}" data-step-index="${stepNumber}"${currentAttr}><button type="button" class="content-steps__select" data-step-select="${stepNumber}">${content}</button></li>`
      : `<li class="content-steps__item content-steps__item--${escapeHtml(state)}" data-step-index="${stepNumber}"${currentAttr}>${content}</li>`
  }).join('')

  const controls = showControls
    ? `<div class="content-steps__controls" data-steps-controls><button type="button" class="content-steps__control" data-steps-prev${current <= 1 ? ' disabled' : ''}>上一步</button><button type="button" class="content-steps__control content-steps__control--primary" data-steps-next${current >= total ? ' hidden' : ''}>下一步</button><button type="button" class="content-steps__control content-steps__control--complete" data-steps-complete${current < total ? ' hidden' : ''}>完成</button></div>`
    : ''

  return `<div class="content-steps" data-content-steps data-current="${current}" data-total="${total}" data-status="${escapeHtml(status)}" data-vertical="${vertical}" data-size="${escapeHtml(size)}" data-clickable="${clickable}" data-show-controls="${showControls}"><ol class="content-steps__list">${items}</ol>${controls}</div>`
}

const renderCollapse: ComponentRenderer = async (node, context) => {
  const [, attrs, ...children] = node
  const slots = splitComponentChildren(children)
  const titleSlot = await renderNamedSlot(context, slots.named, 'title')
  const title = titleSlot
    ? stripSingleParagraph(titleSlot)
    : escapeHtml(asString(readProp(attrs, 'title'), '点击展开'))
  const bodyHtml = await renderDefaultSlot(context, slots.named, slots.defaultNodes)
  const open = asBoolean(readProp(attrs, 'defaultOpen'), false)

  return `<details class="content-collapse" data-content-collapse${open ? ' open' : ''}><summary class="content-collapse__summary"><span class="content-collapse__title">${title}</span><span class="content-collapse__toggle" aria-hidden="true">⌄</span></summary><div class="content-collapse__body">${bodyHtml}</div></details>`
}

const renderImageEnhanced: ComponentRenderer = (node) => {
  const [, attrs] = node
  const src = safeUrl(readProp(attrs, 'src'))
  if (!src) return ''
  const caption = asString(readProp(attrs, 'caption'))
  const alt = asString(readProp(attrs, 'alt'), caption)
  const title = asString(readProp(attrs, 'title'))
  const rawWidth = readProp(attrs, 'width')
  const rawHeight = readProp(attrs, 'height')
  const width = normalizeCssLength(rawWidth)
  const height = normalizeCssLength(rawHeight)
  const widthPixels = toPositivePixels(rawWidth)
  const heightPixels = toPositivePixels(rawHeight)
  const aspectRatio = getContentImageAspectRatio(rawWidth, rawHeight)
  const rawAlign = asString(readProp(attrs, 'align'), 'center').toLowerCase()
  const align = ['left', 'center', 'right'].includes(rawAlign) ? rawAlign : 'center'
  const shadow = asBoolean(readProp(attrs, 'shadow'), false)
  const border = asBoolean(readProp(attrs, 'border'), false)
  const rounded = asBoolean(readProp(attrs, 'rounded'), false)
  const zoomable = asBoolean(readProp(attrs, 'zoomable'), true)
  const lazy = asBoolean(readProp(attrs, 'lazy'), true)
  const style = `${width ? `max-width:${width};` : ''}${height ? `height:${height};` : ''}`
  const classes = [
    'content-image',
    `content-image--align-${align}`,
    shadow ? 'content-image--shadow' : '',
    border ? 'content-image--border' : '',
    rounded ? 'content-image--rounded' : ''
  ].filter(Boolean).join(' ')
  const captionText = caption || alt
  const captionHtml = captionText ? `<figcaption class="content-image__caption">${escapeHtml(captionText)}</figcaption>` : ''
  const titleAttr = title ? ` title="${escapeHtml(title)}"` : ''
  const dimensionAttrs = widthPixels && heightPixels ? ` width="${widthPixels}" height="${heightPixels}"` : ''

  return `<figure class="${classes}" data-content-image${zoomable ? ' data-zoomable' : ''}${style ? ` style="${style}"` : ''}><div class="content-image__frame" data-image-frame style="aspect-ratio:${aspectRatio}"><img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}"${titleAttr}${dimensionAttrs} loading="${lazy ? 'lazy' : 'eager'}" decoding="async"><span class="content-image__fallback" aria-hidden="true">图片加载失败</span></div>${captionHtml}</figure>`
}

const platformEmbedUrl = (platformValue: unknown, vidValue: unknown): string => {
  const platform = asString(platformValue).trim().toLowerCase()
  const vid = asString(vidValue).trim()
  if (!platform || !vid) return ''

  if (platform === 'youtube' && /^[A-Za-z0-9_-]{6,}$/.test(vid)) {
    return `https://www.youtube-nocookie.com/embed/${vid}?autoplay=0`
  }
  if (platform === 'bilibili') {
    if (/^BV[A-Za-z0-9]+$/i.test(vid)) return `https://player.bilibili.com/player.html?bvid=${vid}&high_quality=1&danmaku=0&autoplay=0`
    const av = /^av?(\d+)$/i.exec(vid)
    if (av) return `https://player.bilibili.com/player.html?aid=${av[1]}&high_quality=1&danmaku=0&autoplay=0`
  }
  if (['codepen', 'codesandbox', 'stackblitz'].includes(platform) && /^[A-Za-z0-9_./-]+$/.test(vid)) {
    if (platform === 'codepen') return `https://codepen.io/${vid}/embed`
    if (platform === 'codesandbox') return `https://codesandbox.io/embed/${vid}`
    return `https://stackblitz.com/edit/${vid}?embed=1`
  }
  return ''
}

const normalizeEmbedUrl = (value: unknown): string => {
  const raw = safeUrl(value)
  if (!raw || raw.startsWith('/')) return ''
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return ''
    const hostname = url.hostname.toLowerCase()
    const allowed = isAllowedEmbedHost(hostname)
    if (!allowed) return ''

    if (hostname === 'youtu.be') {
      const id = url.pathname.slice(1).split('/')[0]
      return /^[A-Za-z0-9_-]{6,}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=0` : ''
    }
    if (hostname === 'youtube.com' || hostname.endsWith('.youtube.com') || hostname === 'youtube-nocookie.com' || hostname.endsWith('.youtube-nocookie.com')) {
      const id = url.searchParams.get('v') || url.pathname.match(/\/embed\/([^/]+)/)?.[1]
      return id && /^[A-Za-z0-9_-]{6,}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=0` : ''
    }
    if (hostname === 'bilibili.com' || hostname.endsWith('.bilibili.com')) {
      const bv = url.pathname.match(/\/video\/(BV[A-Za-z0-9]+)/i)?.[1]
      if (bv) return `https://player.bilibili.com/player.html?bvid=${bv}&high_quality=1&danmaku=0&autoplay=0`
      const av = url.pathname.match(/\/video\/av(\d+)/i)?.[1]
      return av ? `https://player.bilibili.com/player.html?aid=${av}&high_quality=1&danmaku=0&autoplay=0` : ''
    }
    if (hostname === 'codepen.io' || hostname.endsWith('.codepen.io')) {
      const embed = url.href.replace('/pen/', '/embed/')
      return embed === url.href ? '' : embed
    }
    if (hostname === 'codesandbox.io' || hostname.endsWith('.codesandbox.io')) {
      return url.href.includes('/embed/') ? url.href : url.href.replace('/s/', '/embed/')
    }
    if (hostname === 'stackblitz.com' || hostname.endsWith('.stackblitz.com')) {
      url.searchParams.set('embed', '1')
      return url.href
    }
  } catch {
    return ''
  }
  return ''
}

const renderWebEmbed: ComponentRenderer = (node) => {
  const [, attrs] = node
  const requestedUrl = safeUrl(readProp(attrs, 'url'))
  const platform = asString(readProp(attrs, 'platform')).trim().toLowerCase()
  const vid = asString(readProp(attrs, 'vid')).trim()
  const embedUrl = platform && vid
    ? platformEmbedUrl(platform, vid)
    : normalizeEmbedUrl(requestedUrl)
  const rawAspectRatio = asString(readProp(attrs, 'aspectRatio'), '16/9').trim()
  const aspectRatio = rawAspectRatio ? normalizeAspectRatio(rawAspectRatio, '16/9') : ''
  const width = normalizeCssLength(readProp(attrs, 'width')) || '100%'
  const height = normalizeCssLength(readProp(attrs, 'height')) || '500px'
  const frameStyle = aspectRatio
    ? `aspect-ratio:${aspectRatio};width:100%`
    : `width:${width};height:${height}`
  const title = asString(readProp(attrs, 'title'), '嵌入内容')
  const caption = asString(readProp(attrs, 'caption'))

  if (!embedUrl) {
    if (!requestedUrl) return ''
    let host = '外部链接'
    try {
      host = new URL(requestedUrl).hostname
    } catch {
      return ''
    }
    return `<div class="content-embed content-embed--fallback" data-content-embed><a class="content-embed__link" href="${escapeHtml(requestedUrl)}" rel="noopener noreferrer" target="_blank">${escapeHtml(host)}</a></div>`
  }

  const allow = asString(readProp(attrs, 'allow'), 'accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture')
  const allowFullscreen = asBoolean(readProp(attrs, 'allowFullscreen'), true)
  const captionHtml = caption ? `<figcaption class="content-embed__caption">${escapeHtml(caption)}</figcaption>` : ''
  return `<div class="content-embed" data-content-embed data-url="${escapeHtml(requestedUrl || embedUrl)}" data-aspect-ratio="${escapeHtml(aspectRatio)}" data-platform="${escapeHtml(platform)}"><div class="content-embed__frame" style="${frameStyle}"><iframe data-content-embed-frame src="${escapeHtml(embedUrl)}" title="${escapeHtml(title)}" loading="lazy" allow="${escapeHtml(allow)}"${allowFullscreen ? ' allowfullscreen' : ''} sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>${captionHtml}</div>`
}

const renderLinkCard: ComponentRenderer = (node) => {
  const [, attrs] = node
  const url = safeUrl(readProp(attrs, 'url'))
  if (!url) return ''
  const title = asString(readProp(attrs, 'title') ?? readProp(attrs, 'text'), url)
  const description = asString(readProp(attrs, 'description'))
  const icon = asString(readProp(attrs, 'icon'), 'fa6-solid:cloud-arrow-down')
  const descriptionHtml = description ? `<span class="content-link-card__description">${escapeHtml(description)}</span>` : ''
  return `<a class="content-link-card" href="${escapeHtml(url)}" rel="noopener noreferrer" target="_blank" data-content-link-card data-icon="${escapeHtml(icon)}"><span class="content-link-card__icon" aria-hidden="true">↓</span><span class="content-link-card__content"><span class="content-link-card__title">${escapeHtml(title)}</span>${descriptionHtml}</span></a>`
}

const renderGithubCard: ComponentRenderer = (node) => {
  const [, attrs] = node
  const repo = asString(readProp(attrs, 'repo')).replace(/^\/+|\/+$/g, '')
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) return ''
  const branch = asString(readProp(attrs, 'branch'))
  const href = `https://github.com/${repo}${branch ? `/tree/${encodeURIComponent(branch)}` : ''}`
  return `<article class="content-github-card" data-content-github-card data-repo="${escapeHtml(repo)}" data-api="https://api.github.com/repos/${escapeHtml(repo)}"><a class="content-github-card__link" href="${escapeHtml(href)}" rel="noopener noreferrer" target="_blank"><span class="content-github-card__name">${escapeHtml(repo)}</span><span class="content-github-card__arrow" aria-hidden="true">↗</span></a><div class="content-github-card__body" data-github-card-body><p class="content-github-card__status">查看 GitHub 仓库信息</p></div></article>`
}

const renderStarRating: ComponentRenderer = (node) => {
  const [, attrs] = node
  const maxStarsValue = Number(readProp(attrs, 'maxStars'))
  const maxStars = Number.isFinite(maxStarsValue) ? Math.min(10, Math.max(1, Math.floor(maxStarsValue))) : 5
  const rawRating = Number(readProp(attrs, 'rating'))
  const rating = Number.isFinite(rawRating)
    ? Math.round(Math.max(0, Math.min(maxStars, rawRating)) * 2) / 2
    : 0
  const label = asString(readProp(attrs, 'label'))
  const rawSize = asString(readProp(attrs, 'size'), 'medium').toLowerCase()
  const size = ['small', 'medium', 'large'].includes(rawSize) ? rawSize : 'medium'
  const showScore = asBoolean(readProp(attrs, 'showScore'), true)
  const readonly = asBoolean(readProp(attrs, 'readonly'), true)
  const labelHtml = label ? `<span class="content-star-rating__label">${escapeHtml(label)}:</span>` : ''
  const stars = Array.from({ length: maxStars }, (_, index) => {
    const starNumber = index + 1
    const diff = rating - (starNumber - 1)
    const fill = diff >= 1 ? 100 : diff >= 0.5 ? 50 : 0
    const visual = `<span class="content-star-rating__visual" aria-hidden="true"><span class="content-star-rating__star-empty">★</span><span class="content-star-rating__star-fill">★</span></span>`
    if (readonly) return `<span class="content-star-rating__star" data-star-fill="${fill}">${visual}</span>`
    const checked = Math.round(rating) === starNumber
    return `<button type="button" class="content-star-rating__star content-star-rating__star--input" data-star-fill="${fill}" data-star-input="${starNumber}" role="radio" aria-checked="${checked}" aria-label="设置评分为 ${starNumber} 星">${visual}</button>`
  }).join('')
  const scoreHtml = showScore ? `<span class="content-star-rating__score" data-star-score>${rating.toFixed(1)} / ${maxStars}</span>` : ''
  const ariaLabel = `${label ? `${label}: ` : ''}${rating.toFixed(1)} / ${maxStars}`
  const role = readonly ? 'img' : 'radiogroup'
  return `<div class="content-star-rating content-star-rating--size-${size}${readonly ? '' : ' content-star-rating--interactive'}" role="${role}" aria-label="${escapeHtml(ariaLabel)}" data-content-star-rating data-rating="${rating}" data-max-stars="${maxStars}" data-readonly="${readonly}" data-size="${size}">${labelHtml}<div class="content-star-rating__stars">${stars}</div>${scoreHtml}</div>`
}

const renderCodePlayground: ComponentRenderer = (node) => {
  const [, attrs, ...children] = node
  const lang = asString(readProp(attrs, 'lang'), 'javascript').replace(/[^a-z0-9#+-]/gi, '') || 'javascript'
  const title = asString(readProp(attrs, 'title'), 'Code Playground')
  const runnable = asBoolean(readProp(attrs, 'runnable'), false)
    && ['javascript', 'js', 'node'].includes(lang.toLowerCase())
  const code = children.map(nodeText).join('').replace(/\r\n/g, '\n').trim()
  return `<div class="content-playground" data-content-playground data-lang="${escapeHtml(lang)}"${runnable ? ' data-runnable' : ''} data-title="${escapeHtml(title)}"><div class="content-playground__header"><div class="content-playground__meta"><span class="content-playground__title">${escapeHtml(title)}</span><span class="content-playground__lang">${escapeHtml(lang)}</span></div><div class="content-playground__actions">${runnable ? '<button type="button" class="content-playground__run" data-playground-run>运行</button>' : ''}<button type="button" class="content-playground__copy" data-playground-copy>复制代码</button></div></div><pre class="content-playground__code"><code class="language-${escapeHtml(lang)}">${escapeHtml(code)}</code></pre><div class="content-playground__output" data-playground-output role="status" aria-live="polite" hidden></div></div>`
}

const renderImageComparison: ComponentRenderer = async (node, context) => {
  const [, attrs, ...children] = node
  const slots = splitComponentChildren(children)
  const beforeSlot = await renderNamedSlot(context, slots.named, 'before')
  const afterSlot = await renderNamedSlot(context, slots.named, 'after')
  const before = safeUrl(readProp(attrs, 'before'))
  const after = safeUrl(readProp(attrs, 'after'))
  const alt = asString(readProp(attrs, 'alt'))
  const beforeHtml = beforeSlot || (before ? `<img src="${escapeHtml(before)}" alt="${escapeHtml(alt ? `Before: ${alt}` : 'Before')}" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '')
  const afterHtml = afterSlot || (after ? `<img src="${escapeHtml(after)}" alt="${escapeHtml(alt ? `After: ${alt}` : 'After')}" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '')
  if (!beforeHtml || !afterHtml) return ''

  const aspectRatio = normalizeAspectRatio(readProp(attrs, 'aspectRatio'), '16/9')
  const showLabels = asBoolean(readProp(attrs, 'showLabels'), true)
  const beforeLabel = asString(readProp(attrs, 'beforeLabel'), 'Before')
  const afterLabel = asString(readProp(attrs, 'afterLabel'), 'After')
  const labels = showLabels
    ? `<span class="content-image-comparison__label content-image-comparison__label--before">${escapeHtml(beforeLabel)}</span><span class="content-image-comparison__label content-image-comparison__label--after">${escapeHtml(afterLabel)}</span>`
    : ''
  return `<div class="content-image-comparison" data-content-image-comparison data-comparison-position="50" style="--comparison-position:50%;aspect-ratio:${aspectRatio}"><div class="content-image-comparison__layer content-image-comparison__layer--after">${afterHtml}</div><div class="content-image-comparison__layer content-image-comparison__layer--before" data-comparison-before>${beforeHtml}</div><div class="content-image-comparison__handle" data-comparison-handle role="slider" tabindex="0" aria-label="${escapeHtml(`${beforeLabel} 与 ${afterLabel} 对比位置`)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" aria-valuetext="50%"><span class="content-image-comparison__grip" aria-hidden="true">↔</span></div>${labels}</div>`
}

const renderSpoiler: ComponentRenderer = async (node, context) => {
  const [, attrs, ...children] = node
  const slots = splitComponentChildren(children)
  const label = asString(readProp(attrs, 'label'), '⚠ 剧透警告')
  const clickText = asString(readProp(attrs, 'clickText'), '点击展示剧透内容')
  const open = asBoolean(readProp(attrs, 'open'), false)
  const bodyHtml = await renderDefaultSlot(context, slots.named, slots.defaultNodes)
  return `<details class="content-spoiler" data-content-spoiler data-click-text="${escapeHtml(clickText)}"${open ? ' open' : ''}><summary class="content-spoiler__summary"><span class="content-spoiler__label">${escapeHtml(label)}</span><span class="content-spoiler__hint" data-spoiler-hint>${escapeHtml(open ? '点击隐藏' : clickText)}</span><span class="content-spoiler__chevron" aria-hidden="true">⌄</span></summary><div class="content-spoiler__body">${bodyHtml}</div></details>`
}

const renderTypeWriter: ComponentRenderer = (node) => {
  const [, attrs, ...children] = node
  const propText = asString(readProp(attrs, 'text')).trim()
  const slotText = children.map(nodeText).join('').trim()
  const text = propText || slotText
  const speed = Math.max(10, asPositiveInteger(readProp(attrs, 'speed')) ?? 60)
  const delay = asNonNegativeInteger(readProp(attrs, 'delay'), 0)
  const cursor = asBoolean(readProp(attrs, 'cursor'), true)
  const loop = asBoolean(readProp(attrs, 'loop'), false)
  const cursorHtml = cursor ? '<span class="content-typewriter__cursor" data-typewriter-cursor aria-hidden="true">|</span>' : ''
  return `<span class="content-typewriter" data-content-typewriter data-speed="${speed}" data-delay="${delay}" data-cursor="${cursor}" data-loop="${loop}"><span data-typewriter-text>${escapeHtml(text)}</span>${cursorHtml}</span>`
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

const readHtmlTag = (token: string): { closing: boolean; name: string; selfClosing: boolean } | null => {
  const closing = /^<\/([a-z0-9-]+)/i.exec(token)
  if (closing) return { closing: true, name: closing[1].toLowerCase(), selfClosing: false }
  const opening = /^<([a-z0-9-]+)/i.exec(token)
  if (!opening) return null
  return {
    closing: false,
    name: opening[1].toLowerCase(),
    selfClosing: /\/>$/.test(token)
  }
}

const readHtmlAttribute = (tag: string, name: string): string => {
  const match = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? ''
}

const isImageFrameTag = (tag: string): boolean => (
  /\bdata-image-frame(?:\s|>|=)/i.test(tag)
  || /\bclass\s*=\s*(?:"[^"]*\bcontent-image__frame\b[^"]*"|'[^']*\bcontent-image__frame\b[^']*')/i.test(tag)
)

const createImageFrameMarkup = (
  ratio: string,
  open: boolean,
  zoomable = true
): string => {
  if (!open) {
    return '<span class="content-image__fallback" aria-hidden="true">图片加载失败</span></span></span>'
  }
  return `<span class="content-image content-image--align-center content-image--inline" data-content-image${zoomable ? ' data-zoomable' : ''}><span class="content-image__frame content-image__frame--inline" data-image-frame style="aspect-ratio:${ratio}">`
}

const VOID_HTML_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'
])

const shouldWrapBodyImage = (
  stack: Array<{ name: string; imageFrame: boolean; comparison: boolean }>
): boolean => {
  if (stack.some(item => item.imageFrame || item.comparison)) return false
  const parent = stack[stack.length - 1]
  if (!parent) return true
  if (parent.name === 'p') return true
  return parent.name === 'a' && stack[stack.length - 2]?.name === 'p'
}

const enhanceArticleImages = (html: string): string => {
  const tagPattern = /<[^>]+>/g
  const stack: Array<{
    name: string
    imageFrame: boolean
    comparison: boolean
    pictureWrapper: boolean
  }> = []
  let output = ''
  let cursor = 0

  for (let match = tagPattern.exec(html); match; match = tagPattern.exec(html)) {
    output += html.slice(cursor, match.index)
    const token = match[0]
    const tag = readHtmlTag(token)
    if (!tag) {
      output += token
      cursor = tagPattern.lastIndex
      continue
    }

    if (tag.closing) {
      const current = stack[stack.length - 1]
      if (current?.name === tag.name) {
        stack.pop()
        output += token
        if (current.pictureWrapper) output += createImageFrameMarkup('', false)
      } else {
        output += token
      }
      cursor = tagPattern.lastIndex
      continue
    }

    if (tag.name === 'img') {
      if (shouldWrapBodyImage(stack)) {
        const width = readHtmlAttribute(token, 'width')
        const height = readHtmlAttribute(token, 'height')
        const zoomable = stack[stack.length - 1]?.name !== 'a'
        output += `${createImageFrameMarkup(getContentImageAspectRatio(width, height), true, zoomable)}${token}${createImageFrameMarkup('', false)}`
      } else {
        output += token
      }
      cursor = tagPattern.lastIndex
      continue
    }

    if (tag.name === 'picture' && shouldWrapBodyImage(stack)) {
      const closingIndex = html.toLowerCase().indexOf('</picture>', tagPattern.lastIndex)
      const pictureHtml = closingIndex >= 0 ? html.slice(tagPattern.lastIndex, closingIndex) : ''
      const innerImage = /<img\b[^>]*>/i.exec(pictureHtml)?.[0] || ''
      const width = readHtmlAttribute(innerImage, 'width')
      const height = readHtmlAttribute(innerImage, 'height')
      const zoomable = stack[stack.length - 1]?.name !== 'a'
      output += createImageFrameMarkup(getContentImageAspectRatio(width, height), true, zoomable) + token
      stack.push({ name: 'picture', imageFrame: true, comparison: false, pictureWrapper: true })
      cursor = tagPattern.lastIndex
      continue
    }

    output += token
    if (!tag.selfClosing && !VOID_HTML_TAGS.has(tag.name)) {
      const classes = readHtmlAttribute(token, 'class').split(/\s+/).filter(Boolean)
      stack.push({
        name: tag.name,
        imageFrame: isImageFrameTag(token),
        comparison: classes.includes('content-image-comparison'),
        pictureWrapper: false
      })
    }
    cursor = tagPattern.lastIndex
  }

  return output + html.slice(cursor)
}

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
  html = enhanceArticleImages(html)

  if (options.renderMermaid !== false && hasMermaidBlocks(document.nodes)) {
    const renderer = options.mermaidRenderer || (await import('./mermaid.ts')).renderMermaidVariants
    const result = await applyMermaidDiagrams(html, renderer)
    html = result.html
    if (result.failed) warnings.push('Mermaid build-time rendering fell back to a code block')
  }

  return { html, warnings, headings }
}
