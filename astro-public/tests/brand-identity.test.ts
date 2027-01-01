import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const readSource = (path: string) =>
  readFile(new URL(path, import.meta.url), 'utf8')

test('loads the selected Dragon Terminal font families', async () => {
  const layout = await readSource('../src/layouts/BaseLayout.astro')

  assert.match(layout, /Bricolage\+Grotesque/)
  assert.match(layout, /Space\+Grotesk/)
  assert.match(layout, /Noto\+Sans\+SC/)
  assert.match(layout, /JetBrains\+Mono/)
})

test('defines brand, display, interface, and code font tokens', async () => {
  const theme = await readSource('../src/styles/theme.css')

  assert.match(theme, /--font-brand:\s*"Bricolage Grotesque"/)
  assert.match(theme, /--font-display:\s*"Space Grotesk"/)
  assert.match(theme, /--font-sans:\s*"Space Grotesk"/)
  assert.match(theme, /--font-mono:\s*"JetBrains Mono"/)
})

test('uses the selected ink-brush signature mark in the site brand', async () => {
  const layout = await readSource('../src/layouts/BaseLayout.astro')
  const logo = await readSource('../src/components/SiteLogo.astro')

  assert.match(layout, /<SiteLogo\s*\/>/)
  assert.doesNotMatch(layout, /site-brand__logo[^>]+logo\.webp/)
  assert.match(logo, /M8 22c6-5 12-4 15 5/)
  assert.match(logo, /class="site-logo__star"/)
  assert.doesNotMatch(logo, /<rect\b/)
})

test('applies the display font to the welcome hero title', async () => {
  const welcome = await readSource('../src/styles/home-welcome.desktop.css')

  assert.match(welcome, /\.hero-title\s*\{[\s\S]*font-family:\s*var\(--font-display\)/)
})
