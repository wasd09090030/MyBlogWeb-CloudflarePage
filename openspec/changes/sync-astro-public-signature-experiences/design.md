## Context

`astro-public` 是纯静态 Astro 7 站点，正文富内容、Steam 档案、基础画廊和评论已迁移，但旧站最有辨识度的体验层仍停留在 `nuxt-public`。已确认的迁移基线是 `docs/astro-public-feature-parity-checklist.md`：保留旧站视觉语言，使用 Astro 原生 CSS 与 TypeScript 重写，并对假进度、自动打字、持续 DOM 重建和同时自动运动等做法做克制改良。

本次工作跨布局、首页、文章、画廊、归档、日记和关于页，属于 M/L 改动。实现必须保持静态输出、无框架客户端交互、响应式 CSS 物理分离和现有 URL 兼容。

## Goals / Non-Goals

**Goals:**

- 以 7 个可独立提交的模块恢复站点的主题氛围、导航搜索、换页感、Welcome、文章浏览、阅读辅助、画廊 Hero 与次级页面交互。
- 所有筛选、分页、搜索和标签状态可写入 URL；无 JavaScript 时内容仍可阅读和导航。
- 使用原生 `<dialog>`、CSS 动画、View Transitions 渐进增强和少量 TypeScript，不新增依赖。
- 对移动端、键盘操作、失败状态和 `prefers-reduced-motion` 提供完整降级。
- 扩展自动化验证，防止后续迁移再次丢失这些体验。

**Non-Goals:**

- 不修改 `blog-api`、D1、管理后台、路由 Worker 或部署目标。
- 不引入 Vue/Nuxt/React/Svelte 运行时，不恢复旧站 KeepAlive SPA。
- 不复制旧站随机洗牌、持续重建花瓣 DOM、固定 2 秒安装进度、AI 摘要逐字打印。
- 不重写已迁移的文章富内容组件和 Steam 档案业务。
- 不处理数学公式、真实 Cloudflare 部署、push、合并或 OpenSpec 归档。

## 项目规范与参考实现

- `AGENTS.md:80-81`：公开站业务代码进入 `astro-public/src/{pages,components,lib,scripts}`，通用 UI 使用 Astro 组件，交互使用原生 DOM，不引入客户端框架运行时。
- `AGENTS.md:83-89`：桌面与移动样式必须物理分离为 `.desktop.css` 和 `.mobile.css`；desktop 仅放基线，mobile 规则必须包在允许的 `576px`、`768px`、`992px` 媒体查询内。
- `AGENTS.md:97`、`astro-public/README.md:3-12`：公开站保持纯静态产物与原生交互；不新增运行时依赖。
- `AGENTS.md:139`、`astro-public/README.md:68`：保持纯静态输出，数学公式不在本轮范围。
- 参考现有交互模式：`astro-public/src/scripts/article-enhancements.ts:1-520` 使用幂等 DOM 初始化和 `data-*` 契约；`astro-public/src/scripts/gallery.ts:60-346` 用静态壳、原生对话框和客户端数据渲染；`astro-public/src/scripts/home-search.ts:1-40` 已做无依赖本地筛选但仅覆盖当前 DOM。
- 参考现有测试结构：`astro-public/tests/` 使用 `node:test` 校验纯函数和静态配置；`astro-public/scripts/browser-smoke.ts:290-470` 在已构建产物上运行 Playwright、拦截 API 并检查控制台错误和移动端溢出。
- 参考旧站视觉源：`nuxt-public/app/features/home/components/WelcomeSection.vue` 与对应桌面/移动 CSS、`nuxt-public/app/layouts/default.vue`、`nuxt-public/app/components/Effects/`、`nuxt-public/app/features/gallery-public/`。只移植有明确价值和已确认的行为，不复用 Vue 实现。

## Decisions

### 1. 使用原生 DOM 模块拆分交互

新增 `src/lib/` 纯函数模块承载筛选、分页、URL 解析、主题状态和画廊布局计算，新增 `src/scripts/` 负责 DOM 绑定。这样逻辑可在 `node:test` 中直接测试，DOM 行为由 `browser-smoke.ts` 验证，避免继续把所有逻辑堆积到单个脚本。

备选是继续扩展现有 `home-search.ts`、`gallery.ts`、`article-enhancements.ts`。它改动更小，但筛选、分页、URL 与视图状态会交叉，难以单测；因此采用轻量拆分，不引入抽象框架。

### 2. 主题通过 `<html>` class 与本地存储驱动

在 `<head>` 内放置极小的内联初始化脚本，读取 `localStorage` 后给 `<html>` 添加 `light` 或 `dark` class；没有保存值时保留两个 class 都不加，让现有 `theme.css` 的媒体查询继续跟随系统。后续按钮切换时写入偏好。

备选是 cookie 服务端渲染主题，但静态 Pages 无法按访客生成不同 HTML；纯客户端后置切换又会闪烁，因此使用首屏内联脚本。

### 3. 背景使用确定性的静态节点和 CSS 动画

Astro 在构建期渲染固定数量的花瓣和星点，以确定性的 inline CSS 变量分布。CSS 根据主题 class 和 `data-atmosphere` 切换显示，不依赖循环重建 DOM；`prefers-reduced-motion` 和页面不可见时停用。

备选是复制旧站 `animationend` 重建节点的 Vue 逻辑，但会产生持续 GC 与长期任务，故淘汰。

### 4. 导航、搜索与移动抽屉统一使用原生 `<dialog>`

搜索和移动导航使用 `<dialog>`，浏览器负责顶层显示、焦点约束和 Escape。脚本只处理打开、关闭、返回焦点和提交 URL。搜索提交到 `/?search=...`，由首页同一套筛选逻辑消费。

备选是自定义 overlay + `aria-modal`，但需要手写焦点陷阱和滚动锁，维护成本高，故不采用。

### 5. 跨页过渡采用渐进增强，不引入 SPA

CSS 使用 `@view-transition { navigation: auto; }` 和 `::view-transition-*` 定义低幅度淡入/缩放；导航进度条只在实际点击站内链接后显示，页面从 bfcache 恢复时立即隐藏。不支持该 API 的浏览器直接进行普通跳转，不隐藏内容等待脚本。

备选是 Astro `ClientRouter` 或重新实现 SPA，会增加运行时和状态复杂度，不符合纯静态边界，故不采用。

### 6. 首页用全量静态卡片 + 客户端渐进筛选

继续在构建期输出全部文章卡片，DOM 带 `data-category`、`data-search-text` 和文章链接。客户端解析 `search`、`category`、`page`、`view` 后显隐卡片、生成分页并更新历史记录；无脚本时全部内容直接可见。

备选是服务端按查询返回不同页面，但静态站无服务端查询，且会削弱无脚本可读性，因此不采用。

### 7. 文章 AI 摘要不做逐字打印

摘要直接静态渲染；视觉用标签和轻微淡入强调。目录滚动联动与进度更新只在可见文章页运行，使用 `requestAnimationFrame` 节流，减少滚动监听成本。

### 8. 画廊以配置分区恢复组合 Hero，但限制同时运动

基于现有 `/gallery/hero` 的 `fade`、`accordion`、`coverflow`、`preview` 四个分区生成 Hero。自动轮播只在 Hero 位于视口且用户未要求减少动态效果时运行；用户悬停、聚焦或触摸交互面板时暂停自动轮播。灯箱使用现有 `<dialog>`，增加 transform 缩放、拖拽边界、键盘切换和焦点恢复。

备选是保留当前“精选四宫格”，实现成本低但无法体现旧站策展式画廊，故升级。也不照搬旧站三个区域同时自动运动。

### 9. 次级页面使用 URL 驱动的渐进筛选

归档标签和日记年月通过 `history.replaceState`/`pushState` 同步 URL，并监听 `popstate`。关于页动效使用一次性 CSS class，默认文档可见且可由脚本增强，脚本失败不影响内容。

## Architecture

### 新增/调整模块

- `src/components/HomeWelcome.astro`：Welcome 结构与 SVG 图标，不包含业务状态。
- `src/components/SiteAtmosphere.astro`、`SiteQuickActions.astro`、`SiteSearchDialog.astro`：全站装饰与对话框结构。
- `src/lib/site-preferences.ts`：主题与背景状态归一化、存储 key。
- `src/lib/home-browser.ts`：搜索分词、分类匹配、分页切片和查询参数构造。
- `src/lib/gallery-layout.ts`：Hero 分区选择、年份轨道生成、几何边界辅助。
- `src/scripts/site-shell.ts`：导航滚动、主题、背景、快捷栏、对话框、进度条和图片加载状态。
- `src/scripts/home-browser.ts`：首页 Welcome、随机文章、筛选、分页、视图与 URL 同步。
- `src/scripts/article-reading.ts`：目录联动、阅读进度、标题高亮和目录跳转。
- `src/scripts/secondary-pages.ts`：归档和日记筛选。
- 扩展 `src/scripts/gallery.ts`：Hero、年份轨道、分类切换、灯箱缩放拖拽与键盘操作。
- 样式继续使用成对 `.desktop.css` / `.mobile.css`，不创建混写的新 `.styles.css`。

### 数据流

1. 构建期把主题初始化脚本、背景 DOM 和导航壳写入每个静态页面。
2. `site-shell.ts` 读取存储和系统主题，更新 `<html>` 状态及按钮文案。
3. URL 查询参数由首页/归档/日记脚本解析为状态，再更新 DOM；用户交互更新 URL 并触发同一渲染函数。
4. 动态 API 页继续使用 `PUBLIC_API_BASE_URL`；脚本只渲染到已有的静态壳和数据契约内。
5. 所有模块共享统一的图片加载状态：`data-image-state="loading|loaded|error"`，不新增跨模块强耦合。

### 边界与错误

- 无文章/无图片/无画廊配置时隐藏或禁用到相应区域，不抛异常。
- API 失败保留重试入口和明确错误文案；不把失败渲染成空列表。
- 缺失 DOM 节点时脚本安全返回；同一模块重复初始化时用 `dataset.enhanced` 防重。
- URL 参数非法时回退到默认值，不信任用户输入。
- `localStorage` 不可用时捕获异常，仅本页生效。

## Risks / Trade-offs

- [原生 View Transitions 浏览器覆盖不完整] → 保持渐进增强，不支持时普通跳转；关键功能不依赖过渡事件。
- [过多全站动画影响移动端性能] → 背景节点固定且只动画 `transform/opacity`；减少数量；后台与减少动态效果时停用。
- [首页所有文章卡进入 HTML 增大页面体积] → 当前本来已输出全部卡片；新逻辑不增加正文内容，只增加轻量 data 属性。
- [画廊 Hero 组合复杂导致脚本难维护] → 分区渲染使用独立函数和纯函数测试；同一时间只运行一个自动运动。
- [筛选改变 URL 后浏览器历史膨胀] → 分类、页、标签使用 `pushState`，输入搜索用 `replaceState` 或提交时 push；监听 `popstate` 恢复。
- [内联主题脚本与 CSP 冲突] → 部署当前未配置限制内联脚本的 CSP；若未来增加 CSP，应使用带 hash 的脚本策略，不在本轮引入构建依赖。
- [已有未提交用户文件] → 只精确暂存本 change 相关文件，不处理 `.claude/settings.local.json` 等无关改动。

## Migration Plan

1. 先落地全站壳，页面立即获得主题、背景、快捷栏和原生导航增强。
2. 再落地导航搜索与换页，保持所有现有路由不变。
3. 迁移首页 Welcome、文章浏览与 URL 状态。
4. 增强文章阅读辅助与评论状态。
5. 升级画廊 Hero、轨道和灯箱。
6. 完成归档、日记、关于和页脚，并做全量浏览器回归。
7. 所有提交仅在当前功能分支，不 push。若体验回归，可按模块回退提交；不改 API 和数据，回滚无需数据迁移。

## Open Questions

无阻断问题。已从仓库与用户确认的迁移文档确定主题默认跟随系统、不引入运行时依赖、AI 摘要不做逐字打印、画廊多面板不同时自动运动等决策。
