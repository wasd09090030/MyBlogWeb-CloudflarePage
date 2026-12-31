## Why

`astro-public` 已能生成静态页面，但现有 MDC 组件仍有多处降级或缺失交互，且迁移配置和检查门禁尚未形成可验收闭环。继续以当前状态切换流量会让文章内容退化、后台重建命中旧项目，并使部分质量门禁仅在特定执行顺序下通过。

## What Changes

- 为 `astro-public` 的现有 13 个 MDC 组件补齐与 `nuxt-public` 等价的展示、参数和无框架原生交互行为，包括半星评分、步骤控制、图片对比滑块、打字机、GitHub 仓库卡片、图片增强样式和可配置嵌入。
- 在文章增强脚本中实现组件交互，保持静态 HTML 回退可用，不引入 Vue 或客户端框架运行时。
- 修复 `npm run check` 在新检出环境下的可执行性，并把关键渲染行为、内容审计和浏览器交互固化为可重复验证。
- 更新公开站迁移相关的 Cloudflare Worker、后台重建配置和仓库文档，使代码、部署入口与项目结构一致；不执行真实部署、push 或合并。
- 明确排除数学公式迁移：继续按普通文本处理 `$...$`，本轮不引入 KaTeX 或 remark-math。

## Capabilities

### New Capabilities

- `astro-mdc-components`: 定义 Astro 公开站对现有 MDC 组件的等价渲染、参数兼容、无 JavaScript 回退和原生交互要求。
- `astro-public-migration`: 定义 Astro 公开站的质量门禁、可复现验证以及 Cloudflare Pages/后台重建的迁移配置要求。

### Modified Capabilities

无。

## Impact

- 文章渲染：
  - `astro-public/src/lib/article-renderer.ts`
  - `astro-public/src/scripts/article-enhancements.ts`
  - `astro-public/src/styles/content.desktop.css`
  - `astro-public/src/styles/content.mobile.css`
- 验证：
  - `astro-public/tests/*`
  - `astro-public/package.json`
  - `astro-public/README.md`
- 迁移交付配置与文档：
  - `cloudflare-worker/wrangler.toml`
  - `nuxt-admin/wrangler.toml`、环境示例与重建按钮文案
  - 根 `README.md`、`CLAUDE.md`、`PROJECT_STRUCTURE.md`、`AGENTS.MD`
- 不新增 Vue/Nuxt 客户端运行时，不迁移数学公式，不执行生产部署。
