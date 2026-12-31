import { defineCollection } from 'astro:content'
import { z } from 'astro/zod'

import { articleLoader } from './loaders/articles.ts'
import { diaryLoader } from './loaders/diary.ts'

const articles = defineCollection({
  loader: articleLoader(),
  schema: z.object({
    id: z.number().int().positive(),
    title: z.string().min(1),
    slug: z.string().nullable(),
    coverImage: z.string().nullable(),
    coverImageAssetId: z.number().int().positive().nullable(),
    coverImageAssetPublicId: z.string().nullable(),
    thumbnailUrl: z.string().nullable(),
    coverImageUrl: z.string().nullable(),
    category: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
    tags: z.array(z.string()),
    aiSummary: z.string().nullable(),
    contentMarkdown: z.string()
  })
})

const diary = defineCollection({
  loader: diaryLoader(),
  schema: z.object({
    entryDate: z.string(),
    contentMarkdown: z.string(),
    mood: z.string(),
    weather: z.string(),
    location: z.string().nullable(),
    tags: z.array(z.string()),
    isPublic: z.boolean(),
    createdAt: z.string(),
    updatedAt: z.string()
  })
})

export const collections = { articles, diary }
