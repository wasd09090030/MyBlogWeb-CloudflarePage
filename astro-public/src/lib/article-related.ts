import { getArticleSortTimestamp } from './article-display.ts'

export type RelatedArticleCandidate = {
  id: number
  category: string
  tags: string[]
  createdAt: string
  updatedAt: string
}

const normalizeTag = (tag: string): string => tag.trim().toLowerCase()

const scoreCandidate = (
  current: RelatedArticleCandidate,
  candidate: RelatedArticleCandidate
): number => {
  const currentTags = new Set(current.tags.map(normalizeTag).filter(Boolean))
  const sharedTagCount = candidate.tags
    .map(normalizeTag)
    .filter(tag => tag && currentTags.has(tag)).length
  const sameCategory = current.category.trim().toLowerCase() === candidate.category.trim().toLowerCase()
  return (sameCategory ? 3 : 0) + sharedTagCount * 2
}

export const selectRelatedArticles = <T extends RelatedArticleCandidate>(
  current: RelatedArticleCandidate,
  candidates: readonly T[],
  limit = 3
): T[] => {
  const safeLimit = Math.max(0, Math.floor(limit))
  if (safeLimit === 0) return []

  return candidates
    .filter(candidate => candidate.id !== current.id)
    .map(candidate => ({ candidate, score: scoreCandidate(current, candidate) }))
    .filter(item => item.score > 0)
    .sort((left, right) => (
      right.score - left.score
      || getArticleSortTimestamp(right.candidate) - getArticleSortTimestamp(left.candidate)
      || right.candidate.id - left.candidate.id
    ))
    .slice(0, safeLimit)
    .map(item => item.candidate)
}
