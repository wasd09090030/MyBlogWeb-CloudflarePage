import assert from 'node:assert/strict'
import test from 'node:test'

import { fetchDiaryEntries } from '../src/lib/diary-api.ts'

test('fetches and normalizes public diary entries', async () => {
  const fetchImpl: typeof fetch = async () => Response.json([
    {
      entryDate: '2026-10-31',
      contentMarkdown: 'A **calm** day.',
      mood: 'calm',
      weather: 'sunny',
      location: '宿舍',
      tags: ['生活'],
      isPublic: true,
      createdAt: '2026-10-31T05:05:42.326Z',
      updatedAt: '2026-10-31T05:05:42.326Z'
    },
    {
      entryDate: '2026-10-30',
      contentMarkdown: 'Second day',
      isPublic: false
    }
  ])

  const entries = await fetchDiaryEntries({ apiBase: 'https://example.test/api/', fetchImpl })

  assert.equal(entries.length, 2)
  assert.deepEqual(entries[0], {
    entryDate: '2026-10-31',
    contentMarkdown: 'A **calm** day.',
    mood: 'calm',
    weather: 'sunny',
    location: '宿舍',
    tags: ['生活'],
    isPublic: true,
    createdAt: '2026-10-31T05:05:42.326Z',
    updatedAt: '2026-10-31T05:05:42.326Z'
  })
  assert.equal(entries[1]?.isPublic, false)
})

test('throws when the diary API is unavailable', async () => {
  const fetchImpl: typeof fetch = async () => new Response('unavailable', { status: 503 })
  await assert.rejects(
    fetchDiaryEntries({ apiBase: 'https://example.test/api', fetchImpl }),
    /HTTP 503/
  )
})
