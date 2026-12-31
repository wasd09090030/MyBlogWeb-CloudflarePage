# Cloudflare Pages Deployment Guide

The current public site is the Astro 7 SSG project in `astro-public/`. Its Cloudflare Pages target is `myblog-astro-public`; the legacy Nuxt project `nuxt-public/` and `myblogweb-cloudflarepage` Pages project remain available for rollback. The admin shell is a separate `myblog-admin` Pages SPA, while runtime data and admin operations are served by the `blog-api` Worker.

## Pages project

Create the target Pages project with:

| Setting | Value |
| --- | --- |
| Project name | `myblog-astro-public` |
| Production branch | `main` |
| Root directory | `astro-public` |
| Build command | `npm ci && npm run build` |
| Output directory | `dist` |
| Node version | `22` or newer satisfying `astro-public/package.json` |

For builds, set:

| Variable | Value |
| --- | --- |
| `BLOG_API_BASE` | `https://wasd09090030.top/api` |
| `PUBLIC_SITE_URL` | `https://wasd09090030.top` |
| `PUBLIC_MEDIA_ORIGIN` | `https://wasd09090030.top` |
| `PUBLIC_API_BASE_URL` | `/api` |

The browser uses relative `/api`; `BLOG_API_BASE` is used only while SSG fetches article routes and content. The `blog-router` Worker must be active before a production build that reads live D1 data.

## Manual deployment

```powershell
cd astro-public
npm ci
npm test
npm run check
npm run build
npm run audit:content
npx wrangler pages deploy dist --project-name myblog-astro-public
```

Run the browser smoke test against the built artifact when validating a release:

```powershell
npm run test:browser
```

## Cutover and rollback

Do not publish a Worker that points at `myblog-astro-public` before the new Pages project exists and has been verified.

1. Deploy `myblog-astro-public` and inspect the Pages preview URL at desktop and mobile widths.
2. Verify representative articles and MDC interactions, archive/diary pages, gallery, Steam pages, redirects, sitemap, robots.txt, and browser console output.
3. Update the admin Deploy Hook to the new project, or update the fallback target to `PAGES_PROJECT_NAME = "myblog-astro-public"`.
4. Publish `blog-router` with `PUBLIC_PAGES_ORIGIN = "https://myblog-astro-public.pages.dev"`.
5. Keep the old `myblogweb-cloudflarepage` Pages project and `nuxt-public/` source unchanged during observation.

For rollback, restore `PUBLIC_PAGES_ORIGIN` to `https://myblogweb-cloudflarepage.pages.dev`, restore the admin hook/project target, and republish the Worker. D1 and `blog-api` do not need to be rolled back.

## Background rebuilds

For content changes (articles, galleries) that do not involve code, the admin **重构 astro-public** button calls `POST /admin/api/ops/pages/deploy-hook`. The `blog-api` Worker triggers a rebuild through `PAGES_DEPLOY_HOOK_URL`, or through the scoped Cloudflare API when the token, account ID, and `PAGES_PROJECT_NAME` fallback are configured. The hook URL is never exposed to the browser.

Manual ordered deployment:

```text
D1 migrations -> blog-api Worker -> myblog-admin Pages -> myblog-astro-public Pages -> blog-router Worker (first cutover)
```

See [nuxt-admin/DEPLOYMENT.md](../nuxt-admin/DEPLOYMENT.md) for the complete cutover and smoke-test checklist.

## Domain routing

Attach the public hostname to the front-door `blog-router` Worker. It sends `/admin/api`, `/api`, and `/images` through the `BLOG_API` Service Binding, forwards `/admin/*` to `myblog-admin` Pages, and forwards all other paths to `myblog-astro-public`. Public Astro assets live under `/_astro/`; admin assets live under `/admin/_nuxt/`.

## Scope and troubleshooting

- Mathematical formula rendering is not part of this migration; `$...$` remains plain text and no KaTeX/remark-math dependency is required.
- SSG cannot load articles: verify `BLOG_API_BASE`, Worker routing, D1 migrations, and the `BLOG_API` binding.
- A published article is not visible: trigger the `myblog-astro-public` deploy hook and inspect the Pages deployment log.
- Admin assets return 404: verify the Admin Pages artifact contains `admin/_nuxt/` and that `ADMIN_PAGES_ORIGIN` points to the `myblog-admin` Pages project.
- Do not reintroduce `backend.wasd09090030.top`, PM2, or Nginx into the production request path.
