import { pickRandomArticle } from '../lib/home-welcome.ts'

const RANDOM_STORAGE_KEY = 'wyrmkk-last-random-article'
const button = document.querySelector<HTMLButtonElement>('[data-random-article]')

if (button && !button.disabled) {
  button.addEventListener('click', () => {
    const paths = [...document.querySelectorAll<HTMLAnchorElement>('[data-article-card] a[href^="/article/"]')]
      .map(link => link.getAttribute('href') || '')
      .filter(Boolean)
    let previous: string | null = null
    try { previous = window.sessionStorage.getItem(RANDOM_STORAGE_KEY) } catch { /* storage unavailable */ }
    const destination = pickRandomArticle(paths, previous)
    if (!destination) return
    try { window.sessionStorage.setItem(RANDOM_STORAGE_KEY, destination) } catch { /* storage unavailable */ }
    window.location.assign(destination)
  })
}
