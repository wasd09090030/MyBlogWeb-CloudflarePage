## ADDED Requirements

### Requirement: Astro 公开站保留全部现有 MDC 组件能力
`astro-public` SHALL 为现有 `alert`、`code-playground`、`collapse`、`github-card`、`image-comparison`、`image-enhanced`、`link-card`、`spoiler`、`star-rating`、`steps`、`tabs`、`type-writer`、`web-embed` 组件输出专用语义 HTML，SHALL NOT 将其归类为未知组件或静默丢弃。

#### Scenario: 当前内容组件被识别
- **WHEN** 构建期渲染任一受支持的 MDC 组件
- **THEN** 输出包含对应 `content-*` 或 `data-content-*` 结构，且警告列表不包含该组件名

#### Scenario: 未知组件显式降级
- **WHEN** 文章使用未实现的 MDC 组件
- **THEN** 输出降级容器并产生包含组件名的警告

### Requirement: StarRating 保留半星、标签和分数语义
`astro-public` SHALL 按 `rating`、`maxStars`、`label`、`showScore`、`readonly` 渲染评分；评分 SHALL 限制在有效范围并按 0.5 星步进，默认只读，`showScore` 默认为真。

#### Scenario: 渲染半星评分
- **WHEN** 输入 `rating="1.5"` 且 `maxStars="5"`
- **THEN** 输出五颗星的可视填充状态，其中第一颗满、第二颗半、其余为空，并显示 `1.5 / 5`

#### Scenario: 显示标签
- **WHEN** 输入 `label="主线剧情"` 且 `showScore`
- **THEN** 渲染可见的 `主线剧情:` 标签和数字分数

#### Scenario: 交互式评分
- **WHEN** 输入 `readonly=false`
- **THEN** 输出可聚焦评分按钮，支持点击、方向键和 Home/End 更新 0.5 步进评分

### Requirement: Steps 保留描述和步骤控制
`astro-public` SHALL 渲染 `steps` 中的标题与描述，支持 1-based `current`、`status`、`vertical`、`size`、`showControls` 和 `clickable`，并保持当前、已完成和待处理状态。

#### Scenario: 渲染完整步骤
- **WHEN** 步骤项包含 `title` 与 `description`
- **THEN** 对应列表项同时包含标题和描述，当前步骤带 `aria-current="step"`

#### Scenario: 显示步骤控制
- **WHEN** 输入 `showControls`
- **THEN** 渲染上一步、下一步或完成按钮，并随当前步骤更新禁用状态

#### Scenario: 可点击步骤
- **WHEN** 输入 `clickable`
- **THEN** 步骤可被聚焦并点击切换当前步骤

### Requirement: Collapse、Spoiler 和 Alert 保留配置语义
`astro-public` SHALL 支持 Collapse 的 `defaultOpen` 与命名标题插槽、Spoiler 的 `label`/`clickText`/`open`，以及 Alert 的类型和命名标题插槽。

#### Scenario: 默认展开折叠面板
- **WHEN** Collapse 携带 `defaultOpen`
- **THEN** 输出带 `open` 属性的 `details` 元素

#### Scenario: 剧透默认隐藏
- **WHEN** Spoiler 未携带 `open`
- **THEN** 内容初始隐藏或模糊且存在可展开按钮；点击后显示内容

#### Scenario: Alert 标题插槽
- **WHEN** Alert 使用 `#title`
- **THEN** 标题出现在专用标题元素中，正文保留默认插槽内容

### Requirement: ImageEnhanced 保留样式和放大参数
`astro-public` SHALL 支持 `src`、`alt`、`title`、`caption`、`width`、`height`、`align`、`shadow`、`border`、`rounded`、`zoomable` 和 `lazy`；`zoomable` 与 `lazy` 默认均为真。

#### Scenario: 默认可放大和懒加载
- **WHEN** 仅提供 `src`
- **THEN** 图片带懒加载标记，且容器具备可放大交互标记

#### Scenario: 样式参数生效
- **WHEN** 提供 `align="right"`、`shadow`、`border`、`rounded` 和数值宽度
- **THEN** 输出对应对齐、阴影、边框、圆角类及有效宽度样式

### Requirement: ImageComparison 提供等价对比交互
`astro-public` SHALL 支持 `before`/`after` 图片、可选同名插槽、`aspectRatio`、`showLabels`、`beforeLabel`、`afterLabel`，并默认以 50% 分割展示。

#### Scenario: 指针拖动对比图
- **WHEN** 用户拖动滑块或对比区域指针
- **THEN** 前图裁剪比例随水平位置变化并限制在 0% 到 100%

#### Scenario: 键盘调整对比图
- **WHEN** 滑块获得焦点后按方向键、Home 或 End
- **THEN** 分割位置按相应步长更新并同步 `aria-valuenow`

### Requirement: TypeWriter 提供等价打字动画
`astro-public` SHALL 支持 `text` 或默认插槽文本、`speed`、`delay`、`cursor` 和 `loop`，并在无 JavaScript 时保留完整可读文本。

#### Scenario: 打字机启动
- **WHEN** 页面脚本初始化 TypeWriter
- **THEN** 文本按配置速度逐字显示，并在完成后显示或保留配置的游标

#### Scenario: 循环打字
- **WHEN** 配置 `loop`
- **THEN** 一轮完成后重新开始显示文本

### Requirement: GitHub Card 展示仓库信息并保留外链回退
`astro-public` SHALL 为 `github-card` 输出仓库外链，并在浏览器中读取 GitHub 公共 API 补充描述、Star、Fork、Issue、语言、许可证和更新时间；请求失败时 SHALL 保留可用外链。

#### Scenario: 仓库数据加载成功
- **WHEN** GitHub API 返回仓库数据
- **THEN** 卡片显示描述、统计、语言、许可证与更新时间

#### Scenario: GitHub API 不可用
- **WHEN** 请求失败或被限流
- **THEN** 卡片显示失败提示且仓库链接仍可点击

### Requirement: WebEmbed 和 CodePlayground 保留执行与嵌入行为
`astro-public` SHALL 支持 WebEmbed 的 `url` 或 `platform` + `vid`，仅对白名单平台输出 iframe；`code-playground` SHALL 默认语言为 `javascript`，支持复制，并仅在显式 `runnable` 的 JavaScript 示例中显示运行按钮。

#### Scenario: Bilibili 嵌入
- **WHEN** WebEmbed 接收 Bilibili 视频 URL
- **THEN** 输出受限的 Bilibili player iframe

#### Scenario: 非白名单嵌入
- **WHEN** WebEmbed 接收不在白名单中的 URL
- **THEN** 不输出 iframe，只保留安全外链

#### Scenario: 可运行代码示例
- **WHEN** CodePlayground 使用 JavaScript 且携带 `runnable`
- **THEN** 输出运行和复制按钮；运行结果通过带超时的 Worker 返回

### Requirement: 客户端增强不要求框架运行时
所有组件交互 SHALL 由浏览器原生 API 和仓库内 TypeScript 实现，SHALL NOT 引入 Vue、Nuxt、React 或 Svelte 客户端运行时。

#### Scenario: 构建产物检查
- **WHEN** 检查 `astro-public/package.json` 和生产构建脚本
- **THEN** 不包含上述客户端框架依赖或运行时加载
