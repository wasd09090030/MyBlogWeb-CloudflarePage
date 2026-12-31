import assert from 'node:assert/strict'
import test from 'node:test'

import { groupGalleryByMonth, normalizeGalleryTag } from '../src/lib/gallery-data.ts'
import {
  achievementsPercent,
  formatSteamHours,
  formatSteamNumber,
  getSteamArtworkCandidates,
  getSteamStoreUrl
} from '../src/lib/steam-data.ts'

test('normalizes public gallery tags for filtering', () => {
  assert.equal(normalizeGalleryTag('Artwork'), 'artwork')
  assert.equal(normalizeGalleryTag(' game '), 'game')
  assert.equal(normalizeGalleryTag(null), '')
})

test('groups gallery images by month, newest first, with undated items last', () => {
  const groups = groupGalleryByMonth([
    { id: 1, createdAt: '2025-12-23 01:52:43.8541757' },
    { id: 2, createdAt: '2026-11-30T15:19:08.005Z' },
    { id: 3, createdAt: null },
    { id: 4, createdAt: '2026-11-01T00:00:00.000Z' }
  ])

  assert.deepEqual(groups.map(group => group.key), ['2026-11', '2025-12', 'unknown'])
  assert.deepEqual(groups[0]?.items.map(image => image.id), [2, 4])
  assert.equal(groups[0]?.label, '2026年11月')
  assert.equal(groups[2]?.label, '未归档')
})

test('formats Steam numbers, hours and achievement completion', () => {
  assert.equal(formatSteamNumber(12345), '12,345')
  assert.equal(formatSteamNumber(null), '0')
  assert.equal(formatSteamHours(0), '0.0')
  assert.equal(formatSteamHours(90), '1.5')
  assert.equal(formatSteamHours(6000), '100')
  assert.equal(formatSteamHours(72000), '1,200')
  assert.equal(achievementsPercent(9, 10), 90)
  assert.equal(achievementsPercent(15, 10), 100)
  assert.equal(achievementsPercent(1, null), 0)
})

test('builds safe Steam store links by appid', () => {
  assert.equal(getSteamStoreUrl(1449850), 'https://store.steampowered.com/app/1449850/')
  assert.equal(getSteamStoreUrl(0), '')
  assert.equal(getSteamStoreUrl(Number.NaN), '')
})

test('builds Steam artwork fallback chains by variant', () => {
  const poster = getSteamArtworkCandidates(1449850, 'poster')
  assert.equal(poster[0], 'https://cdn.cloudflare.steamstatic.com/steam/apps/1449850/library_600x900.jpg')
  assert.equal(poster.at(-1), 'https://cdn.cloudflare.steamstatic.com/steam/apps/1449850/header.jpg')
  assert.equal(poster.length, 3)

  const customFallback = 'https://images.example.test/custom-header.jpg'
  assert.equal(getSteamArtworkCandidates(1449850, 'capsule', customFallback)[0], customFallback)
  assert.deepEqual(getSteamArtworkCandidates(0, 'poster'), [])
})
