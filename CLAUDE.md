# CLAUDE.md

本项目个人博客采用 Cloudflare Free 混合部署。**部署不再依赖 GitHub Actions 推送自动部署**，统一通过本地 Wrangler 手动发布，或通过后台「重构 astro-public」按钮触发公开站重建。仓库中的公开站迁移目标是 `myblog-astro-public`；真实生产切换仍需单独授权。

项目概览、编码与提交规范见 [AGENTS.MD](AGENTS.MD)，架构说明见 [README.md](README.md)。

## 部署架构（Cloudflare Free）

| 资源 | 类型 | 部署方式 |
| --- | --- | --- |
| `blog-api` | Worker（cloudflare_module，绑定 D1） | 本地 `npm run deploy:api` |
| `myblog-admin` | Pages（Direct Upload，静态 SPA） | 本地 `npm run deploy:pages` |
| `blog-router` | Worker（统一域名路由） | 本地 `npx wrangler deploy` |
| `myblog-astro-public` | Pages（Astro 7 SSG 迁移目标） | 本地 `wrangler pages deploy dist`，或后台「重构 astro-public」按钮（Deploy Hook） |
| `myblogweb-cloudflarepage` | Pages（旧 Nuxt 4 公开站，保留用于回滚） | 不主动更新；回滚时切回 |
| `blog-db` | D1 SQL 数据库 | 迁移命令 `npm run db:migrate:remote` |

依赖关系：`blog-router` 通过 Service Binding 调用 `blog-api`（`BLOG_API`），并把 `/admin/api/*`、`/api/*`、`/images/*` 转发给 `blog-api`，`/admin/*` 转发给 `myblog-admin`，其余路径转发给 `myblog-astro-public`。回滚时把 `PUBLIC_PAGES_ORIGIN` 恢复为 `https://myblogweb-cloudflarepage.pages.dev`。

## 部署顺序与命令

**首次切换顺序固定为**：`D1 migrations -> blog-api -> myblog-admin Pages -> myblog-astro-public Pages -> blog-router`。必须先部署并验收 `myblog-astro-public`，再发布已把 `PUBLIC_PAGES_ORIGIN` 指向新项目的 `blog-router`；否则公开流量会命中尚未上线的项目。日常更新公开站内容或代码时只需重新部署 `myblog-astro-public`。

首次切换按以下顺序执行。先完成 `nuxt-admin/` 内的步骤：

```powershell
cd nuxt-admin
npm run check:free-config       # Free 配置检查
npm run check:image-api         # 图床 API 契约检查
npm run check:image-transform   # 图片变换检查
npm run db:migrate:remote       # 1. 应用 D1 迁移（必须先于 blog-api）
npm run deploy:api              # 2. 构建并部署 blog-api Worker
npm run deploy:pages            # 3. 生成并部署 myblog-admin Pages（静态 SPA）
```

再发布并验收 Astro 公开站（在 `astro-public/` 目录）：

```powershell
cd ../astro-public
npm ci
npm test
npm run check
npm run build
npx wrangler pages deploy dist --project-name myblog-astro-public
```

确认 `myblog-astro-public` 预览地址通过验收后，最后发布路由分发（在 `cloudflare-worker/` 目录）：

```powershell
cd ../cloudflare-worker
npx wrangler deploy --config wrangler.toml   # 4. 切换 blog-router 到已验证的新 Pages
```

生产构建默认使用 `BLOG_API_BASE=https://wasd09090030.top/api`、`PUBLIC_SITE_URL=https://wasd09090030.top`、`PUBLIC_MEDIA_ORIGIN=https://wasd09090030.top` 与浏览器同源 `PUBLIC_API_BASE_URL=/api`；需要覆盖时按 `astro-public/README.md` 设置。含 mermaid 代码块的文章会在 `npm run build` 期间渲染为**明/暗两份内联 SVG**；渲染失败时保留代码块并给出构建警告。

**首次切换前置条件**：先创建 `myblog-astro-public` Pages 项目并完成预览验收，再把后台 `PAGES_DEPLOY_HOOK_URL`（或 API fallback 的 `PAGES_PROJECT_NAME = myblog-astro-public`）指向新项目，最后发布 `blog-router`。旧 `myblogweb-cloudflarepage` 和 `nuxt-public/` 在观察窗口内保持不动。

**回滚**：把 `cloudflare-worker/wrangler.toml` 的 `PUBLIC_PAGES_ORIGIN` 恢复为 `https://myblogweb-cloudflarepage.pages.dev` 并重新发布 Worker；同时把后台 Deploy Hook / `PAGES_PROJECT_NAME` 恢复为旧项目。该步骤不改 D1 或 `blog-api`。

## Steam 游戏档案同步（公开站 `/games`）

数据由 `blog-api` 定时抓取并落 D1，公开页只读快照。凭证有**两条路径**，二选一或同时保留（D1 优先）：

| 名称 | 位置 | 说明 |
| --- | --- | --- |
| 后台填写 | `/admin/gaming` → Steam 凭证 | 推荐。`steam_id` 明文、`api_key` 经 AES-GCM 加密后存 D1；保存前会用一次 Steam 调用校验 |
| `STEAM_ID` / `STEAM_API_KEY` | `wrangler.toml` `[vars]` + Worker Secret | 兜底/引导用。D1 没有可用凭证时生效 |
| `STEAM_SYNC_TOKEN` | `blog-api` 与 `blog-router` 两个 Worker Secret | 必须完全一致，router 的 cron 用它调用内部同步端点 |
| `STEAM_CREDENTIAL_KEY` | `blog-api` Worker Secret（可选） | 凭证加密密钥；不配时回退用 `SESSION_PEPPER` 做域分离派生 |

```powershell
cd nuxt-admin
npm run db:migrate:remote                                     # 应用 0007 / 0008 / 0009 / 0010 迁移
npx wrangler secret put STEAM_SYNC_TOKEN --config wrangler.toml
npx wrangler secret put STEAM_CREDENTIAL_KEY --config wrangler.toml   # 可选，建议配置
npm run deploy:api

cd ../cloudflare-worker
npx wrangler secret put STEAM_SYNC_TOKEN --config wrangler.toml
npx wrangler deploy --config wrangler.toml                    # 带 crons = ["0 21 * * *"]（= 次日 05:00 上海）
```

部署后登录后台「游戏」页填 SteamID + API Key，点保存（会自动校验），再点「立即同步」。

**安全要点**：

- API Key 只写不读，读取接口只返回 `••••后四位`；数据库导出里只有密文
- 密文带 `key_id`（主密钥指纹）与 AAD（用途绑定），换字段或篡改都会解不开
- 拥有 Worker 部署权限的人可以替换 secret 并解密，属于平台边界；不要把部署权限交给不受信任的人

**轮换加密密钥**：

1. `npx wrangler secret put STEAM_CREDENTIAL_KEY` 写入新值
2. `npx wrangler secret put STEAM_CREDENTIAL_KEY_PREVIOUS` 填入旧值
3. 重新部署 `blog-api`（新增 secret 后会重启）
4. 登录后台「游戏」页，点一次「保存并验证」让凭证用新 key 重写
5. 确认同步正常后删除旧值：`npx wrangler secret delete STEAM_CREDENTIAL_KEY_PREVIOUS`

解密时会自动按 `key_id` 匹配当前或上一把钥匙；两把都对不上时按「无法解密」处理，页面提示重新填写，不会报 500。

**为什么 cron 在 `blog-router`**：Nitro 的 `cloudflare_module` 产物只导出 `fetch`，无法接收 Cloudflare 的 `scheduled` 事件。因此定时任务挂在 `blog-router`，经 `BLOG_API` service binding 调用 `POST /api/steam/sync`。

单轮最多 40 次上游请求（Free 计划 50 次子请求上限）；库内只写**发生变化的行**，避免每天把 708 款游戏与上千条成就整表重写（D1 写额度按行计费，带索引的列还会再算一次）。成就一半名额给「近两周在玩」，一半按陈旧度轮转整个库。同步失败保留上一次成功快照，页面标注「快照过期」而不是清空。未配置凭证时 `/api/steam/overview` 返回 `status: "unconfigured"`，页面显示说明而不报错。

## 公开站重建（后台 trigger 按钮）

`myblog-astro-public` 是 Astro 7 SSG 静态站，文章、画廊等**内容变更后不会自动更新**。后台「重构 astro-public」按钮调用 `POST /admin/api/ops/pages/deploy-hook`，由 `blog-api` Worker 触发目标 Pages 项目重建。也可以本地执行 `npm run build` 后运行 `npx wrangler pages deploy dist --project-name myblog-astro-public`。

**前置条件**：优先配置指向 `myblog-astro-public` 的 `PAGES_DEPLOY_HOOK_URL` Worker Secret；未配置时，`blog-api` 回退到 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID` 两个 Worker Secrets 与 `wrangler.toml` 中的 `PAGES_PROJECT_NAME = "myblog-astro-public"`。缺少所需配置时接口返回 503。Secret 设置命令：

```powershell
cd nuxt-admin
npx wrangler secret put PAGES_DEPLOY_HOOK_URL --config wrangler.toml   # 推荐
# 或回退方案
npx wrangler secret put CLOUDFLARE_API_TOKEN --config wrangler.toml
npx wrangler secret put CLOUDFLARE_ACCOUNT_ID --config wrangler.toml
```

`myblog-admin`（Direct Upload）、`myblog-astro-public` 与 `blog-api`、`blog-router` 两个 Worker 没有自动构建，修改代码或内容后必须按上述顺序手动发布或显式触发重建。

## MCP 服务（blog-mcp）

`blog-mcp/` 是一个**本机 Node stdio 进程**，把博客后台能力包装成 16 个 MCP 工具（文章、画廊、日记、图床、AI 摘要、公开站重建），供 Claude Code / Claude Desktop 调用。它不直连 D1，业务请求都走线上 `blog-api` 的 `/api/mcp/*`。安装、注册与排错见 `blog-mcp/README.md`。

**鉴权模型**

- `/api/mcp/*` 是实现于 `nuxt-admin/server/routes/api/mcp/[...path].ts` 与 `server/domain/mcp-token.ts` 的独立命名空间，不经过 `admin/api/[...path].ts` 的三条前置检查。**业务路由**只认 `Authorization: Bearer bmcp_...`；三个例外是 `POST /api/mcp/token`（账号密码换 token）与 `GET /api/mcp/tokens`、`POST /api/mcp/tokens/:id/revoke`（只认后台 Cookie 会话）。
- token 存 D1 `mcp_tokens` 表（`nuxt-admin/migrations/0011_mcp_tokens.sql`），只存 `SHA-256(SESSION_PEPPER:token)`，明文仅签发时返回一次；scope 为 `mcp:read` / `mcp:write`，默认 TTL 30 天、上限 90 天，`last_used_at` 有 60 秒节流。
- **Bearer 与 Cookie 永不混用**：Bearer 路由完全不读 Cookie；`GET /api/mcp/tokens` 与 `POST /api/mcp/tokens/:id/revoke` 两条管理路由反过来只认后台 Cookie 会话，并**显式拒绝**任何 `Authorization` 头（返回 400），防止泄露的 MCP token 反向操作 token 管理本身。改这两组路由时不要放宽这条边界。
- **改密码 / 重置密码会吊销该账号的全部 MCP token**（`server/domain/mcp-token.ts` 的 `revokeMcpTokensStatement` 由 `server/domain/auth.ts` 导入，接在 `changeAdminPassword` 与 `resetOrBootstrapAdmin` 的 batch 里）。`must_reset` 为 1 时签发和每次 Bearer 校验都会被拒。
- **删除类工具只有三个，且必须带 `confirm`**。`tools.js` 的 16 个工具包含 `article_delete` / `gallery_delete` / `diary_delete`；三者都要求 `confirm` 回填目标值（文章 id / 画廊 id / 日记日期），不匹配时客户端直接拒绝、不发请求。`gallery_delete` 复用 `deleteGallery`，**会真删图床原文件**（仍被引用时 409 拒绝）；`article_delete` / `diary_delete` 只删 D1 行。**图床文件删除仍是明确非目标**：`deleteMedia` 没有引用检查，删掉被文章正文引用的图会直接坏图。`confirm` 是防模型误触的护栏，不是安全边界，真正的边界是 `mcp:write` scope。服务端 `/api/mcp/*` 只有文章、画廊、日记三条 DELETE 分支，图床文件没有删除端点。
- **`diary_upsert` 的可见性默认值在路由层被翻转**：domain 的 `upsertDiaryEntry` 默认 `is_public = 1`，MCP 路由调用前用 `withDiaryPublicDefault` 补 `isPublic ?? false`。改这条会直接把模型漏填的日记发到公开站，不要"对齐"回 domain 默认值。
- **`image_list` 不是纯只读**：它在 `mcp:read` 下也会把列出的文件 upsert 进图片资源表。加工具时不要因为"看着像读接口"就把它挂到只读语义上。

**部署与变更**

- 发布顺序不变，且**迁移必须先于 Worker 部署**：`npm run db:migrate:remote` → `npm run deploy:api`。少跑迁移不只是 `/api/mcp/token` 会因 `mcp_tokens` 表不存在而失败：`revokeMcpTokensStatement` 是 `changeAdminPassword` 与 `resetOrBootstrapAdmin` 两个 batch 里的第三条语句，表不存在会让**整个 batch 回滚并返回 500**，于是在部署了 Worker 却还没迁移的窗口里，管理员虽然还能登录，却**既改不了也重置不了密码**（改密/重置失败，`must_reset` 也清不掉）。这两个命令需用户授权后执行，不要自行运行。
- `blog-router` 不需要改动：`/api` 已在 `API_PATHS` 里，`/api/mcp/*` 原样转发给 `blog-api`。
- 不新增 Worker Secret：token 哈希复用既有的 `SESSION_PEPPER`。
- 本地验证：`cd nuxt-admin && npm run check:free-config && npm run check:mcp`、`cd blog-mcp && npm run smoke`。`npm run typecheck` 在本仓库有 12 个**既有**错误（`app/pages/admin/diary|gaming/*`、`server/domain/articles|assets|diary.ts`），不是本模块的绿色门禁——判断标准是"没有新增错误"，不要声称它通过。

**修改工具时**：新增/修改任一工具必须同时改 `blog-mcp/src/tools.js`（名称、描述、schema）与 `blog-mcp/README.md` 的工具表，并更新 `blog-mcp/scripts/smoke.mjs` 里的工具清单断言。工具描述是给模型看的提示，必须与真实行为一致（写操作要写"会直接修改线上数据"、`diary_upsert` 要写"默认不公开"、`image_upload` 要写"公开可访问"）。
**提交标准**:作者不使用home目录下的git凭证内容，以署名codex智能体(以此类推)等作为提交作者（本项目独立的提交标准）

## 关键文件

- `nuxt-admin/wrangler.toml` — `blog-api` Worker 与 D1 配置
- `cloudflare-worker/wrangler.toml` — `blog-router` 与 Service Binding
- `nuxt-admin/DEPLOYMENT.md` — 完整迁移、冒烟与回滚清单
- `docs/Secrets-Encryption.md` — 密钥与加密存储：AES-GCM 设计、轮换步骤、故障排查、如何加密新字段
- `docs/CloudflarePages-Deploy-Guide.md` — Pages 部署说明
- `nuxt-admin/server/domain/operations.ts` — 后台 trigger 按钮（`triggerPagesDeploy`）实现
