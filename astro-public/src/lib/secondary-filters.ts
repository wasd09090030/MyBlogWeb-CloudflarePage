export type DiaryFilterState = {
  year: string
  month: string
}

const normalizeTag = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : ''

const normalizeDiaryYear = (value: unknown): string => {
  const text = typeof value === 'string' ? value.trim() : ''
  return /^\d{4}$/.test(text) ? text : ''
}

const normalizeDiaryMonth = (value: unknown, year: string): string => {
  if (!year) return ''
  const parsed = Number(typeof value === 'string' ? value.trim() : value)
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 12 ? String(parsed) : ''
}

export const parseArchiveQuery = (params: URLSearchParams): string =>
  normalizeTag(params.get('tag'))

export const buildArchiveQuery = (tag: string): string => {
  const normalized = normalizeTag(tag)
  return normalized ? `?${new URLSearchParams({ tag: normalized }).toString()}` : ''
}

export const filterEntriesByTag = <T extends { tags: string[] }>(
  entries: readonly T[],
  tag: string
): T[] => {
  const normalized = normalizeTag(tag)
  return normalized ? entries.filter(entry => entry.tags.includes(normalized)) : [...entries]
}

export const getTagFrequencyWeight = (count: number, maxCount: number): number => {
  if (!Number.isFinite(count) || !Number.isFinite(maxCount) || count <= 0 || maxCount <= 0) return 0
  return Math.sqrt(Math.min(1, count / maxCount))
}

export const parseDiaryQuery = (params: URLSearchParams): DiaryFilterState => {
  const year = normalizeDiaryYear(params.get('year'))
  return {
    year,
    month: normalizeDiaryMonth(params.get('month'), year)
  }
}

export const buildDiaryQuery = (state: DiaryFilterState): string => {
  const year = normalizeDiaryYear(state.year)
  if (!year) return ''
  const params = new URLSearchParams({ year })
  const month = normalizeDiaryMonth(state.month, year)
  if (month) params.set('month', month)
  return `?${params.toString()}`
}

export const filterDiaryEntries = <T extends { entryDate: string }>(
  entries: readonly T[],
  state: DiaryFilterState
): T[] => {
  const year = normalizeDiaryYear(state.year)
  if (!year) return [...entries]
  const month = normalizeDiaryMonth(state.month, year)
  return entries.filter((entry) => {
    if (!entry.entryDate.startsWith(year)) return false
    if (!month) return true
    return entry.entryDate.slice(5, 7) === month.padStart(2, '0')
  })
}

export const getDiaryMonthsForYear = <T extends { entryDate: string }>(
  entries: readonly T[],
  year: string
): string[] => {
  if (!normalizeDiaryYear(year)) return []
  const months = new Set<string>()
  for (const entry of entries) {
    if (!entry.entryDate.startsWith(year)) continue
    const month = Number(entry.entryDate.slice(5, 7))
    if (Number.isInteger(month) && month >= 1 && month <= 12) months.add(String(month))
  }
  return [...months].sort((left, right) => Number(left) - Number(right))
}
