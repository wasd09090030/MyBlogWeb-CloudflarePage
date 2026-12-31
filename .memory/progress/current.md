# 当前进度
最后更新：2026-11-19（其余条目截至 2026-11-17）

## 当前阶段
管理后台已完整迁移到 **Cloudflare Free 架构**（SPA Pages + `blog-api` Worker + D1，无 R2/Workers Paid），生产在 `wasd09090030.top`（blog-router 分发）运行。`nuxt/` 旧 SSR 后台与 `backend-dotnet` 已于 2026-08-15 清理删除。

## 最近完成（2026-11）
- **公开站构建期 Mermaid 渲染**（2026-11-19，commit `095ef15`，最终部署 `5faa4d34`）：新增 rehype 插件，用 `mermaid-isomorphic` + Playwright 在 `npm run generate` 时把 mermaid 代码块渲染成明/暗两份内联 SVG，页面不再动态加载 mermaid。本地与线上均验证通过（3 篇文章/4 个图表，浏览器无 mermaid 资源加载）。**Git 自动构建已于同日关闭**（Pages 项目 `deployments_enabled=false`、`production_deployments_enabled=false`、preview=none），推送不再触发构建；Cloudflare 侧 Build command 已改为 `npx playwright install chromium && npm ci && npm run generate`，并通过 API 手动触发构建验证成功（build 约 6 分钟，产物含双份 SVG，已接管生产）。SPA 站内跳转仍走客户端渲染。详见 `features/completed/build-time-mermaid-svg.md`。
- **MCP 删除工具与可清空字段**（2026-11-17）：`blog-mcp` 增至 **16 个工具**，新增 `article_delete` / `gallery_delete` / `diary_delete`（`confirm` 必须回填目标值，否则本地拒绝、零请求）；`article_create` / `article_update` 的 `coverImage` / `aiSummary` 支持传 `null` 清空；服务端 `/api/mcp/*` 新增三条 `DELETE` 分支（`mcp:write`）。`gallery_delete` 会真删图床原文件（被引用时 409），图床文件删除仍不暴露。**已本地验证，未部署、未提交**：线上 `blog-api` 仍是旧版本，DELETE 会 404，需 `cd nuxt-admin && npm run deploy:api`（无需迁移）。详见 `features/completed/mcp-delete-tools.md`。

## 最近完成（2026-08）
- **清理遗弃项目**（2026-08-15）：删除 `backend-dotnet/`（.NET API）与 `nuxt/`（旧 SSR 后台）及引用它们的活动文档（README/AGENTS/openspec 活动 spec/部署指南），归档 `docs/AUTHENTICATION_SYSTEM.md` 与 `docs/ImageAssets-Permanent-Thumbnails-Deployment.md`。
- **admin 编辑区侧边弹窗 + gallery 加载动画重设计**（2026-08-06）：①`nuxt-admin/app/components/ArticleEditor.vue` 元数据（Slug/分类/封面/标签/AI摘要/统计/草稿）移入右侧 `USlideover` 弹窗、标题常驻顶部、工具栏齿轮按钮默认收起/全屏隐藏（commits `7326696`、修复 `0b7ebfc`）；②`nuxt-public/app/components/GalleryLoadingAnimation.vue` 重写为毛玻璃面板+渐变光斑+GALLERY 字母逐个淡入+大号百分比（commits `fb019d0`、修复 `2a7ca5f`）。设计 `docs/superpowers/specs/2026-08-06-admin-editor-drawer-and-gallery-loading-design.md`，计划 `docs/superpowers/plans/2026-08-06-admin-editor-drawer-and-gallery-loading.md`。**⚠️ Nuxt UI v4 `USlideover` 内容必须放 `#body` 具名插槽**（默认插槽只渲染为 DialogTrigger 触发元素，放默认插槽会内联渲染、弹窗正文为空），详见 `lessons/nuxt-ui-slideover-body-slot.md`。已 `nuxt typecheck`（admin）/ `nuxt generate`（public，158 routes）验证通过；**线上待部署 + 浏览器人工验收**。
- **admin Content-Type 415 拦截删除修复**（2026-08-06）：`assertSafeMutation` 改为仅在请求有 body 时校验 Content-Type（`hasRequestBody()`：content-length>0 或 chunked），无 body 的 DELETE/POST（`api.del`、无参 `api.post`：删除、登出、图床单删）不再 415。已部署 blog-api（Version `88115e2d`）并线上回归：文章/评论/画廊 DELETE→204、图床单删→200、伪造表单 Content-Type 仍 415。详见 `lessons/admin-content-type-415-delete.md`。
- **移除 GitHub Actions 推送自动部署，改本地 Wrangler 手动发布**（2026-08-06）：删除 `.github/workflows/release.yml`（原 push→D1→blog-api→router→Pages 自动发布）。现在部署顺序固定为 `D1 migrations -> blog-api -> myblog-admin Pages -> blog-router -> myblogweb-cloudflarepage Pages`，全部本地 wrangler 手动执行；公开站 `myblogweb-cloudflarepage` 连了 Git，代码推送会触发 Pages 自动构建，内容变更走后台「重构 nuxt-public」按钮（`POST /admin/api/ops/pages/deploy-hook`）。新写 `CLAUDE.md`（部署文档），README/AGENTS/DEPLOYMENT.md/CloudflarePages-Deploy-Guide 同步。后台 trigger 依赖 `blog-api` Secret `PAGES_DEPLOY_HOOK_URL`（或回退 `CLOUDFLARE_API_TOKEN`/`CLOUDFLARE_ACCOUNT_ID`/`PAGES_PROJECT_NAME`）。
- **Cloudflare Free admin 迁移**（2026-08-04）：见 `features/completed/cloudflare-free-admin-migration.md`。SPA 上 `myblog-admin` Pages、Nitro server 部署为 `blog-api` Worker、`blog-router` 绑 apex/www/blog 三域名。
- **缩略图命名变体**（2026-08-05，commit `58792fd`）：见 `features/completed/thumbnail-named-variants.md`。card/grid/lightbox 三变体白名单，文章详情封面用原生图。
- **admin Origin 校验 bug 修复**（2026-08-05）：见 `lessons/admin-origin-check-vs-routed-hostnames.md`。`assertSafeMutation` 由硬编码 `PUBLIC_SITE_ORIGIN` 改为基于 `runtime.request.url` 的真实 origin，www/blog/http 访问后台不再 403。已部署并 curl 验证。
- **blog-api 错误响应统一 JSON**（2026-08-05）：`nitro.errorHandler = '~~/server/error-handler'`，错误不再按 Accept 渲染 SPA HTML 壳。已部署（Version `caef1f0e`）并验证：无 Accept+UA=Mozilla / Accept json / 未授权路径均返回 JSON。
- **Cloudflare「Always Use HTTPS」开启**（2026-08-05）：zone `wasd09090030.top`，`http://` 301 → `https://`，已验证。
- **nuxt-public 前端 UI 调整**（2026-08-05）：①导航栏移除「其他」下拉，首页/画廊/归档/关于站长全部平铺（`app/layouts/default.vue`）；②文章分页改用 Nuxt UI v4 `UPagination`（`app/features/article-list/components/ArticlePagination.vue`，`show-edges` + sibling-count 1，无自定义 CSS/阴影，对外 props/emit 不变）；③首页图标走马灯改用 Nuxt UI `UMarquee` 并做 **3D 倾斜**（`app/components/IconMarquee.vue`：vertical 双列右列 reverse，图标直接 `img`（无卡片背景、固定 64px 避免 content `min-w-max` 撑大），root 用 Tailwind 类 `transform-3d rotate-x-55 rotate-y-0 rotate-z-30` 实现 3D 扁平倾斜（视觉 87×50、带子"左下→右上"方向）；**可见边界由 info-section 控制**——走马灯移到 `WelcomeSection.vue` 的 info-section 直接子元素，`.icon-marquee-wrapper` 用 `position:absolute; top:0; right:0; height:calc(100% - 65px)`（bottom-cards 前）覆盖 info-section 右侧、带子可延伸到文字底部；info-section 加 `position:relative`，移动端 info-section 本就 `display:none` 隐藏）。已 commit `88d0594`（不含 3D/布局后续调整）。`nuxi generate` 均验证通过。
- **⚠️ Tailwind 需扫描 Nuxt UI 主题目录**（2026-08-05）：`tailwind.css` 加 `@source '../../../.nuxt/ui'`。否则 `.nuxt/ui/*.ts`（gitignore 排除）里的 Nuxt UI 组件主题类不被扫描，`animate-[...]`、`![animation-direction:reverse]` 等类不生成（UMarquee 等动画类组件失效）。详见 `lessons/nuxt-ui-tailwind-source.md`。

## 正在进行的 / 阻塞
- 无阻塞。`blog-api` 最新构建已部署（Version `88115e2d-e7e1-484e-bc1e-f40c250c4fba`，含 Content-Type 415 修复）。

## 下一步
1. （可选）www→apex 归一化（当前 apex/www/blog 三个入口都可用，Always Use HTTPS 已消除 http 入口）。
2. （待确认）`blog-api` 尚未配置 `PAGES_DEPLOY_HOOK_URL`（或回退的 Cloudflare API secrets），后台「重构 nuxt-public」按钮目前会 503；需要时在 `nuxt-admin/` 执行 `npx wrangler secret put`。

## 已验证结论（勿重复踩坑）
- **`assertSafeMutation` 的 Content-Type 校验只应对有 body 的请求生效**；无 body 的 DELETE/POST（`api.del`、无参 `api.post`）不带 Content-Type，强制校验会 415 拦掉删除/登出。用 content-length/chunked 判 body。详见 `lessons/`。
- **admin API Origin 校验必须基于请求实际 origin**（`runtime.request.url`，router 经 service binding 保留原始 URL），不能只信硬编码 env；h3 `getRequestURL` 因 router 不转发 `x-forwarded-proto` 会把 HTTPS 判成 http。详见 `lessons/`。
- Nuxt 4 中 `~`/`@` 指向 `app/` 目录，`nitro.errorHandler` 配置要引用 `server/` 需用 `~~/`（项目根）。
- blog-api 是纯 API Worker（SPA 由 Pages 单独服务），不应返回 HTML 错误页。
- `isJsonRequest` 只认 `/api/` 前缀，不认 `/admin/api/` → 裸 curl/浏览器类请求会拿到 HTML 错误页（已用 JSON handler 根治）。
- 旧结论（nuxt/ Tailwind v4 时代）已归档：`archive/2026-07-nuxt-ssr-admin-progress.md`。

## 风险与待确认
- blog-api Worker 自带 subdomain（`blog-api.256870170.workers.dev`）已启用——非规范入口，长期建议禁用或加保护。
- `http://wasd09090030.top` 无 https 跳转，用户可能误走 http 入口（修复后可登录，但入口不统一）。
- 图片媒体二进制归独立图床项目 `cloudflare-imgbed`，blog-api 无 R2；配额走 Images Free 5000 变换/月。

## 关键入口
- 部署顺序：`D1 migrations -> blog-api -> myblog-admin Pages -> blog-router -> myblogweb-cloudflarepage Pages`（全本地 wrangler，无 GitHub Actions，见 `CLAUDE.md`）
- 部署 blog-api：`cd nuxt-admin && npm run deploy:api`（= `npm run build:api && wrangler deploy --config wrangler.toml`）
- 部署 admin SPA：`cd nuxt-admin && npm run deploy:pages`（wrangler pages deploy .output/public --project-name=myblog-admin）
- 部署 router：`cd cloudflare-worker && wrangler deploy`（README 有说明）
- 公开站重建：后台「重构 nuxt-public」按钮（`POST /admin/api/ops/pages/deploy-hook`）或推 `nuxt-public` 代码到 main（Pages 连 Git 自动构建）
- 本地开发：`cd nuxt-admin && npm run dev`（http://localhost:3000/admin/login）
- 图床：`cfimg.wasd09090030.top`（cloudflare-imgbed Pages 项目）
