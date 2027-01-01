# astro-public

基于 Astro 7 的纯静态公开站，用于替代 `nuxt-public/`。仓库中的目标 Cloudflare Pages 项目为 `myblog-astro-public`；旧 `nuxt-public/` 和 `myblogweb-cloudflarepage` 保留用于回滚。

## 架构结论

- **不引入 `@astrojs/vue`、Vue 或 Nuxt 运行时**。公开站只输出静态 HTML、CSS 和少量原生 TypeScript 交互。
- **MDC 由 Comark 承担**。`comark` + `@comark/html` 在构建期把现有 Nuxt MDC 正文转为语义 HTML，兼容 alert、tabs、steps、collapse、image-enhanced、web-embed、code-playground、link-card、github-card、star-rating、image-comparison、spoiler、type-writer 等组件。
- **未知压缩组件显式降级**：构建日志和 `npm run audit:content` 会报告未知组件，不会静默吞掉内容。
- **内容在构建期快照**：文章和日记通过 Content Layer loader 从现有 `blog-api` 分页拉取；文章详情拉取失败会终止构建，避免发布不完整站点。
- **动态数据在浏览器按需拉取**：评论、画廊和 Steam 数据保留运行时请求，页面壳始终静态生成。
- **交互使用原生 DOM**：主题与背景偏好、导航抽屉、搜索弹窗、首页筛选与分页、文章目录/评论、画廊 Hero/灯箱、归档和日记筛选以及 Steam 榜单均不依赖客户端框架。

## 特色体验

- 全站：明暗主题与背景开关持久化、固定节点樱花/星空、快捷操作栏、真实离页进度、View Transitions 渐进增强、文章链接预取和完整毛玻璃页脚。
- 首页：杂志式 Welcome、随机文章入口、分类/全文搜索、8 篇分页、列表/网格视图，状态写入 URL。
- 文章：AI 摘要即时完整展示、目录滚动高亮与进度、相关推荐、评论加载骨架/刷新/提交和点赞失败恢复。
- 画廊：配置驱动的淡入淡出、双预览、手风琴和封面流 Hero；同屏仅一个自动运动区，离屏暂停；年份轨道、游戏截图 Bento、缩放拖拽灯箱。
- 次级页面：归档标签云按频次映射字号并写入 `?tag=`，日记年份/月份写入 URL，关于页默认可见且仅在支持时启用一次性入场。
- 移动端与无障碍：原生 `<dialog>` 焦点恢复、键盘操作、减少动态效果降级、画廊沉浸式隐藏普通导航与页脚。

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

`npm run check` 会先执行 `astro sync` 生成 Astro 类型，再执行 `tsc --noEmit`，因此删除 `.astro/` 后的新检出也能直接通过。Node.js 要求为 `>=22.23.4`。

## 迁移与上线步骤

1. **保持旧站不动**：把 `astro-public/` 部署为独立 Cloudflare Pages 项目 `myblog-astro-public`，构建命令 `npm ci && npm run build`，输出目录 `dist`。
2. **配置构建变量**：按需设置生产 `BLOG_API_BASE`、`PUBLIC_SITE_URL`、`PUBLIC_MEDIA_ORIGIN`；浏览器 API 基地址保持默认 `/api`。
3. **使用预览域名验收**：逐项检查首页、文章（含 Mermaid 与富组件）、归档、日记、关于、画廊、游戏档案和三个游戏详情页；检查 390px/768px/1440px 布局与控制台。
4. **校验部署产物**：确认文章静态页、sitemap URL、`_headers`、`_redirects`、`/robots.txt` 和文章旧 ID 的 301 重定向均存在。
5. **更新后台重建目标**：确认预览验收通过后，把 `PAGES_DEPLOY_HOOK_URL` 或 API fallback 的 `PAGES_PROJECT_NAME` 指向 `myblog-astro-public`。
6. **切换流量**：最后发布已将 `PUBLIC_PAGES_ORIGIN` 指向 `https://myblog-astro-public.pages.dev` 的 `blog-router`。先保留旧 Pages 项目和当前 Worker 部署版本。
7. **回滚**：若出现路由、评论或 SEO 回归，把 Worker 的 `PUBLIC_PAGES_ORIGIN` 恢复为 `https://myblogweb-cloudflarepage.pages.dev`，并恢复后台旧目标，再重新发布 Worker；`blog-api` 和 D1 不需要回滚。

## 当前边界

- 数学公式渲染是明确的非目标：本轮不引入 KaTeX 或 remark-math，文章的 `$...$` 继续按普通文本保留。
- 代码修复和本地验证已完成；真实创建 Pages 项目、上传产物、更新生产 secret、发布 Worker、push、合并及 OpenSpec 归档仍待单独授权。
- 画廊 Hero 按 `/api/gallery/hero` 配置渲染，空配置时自动省略；同一时刻只运行一个自动运动区，离开视口和减少动态效果时暂停。
- 画廊按分类和月份渐进加载，月内图片顺序按 API 时间倒序，不复制旧站的随机洗牌逻辑；旧版缩略图到灯箱的共用元素过渡仍留作后续视觉增强。
- CodePlayground 的运行按钮仅针对文章中显式声明的 JavaScript 示例，使用带 5 秒超时的 Web Worker；它执行的是作者发布的代码，不应被当作不可信用户代码的安全沙箱。
- 未知 MDC 组件、活跃 HTML 风险、Mermaid 渲染失败均通过 `npm run audit:content` 和构建日志显式暴露。

## 验证基线

- `npm test`：68 项通过（组件渲染、内容安全、数据归一化、主题/筛选/分页/画廊几何、路由与迁移配置）
- `npm run check`：先生成 Astro 类型，再通过 TypeScript 检查
- `npm run build`：85 个静态页面通过
- `npm run audit:content`：76 篇文章、0 未知组件、0 活跃 HTML 问题
- `npm run test:browser`：在已构建的 `dist/` 上启动本地预览，用确定性 API 替身检查主题、导航搜索、首页筛选、文章阅读、画廊 Hero/灯箱、归档、日记、关于页、游戏页和移动端溢出；控制台错误或断言失败会返回非零退出码
- `npm run verify`：串行执行单元测试、类型检查、构建和浏览器烟测
