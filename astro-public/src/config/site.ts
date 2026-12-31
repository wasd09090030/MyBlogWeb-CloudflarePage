const trimTrailingSlash = (value: string): string => value.replace(/\/$/, '')
const env = (typeof import.meta.env === 'object'
  ? import.meta.env
  : {}) as Record<string, string | undefined>

export const resolvePublicApiBase = (value?: string): string =>
  trimTrailingSlash(value || '/api')

export const SITE_URL = trimTrailingSlash(env.PUBLIC_SITE_URL || 'https://wasd09090030.top')
export const SITE_NAME = 'WyrmKk'
export const SITE_TITLE = 'WyrmKk'
export const SITE_DESCRIPTION = '分享技术、生活与创作的个人博客'
export const BLOG_API_BASE = trimTrailingSlash(
  env.BLOG_API_BASE || 'https://wasd09090030.top/api'
)
export const BLOG_MEDIA_ORIGIN = trimTrailingSlash(
  env.PUBLIC_MEDIA_ORIGIN || SITE_URL
)
export const PUBLIC_BLOG_API_BASE = resolvePublicApiBase(
  env.PUBLIC_API_BASE_URL
)
