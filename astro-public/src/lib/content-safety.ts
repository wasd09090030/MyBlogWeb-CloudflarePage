import { fromHtml } from 'hast-util-from-html'
import type { Element, RootContent } from 'hast'

export const EMBED_ALLOWED_HOSTS = ['youtube.com', 'youtu.be', 'youtube-nocookie.com', 'bilibili.com', 'codepen.io', 'codesandbox.io', 'stackblitz.com']

export const isAllowedEmbedHost = (hostname: string): boolean => {
  const normalized = hostname.toLowerCase()
  return EMBED_ALLOWED_HOSTS.some(host => normalized === host || normalized.endsWith(`.${host}`))
}

const TRUSTED_IFRAME_REQUIRED_KEYS = new Set([
  'dataContentEmbedFrame',
  'src',
  'title',
  'loading',
  'allow',
  'sandbox',
  'referrerPolicy'
])

const TRUSTED_IFRAME_OPTIONAL_KEYS = new Set(['allowFullScreen'])

interface PropertyBag {
  [key: string]: unknown
}

const classNameList = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.map(String)
  return typeof value === 'string' ? value.split(/\s+/).filter(Boolean) : []
}

const propertyString = (value: unknown): string => {
  if (Array.isArray(value)) return value.map(String).join(' ')
  if (value === true) return ''
  if (value === false || value === null || value === undefined) return ''
  return String(value)
}

const hasRequiredProperties = (properties: PropertyBag): boolean => {
  const keys = Object.keys(properties)
  if (keys.some(key => !TRUSTED_IFRAME_REQUIRED_KEYS.has(key) && !TRUSTED_IFRAME_OPTIONAL_KEYS.has(key))) {
    return false
  }
  if (![...TRUSTED_IFRAME_REQUIRED_KEYS].every(key => key in properties)) return false
  return propertyString(properties.dataContentEmbedFrame) === ''
}

const isTrustedEmbedSrc = (value: unknown): boolean => {
  const raw = propertyString(value)
  if (!raw) return false
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' && !url.username && !url.password && isAllowedEmbedHost(url.hostname)
  } catch {
    return false
  }
}

const isTrustedEmbedIframe = (node: Element, ancestors: Element[]): boolean => {
  if (node.tagName !== 'iframe' || node.children.length > 0) return false
  if (node.properties.allowFullScreen !== undefined && !['', 'true'].includes(propertyString(node.properties.allowFullScreen))) {
    return false
  }
  if (!hasRequiredProperties(node.properties as PropertyBag)) return false
  if (propertyString(node.properties.loading) !== 'lazy') return false
  if (propertyString(node.properties.sandbox) !== 'allow-scripts allow-same-origin allow-popups allow-presentation') return false
  if (propertyString(node.properties.referrerPolicy) !== 'strict-origin-when-cross-origin') return false
  if (!isTrustedEmbedSrc(node.properties.src)) return false

  const frame = ancestors.at(-1)
  const container = ancestors.at(-2)
  if (!frame || !container || frame.tagName !== 'div' || container.tagName !== 'div') return false
  if (!classNameList(frame.properties.className).includes('content-embed__frame')) return false
  if (!classNameList(container.properties.className).includes('content-embed')) return false
  return 'dataContentEmbed' in container.properties && propertyString(container.properties.dataContentEmbed) === ''
}

const hasInlineEventHandler = (properties: PropertyBag): boolean => (
  Object.keys(properties).some(key => /^on/i.test(key))
)

export const findActiveHtmlPatterns = (html: string): string[] => {
  const root = fromHtml(html)
  let hasScript = false
  let hasUntrustedIframe = false
  let hasEventHandler = false

  const visit = (nodes: RootContent[], ancestors: Element[]): void => {
    for (const node of nodes) {
      if (node.type !== 'element') continue
      const properties = node.properties as PropertyBag
      if (node.tagName === 'script') hasScript = true
      if (hasInlineEventHandler(properties)) hasEventHandler = true
      if (node.tagName === 'iframe' && !isTrustedEmbedIframe(node, ancestors)) hasUntrustedIframe = true
      visit(node.children, [...ancestors, node])
    }
  }

  visit(root.children, [])

  const findings: string[] = []
  if (hasScript) findings.push('script element')
  if (hasUntrustedIframe) findings.push('iframe element')
  if (hasEventHandler) findings.push('inline event handler')
  return findings
}
