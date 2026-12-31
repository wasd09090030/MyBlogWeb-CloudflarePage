export type DiaryEntrySnapshot = {
  entryDate: string
  contentMarkdown: string
  mood: string
  weather: string
  location: string | null
  tags: string[]
  isPublic: boolean
  createdAt: string
  updatedAt: string
}

type FetchDiaryOptions = {
  apiBase: string
  fetchImpl?: typeof fetch
}

const asRecord = (value: unknown): Record<string, unknown> => (
  value && typeof value === 'object' ? value as Record<string, unknown> : {}
)

const stringValue = (value: unknown, fallback = ''): string => (
  typeof value === 'string' ? value.trim() : fallback
)

const parseTags = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.map(item => String(item).trim()).filter(Boolean)
  if (typeof value !== 'string') return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.map(item => String(item).trim()).filter(Boolean) : []
  } catch {
    return []
  }
}

export async function fetchDiaryEntries(options: FetchDiaryOptions): Promise<DiaryEntrySnapshot[]> {
  const fetchImpl = options.fetchImpl || fetch
  const response = await fetchImpl(`${options.apiBase.replace(/\/$/, '')}/diary`)
  if (!response.ok) throw new Error(`HTTP ${response.status} while fetching diary entries`)
  const payload = await response.json()
  const entries = Array.isArray(payload) ? payload : []

  return entries.map((value) => {
    const record = asRecord(value)
    return {
      entryDate: stringValue(record.entryDate),
      contentMarkdown: stringValue(record.contentMarkdown),
      mood: stringValue(record.mood, 'calm') || 'calm',
      weather: stringValue(record.weather, 'sunny') || 'sunny',
      location: stringValue(record.location) || null,
      tags: parseTags(record.tags),
      isPublic: record.isPublic !== false,
      createdAt: stringValue(record.createdAt),
      updatedAt: stringValue(record.updatedAt)
    }
  })
}
