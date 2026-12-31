# MCP 删除工具与可清空字段

状态：已实施（本地验证通过，**未部署、未提交**）
实施日期：2026-11-17
设计：`docs/superpowers/specs/2026-11-17-mcp-delete-tools-design.md`
计划：`docs/superpowers/plans/2026-11-17-mcp-delete-tools.md`

## 目标

MCP 原先只能增改不能删；`coverImage` / `aiSummary` 写入后无法清空。本次补齐四项能力，同时把「MCP 无删除工具」这条旧非目标正式废除。

## 变更

| 层 | 内容 | 位置 |
| --- | --- | --- |
| 服务端 | `DELETE /api/mcp/articles/:id`、`/gallery/:id`、`/diary/:date`，均要求 `mcp:write` | `nuxt-admin/server/routes/api/mcp/[...path].ts` |
| 客户端 | `article_delete` / `gallery_delete` / `diary_delete`；`confirm` 必须等于目标值，否则本地抛错、零请求 | `blog-mcp/src/tools.js` |
| 客户端 | `article_create` / `article_update` 的 `coverImage`、`aiSummary` 接受 `null` | 同上 |
| 断言 | 工具数 16、删除工具描述含「危险/不可恢复」、confirm 行为、路由 scope 与行删除 | `blog-mcp/scripts/smoke.mjs`、`nuxt-admin/scripts/check-mcp.mjs` |
| 文档 | 工具表 16 行 + 安全说明 + 根 CLAUDE.md 三处 | `blog-mcp/README.md`、`CLAUDE.md` |

## 关键决策

- **`gallery_delete` 复用 `deleteGallery`**：会真删图床原文件；文件仍被文章封面/其他画廊/Hero 引用时 domain 抛 409 并保留记录。
- **`article_delete` / `diary_delete` 只删 D1 行**，不碰图床文件。
- **图床文件删除（`deleteMedia`）仍不暴露**：它没有引用检查，删掉被正文引用的图会直接坏图。
- **`confirm` 只在 MCP 客户端层校验**，服务端路由不校验；它是防模型误触的护栏，安全边界仍是 `mcp:write`。
- 删除返回 `200 + { success, deleted }`，不用 204，便于调用方区分「删掉了」与「什么都没发生」。

## 验证

- `cd blog-mcp && npm run smoke` → `smoke: cli passed`
- `cd nuxt-admin && npm run check:mcp` → `MCP checks passed: ...`
- `cd nuxt-admin && npm run check:free-config` → `ok: true`
- `npm run typecheck` → 12 个既有错误，无新增

## 未完成 / 后续

- **未部署**：`blog-api` 需按顺序重新发布（`npm run deploy:api`），否则线上 `/api/mcp/*` 仍是旧版本、DELETE 返回 404。无需数据库迁移。
- `myblog-admin` Pages 不涉及本次改动。
