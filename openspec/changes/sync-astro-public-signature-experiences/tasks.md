## 模块 1：主题与氛围

- [x] 1.1 先新增 `tests/site-preferences.test.ts`，覆盖系统默认、保存主题归一化、背景开关和非法存储值，运行 `npm test` 确认测试因缺少实现而失败。
- [x] 1.2 实现 `src/lib/site-preferences.ts` 的纯函数与存储 key，重新运行 `npm test` 至通过。
- [x] 1.3 在 `BaseLayout.astro` 加入首屏主题初始化脚本、背景氛围 DOM 和快捷操作栏，保持页面默认内容可见。
- [x] 1.4 新增成对 `site-atmosphere.desktop.css` / `site-atmosphere.mobile.css`，实现樱花、星空、快捷栏和减少动态效果规则。
- [x] 1.5 实现 `src/scripts/site-shell.ts` 的主题切换、背景开关、回顶部、滚动隐藏导航和图片加载状态。
- [x] 1.6 扩展 `browser-smoke.ts`，验证主题切换持久化、樱花/星空互斥、背景关闭、首页隐藏回主页、图片加载状态和无横向溢出。
- [x] 1.7 运行模块验证：`npm test && npm run check && npm run build && npm run test:browser`。

## 模块 2：导航搜索与换页

- [ ] 2.1 先扩展 `browser-smoke.ts` 的导航断言：移动抽屉打开/关闭与焦点恢复、`/` 打开搜索、搜索提交到 `/?search=...`、当前导航激活态；运行构建后的浏览器烟测确认失败。
- [ ] 2.2 改造 `BaseLayout.astro` 的桌面导航、移动菜单按钮、原生 `<dialog>` 抽屉和搜索弹窗，保留当前六个主入口。
- [ ] 2.3 实现 `src/scripts/site-shell.ts` 的对话框焦点、滚动锁、Escape 关闭和 `/` 快捷键，不拦截输入控件。
- [ ] 2.4 增加原生跨文档 View Transitions CSS 和真实导航进度条脚本；不支持或减少动态效果时优雅降级。
- [ ] 2.5 在成对桌面/移动样式中完成导航激活态、滚动收起、抽屉和搜索弹窗样式。
- [ ] 2.6 运行模块验证：`npm run check && npm run build && npm run test:browser`。

## 模块 3：首页欢迎区

- [ ] 3.1 先扩展 `browser-smoke.ts`：验证 Welcome 标题、三张导航卡、随机文章跳转、无文章禁用、筛选状态隐藏 Welcome；运行确认失败。
- [ ] 3.2 新增 `src/components/HomeWelcome.astro`，输出杂志式横幅、逐字标题、剪影、按钮和三张导航卡，不依赖客户端渲染正文。
- [ ] 3.3 新增成对 `home-welcome.desktop.css` / `home-welcome.mobile.css`，移植旧站三档布局、剪影、点阵、卡片和入场效果，并接入减少动态效果。
- [ ] 3.4 在 `index.astro` 用 Welcome 替换通用 Hero，输出文章链接数据并保留无脚本内容；实现脚本增强前的筛选状态无闪烁策略。
- [ ] 3.5 实现随机文章安全选择与连续点击不重复，空文章时禁用按钮。
- [ ] 3.6 运行模块验证：`npm run check && npm run build && npm run test:browser`。

## 模块 4：首页文章浏览

- [ ] 4.1 先新增 `tests/home-browser.test.ts`，覆盖关键词分词、分类匹配、8 篇分页、查询参数解析/构造和非法页码回退；运行 `npm test` 确认失败。
- [ ] 4.2 实现 `src/lib/home-browser.ts` 纯函数，重新运行 `npm test` 至通过。
- [ ] 4.3 改造 `index.astro` 和 `ArticleCard.astro`，输出分类、稳定图片状态、分类栏、结果提示、视图切换、分页和空状态静态壳。
- [ ] 4.4 用 `src/scripts/home-browser.ts` 替换旧 `home-search.ts` 逻辑，实现搜索、分类、分页、列表/网格、URL 同步和 `popstate` 恢复。
- [ ] 4.5 在成对 `home-browser.desktop.css` / `home-browser.mobile.css` 中实现交替列表、双列网格、移动单列、图片淡入和分页过渡。
- [ ] 4.6 扩展 `browser-smoke.ts`，验证分类 URL、搜索分页、返回恢复、清除筛选、桌面/移动默认视图、图片失败占位与无结果状态。
- [ ] 4.7 运行模块验证：`npm test && npm run check && npm run build && npm run test:browser`。

## 模块 5：文章阅读辅助

- [ ] 5.1 先扩展 `browser-smoke.ts`：验证摘要完整立即可见、目录激活与进度更新、点击高亮、相关推荐、返回按钮、评论字数与加载状态；运行确认失败。
- [ ] 5.2 改造 `ArticleToc.astro`，增加目录头部、折叠按钮、当前项和阅读进度结构。
- [ ] 5.3 新增 `src/scripts/article-reading.ts`，实现滚动联动、节流进度更新、折叠、目录跳转与标题高亮，接入减少动态效果。
- [ ] 5.4 在 `article/[article].astro` 中基于分类/共享标签生成最多 3 篇相关推荐，并补充封面占位、AI 摘要标识和返回入口。
- [ ] 5.5 扩展 `ArticleComments.astro` 的加载骨架、刷新、字数提示、提交/失败状态与点赞失败恢复。
- [ ] 5.6 补齐文章阅读辅助的成对桌面/移动样式。
- [ ] 5.7 运行模块验证：`npm run check && npm run build && npm run test:browser`。

## 模块 6：画廊沉浸体验

- [ ] 6.1 先新增 `tests/gallery-layout.test.ts`，覆盖 Hero 分区去重、年份轨道生成、图片比例回退和缩放拖拽边界；运行 `npm test` 确认失败。
- [ ] 6.2 实现 `src/lib/gallery-layout.ts` 纯函数并运行 `npm test` 至通过。
- [ ] 6.3 改造 `gallery.astro` 的静态壳：Hero 容器、年份轨道、分类切换状态、灯箱缩放/重置按钮与键盘提示。
- [ ] 6.4 重构 `src/scripts/gallery.ts`：按配置渲染淡入淡出、双预览、手风琴和封面流；无配置时安全省略。
- [ ] 6.5 实现 Hero 可见性暂停、用户交互时暂停其他自动运动、减少动态效果关闭自动轮播。
- [ ] 6.6 增加年份/月份轨道、滚动联动、点击定位和分类切换淡入淡出。
- [ ] 6.7 完成灯箱缩放、拖拽边界、方向键切换、焦点恢复、滚动锁、缩放比例和图片比例占位。
- [ ] 6.8 更新成对 `gallery.desktop.css` / `gallery.mobile.css`，不混入桌面媒体查询。
- [ ] 6.9 扩展 `browser-smoke.ts`，覆盖 Hero 配置/空配置、分类切换、轨道联动、灯箱缩放拖拽与关闭、接口失败重试和移动端溢出。
- [ ] 6.10 运行模块验证：`npm test && npm run check && npm run build && npm run test:browser`。

## 模块 7：次级页面与全站收口

- [ ] 7.1 先扩展 `browser-smoke.ts` 并新增必要的纯函数测试，验证归档标签 URL 筛选、日记年月 URL 筛选、关于页默认可见动画增强、画廊隐藏站点头尾；运行确认失败。
- [ ] 7.2 改造 `archive/index.astro`，输出真实按钮标签云、结果提示、清除按钮和可筛选时间线。
- [ ] 7.3 改造 `archive/diary.astro`，输出年份/月份筛选静态壳和结果提示。
- [ ] 7.4 新增 `src/scripts/secondary-pages.ts`，实现归档/日记 URL 状态、`popstate` 恢复和过渡。
- [ ] 7.5 为 `about.astro` 增加默认可见的错峰入场增强和安全减少动态效果规则。
- [ ] 7.6 完善页脚完整链接、毛玻璃样式和画廊隐藏规则；统一懒加载图片失败回退。
- [ ] 7.7 更新 `astro-public/README.md` 的功能边界与验证基线，并将 `docs/astro-public-feature-parity-checklist.md` 的实现状态标注为已落地。
- [ ] 7.8 运行全量验证：`npm test && npm run check && npm run audit:content && npm run build && npm run test:browser`。

## 非本次范围建议

- 真实 Cloudflare Pages 上传、流量切换、Worker 发布、push、合并与 OpenSpec 归档。
- 深入重做 Steam 档案视觉；本轮只做回归，不重写已迁移业务。
- KaTeX/remark-math 公式渲染。
- 引入搜索后端、全文索引服务或客户端框架。
