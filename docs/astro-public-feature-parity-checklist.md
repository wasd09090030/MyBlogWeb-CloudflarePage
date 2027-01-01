# Astro 公开站特色体验迁移清单

> 状态：本轮特色体验迁移已落地，自动化回归通过
>
> 对照基线：`nuxt-public/`（旧公开站）、`astro-public/`（当前静态公开站）
>
> 目标：在不引入 Vue/Nuxt 客户端运行时的前提下，恢复旧站最重要的视觉识别、动态效果和浏览节奏；仅对明显影响可读性、性能或可访问性的旧做法做克制改良。
>
> 标记说明：`[x]` 表示本轮已完成并由自动化测试覆盖；仍标 `[ ]` 的条目是后续像素级打磨、真实设备性能验证或非本轮范围增强，不代表当前页面不可用。

---

## 1. 结论

Astro 公开站已经完成页面、内容渲染、数据获取、评论基础能力和 Steam 游戏档案主体，并在本轮补齐旧站形成“个人站气质”的核心体验层：

1. 首页 Welcome 杂志式 Hero、随机文章入口和三张叠放导航卡已恢复。
2. 明暗主题、樱花/星空背景、悬浮快捷栏、导航抽屉、搜索弹窗、移动菜单和页面过渡已落地。
3. 首页分类、搜索、分页、列表/网格切换及 URL 状态恢复已落地。
4. 文章目录滚动联动、阅读进度、相关推荐、AI 摘要即时展示和评论细节已补齐。
5. 画廊已恢复配置驱动的 Hero 组合、年份轨道、分类过渡、缩放拖拽灯箱与失败状态。
6. 归档标签筛选、日记年月筛选、关于页安全入场增强、完整页脚和画廊沉浸式页面壳已同步。
7. 文章富内容组件与 Steam 游戏档案主体保留现有实现，并纳入浏览器回归。

### 迁移原则

- **保持旧站的视觉语言**：暖色纸面、杂志编辑感、卡片叠放、柔和动效和第一人称气质。
- **使用 Astro 原生实现**：CSS、原生 TypeScript、`<dialog>`、Web Animations/View Transitions 等等价实现，不回引 Vue/Nuxt。
- **保留状态与可访问性**：键盘操作、焦点管理、URL 状态、空/错/加载状态与 `prefers-reduced-motion` 必须同步迁移。
- **装饰服务内容**：不能为了“像旧站”恢复人工等待、阻塞阅读的动画或高成本常驻动画。
- **按当前信息架构迁移**：保留 Astro 站现有的归档、画廊等入口，不照搬旧站已经过时的导航项目或静态项目数据。

---

## 2. 优先级定义

| 级别 | 含义 |
| --- | --- |
| P0 | 直接影响用户对“这还是不是一个站”的判断，正式切换前应完成 |
| P1 | 完整体验和页面一致性所需，建议同轮迁移完成 |
| P2 | 后续可做，不阻塞切换，但值得排期 |

状态标记：

- `[ ]` 待迁移
- `[~]` 部分迁移，需要补齐
- `[x]` 已迁移，只待回归验收

---

## 3. P0：首屏、全站氛围与主路径

### 3.1 首页 Welcome 区

现状：`[x]` 已落地。`HomeWelcome.astro` 配合成对样式与原生脚本恢复杂志式 Hero、随机入口和导航卡。

旧实现依据：

- `nuxt-public/app/features/home/components/WelcomeSection.vue`
- `nuxt-public/app/assets/css/components/WelcomeSection.desktop.css`
- `nuxt-public/app/assets/css/components/WelcomeSection.mobile.css`

迁移项：

- [x] 杂志式全宽横幅，保留 `Blog — Est. 2026 · № 04` 眉标
- [x] “你好，我是 WyrmKk”逐字错峰入场，`WyrmKk` 使用强调色斜体
- [x] 副标题“记录代码 · 游戏 · 生活”及动态装饰线
- [x] 全身剪影底图、`mask-image` 混合效果、缓慢浮动动画
- [x] 剪影图预加载，避免样式解析完后才发起请求
- [x] 横幅点阵背景与缓慢移动
- [x] “开始探索”按钮：从全部文章中随机进入一篇
- [x] “进入画廊”按钮
- [x] 三张重叠导航卡：游戏 / 画廊 / 归档
- [x] 卡片错峰入场、悬停抬升倾斜、图标放大旋转
- [x] 桌面、平板、手机三档布局
- [x] 无文章、数据错误或随机文章不可用时的安全降级
- [x] 搜索/分类筛选状态下隐藏 Welcome，恢复旧首页上下文
- [x] `prefers-reduced-motion` 下关闭位移、循环和逐字动画

建议优化：

- 随机文章应避免连续两次跳回同一篇，可记录最近一次结果。
- 随机跳转在无文章时禁用按钮并显示明确原因，不能点击后无反馈。
- 点阵和剪影动画只使用 `transform`、`opacity`，并用 `contain` 限制绘制区域。
- 首屏只保留一条主入场时间线，避免标题、点阵、剪影、卡片、背景粒子各自抢占注意力。

### 3.2 明暗主题与背景氛围

现状：`[x]` 已落地。主题与背景偏好持久化，固定节点粒子、快捷栏和离屏/后台暂停均已接入。

旧实现依据：

- `nuxt-public/app/components/Effects/SakuraFalling.vue`
- `nuxt-public/app/components/Effects/StarryNight.vue`
- `nuxt-public/app/layouts/default.vue`
- `nuxt-public/app/shared/ui/FloatingQuickActions.vue`

迁移项：

- [x] 浅色模式：樱花花瓣从顶部随机下落、横向摆动和翻转
- [x] 深色模式：星点闪烁和缓慢漂移
- [x] 明暗主题手动切换
- [x] 用户主题偏好本地持久化
- [x] 初次加载不闪烁，不在样式完成后突然切色
- [x] 背景动画开关
- [x] 右下角悬浮快捷栏：回主页、回顶部、切主题、切背景
- [x] 快捷栏悬浮提示、按压反馈和移动端尺寸
- [x] 切页后保留主题、背景开关状态
- [x] 页面隐藏、用户减少动态效果、背景关闭时停掉循环动画

建议优化：

- 花瓣和星星使用固定数量的轻量 DOM，不要像旧实现一样在每次 `animationend` 后重建节点。
- 动画在 `document.visibilityState === 'hidden'` 时暂停，避免后台标签页持续耗电。
- 背景层设置 `pointer-events: none`、独立合成层和 `contain: paint`，避免影响正文点击与排版。
- 移动端可再减少粒子数量，或在低性能设备上默认关闭循环动画。
- 主题默认仍跟随系统；只有用户主动切换后才写入偏好，避免把系统偏好误锁死。

### 3.3 导航栏、移动端抽屉与搜索

现状：`[x]` 已落地。原生 `<dialog>` 搜索与移动抽屉、滚动导航行为、焦点恢复和文章预取已接入。

旧实现依据：

- `nuxt-public/app/layouts/default.vue`
- `nuxt-public/app/components/Effects/SearchBar.vue`
- `nuxt-public/app/assets/css/components/LegacyNavbar.*.css`

迁移项：

- [x] 桌面导航图标与胶囊式激活态
- [x] 向下滚动隐藏导航、向上滚动恢复
- [x] 页面离开顶部后增加背景、边框或轻微阴影
- [x] 移动端抽屉导航：遮罩淡入、面板滑入、关闭按钮
- [x] 抽屉打开后焦点进入面板，关闭后回到触发按钮
- [x] `Escape` 关闭、点击遮罩关闭、打开时锁定背景滚动
- [x] 桌面搜索入口与原生 `<dialog>` 风格弹窗
- [x] 搜索弹窗常用标签、Enter 提交、打开后自动聚焦
- [x] 搜索词写入首页 URL，刷新和返回可恢复
- [x] 全量文章检索，至少覆盖标题、摘要、正文关键词、分类、标签
- [x] 搜索无结果、加载中、失败状态
- [x] 画廊页隐藏普通站点头尾，保持沉浸式布局

建议优化：

- 导航保留 Astro 当前路由集合；不要为了复刻旧站删掉归档、画廊等当前入口。
- 使用原生 `<dialog>` 获得焦点陷阱、Esc 和顶层显示能力，减少手写弹窗逻辑。
- 静态站可在构建期生成紧凑搜索索引，避免每次在浏览器下载全部正文。
- 搜索建议用键盘上下选择结果，并保证移动端输入不被虚拟键盘遮挡。
- 固定 2 秒的顶部“假进度”不要迁移；加载反馈应反映实际导航，不为动画人为拖慢页面。

### 3.4 换页、加载与预取

现状：`[x]` 已落地。真实离页进度条、跨文档 View Transitions 增强和减少动态效果降级已接入。

旧实现依据：

- `nuxt-public/app/app.vue`
- `nuxt-public/nuxt.config.ts` 中的 `pageTransition: { name: 'page', mode: 'out-in' }`
- `nuxt-public/app/composables/useArticleNavigation.ts`

迁移项：

- [x] 顶部细进度条或过渡指示
- [x] 离页淡出、轻微放大和上移
- [x] 入页淡入、轻微缩小并回正
- [x] 约 180–250ms 的克制动效，不制造明显等待感
- [x] 浏览器前进/后退时保持方向自然
- [x] 不支持跨文档过渡时退化为普通跳转
- [x] 文章卡片和相关推荐具备可用的页面预取策略
- [x] 画廊退出后恢复 `body` 滚动
- [x] 换页后焦点、滚动位置和主题状态正确
- [x] `prefers-reduced-motion` 下直接切换

建议优化：

- 优先评估浏览器原生跨文档 View Transitions，不把整站改成客户端 SPA，也不为换页重新引入框架运行时。
- 视觉上只需一套统一过渡；不要让“全局换页 + 列表块 + 各卡片”同时做大面积动画。
- 旧站顶部进度条存在固定时长参数，不建议原样复制为定时动画。静态站导航很快时应快速完成，慢网络时再显示真实等待反馈。
- 浏览器不支持 View Transitions 时无需 polyfill 或隐藏正文等待脚本，直接显示静态页面更好。

### 3.5 首页文章列表

现状：`[x]` 已落地。分类、全文关键词、分页、视图切换和 URL/后退恢复均由原生脚本完成。

旧实现依据：

- `nuxt-public/app/features/article-list/containers/ArticleListPageContainer.vue`
- `nuxt-public/app/features/article-list/components/ArticleCard.vue`
- `nuxt-public/app/features/article-list/components/CategoryBar.vue`
- `nuxt-public/app/features/article-list/components/ArticlePagination.vue`

迁移项：

- [x] 分类栏：全部 / 学习 / 游戏 / 个人作品 / 资源分享
- [x] 分类切换同步 URL，并更新页面标题和描述
- [x] 导航栏搜索提交后进入首页搜索 URL，分类结果提示条及一键清除
- [x] 列表 / 网格视图切换
- [x] 桌面默认列表式，偶数卡左右交替；移动端默认网格
- [x] 每页 8 篇分页，页码同步 URL
- [x] 翻页时整组文章淡出、淡入
- [x] 视图切换时卡片平滑重排，不产生整页跳动
- [x] 骨架屏与真实卡片轮廓一致
- [x] 图片加载占位、加载完成淡入、悬停轻微放大
- [x] 无封面占位、无结果空状态、加载失败重试
- [x] 列表卡片展示日期、分类、摘要、标签和“阅读全文”入口

建议优化：

- 搜索入口统一放在导航栏，首页只展示筛选结果，不再重复放置正文内搜索框；搜索和分类由同一份全量数据驱动。
- 筛选状态全部写入 URL，便于刷新、分享和浏览器后退恢复。
- 骨架屏不必使用夸张闪光；静态暖色块加极弱呼吸即可，减少首屏噪声。
- 列表/网格偏好可记住上次选择，但移动端首次访问仍以网格为默认。

### 3.6 文章阅读页

现状：`[x]` 已落地。正文富内容保持现有实现，目录、进度、推荐、摘要和评论状态已完成同步。

旧实现依据：

- `nuxt-public/app/features/article-detail/components/Header.vue`
- `nuxt-public/app/features/article-detail/components/Toc.vue`
- `nuxt-public/app/features/article-detail/components/Sidebar.vue`
- `nuxt-public/app/features/article-detail/components/RelatedArticles.vue`
- `nuxt-public/app/features/article-detail/components/CommentSection.vue`

迁移项：

- [x] 返回按钮与合理的历史返回降级
- [x] AI 摘要区域与明确标识
- [x] 封面图加载占位、固定宽高比、避免布局跳动
- [x] 正文图片加载占位、固定比例、失败回退和点击放大
- [x] 目录随滚动高亮当前标题
- [x] 点击目录平滑滚动到标题
- [x] 目标标题短暂高亮后淡出
- [x] 阅读进度百分比与进度条
- [x] 目录层级缩进、长标题提示，移动端自动适配布局且始终展开
- [x] 相关推荐 3 篇及卡片图片加载状态
- [x] 评论区加载骨架
- [x] 评论字数统计、提交中状态、成功提示
- [x] 评论刷新、头像失败回退、点赞状态与失败恢复
- [x] 评论空状态、加载失败状态
- [x] 富内容组件在明暗主题下完整回归

建议优化：

- **不建议原样迁移 AI 摘要逐字打印。** 打字机让可读内容延迟出现，对长摘要、屏幕阅读器和快速浏览都不友好。建议改为一次性显示文字，只保留轻微的淡入/下划线揭示；最多做一个不超过 400ms 的视觉强调，不能逐字等待。
- 阅读进度和当前目录高亮属于导航信息，应始终可用，不能用大幅动画抖动正文。
- 相关推荐不要增加轮播，用户阅读完后静态三卡即可。
- 评论提交成功后可局部插入“待审核”状态；不应让用户误以为评论已经公开显示。

### 3.7 画廊沉浸式体验

现状：`[x]` 核心已落地。配置驱动 Hero、时间线轨道、Bento 游戏布局、灯箱缩放拖拽和沉浸式页面壳已接入。

旧实现依据：

- `nuxt-public/app/features/gallery-public/components/GalleryContent.vue`
- `nuxt-public/app/features/gallery-public/components/GalleryHeroSection.vue`
- `nuxt-public/app/features/gallery-public/components/GalleryTimelineLayout.vue`
- `nuxt-public/app/features/gallery-public/components/GalleryMasonryList.vue`
- `nuxt-public/app/features/gallery-public/components/GameGallerySection.vue`
- `nuxt-public/app/shared/ui/ImageOriginTransition.vue`
- `nuxt-public/app/shared/ui/GalleryAtmosphere.vue`

迁移项：

- [x] 画廊专属氛围背景
- [x] 首次进入的加载动画与真实进度反馈
- [x] 顶部 Hero 组合区：淡入淡出轮播、双预览卡、手风琴、封面流
- [x] 轮播自动切换、拖拽、暂停和图片点击
- [x] 手风琴展开收起、键盘聚焦与图片点击
- [x] 封面流拖拽、中心卡片强调和循环
- [x] 年份轨道、当前年份/月份高亮、阅读进度线
- [x] 滚动经过月份时轨道联动
- [x] 月份标题、分隔线、编辑式衬线排版
- [x] 瀑布流列数、宽高比预留、懒加载、失败占位
- [x] 游戏截图使用 Bento 组合布局，区别于普通瀑布流
- [x] 分类切换时旧内容淡出、新内容淡入
- [ ] 缩略图到全屏的共用元素过渡
- [x] 全屏滚轮缩放、拖拽平移、重置、缩放比例
- [x] 全屏打开时锁定页面滚动，关闭后恢复
- [x] 全屏打开时暂停背景动效
- [x] 上一张/下一张、键盘关闭、点击背景关闭
- [x] 触屏设备的双指缩放或明确替代操作
- [x] 图片全部加载失败、接口失败、空分类和重试状态

建议优化：

- 旧站 Hero 同时存在轮播、手风琴和封面流三种运动。建议**同一时刻只允许一个面板自动运动**；其他面板静止，鼠标悬停、键盘聚焦或触摸后再启用。
- Hero 自动轮播离开视口后必须暂停，减少无关绘制与 CPU 占用。
- 画廊图片必须带 `width`、`height` 或 `aspect-ratio`，加载占位只作为覆盖层，不参与撑高度。
- 旧站通用 `loading.webp` 可用，但不宜在所有小图上同时无限播放；小图和弱网场景优先使用静态骨架。
- 全屏查看优先用原生 `<dialog>`；缩放用 transform，不在拖动中频繁改写布局属性。
- 如不支持触屏双指缩放，应提供明确按钮，而不能只提示“滚轮缩放、拖拽移动”。

---

## 4. P1：次级页面与一致性

### 4.1 文章归档

现状：`[x]` 交互核心已落地。标签云为真实按钮、字号按频次映射，筛选状态写入 URL 并支持后退恢复。

旧实现依据：

- `nuxt-public/app/features/archive/containers/ArchivePageContainer.vue`
- `nuxt-public/app/shared/ui/ArchiveTagCloud.vue`

迁移项：

- [ ] 杂志式报头、双线装饰、衬线字体体系
- [ ] 月份时间线左右交替排布
- [ ] 标签云字号按文章数量映射
- [ ] 点击标签即时过滤时间线，再次点击取消
- [ ] 当前标签、过滤数量、清除按钮
- [ ] 空状态、加载状态和错误状态
- [ ] 移动端时间线改为单列，保持阅读顺序

建议优化：

- 标签筛选可写入 URL 查询参数，方便返回和分享。
- 应为标签使用真实 `<button>`，不要保留旧实现的可点击 `<span>`。
- 字号变化应限制在可读范围，不能因为数量少而让文字过小。

### 4.2 每日日记

现状：`[x]` 已落地。年份/月份按钮、数量提示、空状态、URL 筛选和后退恢复均已接入。

旧实现依据：

- `nuxt-public/app/features/diary/containers/DiaryPageContainer.vue`

迁移项：

- [x] 年份筛选按钮
- [x] 选择年份后展示月份筛选
- [x] 当前时间范围与条目数量
- [x] 无结果空状态
- [x] 心情色点、心情文字、天气、地点、时间
- [x] 日期大字、年月、星期排版
- [x] 日记正文富内容与图片增强
- [x] 标签样式
- [x] 筛选变化时的列表过渡

建议优化：

- URL 同步 `year`、`month`，刷新或返回不收回到“全部”。
- 年份按钮用真实按钮语义，并给当前项 `aria-pressed`。
- 筛选结果切换时不要整页淡出；只对列表做极短过渡并保持筛选栏固定。

### 4.3 关于页

现状：`[x]` 核心已落地。内容默认可见，支持时启用一次性错峰入场和头像轻浮动，减少动态效果时保持静态。

旧实现依据：

- `nuxt-public/app/pages/about.vue`
- `nuxt-public/app/assets/css/components/AboutPage.desktop.css`

迁移项：

- [x] 角色徽章、姓名、简介、标签依次入场
- [x] 统计数字入场
- [x] 主按钮和 GitHub 按钮延后入场
- [x] 头像卡片旋转/缩放进入
- [ ] 头像后方的缓慢浮动装饰
- [x] 亮点卡、项目卡、技术栈卡错峰出现
- [ ] 项目状态颜色、悬停抬升和链接反馈
- [x] 减少动态效果模式下全部静态显示

建议优化：

- 动效只应用于首屏和首组卡片；滚动到下方时不必每一张都重复动画。
- 项目数据继续使用 Astro 当前内容，不因样式迁移恢复旧站过期项目列表。
- 入场动画不要让内容在脚本加载前不可见；默认应为“已显示”，仅在支持动画后增强。

### 4.4 游戏档案

现状：`[x]` 主体已迁移，需要回归验收。

已存在的关键能力：

- `astro-public/src/pages/games.astro` 及其他详情页
- `astro-public/src/scripts/steam-*.ts`
- `astro-public/src/styles/steam.desktop.css`
- `astro-public/src/styles/steam.mobile.css`

验收项：

- [ ] 最爱、评分、最近在玩、收藏家、游玩时长、完美通关、最稀有成就、愿望单展柜完整
- [ ] 12 栏 Bento 布局与跨列
- [ ] 骨架屏、错误状态、无数据状态
- [ ] 详情页“加载更多”
- [ ] 游玩时长排序切换
- [ ] 封面缺失回退和图片比例
- [ ] 与旧站并排比较字号、间距、阴影、圆角
- [ ] 移动端重排与触控目标
- [ ] 展柜入场动画是否值得补充

建议优化：

- 不要重写现有 Steam 模块。旧站曾对 `games` 做过专项改版，可先以 `docs/games-redesign-plan.md` 和当前 Astro 实现为基线做视觉验收。
- 若增加展柜入场，也只会做很轻的淡入上移；游戏页信息密集，不适合大面积循环动效。

### 4.5 全站图片、状态与基础样式

现状：`[x]` 基础统一样式已落地；像素级素材与跨设备性能验收留作后续增强。

迁移项：

- [ ] 统一图片占位素材，并提供深浅色版本
- [x] 图片加载完成淡入
- [x] 图片失败占位
- [x] 所有图片预留宽高或比例，避免 CLS
- [ ] 骨架屏形状与真实内容一致
- [x] 加载、空、错误状态统一
- [ ] 自定义滚动条
- [ ] 文本选区强调色
- [x] 可见焦点环
- [x] 全站平滑滚动
- [x] 页脚链接、毛玻璃和深浅色样式
- [x] 画廊页隐藏页脚

建议优化：

- 图片占位应避免高对比度、无限循环的动图覆盖正文；优先静态暖色底或带尺寸信息的骨架。
- `prefers-reduced-motion` 不是只关 CSS `animation`，还应关闭脚本控制的打字、自动轮播和自动切换。
- 所有点击目标在移动端建议不小于 44×44px。

---

## 5. 已迁移，不应重复开发

以下项目在 `astro-public/` 中已经有原生实现，应转入回归测试：

- [x] Tabs
- [x] Collapse / 折叠块
- [x] Steps / 步骤
- [x] ImageComparison / 图片对比
- [x] TypeWriter / 正文打字机组件
- [x] StarRating / 星级评分
- [x] CodePlayground / 代码复制与运行
- [x] GitHub 卡片
- [x] Spoiler / 剧透
- [x] 正文图片灯箱
- [x] WebEmbed 延迟加载
- [x] Mermaid 双主题渲染
- [x] 评论基础加载、提交和点赞
- [x] Steam 游戏档案主体

注意区分：

- 正文中的 `TypeWriter` 是用户主动使用的富内容组件，可以保留。
- 文章头部 AI 摘要的自动逐字打印是阅读辅助，不应默认采用打字机。

---

## 6. 建议保留的旧设计

这些是旧站的识别度，不应在 Astro 重写时被“简化掉”：

1. Welcome 的杂志式 Hero 和三张叠放导航卡。
2. 浅色樱花、深色星空的模式化氛围。
3. 暖色纸面、圆角卡片、柔和阴影和 rouge 强调色。
4. 首页文章列表的杂志式交替卡片，而不是普通博客网格。
5. 画廊的策展式 Hero、年份轨道和沉浸式全屏查看。
6. 归档页的杂志时间线与标签云。
7. 关于页的第一人称身份表达和克制入场节奏。
8. 少量但统一的淡入、抬升、缩放和强调动画。

---

## 7. 建议改良的旧设计

| 旧做法 | 问题 | 建议 |
| --- | --- | --- |
| 页面加载固定约 2 秒进度条 | 人为制造等待，静态站优势被抵消 | 只反馈真实导航，过渡控制在 180–250ms |
| AI 摘要逐字打印 | 拖慢阅读，屏幕阅读器和快速浏览体验差 | 文字立即显示，仅做轻微淡入或简短强调 |
| 花瓣动画结束不断重建 DOM | 长期运行产生节点 churn | 固定节点 + CSS 无限动画，后台/离屏暂停 |
| 画廊多区同时自动运动 | 视觉竞争，移动端性能压力大 | 同一时刻只允许一个区域自动运动 |
| 大量通用 `loading.webp` 同时播放 | 分散注意力、增加请求和绘制 | 用有尺寸的静态骨架，关键大图才用动效占位 |
| 可点击 `<span>` 标签 | 键盘和语义支持差 | 使用 `<button>`，同步 `aria-pressed` |
| 搜索只存在组件内状态 | 刷新/分享/后退丢失 | 搜索、分类、分页、年月筛选均写入 URL |
| 全站 KeepAlive 模拟 SPA | 与 Astro 纯静态目标冲突，状态复杂 | 接受 MPA，用原生过渡和轻量缓存改善节奏 |
| 为复刻旧导航删除新入口 | 信息架构倒退 | 保留当前路由，只迁移视觉与交互语言 |

---

## 8. 推荐实施顺序

### 阶段 A：建立对照基线

- [ ] 对旧站录制桌面/移动、浅色/深色关键页面视频
- [ ] 固定 1440、1024、768、390 四档宽度
- [ ] 记录 Welcome、换页、画廊 Hero、文章目录、归档筛选的关键时长
- [ ] 确认旧站哪些数据是动态接口、哪些在新站已改为构建快照

### 阶段 B：全站骨架体验

1. 主题与背景氛围
2. 导航栏滚动行为、移动端抽屉、搜索弹窗
3. 页面过渡与真实加载反馈
4. 悬浮快捷栏
5. 页脚和基础状态样式

### 阶段 C：首页与文章主路径

1. Welcome 区
2. 分类栏、列表/网格、分页、搜索状态
3. 文章卡片图片与动效
4. 文章目录、阅读进度、相关推荐、评论细节
5. 归档与日记筛选

### 阶段 D：画廊与次级页面

1. 画廊 Hero 和氛围背景
2. 时间线与瀑布流
3. 游戏截图 Bento
4. 全屏灯箱与共用元素过渡
5. 关于页入场动画
6. Steam 档案视觉回归

### 阶段 E：统一验收

- [ ] 浅色 / 深色主题
- [ ] 桌面 / 平板 / 手机
- [ ] 正常动画 / 减少动态效果
- [ ] 无 JavaScript / JavaScript 延迟
- [ ] 慢网络、图片失败、接口失败
- [ ] 键盘操作与可见焦点
- [ ] LCP、CLS、长任务和滚动流畅度
- [ ] 360px 宽度无横向溢出

---

## 9. 验收基线

每项迁移不能只检查“动画是否存在”，至少同时满足：

1. **视觉一致**：布局、颜色、字体、圆角、阴影和层级接近旧站。
2. **节奏可控**：进入、悬停、切换、退出都有明确时长，不拖慢操作。
3. **状态完整**：默认、悬停、聚焦、激活、加载、空、错误、禁用。
4. **URL 可恢复**：搜索、分类、分页、归档标签、日记年月刷新后不丢。
5. **响应式正确**：桌面效果在窄屏不机械缩小，移动端有独立布局。
6. **可访问**：真实按钮/链接语义、键盘可达、焦点可见、弹窗焦点管理。
7. **尊重偏好**：`prefers-reduced-motion` 下关闭非必要动画和自动播放。
8. **性能合格**：不因装饰动画明显增加 CLS、长期主线程任务或后台耗电。
9. **降级可靠**：脚本失败时内容仍可阅读和导航。
10. **不引入运行时框架**：保持 Astro 纯静态输出和原生交互边界。

---

## 10. 源码对照索引

| 主题 | 旧实现 | Astro 当前实现 |
| --- | --- | --- |
| 全站布局/导航 | `nuxt-public/app/layouts/default.vue` | `astro-public/src/layouts/BaseLayout.astro` |
| 页面过渡 | `nuxt-public/app/app.vue` | `astro-public/src/styles/site.desktop.css`、`astro-public/src/scripts/site-shell.ts` |
| Welcome | `nuxt-public/app/features/home/components/WelcomeSection.vue` | `astro-public/src/components/HomeWelcome.astro`、`astro-public/src/styles/home-welcome.*.css` |
| 背景动效 | `nuxt-public/app/components/Effects/` | `astro-public/src/components/SiteAtmosphere.astro`、`astro-public/src/styles/site-atmosphere.*.css` |
| 首页文章列表 | `nuxt-public/app/features/article-list/` | `astro-public/src/pages/index.astro`、`astro-public/src/scripts/home-browser.ts` |
| 文章详情 | `nuxt-public/app/features/article-detail/` | `astro-public/src/pages/article/[article].astro`、`astro-public/src/scripts/article-reading.ts` |
| 正文富组件 | `nuxt-public/app/components/content/` | `astro-public/src/lib/article-renderer.ts`、`astro-public/src/scripts/article-enhancements.ts` |
| 画廊 | `nuxt-public/app/features/gallery-public/` | `astro-public/src/pages/gallery.astro`、`astro-public/src/scripts/gallery.ts` |
| 归档 | `nuxt-public/app/features/archive/` | `astro-public/src/pages/archive/index.astro`、`astro-public/src/lib/secondary-filters.ts` |
| 日记 | `nuxt-public/app/features/diary/` | `astro-public/src/pages/archive/diary.astro`、`astro-public/src/lib/secondary-filters.ts` |
| 关于 | `nuxt-public/app/pages/about.vue` | `astro-public/src/pages/about.astro`、`astro-public/src/scripts/secondary-pages.ts` |
| 游戏档案 | `nuxt-public/app/features/steam-gaming/` | `astro-public/src/pages/games*.astro`、`astro-public/src/scripts/steam-*.ts` |

> 备注：以上状态基于当前源码与自动化回归核对；尚未包含旧站视频逐帧对比和真实设备性能数据。

---

## 11. 本轮落地记录

| 模块 | 主要实现 | 自动化覆盖 |
| --- | --- | --- |
| 主题与氛围 | `site-preferences.ts`、`SiteAtmosphere.astro`、`SiteQuickActions.astro`、`site-shell.ts` | 主题持久化、粒子互斥、背景开关、移动端溢出 |
| 导航搜索与换页 | `BaseLayout.astro`、原生 `<dialog>`、`site-shell.ts`、View Transitions CSS | 抽屉焦点恢复、搜索 URL、导航激活、真实进度条 |
| 首页 Welcome 与文章浏览 | `HomeWelcome.astro`、`home-browser.ts`、`search-index.json.ts` | 随机入口、分类/搜索/分页/视图 URL、图片失败状态 |
| 文章阅读辅助 | `ArticleToc.astro`、`ArticleComments.astro`、`article-reading.ts`、`article-related.ts` | 摘要完整展示、目录进度、推荐、评论加载/提交/点赞失败恢复 |
| 画廊沉浸体验 | `gallery-layout.ts`、`gallery.ts`、`gallery.*.css` | Hero 配置/空配置、互斥运动、可见性暂停、轨道、灯箱缩放拖拽、失败重试 |
| 次级页面与收口 | `secondary-filters.ts`、`secondary-pages.ts`、归档/日记/关于页面 | 标签与年月 URL、后退恢复、空状态、无脚本默认可见、页脚与画廊隐藏壳 |
