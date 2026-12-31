export const resolveMediaUrl = (value: string | null | undefined, origin: string): string => {
  if (!value) return ''
  if (/^https?:\/\//i.test(value)) return value
  return `${origin.replace(/\/$/, '')}/${value.replace(/^\/+/, '')}`
}
