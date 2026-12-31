# MyBlogWeb

个人博客的 Cloudflare 混合部署项目。

## 当前架构

| 项目 | 职责 | 部署方式 |
| --- | --- | --- |
| `astro-public/` | 公开博客：主页、文章、画廊、教程、归档和关于页 | Astro 7 SSG，目标 Cloudflare Pages 项目为 `myblog-astro-public` |
| `nuxt-public/` | 迁移前的 Nuxt 4 公开站，保留用于回滚 | 旧 Cloudflare Pages 项目 `myblogweb-cloudflarepage` |
| `nuxt-admin/` | `/admin/*` 管理后台（SPA）、同源 API、认证与运维接口 | Nuxt 4 SPA + `blog-api` Worker + D1（Cloudflare Free，无 R2/Workers Paid） |
| `cloudflare-worker/` | 统一域名路由分发（= `blog-router` Worker） | Cloudflare Worker |
| `cloudflare-imgbed`（独立仓库） | 图床：媒体二进制托管与 CDN | Cloudflare Pages，`cfimg.wasd09090030.top` |

`cloudflare-worker/router.js`（`blog-router`）按路径分发，`blog-router` 绑定了三个自定义域名：`wasd09090030.top`、`www.wasd09090030.top`、`blog.wasd09090030.top`：

- `/admin/api/*`、`/api/*`、`/images/*` → `blog-api` Worker（service binding，直连 D1）
- `/admin/*` → `myblog-admin` Pages（静态 SPA 壳）
- 其他路径 → `myblog-astro-public` Pages（Astro 公开站；回滚时可切回 `myblogweb-cloudflarepage`）

媒体二进制不经过 `blog-api`；图片由 `cfimg.wasd09090030.top` 图床直接服务。后台前端只通过**同源的** `/admin/api/*` BFF 请求，浏览器不接触 D1 或图床凭据。Cloudflare「Always Use HTTPS」已开启，`http://` 会在边缘 301 到 `https://`。

## 开发

```powershell
# Astro 公开站
cd astro-public
npm ci
npm run dev

# 管理后台
cd ..\nuxt-admin
npm install
npm run dev
npm run typecheck
npm run build

# Cloudflare 本地运行（需要 Wrangler）
cd ..\nuxt-admin
npm run db:migrate:local
npx wrangler dev --config wrangler.toml
```

本地管理后台默认访问 `http://localhost:3000/admin/login`。浏览器只通过同源的 `/admin/api/*` BFF 请求；数据和会话由 `blog-api` Worker 直接访问 D1，媒体对象由 Worker 访问独立图床 API。`.dev.vars.example` 和 `.env.example` 列出了本地变量模板。

公开站验证命令：

```powershell
cd astro-public
npm test
npm run check
npm run build
npm run audit:content
npm run test:browser
npm run verify
```

## 部署

管理后台拆为两个产物：

```powershell
cd nuxt-admin
npm run deploy:api      # 构建并部署 blog-api Worker（cloudflare_module preset）
npm run deploy:pages    # 生成并部署 myblog-admin Pages（静态 SPA）
```

路由分发：`cd cloudflare-worker && wrangler deploy`（部署 `blog-router`）。

D1 迁移必须先执行：`cd nuxt-admin && npm run db:migrate:remote`。生产变量在 `nuxt-admin/wrangler.toml` 的 `[vars]` 与 Worker Secrets（`SESSION_PEPPER`、`ADMIN_RESET_TOKEN`、`IMAGE_API_TOKEN`）中配置。完整步骤见 [nuxt-admin/README.md](nuxt-admin/README.md) 与 [nuxt-admin/DEPLOYMENT.md](nuxt-admin/DEPLOYMENT.md)。

公开站仓库配置的目标项目是 `myblog-astro-public`。真实切换必须单独授权并遵循以下顺序：先创建和部署 `myblog-astro-public` 并在预览地址验收，再更新后台 Deploy Hook / `PAGES_PROJECT_NAME`，最后发布 `blog-router` 切换流量。后台「重构 astro-public」按钮用于触发新项目重建。旧 `myblogweb-cloudflarepage` 和 `nuxt-public/` 在观察窗口内保留，回滚时恢复 Worker 与后台的旧目标即可，不需要回滚 `blog-api` 或 D1。

完整部署步骤见 [CLAUDE.md](CLAUDE.md) 与 [nuxt-admin/DEPLOYMENT.md](nuxt-admin/DEPLOYMENT.md)。本轮数学公式渲染属于明确的非目标，`$...$` 继续按普通文本保留。

## 相关文档

- [CLAUDE.md](CLAUDE.md) — 部署方式与后台 trigger 按钮重建说明
- [Astro 公开站](astro-public/README.md)
- [Cloudflare Pages 部署](docs/CloudflarePages-Deploy-Guide.md)
- [密钥与加密存储](docs/Secrets-Encryption.md) — Steam 凭证的加密、轮换与故障排查
- [管理后台运行与部署](nuxt-admin/README.md)
- [生产性能记录](doc/2026-09-11_production-performance-report.md)
