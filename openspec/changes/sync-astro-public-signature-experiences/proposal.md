## Why

`astro-public` 已完成页面、内容渲染和数据迁移，但旧站用于建立个人识别度的欢迎区、主题氛围、导航搜索、换页、文章阅读辅助、画廊 Hero 与次级页面动效尚未完整同步。直接切换会让公开站功能可用但体验明显退化，因此需要在不引入 Vue/Nuxt 运行时的前提下，以 Astro 原生 CSS 和 TypeScript 恢复旧站关键体验，并克制地修正旧实现中影响可读性、性能和可访问性的部分。

## What Changes

- 为全站增加可持久化的明暗主题、樱花/星空背景、背景开关和悬浮快捷操作。
- 恢复导航栏滚动行为、移动端抽屉、搜索弹窗、真实导航进度和原生跨页过渡。
- 将首页通用 Hero 替换为旧站杂志式 Welcome 区，并恢复随机文章、分类、列表/网格、搜索、分页和 URL 状态。
- 为文章页补充目录滚动联动、阅读进度、标题高亮、相关推荐、封面占位及评论交互细节；AI 摘要立即显示，不做逐字打字。
- 将画廊升级为带 Hero 组合、年份轨道、月份联动、沉浸式全屏缩放拖拽和图片状态反馈的页面。
- 为归档、日记、关于页增加旧站视觉语言、URL 筛选和克制的入场动效。
- 扩展 `astro-public` 的单元测试与 Playwright 浏览器烟测，覆盖上述主路径、移动端、无脚本降级和减少动态效果。

## Capabilities

### New Capabilities

- `public-site-shell`: 全站主题、背景氛围、快捷操作、导航、搜索、进度反馈与跨页过渡。
- `public-home-experience`: 首页 Welcome 区、随机文章、文章筛选、视图切换、分页与 URL 状态。
- `public-article-reading`: 文章阅读辅助、目录、相关推荐、评论细节与图片状态。
- `public-gallery-experience`: 画廊 Hero、时间线、分类切换、沉浸式灯箱与图片交互。
- `public-secondary-pages`: 归档标签筛选、日记年月筛选、关于页入场与全站图片/状态一致性。

### Modified Capabilities

无。

## Impact

- 主要影响 `astro-public/src/layouts/`、`astro-public/src/pages/`、`astro-public/src/components/`、`astro-public/src/scripts/`、`astro-public/src/styles/` 和 `astro-public/tests/`。
- 不改 `blog-api`、D1、后台、路由 Worker 或部署目标。
- 不新增运行时或构建依赖；输出仍为纯静态 HTML/CSS/原生 TypeScript。
- 现有 URL 保持兼容；筛选与分页状态通过查询参数增强，未执行 JavaScript 时内容仍可阅读和导航。
