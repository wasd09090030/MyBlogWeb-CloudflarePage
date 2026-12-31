const form = document.querySelector<HTMLFormElement>('[data-home-search]')
const input = document.querySelector<HTMLInputElement>('[data-article-search]')
const cards = [...document.querySelectorAll<HTMLElement>('[data-article-card]')]
const count = document.querySelector<HTMLElement>('[data-search-count]')
const empty = document.querySelector<HTMLElement>('[data-search-empty]')

if (form && input && cards.length > 0) {
  form.hidden = false

  const normalize = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ')
  const applyFilter = () => {
    const query = normalize(input.value)
    const tokens = query.split(' ').filter(Boolean)
    let matched = 0

    cards.forEach((card) => {
      const haystack = normalize(card.dataset.searchText || '')
      const visible = tokens.every(token => haystack.includes(token))
      card.hidden = !visible
      if (visible) matched += 1
    })

    if (count) count.textContent = query ? `${matched} / ${cards.length} 篇` : `${cards.length} 篇`
    if (empty) empty.hidden = matched > 0
  }

  input.addEventListener('input', applyFilter)
  applyFilter()
}
