import assert from 'node:assert/strict'
import test from 'node:test'

import { fetchAllArticles } from '../src/lib/blog-api.ts'

test('fetches paginated article summaries and normalized details from the blog API', async () => {
  const requested: string[] = []
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input)
    requested.push(url)

    if (url.includes('/articles?summary=true&page=1')) {
      return Response.json({
        data: [{ id: 1, title: 'First' }],
        totalPages: 2
      })
    }
    if (url.includes('/articles?summary=true&page=2')) {
      return Response.json({
        data: [{ id: 2, title: 'Second' }],
        totalPages: 2
      })
    }
    if (url.endsWith('/articles/1')) {
      return Response.json({
        id: 1,
        title: 'First',
        slug: 'first',
        contentMarkdown: '## First',
        content: '<h2>First</h2>',
        tags: ['one']
      })
    }
    if (url.endsWith('/articles/2')) {
      return Response.json({
        id: 2,
        title: 'Second',
        slug: null,
        contentMarkdown: 'Second body',
        tags: '["two"]'
      })
    }

    return new Response('not found', { status: 404 })
  }

  const articles = await fetchAllArticles({
    apiBase: 'https://example.test/api/',
    fetchImpl,
    concurrency: 2
  })

  assert.equal(articles.length, 2)
  assert.deepEqual(articles[0], {
    id: 1,
    title: 'First',
    slug: 'first',
    coverImage: null,
    coverImageAssetId: null,
    coverImageAssetPublicId: null,
    thumbnailUrl: null,
    coverImageUrl: null,
    category: 'other',
    createdAt: '',
    updatedAt: '',
    tags: ['one'],
    aiSummary: null,
    contentMarkdown: '## First'
  })
  assert.deepEqual(articles[1]?.tags, ['two'])
  assert.equal(requested.some(url => url.includes('/articles?summary=true&page=2')), true)
})

test('fails the build instead of returning a partial article snapshot', async () => {
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input)
    if (url.includes('/articles?')) {
      return Response.json({ data: [{ id: 1, title: 'Broken' }], totalPages: 1 })
    }
    return new Response('unavailable', { status: 503 })
  }

  await assert.rejects(
    fetchAllArticles({ apiBase: 'https://example.test/api', fetchImpl }),
    /HTTP 503/
  )
})
