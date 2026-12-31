# astro-public

基于 Astro 7 的纯静态公开站，用于替代 `nuxt-public/`。当前实现保持独立，不修改旧站、管理后台、Worker 或生产部署配置。

## 架构结论

- **不引入 `@astrojs/vue`、Vue 或 Nuxt 运行时**。公开站只输出静态 HTML、CSS 和少量原生 TypeScript 交互。
- **MDC 由 Comark 承担**。`comark` + `@comark/html` 在构建期把现有 Nuxt MDC 正文转为语义 HTML，兼容 alert、tabs、steps、collapse、image-enhanced、web-embed、code-playground、link-card、github-card、star-rating、image-comparison、spoiler、type-writer 等组件。
- **未知压缩组件显式降级**：构建日志和 `npm run audit:content` 会报告未知组件，不会静默吞掉内容。
- **内容在构建期快照**：文章和日记通过 Content Layer loader 从现有 `blog-api` 分页拉取；文章详情拉取失败会终止构建，避免发布不完整站点。
- **动态数据在浏览器按需拉取**：评论、画廊和 Steam 数据保留运行时请求，页面壳始终静态生成。
- **交互使用原生 DOM**：搜索、Tabs、图片灯箱、嵌入加载、CodePlayground、评论、画廊与 Steam 榜单均不依赖客户端框架。

## 路由

| 路径 | 渲染方式 | 数据来源 |
| --- | --- | --- |
| `/` | SSG | 构建期文章快照，站内搜索不请求文章 API |
| `/article/:id-slug` | SSG | 构建期文章快照 + 客户端评论 API |
| `/archive`、`/archive/diary` | SSG | 构建期文章/日记快照 |
| `/about` | SSG | 静态内容 |
| `/gallery` | 静态壳 + 客户端渲染 | `/api/gallery`、`/api/gallery/hero` |
| `/games` | 静态壳 + 客户端渲染 | `/api/steam/overview` |
| `/games/playtime` | 静态壳 + 客户端分页 | `/api/steam/playtime` |
| `/games/ratings` | 静态壳 + 客户端增量展示 | `/api/steam/ratings` |
| `/games/wishlist` | 静态壳 + 客户端分页 | `/api/steam/wishlist` |
| `/robots.txt`、`/sitemap-index.xml` | 构建期生成 | Astro 静态输出 |

## 环境变量

| 变量 | 阶段 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `BLOG_API_BASE` | 构建期 | `https://wasd09090030.top/api` | 构建时拉取文章和日记 |
| `PUBLIC_SITE_URL` | 构建期/浏览器 | `https://wasd09090030.top` | canonical、sitemap、JSON-LD |
| `PUBLIC_MEDIA_ORIGIN` | 构建期/浏览器 | `PUBLIC_SITE_URL` | 相对图片路径的媒体源 |
| `PUBLIC_API_BASE_URL` | 浏览器 | `/api` | 评论、画廊、Steam 的同源 API 基地址 |

生产环境应保持 `PUBLIC_API_BASE_URL` 未设置，让浏览器继续通过 Worker 暴露的同源 `/api/*` 访问服务，避免硬编码域名和跨域问题。

## 命令

```powershell
npm ci
npm run dev
npm test
npm run check
npm run audit:content
npm run build
npm run test:browser
npm run verify
npm run preview
```

Node.js 要求为 `>=22.23.4`。

## 迁移与上线步骤

1. **保持旧站不动**：先把 `astro-public/` 部署为独立 Cloudflare Pages 项目，例如 `myblog-astro-public`，构建命令 `npm ci && npm run build`，输出目录 `dist`。
2. **配置构建变量**：填入生产 `BLOG_API_BASE`、`PUBLIC_SITE_URL`、`PUBLIC_MEDIA_ORIGIN`；浏览器 API 基地址保持默认 `/api`。
3. **使用预览域名验收**：逐项检查首页、文章（含 Mermaid 与富组件）、归档、日记、关于、画廊、游戏档案和三个游戏详情页；检查 390px/768px/1440px 布局与控制台。
4. **校验部署产物**：确认 76 篇文章、85 条 sitemap URL、`_headers`、`_redirects`、`/robots.txt` 和文章旧 ID 的 301 重定向均存在。
5. **切换流量**：在独立验证通过后，再通过 Cloudflare Worker 路由或 Pages 自定义域名把公开站流量切到新项目。先保留旧 Pages 项目和当前 Worker 部署版本。
6. **回滚**：若出现路由、评论或 SEO 回归，立即把 Worker 路由/自定义域名恢复指向旧 Pages 项目；后台和 `blog-api` 不需要回滚。

## 当前边界

- 画廊 hero 的旧版 Fade/Accordion/Coverflow 三套复杂动画已收敛为“精选画廊”网格，保留图片点击与全屏灯箱；如果后续要求像素级动画复刻，可单独作为增强项。
- 画廊按分类和月份渐进加载，月内图片顺序按 API 时间倒序，不复制旧站的随机洗牌逻辑。
- CodePlayground 的运行按钮仅针对文章中显式声明的 JavaScript 示例，使用带 5 秒超时的 Web Worker；它执行的是作者发布的代码，不应被当作不可信用户代码的安全沙箱。
- 未知 MDC 组件、活跃 HTML 风险、Mermaid 渲染失败均通过 `npm run audit:content` 和构建日志显式暴露。

## 验证基线

- `npm test`：35 项通过（组件渲染、数据归一化、格式化、路由与配置）
- `npm run check`：TypeScript 通过
- `npm run build`：85 个静态页面通过
- `npm run audit:content`：76 篇文章、0 未知组件、0 活跃 HTML 问题
- `npm run test:browser`：在已构建的 `dist/` 上启动本地预览，用确定性 API 替身检查组件交互、首页、文章、画廊、游戏页和移动端溢出；控制台错误或断言失败会返回非零退出码
- `npm run verify`：串行执行单元测试、类型检查、构建和浏览器烟测
