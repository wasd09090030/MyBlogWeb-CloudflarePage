const TRUSTED_EMBED_IFRAME = /<iframe\b(?=[^>]*\bdata-content-embed-frame\b)(?=[^>]*\bloading="lazy")(?=[^>]*\bsandbox="allow-scripts allow-same-origin allow-popups allow-presentation")(?=[^>]*\breferrerpolicy="strict-origin-when-cross-origin")[^>]*><\/iframe>/gi

export const findActiveHtmlPatterns = (html: string): string[] => {
  const withoutTrustedEmbeds = html.replace(TRUSTED_EMBED_IFRAME, '')
  const findings: string[] = []

  if (/<script\b/i.test(withoutTrustedEmbeds)) findings.push('script element')
  if (/<iframe\b/i.test(withoutTrustedEmbeds)) findings.push('iframe element')
  if (/\son[a-z]+\s*=/i.test(withoutTrustedEmbeds)) findings.push('inline event handler')

  return findings
}
