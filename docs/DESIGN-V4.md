# v4 改版设计说明书（Layout · IA · Content）

> 本文是本次改版的唯一执行依据。所有 UI / 内容改动都要能追溯到本文的条款。
> 用户原始需求（2026-12-01，m00001）：
>
> 1. 实战的项目讲解再细节一点
> 2. 项目部分加上 Spring 的周期（启动 / Bean / 请求生命周期）
> 3. 整体布局要有重点区分，不能一个样，避免视觉疲劳
> 4. 顶部导航栏布局不对
> 5. 知识尽量全面、解释细节，关联的东西串起来（但不要把两个模块合并）
> 6. Spring 知识点放在主要展示位
> 7. 不同类型的知识点分开放置

## 0. 结论（改版后的信息架构）

- **首页**：分 5 个视觉层级完全不同的区块（见 §5），Spring 知识主线是第一主区块。
- **顶部导航**：4 个分组下拉入口（Spring 体系 / 工程实战 / 面试 / 速查）+ 搜索 + 收藏 + 主题；桌面端与正文左对齐，手机上收进汉堡抽屉。
- **侧边栏**：按「Spring 主线 / 工程实战 / 面试 / 速查工具」四段分组，Spring 段置顶高亮，速查段默认折叠。
- **专题页**：三条产品线视觉上彻底区分（Spring 主线大区块 / 工程实战步骤条 / 面试紧凑带）。
- **文章详情**：新增「关联知识」区（frontmatter `related`），模块之间互相串链，但不合并模块。
- **内容**：项目实例 12 → 13 篇（新增 `project-lifecycle`，把 Spring 生命周期落到 task-board 真实文件）；Spring 原理 30 → 36 篇（每模块新增 1 篇）；全部 36 篇补 `related` 交叉链接并扩写细节。

## 1. 硬约束与环境

- 工程：`D:\windowsisland\springboot-cheatsheet`，Vue 3 + Vite，hash 路由，纯静态。
- 端口：**4173 = 线上预览（用户看到的站点，dist 构建产物）**；**5199 = 本次开发用 dev server（Lead 已启动）**；**5173 属于另一个项目，绝对不要碰**。
- 本机模型无图片输入：**不要用截图判断效果**，一律用 DOM 测量脚本（puppeteer-core + `C:/Program Files/Google/Chrome/Application/chrome.exe`）断言几何与元素存在性。
- 共享样式文件 `src/styles/main.css`（4168 行）**只有 Lead 能改**。UI 同学只写自己名下的新 CSS 文件。
- 构建 `npm run build` 只在 Lead 收口时跑；开发期用 5199 的 dev server（HMR）。不要多人同时 build（dist/ 会打架）。
- 不要新增第三方依赖；不要改动 `examples/task-board/` 源码。
- 中文文案；代码/配置注释必须是中文说明性注释（校验器会查）。

## 2. 设计系统（Lead 在 `src/styles/v4-tokens.css` 提供，直接使用，不要重复定义）

### 2.1 类型色（区分知识点类型的关键）

| 类型 | token | 主色 | 浅底 | 用途 |
| --- | --- | --- | --- | --- |
| Spring 体系 | `--type-spring` | `#3f7a1f` | `--type-spring-soft` `#eef6e6` | Spring 主线区块、Spring 文章、spring-* 模块卡 |
| 工程实战 | `--type-practice` | `#b45309` | `--type-practice-soft` `#fdf4e3` | 项目实例、规范/分层/坐标 |
| 求职面试 | `--type-career` | `#6b46c1` | `--type-career-soft` `#f3eefc` | Spring 面经 / Java 面经 |
| 速查工具 | `--type-utility` | `#2b6cb0` | `--type-utility-soft` `#eaf2fa` | 注解/SQL/命令/API |

深色主题（`html.dark`）下 soft 底改为对应色的低透明度（Lead 已写好 token，直接用 `var()`）。

### 2.2 区块标题组件（`v4-common.css` 提供，所有页面统一用）

```html
<header class="zone-head">
  <span class="zone-eyebrow">春季主线</span>      <!-- 彩色小标签，用类型色 -->
  <h2 class="zone-title">Spring 知识主线</h2>
  <p class="zone-desc">从容器到云原生，按依赖顺序学。</p>
  <a class="zone-more" href="#/topics/spring-core">查看全部 →</a>
</header>
```

视觉要求：eyebrow 用对应类型色；标题 26–30px；desc 灰；`zone-more` 靠右；区块之间用 64–96px 留白 + 细分割线，**不要每个区块都长得一样**。

### 2.3 层级手法（必须用到的差异化手段）

1. **区块背景带**：主区块用类型色浅底 + 全宽带状背景（`--type-spring-soft`），次区块白底，工具区灰底。
2. **卡片尺寸对比**：主区块卡片 2 列大卡（含 2 条文章预览），工具区 4 列小卡（只有图标+数字）。
3. **编号 / 步骤条**：工程实战用 01→04 编号步骤，与卡片网格形成差别。
4. **分隔节奏**：大区块之间 72px，小区块 40px；区块标题左侧 3px 类型色竖条。
5. **类型图标/色点**：不同 group 的卡片左上角色点或图标不同，颜色符合 2.1 表。

### 2.4 新文件与归属（严格遵守，防止并行冲突）

| 文件 | 负责人 | 说明 |
| --- | --- | --- |
| `src/styles/v4-tokens.css` | Lead | 已建（类型色 + 通用间距变量） |
| `src/styles/v4-common.css` | Lead | 已建（zone-head / type-chip / v4 卡片基类） |
| `src/styles/nav-v4.css` | UI-A | 顶部导航 + 侧边栏 + 移动抽屉 |
| `src/styles/home-v4.css` | UI-B | 首页 + 专题总览页 |
| `src/styles/doc-v4.css` | UI-C | 文章详情/列表 + 关联知识 + 知识库详情 |
| `src/components/AppHeader.vue`、`src/components/AppSidebar.vue` | UI-A | |
| `src/composables/useNavGroups.js` | UI-A | 导航分组数据（可从 topics.js 派生，避免硬编码） |
| `src/views/HomeView.vue`、`src/views/TopicsView.vue` | UI-B | |
| `src/views/TopicDetailView.vue`、`src/views/TopicListView.vue`、`src/views/KnowledgeDetailView.vue` | UI-C | |
| `src/components/RelatedKnowledge.vue` | UI-C | 关联知识卡片区 |
| `src/data/related-knowledge.js` | UI-C | 知识库文章 → 专题文章 的静态映射 |
| `src/data/topics-md.js`、`src/data/topics.js`（related 解析） | Lead | |
| `src/data/topics-project-a.json`、`topics-project-b.json` | Content-A | 13 篇 |
| `src/content/spring-core|boot` 下 md | Content-B | 10 旧 + 2 新 |
| `src/content/spring-mvc|cloud` 下 md | Content-C | 11 旧 + 2 新 |
| `src/content/spring-security|data` 下 md | Content-D | 9 旧 + 2 新 |

> 同一文件同一时间只能有一个 owner。需要动别人文件时，先发消息给 Lead。

## 3. 顶部导航（对应第 4 点）

现状问题（已测得）：桌面端品牌 20–308、导航 332–872、搜索 1142–1374，中间一大段空白；1100–1279 时导航挤到 802 就撞搜索；导航与正文（1080 居中 / 左侧栏 264）完全不对齐。

### 3.1 结构

一行 Flex，高度 `var(--header-h)` = 64px（原 60，加上限）：

```
[brand 232px] [4 个分组导航 flex:1] [搜索 220px] [收藏] [主题]
```

- `.header-inner`：`max-width: 1440px; margin: 0 auto; padding: 0 20px;`
- **≥1100px**：`.brand { flex: 0 0 232px }`，让导航起点 ≈ 252px，与正文列左缘（侧栏 264 + 内边距）对齐；导航 `display:flex; gap:4px`。
- **1100–1279px**：搜索收成 40px 图标按钮（隐藏 placeholder 文本与 ⌘K），导航文字可缩到 13px；禁止出现导航与搜索重叠。
- **≤1099px**：隐藏 `.top-nav` 与桌面搜索，显示汉堡按钮 44×44，点开抽屉（复用/改造现有抽屉，内含同样 4 组导航 + 全部子链接 + 搜索入口 + 收藏）。抽屉内每组分段标题，Spring 组置顶。

### 3.2 四个分组（数据驱动，不写死链接文案以外的逻辑）

1. **Spring 体系**：下拉面板 2 列，宽 560px。左列「知识地图 / 知识库」+ 6 个模块（Core/Boot/MVC/Cloud/Security/Data，带篇数）；右列「本模块热门 3 篇」或「学习路径」小字说明。入口：`/topics`、`/knowledge`。
2. **工程实战**：下拉单列宽 320：开发规范 / 企业分层 / Maven 坐标 / 项目实例（标注 13 篇 + “含 Spring 生命周期”）。
3. **面试**：下拉单列：Spring 面经（12）/ Java 面经（14）。
4. **速查**：下拉单列：注解速查 / SQL 速查 / 常用 API / 命令速查 / 收藏。

### 3.3 交互与可访问性

- 鼠标 hover 展开（离开 120ms 后收起）、点击 toggle、`Escape` 关闭、点击面板外关闭；按钮 `aria-haspopup="true"`、`aria-expanded`。
- 当前路由所属分组高亮（`aria-current` 或 `.is-active`），子链接当前项高亮。
- 键盘 Tab 可依次进入每个按钮与面板链接；面板内不产生焦点陷阱。
- 面板样式：白底、圆角 12px、阴影 `0 16px 40px rgba(17,24,39,.12)`、`top: calc(100% + 6px)`，不要遮住内容（`z-index` 高于正文，低于搜索弹窗）。

### 3.4 验收（UI-A 自测）

用 `tmp/verify-nav.mjs`（puppeteer，访问 5199）断言：
- 1440 / 1920 宽：`.header-inner` 左边距 ≤ 24；brand 右缘与 `.top-nav` 左缘差 ≤ 4px；导航末端与搜索左缘间距 16–80px 之间（不再有 270px 死区）；导航与 `.main-inner` 左边界的水平差 ≤ 24px。
- 1100/1200/1279：无元素重叠（导航右缘 < 搜索左缘），无横向滚动。
- 1024/768/390：`.top-nav` display none，汉堡可见，点击后抽屉出现，抽屉内 4 组标题可见。
- 每组按钮点击后面板可见、`aria-expanded=true`、Escape 后关闭。
- 控制台无 error。

## 4. 侧边栏（配合第 3、7 点）

- 四段，固定顺序：**Spring 知识体系（置顶、高亮浅绿底）→ 工程实战 → 求职面试 → 速查工具（默认折叠 `<details>`）**；底部 收藏 / 关于。
- Spring 段：先是「知识地图 / 知识库（31 篇）」两个入口，再 6 个模块链接，每个带篇数徽标（36 篇口径更新后）。
- 工程实战段：开发规范(10) / 企业分层(9) / Maven 坐标 / 项目实例(13)。
- 面试段：Spring 面经(12) / Java 面经(14)。
- 速查段：注解速查 / SQL 速查 / 常用 API / 命令速查。
- 当前项高亮；不要默认展开所有段（只默认展开当前模块所在的段，或只展开 Spring 段）。桌面 264px sticky；≤1099 抽屉。

## 5. 首页（对应第 3、6、7 点）

从上到下 5 个层次，**每一层的背景、排版、卡片尺寸都不同**：

### Z1 Hero（分栏）
左：eyebrow「Spring Boot 3.5 速查」+ 主标题 + 一句价值说明 + 两个 CTA（主：Spring 知识主线 → `/topics`；次：项目实例 → `/topics/project`）+ 4 个数据（36 篇原理 / 13 篇项目 / 63 个专题 / 31 篇知识库——数字从数据动态算，不要写死）。
右：**Spring 6 模块小地图**：6 个色块按 Core→Boot→MVC→Cloud→Security→Data 用连线串起来，每块显示中文名 + 篇数，点击进模块。这是“Spring 放主位”的第一个信号。

### Z2 Spring 知识主线（第一主区块，全宽带状浅绿背景）
- `zone-head`：eyebrow「主线 · 主线才有顺序」、标题「Spring 知识主线」、desc「容器 → 自动配置 → Web → 微服务 → 安全 → 数据，按依赖顺序学」、右侧「查看全部」。
- 6 张大卡（2 列 × 3 行，比工具卡大一倍）：模块图标/色点 + 模块名 + 一句话职责 + 2 条文章标题（`:hover` 高亮）+ 底部「N 篇 · 进入模块 →」。
- 区块底部一条「不知道从哪开始？」引导 → `/topics/spring-core`。

### Z3 工程实战（第二区块，白底 + 编号步骤）
- `zone-head`（类型色 amber）：「工程实战」。
- 4 个步骤卡横排（01 开发规范 02 企业分层 03 Maven 坐标 04 项目实例），编号大字 + 标题 + 一句话；第 4 张放大为 **项目 spotlight 宽卡**：封面式布局，写明「全栈 Task Board · 13 篇 · 含 Spring 启动/Bean/请求生命周期」+ 3 个亮点 bullet + 「进入项目」。
- 项目 spotlight 里要有直接指向 `project-lifecycle` 的链接（文案：Spring 生命周期全景）。

### Z4 面试冲刺（第三区块，紧凑、浅紫底、两列）
- 两个横向条目：Spring 面经（12）/ Java 面经（14），只放标题、一句说明、数量、箭头；不要大卡片，和上下游形成节奏差。

### Z5 速查工具（工具区，灰底、4 列小卡）
- 注解速查 / SQL 速查 / 常用 API / 命令速查 四张小卡：图标 + 名称 + 条数 + 一句用途，卡片更小、更灰、无大标题，顶部 `zone-head` 标题用「速查工具」+ 说明「写代码时随手查」。

### Z6 信任条
保留现有 trust banner（更新数字即可）。

> 首页不允许出现“6 个等大入口卡”这种旧结构；所有计数从 `topics.js`/数据文件动态计算。

## 6. 专题总览页 `/topics`（第 3、6、7 点）

三条线视觉必须不同：
1. **Spring 知识主线**（置顶、浅绿带）：模块 pipeline 横条（Core→Boot→MVC→Cloud→Security→Data，可点击）+ 6 个模块大卡（每卡 3 条文章预览 + 篇数），这是页面主体。
2. **工程实战**：编号步骤条 01–04 + 项目实例 spotlight 宽卡（13 篇，突出生命周期篇）。
3. **面试**：紧凑两列条目（Spring 12 / Java 14），弱化处理。
保留旧页面里的“边界说明”（几条线各自解决什么问题），但样式改成脚注式说明块，别再和卡片一样大。

## 7. 文章详情 / 列表 / 知识库（第 4、5 点）

### 7.1 TopicDetailView
- 面包屑 + 标题 + meta 条（level 徽标、阅读分钟、tags、所属模块色点）。
- 正文排版增强：正文最大宽 820px、行高 1.85、`h2` 左侧 3px 类型色竖条、代码块圆角与滚动条、表格斑马纹；保持 markdown 渲染管线（marked + DOMPurify）。
- **新增「关联知识」区**（`RelatedKnowledge.vue`）：位于正文之后、上一篇/下一篇之前。数据来自 `article.related`（格式见 §8），渲染成 2 列小卡：类型色点 + 模块名 + 标题 + 一句 summary + 箭头。最多显示 6 条。无 related 时不渲染。
- **新增「本章速查」小条**（可选但推荐）：若文章 tags 命中注解/命令搜索，给出「去注解速查搜 X」链接；不命中则不显示。
- 右侧 TocPanel 保留；≤1179 折叠。

### 7.2 TopicListView
- 顶部：模块名 + 类型色 + 篇数 + 一句话模块职责 + 「模块知识地图」小进度条（已读无状态，只显示顺序编号）。
- 列表行：编号 01/02… + 标题 + summary + level/分钟；hover 左移 2px + 类型色左边条；不要都长一样，隔行浅底。

### 7.3 KnowledgeDetailView
- 同样加「相关专题」区：从 `src/data/related-knowledge.js`（UI-C 建）按 `knowledge id` 映射到专题文章（格式 `topic/articleId`），复用 `RelatedKnowledge.vue`。示例映射：
  - `ioc-and-di` → `spring-core/spring-ioc-di`、`spring-core/spring-bean-lifecycle`
  - `bean-lifecycle` → `spring-core/spring-bean-lifecycle`、`project/project-lifecycle`
  - `circular-dependency` → `spring-core/spring-circular-dependency`
  - `aop-proxy` → `spring-core/spring-aop`、`spring-core/spring-transaction`
  - `mvc-request-flow` → `spring-mvc/spring-mvc-request-flow`、`project/project-controller`、`project/project-lifecycle`
  - `global-exception` → `spring-mvc/spring-mvc-exception`
  - `transaction-failure` → `spring-core/spring-transaction`、`spring-data/spring-data-transaction-propagation`
  - `jpa-vs-mybatis` → `spring-data/spring-data-jpa-basics`、`spring-data/spring-data-mybatis`
  - `validation-in-practice` → `spring-mvc/spring-mvc-validation`
  - `auto-configuration` → `spring-boot/spring-boot-auto-config`、`spring-boot/spring-boot-conditional`
  - `startup-flow` → `spring-boot/spring-boot-startup`、`spring-core/spring-container-refresh`、`project/project-lifecycle`
  - `config-priority` → `spring-boot/spring-boot-config-binding`
  - `interceptor-filter-aop` → `spring-mvc/spring-mvc-interceptor-filter`
  - `async-threadpool` → `interview/interview-async-threadpool`
  - `packaging-deploy` → `project/project-deploy`
  - `actuator-monitoring` → `spring-boot/spring-boot-actuator`
  - `redis-basics` / `redis-data-types` → `spring-data/spring-data-redis`
  - `redis-cache-problems` / `redis-expiration-eviction` → `spring-data/spring-data-cache`
  - `scheduled-tasks` → `spring-boot/spring-boot-startup`
  - 未列出的 id 不显示即可（缺失映射 = 不渲染）。

## 8. `related` 数据契约（Lead 在 loader 里实现，UI-C 消费）

- Spring md 的 frontmatter 增加一行内联数组：
  `related: [spring-boot/spring-boot-startup, spring-core/spring-bean-lifecycle, project/project-lifecycle]`
- 项目 JSON 条目增加 `"related": ["spring-core/spring-bean-lifecycle", ...]`。
- 引用格式：`<topicId>/<articleId>`，topicId ∈ {spring-core, spring-boot, spring-mvc, spring-cloud, spring-security, spring-data, project, conventions, layers, interview, java}；也允许 `knowledge/<knowledgeId>`。
- 上限 6 条；**不能引用自己**；不能引用不存在的 id（Lead 的校验器会检查）。
- 只写在确实相关的两三条上，不要机器式全连。

## 9. 内容规范

### 9.1 项目实例（Content-A，13 篇）

- 12 篇扩写：正文汉字 900–2400（校验器上限同步放宽），代码围栏 ≥5 段（每篇），代码行占比 ≥35%，H2 固定 4 个不变（这一章做什么 / 代码怎么写 / 怎么验证 / 常见坑），开头保留 2–4 句导语。
- 扩写重点（用户要“细节一点”）：每一章补「真实文件路径 + 关键代码 + 为什么这么写 + 验证命令/预期输出 + 坑的具体报错」。代码尽量逐字引用 `examples/task-board` 源码（校验器会对齐）。
- 新增第 13 篇 `project-lifecycle`（放 topics-project-b.json，`project-` 前缀）：标题「项目里的 Spring 生命周期全景」，内容把生命周期落到真实文件：
  1. 启动阶段：`TaskBoardApplication.java` → `SpringApplication.run` → `ApplicationContext.refresh()` 12 步 → `SecurityConfig` 的 `securityFilterChain` / `JwtTokenService` / DataSource / Flyway / BeanPostProcessor 顺序；
  2. Bean 生命周期：构造 → 依赖注入 → `@PostConstruct` → `BeanPostProcessor`（AOP 代理生成）→ `InitializingBean` → 使用；
  3. 请求生命周期：`SecurityFilterChain` → `DispatcherServlet` → `HandlerInterceptor` → AOP 事务代理 → `Controller` → `Service` → `Repository` → `@ControllerAdvice` 异常出口；
  4. 关闭：`@PreDestroy`、优雅停机、连接池关闭；
  5. 验证方式（actuator、日志、`curl`、`mvn test`）+ 常见坑（循环依赖、`@Async` 失效、事务自调用、Filter 抛异常）。
- 12 篇旧文各加 2–3 条 related（例如 overview↔lifecycle、auth↔security-jwt、controller↔mvc-request-flow、test↔spring-boot-actuator 等）。

### 9.2 Spring 原理（Content-B/C/D，36 篇）

- 旧 30 篇扩写：正文汉字 900–2200（上限放宽），保留 4 个固定 H2；「展开讲」必须写清：机制/时序（编号步骤）、关键源码类名与方法、代码示例、和相邻模块的差异对比；「追问与加分点」至少 4 条；「别踩的坑」至少 3 条且每条带现象/原因。
- tags 可补充，sources 保持 1–3 条白名单。
- 每篇加 `related`（见 §8），至少 1 条、最多 4 条。
- 新增 6 篇（id 已加入校验器清单）：
  - spring-core：`spring-container-refresh`「refresh() 十二步做了什么」
  - spring-boot：`spring-boot-conditional`「@Conditional 与条件装配」
  - spring-mvc：`spring-mvc-message-converter`「HttpMessageConverter 与内容协商」
  - spring-cloud：`spring-cloud-load-balancer`「客户端负载均衡怎么选实例」
  - spring-security：`spring-security-cors-csrf`「CORS 与 CSRF 该怎么配」
  - spring-data：`spring-data-jdbc-template`「JdbcTemplate 与事务模板」
  - 新篇同样 4 个 H2、≥1 段可独立 `javac --release 17` 编译的 java 围栏、sources 1–3 条官方链接（`https://docs.spring.io/...` 或 `https://spring.io/...` 或 `https://github.com/spring-projects/...` 且非首页）。
- 分工：Content-B = spring-core + spring-boot（10 旧 + 2 新）；Content-C = spring-mvc + spring-cloud（11 旧 + 2 新）；Content-D = spring-security + spring-data（9 旧 + 2 新）。

### 9.3 交叉链接建议（不合并、只串联）

- 原理 ↔ 项目：`spring-core/spring-bean-lifecycle` ↔ `project/project-lifecycle`；`spring-boot/spring-boot-startup` ↔ `project/project-lifecycle`；`spring-mvc/spring-mvc-request-flow` ↔ `project/project-controller`；`spring-security/spring-security-jwt` ↔ `project/project-auth`；`spring-data/spring-data-transaction-propagation` ↔ `project/project-service`；`spring-boot/spring-boot-config-binding` ↔ `project/project-deploy`。
- 原理 ↔ 面经：每篇 spring md 至少链 1 条 `interview/...`。
- 原理 ↔ 知识库：用 `knowledge/<id>` 链 0–1 条（可选）。

## 10. 校验器 / 文档同步（Lead 负责）

- `scripts/check-spring-md.mjs`：EXPECTED 各 +1 新 id（共 36）；正文汉字上限 1400 → 2200；`related` 校验（格式、存在性、非自身、≤6）。
- `scripts/check-project-draft.mjs`：FILES 条目 +1（b 文件 7 篇）、合计 13；正文汉字上限 1800 → 2600；`related` 校验。
- `scripts/validate-topics.mjs`：project 篇数/清单同步 13，spring 篇数从 30 → 36 的展示口径检查（如脚本里有硬编码处）。
- `docs/SPRING-MD-SPEC.md` / `docs/PROJECT-SPEC.md`：篇目清单、数量、related 字段说明。
- `scripts/render-check.mjs`：如断言依赖旧结构，需同步（Lead 收口时处理）。

## 11. 验收清单（Lead 收口）

1. `node scripts/check-spring-md.mjs --strict` 通过（36 篇）。
2. `node scripts/check-project-draft.mjs src/data/topics-project-a.json src/data/topics-project-b.json --all` 通过（13 篇）。
3. `node scripts/validate-topics.mjs` 通过（无重复 id、无结构错误）。
4. `npm run build` 成功，产物无警告级错误。
5. 5199 dev / 4173 preview 上跑 `tmp/verify-*.mjs`：无 console error、无横向溢出、导航对齐、首页 5 区块、`/topics` 三种区块、详情页关联区存在且链接可跳转、13/36 数字展示正确。
6. 1950/1440/1280/1100/1024/768/390 七档宽度全部无错位。
7. `README.md` / 关于页数字更新（篇数口径）。

## 12. 协作规则

- 只改自己名下的文件；跨文件需求先消息 Lead。
- 写代码前先 `read` 目标文件；不要用 `cat`。
- 完成一个文件就跑一次相关校验（内容同学：`node scripts/check-*.mjs`；UI 同学：`node tmp/verify-*.mjs`）。
- 遇到校验器硬性约束（汉字数、标题长度、白名单域名）先查 `docs/*-SPEC.md`，不要擅自放宽（Lead 统一改）。
- 完成后向 Lead 报告：改了哪些文件、跑了哪些命令、结果如何、遗留风险。