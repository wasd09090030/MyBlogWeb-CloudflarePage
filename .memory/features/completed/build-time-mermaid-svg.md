# 公开站构建期 Mermaid 渲染

状态：已实施、已部署（2026-11-19，commit `095ef15`；最终生产部署 `5faa4d34`，由 Cloudflare 构建触发）
位置：`nuxt-public/`

## 目标

公开站文章里的 mermaid 代码块原先在客户端 hydration 后动态加载 mermaid（数百 KB）再渲染，首屏先显示代码块再跳变成图。改为 SSG 构建期直接渲染成内联 SVG。

## 实现

- `nuxt-public/app/features/article-detail/services/rehypeMermaidDualTheme.ts`：自定义 rehype 插件。
  - 用 `mermaid-isomorphic@3.1.0`（底层 Playwright + Chromium）渲染。
  - 同一图表渲染 **light / dark 两份**，分别用 `mermaid-light-*` / `mermaid-dark-*` 前缀避免同一页面 ID 冲突；包在 `.mermaid-diagram__variant--{light,dark}` 中。
  - 模块级复用 `createMermaidRenderer()`；`parseMarkdown` 并发解析多篇文章时共享一个 Chromium 实例。
  - 单图失败或浏览器不可用时保留原始代码块，由现有客户端渲染兜底。
- `nuxt-public/app/features/article-detail/services/parseArticleMarkdown.server.ts`：仅当 markdown 命中 mermaid 围栏时动态 import 插件，注册为 `rehype.plugins`。
- `nuxt-public/app/features/article-detail/components/MarkdownRenderer.vue`：新增 CSS，`.dark` 下隐藏 light 版本、显示 dark 版本。
- 依赖（devDependencies）：`mermaid-isomorphic`、`playwright`、`hast-util-from-html`。

## 关键发现（勿重复踩坑）

1. **MDC 的 rehype 插件执行顺序与直觉相反**。`@nuxtjs/mdc` 用 `defu(inlineOptions, moduleOptions, defaults)` 合并，实际 key 顺序是 `raw → katex → highlight → 自定义插件`，即**自定义插件最后执行**。
2. 因此插件看到的是 **highlight 之后**的 `<pre>`：`className` 已被拼成空格分隔字符串（`"language-mermaid shiki ..."`），源码在 `pre.properties.code`，`code` 子节点被 Shiki span 替换。识别逻辑必须同时兼容数组/字符串 className，并优先读 `properties.code`。
3. 文章正文是**客户端从静态 payload 的 AST 渲染**的（`MarkdownRenderer` 的 `ast` 只在 `onMounted` 设置），所以 `.output/public/article/*.html` 里本来就没有正文；验证构建期渲染要看 `_payload.json`，不是 HTML。
4. 客户端 SPA 跳转到文章时（`useArticleNavigation` 先跳转再后台预加载）没有 `_mdcAst`，仍走客户端解析 + mermaid 客户端渲染。**构建期优化只覆盖直接访问/刷新/SSG 首屏**；SPA 导航的延迟仍在。

## 验证

- 插件级：模拟 highlight 后的节点形态，2 个图表 → 2 个 wrapper、4 个 SVG、ID 唯一、light/dark 内容不同。
- 全量：`npm run generate` 通过，75 篇文章中 3 篇含 mermaid（4 个图表），三个 `_payload.json` 均含 `mermaid-diagram__variant`、无 `language-mermaid`。
- 浏览器：`npx nuxt preview` + Chrome DevTools 实测文章 102：
  - 2 个 wrapper、4 个 SVG、0 个原始 mermaid `<pre>`；
  - `performance.getEntriesByType('resource')` 无 mermaid 资源，确认未加载 mermaid JS；
  - 亮色显示 light 版本、`.dark` 下显示 dark 版本，截图确认配色正常。
- 线上：`https://wasd09090030.top/article/102-mcp-gateway-apisix-keycloak` 实测同样 2 个 wrapper / 4 个 SVG / 0 个原始 mermaid / 无 mermaid 资源；`_payload.json` 含 `mermaid-light-0` 与 `mermaid-dark-0`。

## 风险 / 未完成

- 已提交并推送 `main`（`095ef15`）；先用本地构建产物部署 Production（`9351e732`），随后被 Cloudflare 构建产物 `5faa4d34` 覆盖。
- **Cloudflare Pages 的 Git 自动构建已于 2026-11-19 关闭**：项目 `source.config.deployments_enabled = false`、`production_deployments_enabled = false`、`preview_deployment_setting = "none"`（通过 API PATCH 设置），推送代码不再触发构建。部署改为本地 `wrangler pages deploy`（推荐，含构建期 SVG）或后台「重构 nuxt-public」按钮（Deploy Hook）。
- **Cloudflare 侧构建已可用**：Build command 已改为 `npx playwright install chromium && npm ci && npm run generate`。2026-11-19 通过 Pages API 手动触发 production 构建（deployment `5faa4d34`），全阶段成功（build 约 6 分钟），产物 `_payload.json` 含 `mermaid-diagram__variant` 且无 `language-mermaid`，已接管生产。
- 双主题使含图文章的 `_payload.json` 约增大 2 倍（示例：110 KB → 204 KB，2 个图表）。
- 主题 token 硬编码在插件中，`theme-variables.css` 改动后需同步，否则图表配色与正文脱节。
- SPA 导航仍走客户端 mermaid 渲染（见关键发现 4）。
- 本地构建时若 `nuxt preview` / `serve` 进程仍在运行，会因 Windows 文件锁导致 `EBUSY: rmdir .output`；先结束监听 3000 的 `serve` 进程再构建。
