# v4 改版验收报告

本文件记录「SpringBoot 速查」v4 改版的改动范围、验收口径与实测结果。改版目标是让站点从「六块内容平铺」变成「有主次、分类型、能串联」的学习地图，对应七条原始诉求：

| # | 原始诉求 | 落地方式 |
| --- | --- | --- |
| 1 | 实战项目讲解再细节一点 | 项目实例 12 篇由 500–800 汉字扩写到 900–1117，新写第 13 篇《项目里的 Spring 生命周期全景》；每章补「为什么」、真实文件路径、验证命令与预期输出、现象+原因式坑 |
| 2 | 项目加上 Spring 的周期 | 第 13 篇按「启动 → Bean → 请求 → 关闭」四条链路，逐段对应 `examples/task-board/` 的真实类与配置（`TaskBoardApplication`、`SecurityConfig`、`JwtTokenService`、`SecurityFilterChain`、`@PreDestroy`/优雅停机） |
| 3 | 布局要有重点区分，避免视觉疲劳 | 首页改 5 层分区（Z1 Hero+Spring 小地图 → Z2 浅绿整列 Spring 主线 → Z3 工程实战编号路径 → Z4 面试紧凑带 → Z5 速查灰底小卡 → Z6 信任条）；卡片尺寸/底色/字号分级，不再六块等同 |
| 4 | 顶部导航栏布局不对 | 顶部改 4 组下拉（Spring 体系 / 工程实战 / 求职面试 / 速查），品牌区固定 232px、导航等分铺满、搜索与收藏/主题右对齐；1100–1279 搜索收成图标，≤1099 汉堡抽屉 |
| 5 | 知识全面、细节，关联的串起来但不合并 | Spring 36 篇（原 30 + 新 6）每篇 900–2200 汉字；新增 `related` 字段，详情页渲染「关联知识」区块；项目/面试/知识库三方互链，但各专题仍独立成篇 |
| 6 | Spring 知识点放主要展现的地方 | Spring 主线成为首页第二层（最大、浅绿底、2 列大卡）；顶部与侧栏第一个分组都是 Spring 体系；Spring 文章 36 篇为全站最大单一模块 |
| 7 | 不同类型知识点分开放置 | 四条线各有类型色（Spring 绿 / 实战暖橙 / 面试紫 / 速查蓝）与独立版面节奏；顶部下拉、侧栏、首页分区、`/topics` 页均为同一套分组 |

## 一、改动范围

### 1.1 界面

| 文件 | 内容 |
| --- | --- |
| `src/components/AppHeader.vue` | 4 组下拉导航（hover/点击/Escape/外点关闭、aria、键盘 ArrowDown、路由高亮）；右侧搜索 → 收藏角标 → 主题 |
| `src/components/AppSidebar.vue` | 四段折叠（Spring 知识体系默认展开 → 工程实战 → 求职面试 → 速查工具），动态篇数徽标，抽屉内搜索入口 |
| `src/composables/useNavGroups.js` | 导航分组与篇数（由 `topics.js`、`topicStats`、`methodsStats` 等动态计算，无写死数字） |
| `src/views/HomeView.vue` | 首页 5 层分区 + Spring 六模块小地图 |
| `src/views/TopicsView.vue` | `/topics` 三线分开：Spring 主线置顶 → 工程实战路径 → 面试紧凑区 |
| `src/views/TopicListView.vue` | 模块页：模块头（职责+篇数）+ 编号顺序条 + 行式列表 |
| `src/views/TopicDetailView.vue` | 文档式阅读：meta 条、820px 正文、类型色标题竖条、代码块样式、「关联知识」区块 |
| `src/views/KnowledgeDetailView.vue` | 知识库详情补「相关专题」区块 |
| `src/components/RelatedKnowledge.vue` | 关联知识/相关专题卡片组件（纯数据驱动，无死链） |
| `src/data/related-knowledge.js` | 知识库 id → 专题文章映射 |
| `src/styles/nav-v4.css` | 新导航与侧栏样式（含深色覆盖、三档断点） |
| `src/styles/home-v4.css` | 首页与 `/topics` 分区样式 |
| `src/styles/doc-v4.css` | 详情页/模块页文档样式 |
| `src/styles/v4-tokens.css` / `v4-common.css` | 类型色 token、`.zone-*`、`.v4-panel`、`.type-*` 等公共层 |

### 1.2 内容

| 范围 | 数量 | 说明 |
| --- | --- | --- |
| Spring 全家桶 | 36 篇（原 30 + 新 6） | 新增：`spring-container-refresh`、`spring-boot-conditional`、`spring-mvc-message-converter`、`spring-cloud-load-balancer`、`spring-security-cors-csrf`、`spring-data-jdbc-template`；全部 4 小节结构、36 段 java 围栏 `javac --release 17` 编译通过 |
| 项目实例 | 13 篇（原 12 + 新 1） | 新增 `project-lifecycle`；12 篇旧文按 900–2400 汉字扩写，代码围栏 5–10 段、代码行占比 0.50–0.77 |
| 关联链接 | 每篇 1–3 条 `related` | 跨专题引用（项目 ↔ Spring 原理 ↔ 面经 ↔ 知识库），详情页渲染为卡片 |

### 1.3 数据与校验

- `src/data/topics-md.js`：frontmatter 解析 `related`。
- `src/data/topics.js`：透传 `related`，新增 `resolveRelated()`（去重、排除自身、未知目标静默丢弃）。
- `scripts/check-spring-md.mjs`：篇目 30 → 36，汉字上限放宽到 2200，新增 related 与已知目标校验。
- `scripts/check-project-draft.mjs`：项目篇目 12 → 13，汉字上限 2600，分钟数 2–15，新增 related 校验；注释检查兼容 SQL `--` 与 XML `<!-- -->`。
- `scripts/validate-topics.mjs`：同步 project 13 篇口径。
- `docs/SPRING-MD-SPEC.md`、`docs/PROJECT-SPEC.md`、`docs/TOPIC-SPEC.md`：契约同步。
- `docs/DESIGN-V4.md`：本次改版的设计说明（分区、token、文件归属、验收口径）。

## 二、验收结果

### 2.1 内容校验（全部 0 错误）

```
node scripts/check-spring-md.mjs --strict          # 36 篇 / 56451 汉字 / 36 段 java 围栏 → ✅ 通过
node scripts/validate-topics.mjs                   # 全部分块 → ✅ 0 错误
node scripts/check-project-draft.mjs ... --all     # 13 篇 → ✅ 通过（74 条「围栏为节选」警告，属允许）
```

### 2.2 构建

```
npm run build   # ✅ built in 2.92s（仅有既有的 chunk >1200kB 警告）
```

### 2.3 生产预览集成巡检（`http://127.0.0.1:4173`，构建产物）

脚本：`tmp/verify-integration.mjs`（产物版为 `tmp/verify-preview.mjs`），结果 **PASS 29 / FAIL 0 / WARN 0**：

| 检查项 | 结果 |
| --- | --- |
| 路由完整性 | 153 页全部渲染、标题非空、无 404（文章 100 = Spring 36 + 项目 13 + 其它 51；知识库 31；专题列表 12；静态页 10） |
| 关联知识死链 | 73 个唯一目标逐个访问，死链 0；Spring+项目 49 篇每篇 ≥1 张关联卡，缺卡 0 |
| 篇数一致性 | 首页 Z2 六卡 36 = 顶栏 6 模块 36 = 侧栏 36 = 数据 36；工程实战项目实例 13 |
| 断点布局 | 390/768/1024/1280/1440/1920 × 5 页 = 30 次，无横向滚动、header 不压正文、导航项不重叠、console error 0 |
| 深色主题 | body `rgb(11,17,16)`、下拉面板 `rgb(18,27,25)`，无白底残留；抽查对比度 16.13 / 14.85 / 17.76 均 ≥3.5 |
| 搜索 | 「Bean」33 条、「JWT」8 条、「事务」29 条，点首条均可跳转且 h1 正确 |

### 2.4 首页/导航/详情分项脚本

- `tmp/verify-nav.mjs`：100/100 PASS（品牌区与导航起点差 0px、导航末端到搜索间距 32px、四组下拉交互、三档断点、深色）。
- `tmp/verify-home.mjs`：95/95 PASS（首页 5 层顺序、卡片尺寸分级 455/242/224px、`/topics` 三线顺序、各断点无横滚）。
- `tmp/verify-doc.mjs`：80/80 PASS（meta 条、正文宽度、关联卡片、模块页 rail、深色、对比度）。

## 三、遗留说明

1. `main.css` 未改动（仍是既有全局样式与断点），v4 样式全部走新增的 `v4-tokens.css` / `v4-common.css` / `nav-v4.css` / `home-v4.css` / `doc-v4.css`，因此没有破坏既有页面的滚动与吸顶偏移。
2. `--header-h` 保持 60px（设计稿里写过 64px，但改动会影响 `.app-body` 吸顶，收益小于风险）。
3. 项目实例 74 条「代码围栏与 `examples/task-board` 源码未逐字匹配」是节选片段导致的警告，校验器按规范只提示不失败；文章内所有反引号文件路径均由校验器核对真实存在。
4. 搜索排序做了「标题命中优先」的轻量重排（`src/composables/useSearch.js`），短查询仍可能出现正文弱命中排在前面，属 Fuse 模糊匹配的固有行为。
5. 本地 `tmp/`（验证脚本、截图）被 `.gitignore` 忽略，不进仓库。