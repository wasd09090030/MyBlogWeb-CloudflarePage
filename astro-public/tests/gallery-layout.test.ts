import assert from 'node:assert/strict'
import test from 'node:test'

import {
  clampGalleryPan,
  clampGalleryZoom,
  getGalleryImageAspectRatio,
  groupGalleryMonthsByYear,
  normalizeGalleryHero
} from '../src/lib/gallery-layout.ts'

test('normalizes hero sections and removes duplicate images inside each section', () => {
  const duplicate = { id: 1, thumbnailUrl: '/one.webp', tag: 'artwork' }
  const normalized = normalizeGalleryHero({
    isConfigured: true,
    sections: {
      fade: [duplicate, { ...duplicate }, { id: 2, thumbnailUrl: '/two.webp' }],
      preview: [{ id: 3, thumbnailUrl: '/three.webp' }, { id: 3, thumbnailUrl: '/three.webp' }],
      accordion: [null as never, { id: 0, thumbnailUrl: '' }],
      coverflow: [{ id: 4, thumbnailUrl: '/four.webp' }]
    }
  })

  assert.deepEqual(normalized.sections.fade.map(image => image.id), [1, 2])
  assert.deepEqual(normalized.sections.preview.map(image => image.id), [3])
  assert.deepEqual(normalized.sections.accordion, [])
  assert.deepEqual(normalized.sections.coverflow.map(image => image.id), [4])
})

test('returns an empty normalized hero for missing or disabled configuration', () => {
  assert.deepEqual(normalizeGalleryHero(null), {
    isConfigured: false,
    sections: { fade: [], preview: [], accordion: [], coverflow: [] }
  })
  assert.equal(normalizeGalleryHero({ isConfigured: false, sections: {} as never }).sections.fade.length, 0)
})

test('groups month sections by year and records the peak month count', () => {
  const grouped = groupGalleryMonthsByYear([
    { key: '2026-03', label: '2026年3月', items: [{ id: 1 }, { id: 2 }] },
    { key: '2026-02', label: '2026年2月', items: [{ id: 3 }] },
    { key: '2025-12', label: '2025年12月', items: [{ id: 4 }, { id: 5 }, { id: 6 }] },
    { key: 'unknown', label: '未归档', items: [{ id: 7 }] }
  ])

  assert.deepEqual(grouped.map(group => group.year), ['2026', '2025', 'unknown'])
  assert.deepEqual(grouped[0].months.map(month => month.shortLabel), ['3月', '2月'])
  assert.equal(grouped[0].peakCount, 2)
  assert.equal(grouped[1].peakCount, 3)
  assert.equal(grouped[2].label, '未归档')
})

test('uses image dimensions when available and keeps a stable fallback ratio', () => {
  assert.equal(getGalleryImageAspectRatio({ id: 1, imageWidth: 1600, imageHeight: 900 }), 1600 / 900)
  assert.equal(getGalleryImageAspectRatio({ id: 2 }), 4 / 3)
  assert.equal(getGalleryImageAspectRatio({ id: 3, imageWidth: 0, imageHeight: -1 }), 4 / 3)
})

test('clamps zoom and drag offsets to the visible image bounds', () => {
  assert.equal(clampGalleryZoom(0.2), 1)
  assert.equal(clampGalleryZoom(5), 3)

  assert.deepEqual(
    clampGalleryPan(
      { x: 999, y: -999 },
      2,
      { width: 1000, height: 800 },
      { width: 1600, height: 800 }
    ),
    { x: 500, y: -100 }
  )
  assert.deepEqual(
    clampGalleryPan(
      { x: 200, y: 200 },
      1,
      { width: 1000, height: 800 },
      { width: 1600, height: 800 }
    ),
    { x: 0, y: 0 }
  )
})
