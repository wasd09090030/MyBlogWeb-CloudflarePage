## ADDED Requirements

### Requirement: 画廊提供配置驱动的 Hero 组合区
当 `/gallery/hero` 返回已配置内容时，画廊 SHALL 显示淡入淡出轮播、双预览卡、手风琴和封面流组合；配置为空时 MUST 保持可用并省略空面板。

#### Scenario: Hero 已配置
- **WHEN** 用户打开画廊且配置包含各分区图片
- **THEN** 页面显示组合 Hero，所有图片可点击打开全屏预览

#### Scenario: Hero 未配置
- **WHEN** Hero 配置为空
- **THEN** 页面不出现空白占位，直接显示分类和图片时间线

### Requirement: 画廊自动运动可控且互不争抢
Hero 自动轮播 SHALL 在视口外暂停，并且同一时刻 MUST 只允许一个自动运动区域。用户启用减少动态效果时 MUST 停止所有自动轮播。

#### Scenario: 离开 Hero 视口
- **WHEN** 用户向下滚动使 Hero 不再可见
- **THEN** 自动轮播暂停，滚回后恢复（减少动态效果时除外）

#### Scenario: 用户聚焦交互面板
- **WHEN** 用户悬停、聚焦或触摸手风琴或封面流
- **THEN** 该面板成为唯一可交互运动区域，其他自动运动暂停

### Requirement: 画廊时间线提供年份轨道与月份联动
画廊 SHALL 按月份展示图片并保留分页加载；存在多个年份时 MUST 显示年份/月份轨道，滚动时更新当前月份和进度。

#### Scenario: 滚动到新的月份
- **WHEN** 月份区块进入视口主要阅读位置
- **THEN** 轨道中的对应月份获得激活状态

#### Scenario: 点击轨道月份
- **WHEN** 用户点击轨道中的月份
- **THEN** 页面平滑滚动到该月份区块

### Requirement: 画廊分类切换和加载状态清晰
用户切换 Awesome artwork 与 Game screenshot 时 SHALL 更新标签状态和内容；数据加载中、无数据和失败时 MUST 显示明确状态与重试入口。

#### Scenario: 切换分类
- **WHEN** 用户点击 Game screenshot
- **THEN** 游戏截图展示，旧分类内容淡出，标签计数和激活态正确

#### Scenario: 接口失败
- **WHEN** 画廊接口返回错误
- **THEN** 页面显示失败说明和重新加载按钮

### Requirement: 全屏灯箱支持缩放、拖拽、切换与关闭
全屏预览 SHALL 支持放大、缩小、重置、拖拽平移、上一张/下一张和键盘关闭；打开时 MUST 锁定页面滚动，关闭后恢复。若触屏不支持双指缩放，MUST 提供按钮操作。

#### Scenario: 缩放并拖拽
- **WHEN** 用户在放大状态拖动图片
- **THEN** 图片在限定边界内平移并显示缩放比例

#### Scenario: 切换图片
- **WHEN** 用户点击下一张或按方向键
- **THEN** 预览切换到下一张并重置缩放

#### Scenario: 关闭灯箱
- **WHEN** 用户按 Escape、点击关闭按钮或背景
- **THEN** 灯箱关闭，页面滚动恢复

### Requirement: 画廊图片预留比例并显示加载状态
画廊图片 SHALL 使用已知宽高或稳定 fallback 比例；加载失败 MUST 显示占位，不得造成瀑布流大幅跳动。

#### Scenario: 图片缺少尺寸信息
- **WHEN** 接口未提供宽高
- **THEN** 卡片使用稳定默认比例，加载后不破坏网格对齐
