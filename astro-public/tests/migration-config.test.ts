import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const repoRoot = fileURLToPath(new URL('../../', import.meta.url))
const read = (path: string): string => readFileSync(join(repoRoot, path), 'utf8')

test('targets the independent myblog-astro-public Cloudflare Pages project', () => {
  const workerWrangler = read('cloudflare-worker/wrangler.toml')
  const workerRouter = read('cloudflare-worker/router.js')
  const adminWrangler = read('nuxt-admin/wrangler.toml')
  const devVars = read('nuxt-admin/.dev.vars.example')
  const envExample = read('nuxt-admin/.env.example')

  assert.match(workerWrangler, /PUBLIC_PAGES_ORIGIN\s*=\s*"https:\/\/myblog-astro-public\.pages\.dev"/)
  assert.match(workerRouter, /'https:\/\/myblog-astro-public\.pages\.dev'/)
  assert.match(adminWrangler, /PAGES_PROJECT_NAME\s*=\s*"myblog-astro-public"/)
  assert.match(devVars, /^PAGES_PROJECT_NAME=myblog-astro-public$/m)
  assert.match(envExample, /^PAGES_PROJECT_NAME=myblog-astro-public$/m)
})

test('admin rebuild UI and deployment documentation describe the Astro public site', () => {
  const adminIndex = read('nuxt-admin/app/pages/admin/index.vue')
  const readme = read('README.md')
  const claude = read('CLAUDE.md')
  const structure = read('PROJECT_STRUCTURE.md')
  const agents = read('AGENTS.MD')
  const astroReadme = read('astro-public/README.md')
  const pagesGuide = read('docs/CloudflarePages-Deploy-Guide.md')
  const adminDeployment = read('nuxt-admin/DEPLOYMENT.md')

  assert.match(adminIndex, /重构 astro-public/)
  assert.doesNotMatch(adminIndex, /重构 nuxt-public/)

  for (const [name, content] of Object.entries({
    readme,
    claude,
    structure,
    agents,
    astroReadme,
    pagesGuide,
    adminDeployment
  })) {
    assert.match(content, /astro-public/, `${name} must describe astro-public`)
  }
  for (const [name, content] of Object.entries({ readme, claude, pagesGuide, adminDeployment })) {
    assert.match(content, /myblog-astro-public/, `${name} must name the target Pages project`)
  }
  assert.match(astroReadme, /数学公式[\s\S]*非目标|非目标[\s\S]*数学公式/)
  assert.match(claude, /回滚[\s\S]*myblogweb-cloudflarepage|myblogweb-cloudflarepage[\s\S]*回滚/)
})

test('type checking synchronizes Astro generated types before tsc', () => {
  const packageJson = JSON.parse(read('astro-public/package.json')) as {
    scripts?: Record<string, string>
  }
  assert.match(packageJson.scripts?.check || '', /astro sync\s*&&\s*tsc --noEmit/)
})

test('documents the safe first-cutover order and implements vertical steps styles', () => {
  const claude = read('CLAUDE.md')
  const deployment = read('nuxt-admin/DEPLOYMENT.md')
  const desktopCss = read('astro-public/src/styles/content.desktop.css')
  const mobileCss = read('astro-public/src/styles/content.mobile.css')

  for (const content of [claude, deployment]) {
    const publicDeploy = content.indexOf('--project-name myblog-astro-public')
    const routerDeploy = content.indexOf('wrangler deploy --config wrangler.toml')
    assert.ok(publicDeploy >= 0, 'public Pages deployment command must exist')
    assert.ok(routerDeploy > publicDeploy, 'router deployment must follow public Pages deployment')
  }

  assert.match(desktopCss, /\.content-steps__list\s*\{[^}]*grid-template-columns:\s*repeat\(/)
  assert.match(desktopCss, /\.content-steps\[data-vertical='true'\] \.content-steps__list\s*\{[^}]*grid-template-columns:\s*1fr/)
  assert.match(mobileCss, /\.content-steps__list\s*\{[^}]*grid-template-columns:\s*1fr/)
})
