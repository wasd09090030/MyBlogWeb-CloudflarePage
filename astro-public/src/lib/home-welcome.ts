export const pickRandomArticle = (
  paths: readonly string[],
  previous: string | null = null,
  random: () => number = Math.random
): string | null => {
  const unique = [...new Set(paths.filter(Boolean))]
  if (unique.length === 0) return null

  const alternatives = previous && unique.length > 1
    ? unique.filter(path => path !== previous)
    : unique
  const index = Math.min(alternatives.length - 1, Math.max(0, Math.floor(random() * alternatives.length)))
  return alternatives[index] ?? null
}
