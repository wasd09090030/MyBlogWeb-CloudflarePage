# 设计：Astro 公开站 MDC 等价性与迁移收尾

## Context

`astro-public` 以 Comark 在构建期渲染 MDC，并通过少量原生 TypeScript 提供交互；该架构已避免 Vue/Nuxt 客户端运行时，构建和基础数据加载可工作。当前缺口主要是组件行为不完整，而不是渲染框架选择错误。

仓库规范与参考实现：

- `AGENTS.MD`：修改保持小步、可验证；`nuxt-public` 的响应式样式物理分离规则在 `astro-public` 中继续沿用；框架行为优先以真实源码和运行结果为准。
- `CLAUDE.md`：Cloudflare 发布顺序为 `D1 migrations -> blog-api -> myblog-admin Pages -> blog-router -> 公开站 Pages`，push/合并不自动授权。
- `astro-public/src/lib/article-renderer.ts`：当前 Comark 渲染入口，负责组件静态 HTML 与转义。
- `astro-public/src/scripts/article-enhancements.ts`：当前原生交互入口，已有 Tabs、图片灯箱、Web Embed 和 CodePlayground 增强。
- `nuxt-public/app/components/content/*.vue`：需要保持行为等价的现有组件参考，特别是 `StarRating.vue`、`Steps.vue`、`ImageComparison.vue`、`GithubCard.vue`、`TypeWriter.vue`、`ImageEnhanced.vue`、`WebEmbed.vue`。
- `astro-public/tests/article-renderer.test.ts`：现有渲染测试入口，采用 `node:test` + `tsx`。

## Goals / Non-Goals

**Goals:**

- 让 13 个现有 MDC 组件在 Astro 静态 HTML 中输出完整、可访问的结构，并由原生脚本补齐等价交互。
- 对当前已产生的内容退化逐项修复：StarRating、Steps、GitHub Card、ImageEnhanced，以及未来可能使用的 ImageComparison、TypeWriter、WebEmbed 参数。
- 保持无 JavaScript 时内容可读、可展开或在语义上完整；增强脚本只在浏览器中接管交互。
- 让 `npm run check` 可从新检出直接执行，并让浏览器烟测可通过仓库命令复跑。
- 将公开站目标项目统一为 `myblog-astro-public`，使 Worker、后台重建配置与文档对接同一部署目标；保留旧站和旧 Pages 项目用于回滚。
- 不引入 Vue、Nuxt、React 或 Svelte 运行时。

**Non-Goals:**

- 不迁移数学公式，不加入 KaTeX/remark-math；`$...$` 保持普通文本。
- 不追求与 Nuxt UI 组件的像素级 CSS 一致，只要求参数、信息层级、可访问性和交互行为等价。
- 不在本轮执行 Cloudflare 项目创建、真实部署、push、合并或 OpenSpec 归档。
- 不删除 `nuxt-public`，保留回滚路径。

## Decisions

### 1. 继续使用 Comark 静态 HTML + 原生 TypeScript，而不是引入框架岛

推荐方案：增强 `article-renderer.ts` 的组件渲染和 `article-enhancements.ts` 的原生交互。

- 与现有“无 Vue 运行时”目标一致，不增加客户端框架体积和 hydration 边界。
- 组件行为有限且独立，用 DOM 事件、`dialog`、CSS 变量和无障碍属性即可实现。
- 测试可分别覆盖构建期 HTML 与浏览器交互，问题定位直接。

备选方案：用 `@astrojs/vue` 岛直接复用 Nuxt 组件。虽然代码复用更高，但会引入 Vue 运行时，且旧组件大量依赖 Nuxt UI、Icon、VueUse，迁移成本和包体都明显增加，因此淘汰。

备选方案：只保留静态外观。实现最省，但 StarRating 半数填充、Steps 控制、ImageComparison 滑块、TypeWriter 动画和 GitHub 数据卡都会丢失，无法满足等价行为目标，因此淘汰。

### 2. 静态结构优先，交互渐进增强

渲染器输出组件所需的全部语义结构和数据属性，默认状态在无脚本时已经可读：Collapse/Spoiler 使用原生 `details`，图片增强保留可访问图片，评分显示完整星级文本，Steps 显示全部标题和描述，TypeWriter 显示完整文本，Web Embed 输出受限 iframe。

脚本启动后接管：

- StarRating：只读时固定显示；交互模式支持点击、方向键和 `Home`/`End`，按 0.5 星步进。
- Steps：支持当前步骤、可点击跳转、上一步/下一步/完成按钮，并派发兼容事件。
- ImageComparison：支持指针拖动和方向键/`Home`/`End` 调整分割位置。
- TypeWriter：从完整文本开始重置，再按 `delay`、`speed`、`cursor`、`loop` 播放。
- GithubCard：读取 `data-repo` 后请求 GitHub API，成功时填充描述、Star/Fork/Issue、语言、许可证与更新时间，失败时保留普通仓库链接。
- Web Embed：对支持的平台直接输出安全 iframe；若地址无法识别则保留外链。

### 3. 组件参数以旧 Vue 组件为契约

- `StarRating`：`rating` 限制在 `0..maxStars` 并按 0.5 步进，`maxStars` 限制在 `1..10`；显示 `label:` 和 `showScore`（默认 `true`）；`readonly` 默认 `true`。
- `Steps`：`current` 为 1-based；支持 `steps[].title`、`steps[].description`、`status`、`vertical`、`size`、`showControls`、`clickable`。
- `Collapse`：支持 `defaultOpen` 与 `#title` 插槽。
- `ImageEnhanced`：支持 `width`、`height`、`align`、`shadow`、`border`、`rounded`、`zoomable`（默认 `true`）、`lazy`（默认 `true`）。
- `ImageComparison`：支持 `before`/`after` 或同名插槽、`aspectRatio`、`showLabels`、`beforeLabel`、`afterLabel`。
- `WebEmbed`：支持 `url` 或 `platform` + `vid`；允许 YouTube、Bilibili、CodePen、CodeSandbox、StackBlitz。
- `TypeWriter`：支持 `text` 或默认插槽文本、`speed`、`delay`、`cursor`、`loop`。
- `CodePlayground`：语言默认 `javascript`，仅显式 `runnable` 的 JS 类示例出现运行按钮，继续使用超时 Worker。

### 4. 检查门禁使用 Astro 自身同步步骤后再执行 TypeScript

将 `check` 设为先运行 `astro sync` 再执行 `tsc --noEmit`，或提供等价的 `precheck`。仓库已有 `astro`，不新增依赖，也不依赖用户先执行 `build`。

浏览器验证作为独立脚本提交，使用已安装的 Playwright；脚本启动本地 `astro preview`，对 `/api/*` 使用只读生产 API 或测试替身，不修改生产数据。脚本失败时返回非零退出码。

### 5. 迁移配置采用独立新 Pages 项目

目标 Pages 项目使用 `myblog-astro-public`，与旧 `myblogweb-cloudflarepage` 并存：

- Worker 的非 API 公开请求目标改为新项目，旧项目保留作快速回滚。
- 后台“重构公开站”操作面向新 Pages 项目；仅在用户授权部署时才更新真实 secret/deploy hook。
- 文档将 `astro-public` 标记为目标公开站，并保留切换到旧站的回滚步骤。

备选方案是直接覆盖旧 Pages 项目。虽然可以复用现有项目名，但会破坏新旧站并行验收和快速回滚，因此淘汰。

## Risks / Trade-offs

- [Risk] GitHub API 有匿名请求限流，卡片数据可能加载失败。 → Mitigation: 保留普通仓库外链作为无脚本/失败回退，失败信息不阻断正文。
- [Risk] 组件交互脚本增多后可能产生重复初始化或焦点问题。 → Mitigation: 各初始化器幂等、按 `data-*` 限域，使用原生按钮和可访问属性，并由浏览器烟测覆盖。
- [Risk] Web Embed 直接输出 iframe 会增加第三方请求。 → Mitigation: 仅允许白名单平台、使用 `loading="lazy"` 和受限 `sandbox`/`referrerpolicy`，未知域名只输出外链。
- [Risk] 更新 Worker 目标后若新 Pages 项目尚未部署，直接发布 Worker 会造成公开站故障。 → Mitigation: 文档明确必须“先部署并验收新 Pages，再发布 Worker”，并保留回滚目标。
- [Risk] 新增浏览器测试依赖真实网络，CI 可能不稳定。 → Mitigation: API 路由支持测试替身；脚本将网络失败明确报告为非零，不用跳过来伪造通过。

## Migration Plan

1. 修复渲染器组件输出与样式，补齐单元测试。
2. 补充原生交互与浏览器烟测，验证当前文章内容和代表性组件样例。
3. 修复 `check`，更新迁移文档与目标项目配置。
4. 本地执行 `npm test`、`npm run check`、`npm run build`、`npm run test:browser`。
5. 部署阶段（需用户单独授权）：创建 `myblog-astro-public` Pages 项目并配置构建命令，部署新站并验收；随后更新后台 secret/deploy hook，最后部署 Worker 切换公开流量。
6. 回滚：恢复 Worker 的 `PUBLIC_PAGES_ORIGIN` 为旧 Pages 项目并重新发布；不改动 `blog-api` 与 D1。

## Open Questions

无阻断问题。真实 Pages 项目创建、deploy hook secret 更新和 Worker 发布属于部署动作，本轮不执行。
