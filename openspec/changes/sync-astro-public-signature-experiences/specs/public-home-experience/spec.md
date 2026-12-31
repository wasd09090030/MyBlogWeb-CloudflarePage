## ADDED Requirements

### Requirement: 首页保留杂志式 Welcome 区
首页在没有搜索或分类条件时 SHALL 显示杂志式 Welcome 区，包含标题、简介、剪影、随机文章按钮、画廊按钮和三张导航卡。该区域 MUST 在桌面、平板和手机保持可用布局。

#### Scenario: 普通访问首页
- **WHEN** 用户访问 `/`
- **THEN** 页面显示 Welcome 横幅、随机文章按钮、画廊按钮以及游戏、画廊、归档三张导航卡

#### Scenario: 带筛选条件访问首页
- **WHEN** URL 包含 `search` 或 `category`
- **THEN** Welcome 区隐藏，文章列表和筛选状态显示

### Requirement: 随机文章按钮安全选择文章
“开始探索”按钮 SHALL 从当前首页公开文章中随机选择一篇并导航；存在多篇文章时 SHOULD 避免连续选择同一篇。没有文章时 MUST 禁用并说明不可用。

#### Scenario: 有公开文章
- **WHEN** 用户点击“开始探索”
- **THEN** 浏览器进入一篇文章，连续点击时尽量不重复上一结果

#### Scenario: 没有公开文章
- **WHEN** 首页没有文章
- **THEN** 按钮处于禁用状态，不会发生空导航

### Requirement: 首页文章浏览状态由 URL 驱动
首页 SHALL 支持关键词搜索、分类筛选、分页和列表/网格切换。搜索、分类、页码 MUST 写入 URL；刷新、分享和浏览器返回后 SHALL 恢复相同结果。

#### Scenario: 按分类筛选
- **WHEN** 用户选择“学习”分类
- **THEN** URL 更新 `category=study`，只显示对应分类文章，标题与结果数量同步更新

#### Scenario: 搜索分页
- **WHEN** 搜索结果超过 8 篇且用户进入第 2 页
- **THEN** URL 更新 `page=2`，列表只显示该页结果，浏览器返回后恢复第 1 页

#### Scenario: 清除筛选
- **WHEN** 用户点击清除筛选
- **THEN** 搜索、分类和页码参数被移除，Welcome 与全部文章重新显示

### Requirement: 首页提供列表和网格视图
桌面端 SHALL 默认使用列表视图并允许切换网格；移动端首次访问 MUST 默认使用单列网格。用户切换结果 SHALL 在本页立即可见，并保持无横向溢出。

#### Scenario: 桌面视图切换
- **WHEN** 用户在桌面点击网格按钮
- **THEN** 文章容器切换为双列网格且按钮激活态同步

#### Scenario: 移动端默认网格
- **WHEN** 用户在 390px 宽度首次访问首页
- **THEN** 文章以单列卡片显示，不出现横向溢出

### Requirement: 文章卡片和状态具备加载反馈
文章卡片图片 SHALL 预留空间并在加载完成后淡入；图片失败时 SHALL 显示占位。分页或空结果时 MUST 显示明确状态。

#### Scenario: 图片加载成功
- **WHEN** 卡片封面完成加载
- **THEN** 占位层淡出，图片显示且卡片高度不跳动

#### Scenario: 搜索无结果
- **WHEN** 搜索词不匹配任何文章
- **THEN** 页面显示无结果提示而不是空白列表

### Requirement: 首页无 JavaScript 时可阅读
没有 JavaScript 时首页 MUST 保留 Welcome 内容、全部文章链接和静态分页入口之外的完整可浏览内容，不得依赖客户端脚本生成正文。

#### Scenario: 禁用 JavaScript
- **WHEN** 浏览器禁用 JavaScript
- **THEN** 首页仍显示 Welcome 和全部公开文章链接，且所有链接可导航
