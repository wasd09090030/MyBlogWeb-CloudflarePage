## 模块 1：MDC 静态渲染

- [x] 1.1 先扩充 `article-renderer.test.ts`，覆盖 StarRating 半星/标签/分数、Steps 描述与控制、Collapse 默认展开与标题插槽、ImageEnhanced 默认值与样式参数、ImageComparison、TypeWriter、WebEmbed、CodePlayground 默认语言和 GitHub Card 回退；运行 `npm test` 确认新增断言因当前实现缺失而失败。
- [x] 1.2 重构 `article-renderer.ts` 的组件参数解析与静态 HTML 输出，按规格恢复 13 个 MDC 组件的完整语义结构，并保持 URL/HTML 转义与未知组件警告。
- [x] 1.3 更新 desktop/mobile 分离的 `content.desktop.css` 与 `content.mobile.css`，补齐 StarRating、Steps、ImageComparison、ImageEnhanced、GitHub Card、Spoiler、TypeWriter 和 WebEmbed 的静态布局与响应式规则。
- [x] 1.4 运行 `npm test`、`npm run check` 和 `npm run build`，确认渲染测试、类型检查和 85 页以上静态构建通过；检查模块验证通过后提交一次中文 Conventional Commit。

## 模块 2：原生交互与浏览器验证

- [x] 2.1 先增加可复跑的 Playwright 浏览器烟测脚本和代表性测试页面/断言，覆盖 StarRating、Steps、ImageComparison、TypeWriter、GitHub Card、Spoiler、图片灯箱和 Web Embed；运行命令确认当前实现失败。
- [x] 2.2 在 `article-enhancements.ts` 实现并幂等初始化 StarRating、Steps、ImageComparison、TypeWriter、GitHub Card 与现有 Tabs/灯箱/CodePlayground/WebEmbed 行为，保持无 JavaScript 回退和键盘可访问性。
- [x] 2.3 更新 `package.json` 增加可执行的浏览器验证命令并同步 `astro-public/README.md` 的验证说明；验证测试桩和网络失败都不会被伪装成通过。
- [x] 2.4 运行 `npm test`、`npm run check`、`npm run build` 和新增浏览器烟测，修复发现的问题；模块验证通过后提交一次中文 Conventional Commit。

## 模块 3：检查门禁与迁移配置

- [ ] 3.1 先为迁移配置增加静态断言，覆盖 Worker 公开 Pages 项目、后台重建项目名、环境示例和关键文档中的 `astro-public` 目标；运行测试确认当前配置失败。
- [ ] 3.2 将 `astro-public/package.json` 的 `check` 改为在执行 TypeScript 前同步 Astro 类型，并确保从删除 `.astro` 后的等价新检出状态也能通过。
- [ ] 3.3 更新 Worker、`nuxt-admin` 重建配置/界面文案、环境示例以及根 README、`CLAUDE.md`、`PROJECT_STRUCTURE.md`、`AGENTS.MD`、`astro-public/README.md`，统一目标 Pages 项目为 `myblog-astro-public` 并写清部署、回滚和非目标边界。
- [ ] 3.4 在 OpenSpec 变更与 README 中记录数学公式为非目标、代码修复已完成但生产部署仍待显式授权；按提交规范不把 `.memory` 纳入模块提交。
- [ ] 3.5 运行配置测试、`npm test`、`npm run check`、`npm run build`、内容审计和浏览器烟测；确认工作区未混入用户既有未提交文件后提交模块，再执行独立只读评审并完成收尾。

## 非本次范围建议

- 数学公式渲染与 KaTeX 迁移。
- 实际创建 Cloudflare Pages 项目、更新生产 secret、部署 Worker、push、合并、归档 OpenSpec change。
- 删除或重构旧 `nuxt-public`。
