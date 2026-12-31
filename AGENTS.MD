## 开发环境

Windows WSL2，Node.js 20.19+，VS Code
## 1. 项目概览
本仓库是全栈博客系统，采用混合架构：
- 静态博客前端：`astro-public/`（Astro 7，SSG 静态生成，目标部署到 Cloudflare Pages 项目 `myblog-astro-public`；纯原生 TypeScript 交互）
- 回滚用旧公开站：`nuxt-public/`（Nuxt 4，仅保留用于旧 `myblogweb-cloudflarepage` Pages 项目回滚）
- 管理后台前端：`nuxt-admin/`（Nuxt 4 SPA，部署到 `myblog-admin` Pages；组件库：**Nuxt UI v4**；负责 `/admin/*`）
- 运行时 API：`nuxt-admin/server/` 构建为 `blog-api` Cloudflare Worker，使用 D1
- 路由分发：`cloudflare-worker/`（Cloudflare Worker，统一域名路由）

### 两个前端项目职责划分

| | astro-public/（当前静态站） | nuxt-admin/（管理后台 SPA） |
|---|---|---|
| 部署位置 | Cloudflare Pages 目标项目 `myblog-astro-public` | Cloudflare Pages `myblog-admin` + `blog-api` Worker |
| 负责页面 | `/` 首页、`/article/*` 文章、`/gallery` 画廊、`/games*` 游戏档案、`/archive*` 归档、`/about` 关于 | `/admin/*` 管理后台（仅此） |
| 渲染方式 | 构建时静态生成（SSG） | 构建时静态生成的 SPA 壳 + 浏览器端路由 |
| 资源路径 | `/_astro/` | `/admin/_nuxt/`（与公开站隔离） |
| SEO | sitemap + robots.txt | sitemap 禁用，robots Disallow: / |

### 跨项目导航规则
- 跳转到另一个项目的页面：使用 `<a>` 标签（全页面跳转）
- 同项目内部导航：Astro 使用普通页面链接；Nuxt Admin 使用 `NuxtLink`（SPA 路由）

## 核心行为
1. 如果发现冲突，立刻停止工作，向用户报告情况，等待反馈
2. 涉及版本、最新 API 或不熟悉的第三方库时，优先查询官方文档或仓库文档，不直接依赖过时知识库
3. 公开站迁移目标是 `myblog-astro-public`；旧 `myblogweb-cloudflarepage` 仅用于回滚。真实部署、流量切换、push、合并和 OpenSpec 归档须单独授权
4. 数学公式渲染不是本轮目标，`$...$` 继续按普通文本处理，不引入 KaTeX 或 remark-math

## 2. 当前结构（按迁移收尾状态）

### 2.1 Astro 公开站（`astro-public/`）
- `src/pages/`：路由入口层
- `src/components/`：通用 Astro 组件
- `src/lib/`：文章渲染、API、媒体、Mermaid 与数据工具
- `src/scripts/`：搜索、画廊、Steam 与文章组件的原生 TypeScript 交互
- `src/styles/`：全局 token 与桌面/移动分离样式
- `src/loaders/`：构建期 Content Layer 数据加载
- `tests/`：渲染、内容安全、数据与迁移配置测试
- `scripts/browser-smoke.ts`：浏览器交互烟测
- `build/`：Cloudflare Pages 构建钩子

### 2.2 管理后台 SPA 与 API Worker（`nuxt-admin/`）
- `app/pages/admin/`：管理后台路由入口
- `app/components/`：布局、编辑器、预览与本地 MDC 组件
- `app/composables/`：浏览器端认证、同源 API 请求和业务状态
- `server/routes/admin/api/`：由 `blog-api` Worker 处理的受保护 API
- `server/utils/`：D1、Cookie 会话与 Cloudflare 运行时工具

### 2.3 路由分发（`cloudflare-worker/`）
- `router.js`：根据路径前缀分发到 Pages 或 `blog-api` Service Binding
- `/admin/*` 到 `myblog-admin` Pages；`/admin/api/*`、`/api/*`、`/images/*` 到 `blog-api`
- 其他路径到 `myblog-astro-public` Pages；回滚时恢复为 `myblogweb-cloudflarepage`

## 3. 开发命令

### 3.1 Astro 公开站（在 `astro-public/`）
- 安装依赖：`npm ci`
- 本地开发：`npm run dev`
- 单元测试：`npm test`
- 类型检查：`npm run check`（先执行 `astro sync`）
- 静态生成：`npm run build`
- 内容审计：`npm run audit:content`
- 浏览器烟测：`npm run test:browser`
- 完整验证：`npm run verify`

### 3.2 管理后台与 API（在 `nuxt-admin/`）
- 安装依赖：`npm install`
- 本地开发：`npm run dev`
- API Worker 构建：`npm run build:api`
- Admin Pages 生成：`npm run generate`
- 部署：`npm run deploy:api`、`npm run deploy:pages`

## 4. 编码与风格约定
- Astro/TypeScript：2 空格缩进，Astro 组件使用 PascalCase，函数使用 camelCase
- Vue/Nuxt Admin：2 空格缩进，组件 PascalCase，组合式函数 `useXxx`
- 风格：Tailwind + 组件样式文件（`astro-public/src/styles/*.{desktop,mobile}.css`）
- 公开站业务代码优先进入 `astro-public/src/{pages,components,lib,scripts}/`，不要回堆到旧 `nuxt-public/`
- 公开站自行设计的通用 UI 封装为 Astro 组件；交互优先使用原生 DOM API，不引入 Vue/Nuxt/React/Svelte 运行时

### 4.1 响应式样式分离约定（astro-public）

桌面端与移动端样式**必须**物理分离到成对文件中：

- `<Name>.desktop.css` — 仅含桌面基线规则（不包 `@media (max-width: ...)`）
- `<Name>.mobile.css` — 全部规则包在 `@media (max-width: 576/768/992px)` 块内
- 加载顺序：desktop 先于 mobile（保证 mobile 可覆盖）
- 允许的断点仅 `576px`、`768px`、`992px`
- 新增组件**禁止**使用混写的 `.styles.css` 命名

## 5. 配置与样式注意事项
- Nuxt Admin 使用 Nuxt UI v4 与 Tailwind CSS v4；不要引入 Naive UI。
- Admin SPA 的资源路径为 `/admin/_nuxt/`，与公开站 Astro 的 `/_astro/` 隔离。
- 浏览器到受保护接口必须使用同源 `/admin/api/*`；Cookie 会话由 `blog-api` Worker 验证。
- 公开站是纯静态产物；浏览器通过同源 `/api/*` 请求公开数据，不依赖服务端运行时。
- 首次切换必须先部署并验收 `myblog-astro-public`，再更新后台重建目标，最后发布 `blog-router`。

## 6. 关键配置文件
- `astro-public/astro.config.mjs`：Astro 静态生成配置
- `astro-public/package.json`：测试、类型检查、构建与浏览器验证命令
- `nuxt-public/nuxt.config.ts`：旧站配置，仅供回滚参考
- `nuxt-admin/nuxt.config.ts`：Admin SPA 与 Cloudflare Worker 构建配置
- `nuxt-admin/wrangler.toml`：`blog-api` Worker、D1 与目标 Pages 项目名
- `nuxt-admin/DEPLOYMENT.md`：D1、Worker、Pages 的发布和回滚说明
- `cloudflare-worker/router.js`：Worker 路由分发
- `cloudflare-worker/wrangler.toml`：公开站与管理后台 Pages origin
- `CLAUDE.md`：部署方式与后台 trigger 按钮重建说明（不依赖 GitHub Actions，本地 Wrangler 手动发布）

## 7. 测试与验证策略
- 公开站优先使用自动化验证：`npm test`、`npm run check`、`npm run build`、`npm run audit:content`、`npm run test:browser`
- 浏览器烟测使用本地构建产物与确定性 API 替身；失败必须返回非零退出码，不能用跳过掩盖
- 管理后台变更后在相关命令范围内做局部静态检查与关键路径手工回归
- 涉及构建配置变更时，确认删除 `.astro` 后 `npm run check` 仍能从新检出通过

## 8. 提交与 PR 规范
- Commit 信息简短、单一目的、中文可接受
- 不执行 push、合并、归档 OpenSpec change 或真实 Cloudflare 部署，除非用户明确授权
- PR 建议包含：
	- 背景/问题描述
	- 复现与修复点
	- 验证步骤与结果
	- 风险评估与回滚方式
	- UI 变更截图（如有）

## 9. 安全与配置
- 公开站环境变量：`BLOG_API_BASE`、`PUBLIC_SITE_URL`、`PUBLIC_MEDIA_ORIGIN`、`PUBLIC_API_BASE_URL`
- 生产数据库：Cloudflare D1 `blog-db`
- 首次部署后务必修改管理员默认密码（历史默认值：`admin123`）
- 保留旧 `myblogweb-cloudflarepage` Pages 项目与 `nuxt-public/` 作为回滚路径；回滚只恢复 Worker 与后台目标，不修改 D1 或 `blog-api`

## 10. AI Agent 执行约束
1. 操作前先进行步骤化思考，并检查上下文一致性；如发现冲突，暂停并向用户报告。
2. 涉及框架行为判断时，优先检索官方文档或仓库文档，不依赖过时记忆。
3. 项目内改动优先"小步、可回滚、可验证"，避免一次性大范围重构。
4. 前端改动后优先做定点验证（目标页面回归），避免无关的全量验证开销。
5. 非任务范围文件不改动；如发现潜在问题，在 PR 说明中列为后续项。
6. 修改 `astro-public/` 时保持纯静态输出与无框架客户端交互；数学公式不在本轮范围内。
7. 修改 `nuxt-admin/` 时注意：Admin Pages 资源路径为 `/admin/_nuxt/`；受保护请求保持同源 `/admin/api/*`。
