## ADDED Requirements

### Requirement: 类型检查可在新检出环境独立执行
`astro-public` SHALL 提供可直接执行的类型检查命令，使新检出并安装依赖后无需预先手工运行构建即可通过 Astro 类型同步和 TypeScript 检查。

#### Scenario: 新检出直接执行检查
- **WHEN** 开发者在没有 `.astro/types.d.ts` 的新检出中运行 `npm run check`
- **THEN** 命令先生成所需 Astro 类型，再执行 `tsc --noEmit` 并成功退出

### Requirement: 关键渲染行为由自动化测试覆盖
`astro-public` SHALL 用自动化测试覆盖受支持 MDC 组件的参数解析、转义、默认值、退化警告和关键交互启动条件；测试失败 SHALL 返回非零退出码。

#### Scenario: 组件参数回归
- **WHEN** 测试套件运行
- **THEN** StarRating、Steps、Collapse、ImageEnhanced、ImageComparison、TypeWriter、WebEmbed、GitHub Card 和 CodePlayground 的关键输出均被断言

#### Scenario: 浏览器交互回归
- **WHEN** 执行仓库提供的浏览器烟测命令
- **THEN** 首页、文章、画廊、游戏页和代表性组件交互被检查，控制台错误或断言失败导致非零退出

### Requirement: 迁移目标配置指向独立 Astro Pages 项目
仓库中的公开站迁移目标 SHALL 统一指向名为 `myblog-astro-public` 的 Cloudflare Pages 项目；Worker 的公开页面回退源、后台重建目标、环境示例和文档 SHALL 保持一致。

#### Scenario: Worker 公开路由目标
- **WHEN** 检查 `cloudflare-worker` 的默认公开 Pages 配置
- **THEN** 非 API 请求指向 `myblog-astro-public` Pages 项目

#### Scenario: 后台重建目标
- **WHEN** 管理员触发公开站重建
- **THEN** 后台使用的 Pages 项目名和界面文案指向 Astro 公开站，而不是旧 Nuxt 公开站

#### Scenario: 文档一致
- **WHEN** 检查根 README、项目结构、协作文档和部署指南
- **THEN** 文档不再把 `nuxt-public` 描述为当前部署目标，并明确保留其回滚用途

### Requirement: 迁移切换与回滚顺序明确
迁移文档 SHALL 明确先部署并验收新 Pages 项目、再更新后台重建配置、最后发布 Worker 切换流量；回滚 SHALL 只需将 Worker 和后台目标恢复为旧 Pages 项目，不修改 D1 或 `blog-api`。

#### Scenario: 切换前检查
- **WHEN** 运维人员按文档执行迁移
- **THEN** 文档要求在新 Pages 预览地址验收通过后才发布 Worker

#### Scenario: 回滚公开站
- **WHEN** 新站出现阻断回归
- **THEN** 运维人员恢复旧 `PUBLIC_PAGES_ORIGIN` 并重新发布 Worker 即可回退公开流量

### Requirement: 本轮不把数学公式列为迁移验收项
`astro-public` 本轮 SHALL NOT 因未渲染 `$...$` 数学公式而失败；文档 SHALL 明确数学公式迁移是非目标，避免与本次组件等价性验收混淆。

#### Scenario: 数学文本保留
- **WHEN** 现有文章包含 `$...$` 文本
- **THEN** 构建仍成功并将该文本作为普通正文保留，不要求引入 KaTeX

### Requirement: 生产部署不随代码修改自动执行
本轮修复 SHALL 仅修改仓库文件并执行本地验证，SHALL NOT 自动执行 Cloudflare Pages 创建、Worker 发布、push、合并或 OpenSpec 归档。

#### Scenario: 本地交付
- **WHEN** 本轮实现结束
- **THEN** 生产环境未被自动修改，真实切换仍需用户显式授权
