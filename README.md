# Spring 全家桶、注解、SQL、Redis、常用类与方法、命令与知识体系速查

一个用 Vue 3 写的纯静态速查站：Spring Boot 注解与原理用尽量说人话的方式讲清楚；SQL / MySQL 常用语句按场景分成七组；ResponseEntity、ProblemDetail、RestClient 这类常用类与方法按类成册；Linux、Git 与 cURL 命令分成三个独立模块；知识体系分成四条线——工程实战（开发规范、Spring 项目结构、现代企业分层、Maven 坐标、全栈项目实例、Docker 容器化）、Spring 全家桶（Core / Boot / MVC / Cloud / Security / Data，正文用 Markdown 承载）、Java 核心（语言、集合、泛型、Stream、异常、时间金额、IO/NIO、并发、反射、JVM、新特性和密码学，正文用 Markdown 承载）与求职面试（Spring 面经、Java 面经），不再平铺混排；另有一组 Redis 知识文章，从数据类型一路讲到缓存三问与集群。仓库里另附一套真实可编译运行的全栈示例工程 `examples/task-board/`（Spring Boot 3 + Vue 3 + Docker Compose），专讲一个 Web 项目从需求到上线的完整写法。

所有注解的包名、属性、默认值都对照真实依赖（Spring Boot 3.5.16 / Spring Framework 6.2.19）反射提取的索引核对过；SQL 语法的说法以 MySQL 8.0 官方手册为准，示例在真实 MySQL 实例上执行过；命令的选项与示例对照官方 man / git 文档；Maven 坐标逐个在 Maven Central 验证过，不是凭印象写的。项目实例分块对应的 `examples/task-board/` 是一套全栈工程：Spring Boot 后端（42 个测试全绿，H2 与真实 MySQL 8.0 双环境各 66 项 curl 断言通过）加 Vue 3 前端（真实 Chrome 端到端 21/21），Docker Compose 三服务一键启动（本机无 Docker，compose 仅做静态校验，已在证据文档中如实标注）。

## v5 改版速览（Spring 全家桶 36 篇重写）

- 按“不要纯 Java、配置要讲全、每个知识点给示例、底层只讲用途”的口径把 36 篇 Markdown 全部重写：删掉“用纯 JDK 模拟”的演示类，示例改为 Spring 真实写法（`@Configuration`/`@Bean`/`SecurityFilterChain`/`@Transactional`/`@FeignClient` 等），并逐行加中文注释说明这行在干嘛。
- 固定六段结构：一句话答案 → 配置清单 → 用法与示例 → 底层它是干嘛的 → 追问与加分点 → 别踩的坑。
- “配置清单”统一改成四列表格（配置项 | 默认值 | 作用 | 备注），每篇至少 8 行；Actuator 一篇拆成“25 个内置端点逐端点表 + 全局配置表”两张表，暴露/访问/开关/脱敏/缓存/探针逐个写清。
- “用法与示例”按知识点分节，每个知识点先讲一句再给一段带注释的代码/配置示例；“底层它是干嘛的”只回答它在链路里负责什么，不放代码。
- 校验器同步重写：取消 `javac` 编译（Spring 依赖不在 classpath，编不过的真实写法没法进 CI），改为结构、配置表、注释行、属性名白名单校验——`spring.*`/`management.*` 配置项要能在 Spring Boot 3.5 官方属性附录里查到，第三方前缀按各自官方文档核对。
- 契约文档 `docs/SPRING-MD-SPEC.md` 同步升级为 v5，含 36 篇逐篇“必须覆盖”的配置项清单。

## v6 新增：Docker 知识线（11 篇）

- 工程实战从 4 站扩成 5 站，新增「Docker 容器化」专题：镜像、容器与仓库，Dockerfile 指令，构建缓存与多阶段构建，容器网络，数据持久化，Compose 编排，资源限制与健康检查，容器安全，镜像仓库与 CI，Spring Boot 应用容器化，Docker 排障。
- 沿用 v5 的六段结构（一句话答案 → 配置清单 → 用法与示例 → 底层它是干嘛的 → 追问与加分点 → 别踩的坑）；「配置清单」四列表格逐条写 Dockerfile 指令 / `docker` 子命令 / CLI 参数 / Compose 键 / daemon.json 键 / 环境变量，每个知识点配一段带中文注释、能照着敲的示例。
- 新增 `scripts/check-docker-md.mjs`：校验结构、字数、配置清单、注释行、Dockerfile 必须 `FROM`、Compose 文件不许写已废弃的 `version:`、bash 示例里的 `docker` 子命令拼写、只允许在 Spring Boot 容器化篇出现 `org.springframework` 示例等；契约见 `docs/DOCKER-MD-SPEC.md`。
- 首页与专题页的工程实战路径从 01 → 04 调整为 01 → 05（开发规范 → 企业分层 → Maven 坐标 → 项目实例 → Docker 容器化），Docker 作为交付前的最后一站；新增 `npm run validate:docker`。

## v7 新增：Spring 项目结构专题（6 篇）

- 工程实战从 5 站扩成 6 站，新增「Spring 项目结构」专题，排在「开发规范」之后：根包/启动类与扫描范围、controller/service/repository 各放什么、DTO/VO/Entity/PO 分别放哪个包、config/exception/util 横切包、按功能还是按层分包、多模块工程的模块划分与依赖方向。
- 每篇固定三节：目录结构（```text 目录树）→ 每个包放什么（逐包写「放什么/不放什么/为什么」，配带 `package` 声明的 Java 示例）→ 常见错放与检查清单（错放反例 + `- [ ]` 自查项）。
- 工程实战路径从 01 → 05 调整为 01 → 06（开发规范 → 项目结构 → 企业分层 → Maven 坐标 → 项目实例 → Docker 容器化），首页与专题页的步骤条同步改成 6 列；契约写进 `docs/TOPIC-SPEC.md` §3.6，校验仍走 `node scripts/validate-topics.mjs`（新增目录树围栏、`package` 声明围栏与检查清单条数校验）。

## v8 新增：Java 核心知识线（11 篇）

- 新增第四条知识线「Java 核心」（入口 `/topics/java-core`，11 篇 Markdown）：类型与字符串、集合、泛型、Stream、异常、时间与金额、IO/NIO、并发、反射、JVM、Java 8–21 新特性。定位是「代码怎么写、API 怎么选、参数怎么配、坑怎么躲」，机制细节一句带过并链到既有的 Java 面经，两条线不重复。
- 沿用 Spring v5 的口径，但换成 Java 的落点：一句话答案 → 关键点清单 → 用法与示例 → 底层它是干嘛的 → 追问与加分点 → 别踩的坑；「关键点清单」四列表格逐行写真实 JDK 类 / 方法 / 关键字 / JVM 参数，每个知识点配一段带中文注释、用真实 JDK API 的示例（禁 `XxxDemo` 演示类、禁「纯 JDK 模拟」）。
- 新增 `scripts/check-java-md.mjs`：校验六段结构、字数、关键点表格、每个围栏的注释行数、java 示例必须是真实 JDK API、`main` 最多 1 个、来源域名白名单（docs.oracle.com / openjdk.org / dev.java / inside.java / jcp.org）与篇目清单；契约见 `docs/JAVA-MD-SPEC.md`。
- 顶部导航从四组扩成五组（Spring 体系 → Java 核心 → 工程实战 → 求职面试 → 速查），首页与专题页新增 Java 核心区块（3 列小卡），侧栏同步加「Java 核心」段；新增 `npm run validate:java`。
- 上线后规模从 117 篇扩到 128 篇（Spring 36 + Docker 11 + 项目结构 6 + Java 核心 11 + 其他 64 篇 JSON 专题）。

## 当前新增：Java 加密场景与原理

Java 核心线现有 12 篇；新增《[Java 加密怎么选：密码、数据、签名与传输](src/content/java-core/java-cryptography.md)》，覆盖密码慢哈希、AES-GCM、HMAC、数字签名、TLS 与密钥轮换。四段 JDK 示例已用 `javac --release 17` 编译并执行；生产环境仍须通过密钥管理系统配置、测试和威胁建模。

## v4 改版速览

- 首页改成有主次的五层分区，而不是六块内容平铺：Hero（左介绍 + 右 Spring 六模块小地图）→ **Spring 主线**（浅绿整列、2 列大卡，全站最大板块）→ 工程实战（四步编号路径 + 项目实例宽卡，含《项目里的 Spring 生命周期全景》直达）→ 求职面试（紧凑色带）→ 速查工具（灰底小卡：注解 / SQL / 命令 / 常用类）→ 数据信任条。四类知识各有类型色（Spring 绿、实战暖橙、面试紫、速查蓝），卡片尺寸与字号分级，避免一屏一屏长得一样。
- 顶部导航改 4 组下拉：Spring 体系 / 工程实战 / 求职面试 / 速查，品牌区固定宽度、导航等分铺满、搜索与收藏/主题右对齐；1100–1279px 搜索收成图标，≤1099px 仍是汉堡抽屉。左侧导航同步四段折叠，Spring 段默认展开。
- 详情页新增「关联知识」：每篇专题带 1–3 条 `related`（跨专题或指向知识库），正文底部渲染为卡片；知识库文章反向出「相关专题」。关联只在导航上串联，各专题仍是独立成篇，不做合并。
- Spring 全家桶 30 → **36 篇**（每模块补 1 篇：容器刷新、@Conditional、HttpMessageConverter、LoadBalancer、CORS/CSRF、JdbcTemplate），项目实例 12 → **13 篇**（新增生命周期全景，旧文补代码与验证细节）。
- 设计与验收细节见 `docs/DESIGN-V4.md` 与 `docs/QA-V4-REPORT.md`。

## 本地运行

```bash
npm install
npm run dev        # 开发模式，默认 http://127.0.0.1:5173
```

```bash
npm run build      # 产物输出到 dist/
npx vite preview --port 4173 --host 127.0.0.1   # 预览构建结果
```

`dist/` 是纯静态文件（`base: './'` + hash 路由），直接双击 `dist/index.html` 也能打开；部署到任意静态托管（Nginx、GitHub Pages、对象存储、子路径）都不需要额外配置 rewrite。

## 界面与响应式

同一套页面按屏幕宽度分三档排版，而不是只做等比缩放：

- 桌面（≥1180px）：左侧常驻导航条、正文按 880/1080 两档宽度、详情页右侧 sticky 目录、卡片 2–3 列；
- 平板（761–1179px）：导航收成抽屉（顶栏菜单按钮 + 遮罩 + 抽屉内关闭按钮，支持 Esc），详情页目录折叠成正文顶部的「本页目录」卡片；
- 手机（≤760px）：单列卡片、顶栏图标化搜索、主要按钮 44px 触控目标、代码块与表格在自身容器内横向滚动、目录折叠、页脚堆叠。

排版断点集中在 `src/styles/main.css` 末尾的「响应式排版 v2」一节；抽屉的滚动锁、Esc 关闭与目录折叠逻辑在 `src/App.vue`、`src/components/TocPanel.vue`。

## 内容规模

- 注解卡片：核心容器、AOP、Web/REST、参数校验、数据访问、异步定时、Spring Boot、测试、安全、JSON 序列化共 10 个分类（安全 14 条含 @PreFilter/@PostFilter/@CurrentSecurityContext 等，JSON 序列化 14 条 Jackson 注解含 @JsonProperty/@JsonInclude/@JsonView 等），每条包含一句话讲清、关键点、真实属性表、示例、坑与官方链接
- 知识文章：IoC/Bean 生命周期/AOP/循环依赖、MVC 请求流程/全局异常、事务/JPA vs MyBatis、自动配置/启动流程/配置优先级、异步线程池/定时任务/打包部署/日志、Actuator、版本升级；另有 10 篇 Redis 知识文章（入口 `/knowledge?category=redis`）：数据类型、持久化、过期与内存淘汰、缓存穿透/击穿/雪崩、分布式锁、主从/哨兵/集群、Spring Data Redis、发布订阅与 Stream、运维排查
- SQL 速查（入口 `/sql`）：7 个模块 —— 查询基础、增删改、建表改表、索引与执行计划、事务与锁、函数与窗口、MySQL 运维；每条有语法、关键点、2–4 个示例、坑与 MySQL 8.0 手册链接
- 命令速查：Linux（文件/文本/权限/进程/网络/磁盘 6 组）与 Git（配置/基础/分支/远程/撤销/历史 6 组）两个独立入口，互不混排
- 常用类与方法（入口 `/methods`）：24 个日常要 import 的 Spring 类，按 Web/HTTP 客户端/数据访问/容器/校验/测试/工具七组；每个类写清方法签名（javap 对照 Boot 3.5.16 的 class 文件）、可编译示例、坑与 Javadoc 出处
- 知识体系专题（入口 `/topics`，四条线十五个独立分块）：
  - 工程实战线：
    - 开发规范（10 篇）：包结构、构造器注入、配置、REST、DTO 校验、异常、事务、日志、测试、依赖管理
    - Spring 项目结构（6 篇，入口 `/topics/structure`）：根包/启动类与扫描范围、controller/service/repository 各放什么、DTO/VO/Entity/PO 分家、config/exception/util 横切包、按功能还是按层分包、多模块工程
    - 现代企业分层（9 篇）：Controller / Service / Repository / DTO 转换 / 异常与错误码 / 事务边界 / common 模块 / 模块化
    - 常用 Maven 坐标（6 篇）：Web、数据访问、安全、测试、监控运维、Lombok/MapStruct，附 BOM 管理与非 BOM 版本说明
    - 全栈项目实例（13 篇）：全景、骨架、数据库/Flyway、Security+JWT、实体与 DTO、仓储、服务与事务、接口与错误、前端工程、看板页联调、测试矩阵、部署上线、Spring 生命周期全景；代码取自 `examples/task-board/` 后端 + 前端 + Compose
    - Docker 容器化（11 篇，入口 `/topics/docker`）：镜像/容器/仓库、Dockerfile 指令、构建缓存与多阶段构建、容器网络、数据持久化、Compose 编排、资源限制与健康检查、容器安全、镜像仓库与 CI、Spring Boot 应用容器化、Docker 排障
  - Spring 全家桶线（入口 `/topics/spring-core` 起，37 篇 Markdown，原 36 篇按 v5“配置清单 + 带注释示例”重写，另补 Spring 加密专题）：
    - Spring Core（6 篇）：IoC/DI、Bean 生命周期、AOP 代理、循环依赖、事务机制、容器刷新 refresh
    - Spring Boot（6 篇）：自动配置、Starter、配置绑定、启动流程、Actuator、条件装配 @Conditional
    - Spring MVC（6 篇）：请求链路、参数绑定、统一异常、Interceptor 与 Filter、参数校验、消息转换与内容协商
    - Spring Cloud（7 篇）：注册发现、配置中心、OpenFeign、Gateway、熔断限流、分布式事务、客户端负载均衡
    - Spring Security（6 篇）：过滤器链、认证授权、JWT、OAuth2/PKCE、CORS 与 CSRF、Spring 下的密码存储与数据加密
    - Spring Data（6 篇）：JPA、MyBatis、事务传播、Redis、Spring Cache、JdbcTemplate
  - Java 核心线（入口 `/topics/java-core`，12 篇 Markdown，统一按「关键点清单 + 带注释示例」写）：
    - Java 基础与安全（12 篇）：类型与字符串、集合、泛型、Stream、异常、时间与金额、IO/NIO、并发、反射、JVM、Java 8–21 新特性、密码学与加密实战
  - 求职面试线：
    - 面试高频题（Spring 面经，12 篇）：自动配置、Bean 生命周期、循环依赖、AOP、事务失效、MVC 流程、starter、配置优先级、作用域、过滤器/拦截器、异步线程池、优雅停机
    - Java 面经（14 篇）：重载重写、equals/hashCode、字符串常量池、泛型擦除、ArrayList/LinkedList、HashMap、ConcurrentHashMap、线程池、synchronized/volatile、CAS/AQS、ThreadLocal、JVM 内存、类加载、GC；每篇附可 `javac --release 17` 编译的代码片段与 Java SE 17 官方来源
- 当前规模：**164 条注解 + 31 篇知识文章（含 10 篇 Redis、1 篇跨域 CORS）+ 70 条 SQL 语句 + 24 个常用类与方法 + 105 条命令（Linux 49 / Git 30 / cURL 26）+ 130 篇知识体系专题（Spring 全家桶 37 篇 Markdown + Docker 11 篇 Markdown + Java 核心 12 篇 Markdown + Spring 项目结构 6 篇 + 规范/分层/坐标/项目实例/面经等 64 篇 JSON 专题）**，另有 1 套全栈可运行示例工程 `examples/task-board/`（后端 42 个测试 + 前端构建 + Compose 三服务）
- 核查结论：注解模块自动审计 0 错误 / 0 存疑，人工抽查 45.1%（74/164），215 个官方链接全部 HTTP 200；命令模块自动审计 0 错误，79/79 通读 + 58 条深度核对，4 条事实错误已修；专题模块自动审计 0 错误，前四个分块 66/66 来源链接 200、30/30 Maven 坐标存在，人工抽查 43.2%；工程实战与求职面试六个分块共 143 条来源（124 个唯一 URL），Java 面经 39 条（38 个唯一）经独立 QA 逐条对照 Java SE 17 官方文档、链接全部 200、14 段代码围栏 `javac --release 17` 全部编译通过，P1/P2 问题已修（见 `docs/JAVA-QA-REPORT.md`），其余分块按 `docs/TOPIC-QA-REPORT.md` 与 `docs/PROJECT-QA-V2-REPORT.md` 复核；Spring 全家桶 36 篇 Markdown 按 v5 契约自动校验 0 错误（六段结构 / 配置清单四列表格 / 每个知识点带中文注释的示例 / `spring.*` 与 `management.*` 配置项对照 Boot 3.5 官方属性附录）；原有 30 篇经独立事实核查（16 项问题已全部修复，见 `docs/SPRING-QA-REPORT.md`），v4 新增的 6 篇按同一口径自校；项目实例（全栈 13 篇 + `examples/task-board/`）按 `docs/PROJECT-QA-V2-REPORT.md` 独立核查：后端 `mvn clean test` 42/42 全绿、H2 与 MySQL 双环境 66/66 curl 断言、`verify.mjs` 47 条断言 0 FAIL、前端 build 与浏览器 E2E 21/21，文章引用的工程文件与代码片段逐篇核对；常用类与方法（24 个类）以 `docs/METHOD-QA-REPORT.md` 为准：首轮独立 QA 指出 2 处签名、3 处废弃 API 与若干坑文案问题，数据已按报告修订；复审用 `javap` 逐条复核签名与废弃标注（`ResponseEntity.BodyBuilder.body(T)` → `ResponseEntity<T>`、`JpaSpecificationExecutor.findAll(Specification, Pageable)` → `Page<T>`），结论**复审通过**（0 P1，P2 全部处理，残留 P3 文案建议见报告 §7.5），`validate-methods` 0 错误、`compile-examples` 24/24、全站渲染 424 页 0 问题；SQL 模块以 `docs/SQL-QA-REPORT.md` 与 `tools/sql-audit/report.json` 为准（自动审计 + 真实 MySQL 执行 + 人工抽查）；Redis 知识（10 篇）以 `docs/REDIS-QA-REPORT.md` 与 `tools/redis-audit/report.json` 为准（结构/字数/来源白名单自动审计 + 人工逐条对照 redis.io 官方文档）。详见 `docs/QA-REPORT.md`、`docs/COMMAND-QA-REPORT.md`、`docs/TOPIC-QA-REPORT.md`、`docs/JAVA-QA-REPORT.md`、`docs/SPRING-QA-REPORT.md`、`docs/PROJECT-QA-REPORT.md`、`docs/PROJECT-QA-V2-REPORT.md`、`docs/SQL-QA-REPORT.md`、`docs/REDIS-QA-REPORT.md`

## 数据从哪来、怎么保证不瞎写

```
tools/annotation-audit/     # 反射提取真实注解索引（仅用于注解模块）
├── pom.xml                 # 拉取 Boot 3.5.16 的真实依赖 jar
├── AnnotationIndex.java    # 扫描 jar 里所有注解，输出 target/retention/属性/默认值
├── lib/                    # 115 个依赖 jar
└── index/annotations.txt   # 1109 条真实注解，数据编写的唯一事实来源

examples/task-board/        # 第五分块配套的全栈示例工程（独立可运行）
├── backend/                # Spring Boot 3.5.16 / Java 17：Security/JWT、Flyway、四域 API、42 个测试
├── frontend/               # Vue 3 + Vite：登录/看板/详情/评论/附件，纯手写 CSS
├── docker-compose.yml      # mysql 8.0 + backend + frontend 三服务
├── .env.example            # compose 变量模板
└── README.md               # 两种跑法、账号、端口、API 一览、排障

tools/project-example/verify.mjs  # 全栈端到端验证：mvn clean package + 启动 jar + 47 条 HTTP 断言 + 前端产物检查
tools/project-example/check-compose.mjs  # compose 静态校验（无 Docker 时复跑）
```

约束分别写在 `docs/CONTENT-SPEC.md`（注解/知识）、`docs/COMMAND-SPEC.md`（Linux/Git）、`docs/TOPIC-SPEC.md`（工程实战与求职面试七个专题，含 Java 面经与项目结构契约）、`docs/SPRING-MD-SPEC.md`（Spring 全家桶 36 篇 Markdown 契约）、`docs/DOCKER-MD-SPEC.md`（Docker 11 篇 Markdown 契约）、`docs/JAVA-MD-SPEC.md`（Java 核心 11 篇 Markdown 契约）、`docs/PROJECT-SPEC.md`（全栈项目实例分块 + 示例工程契约）、`docs/SQL-SPEC.md`（SQL/MySQL）与 `docs/REDIS-SPEC.md`（Redis 知识）：属性必须真实存在、包名必须可查、示例不发明 API、语法规格对官方手册、版本差异必须有官方依据、来源只允许官方文档域名。

校验命令：

```bash
npm run validate                    # 注解：结构 + 包名/属性/默认值对照真实索引 + 长度/来源白名单
node tools/audit.mjs                # 注解独立审计：示例注解、@Target 用法、链接、重复条目
node scripts/validate-commands.mjs  # 命令：模块归属/数量、真实选项格式、示例、两模块互不污染
node scripts/validate-topics.mjs    # 专题：工程实战/面经七块结构/小节/字数/来源白名单/跨块污染
node scripts/check-spring-md.mjs --strict  # Spring 全家桶 36 篇 Markdown：frontmatter/六小节/字数/配置清单表格/带注释示例/属性名对照官方附录/来源白名单/篇目清单/related 关联
node scripts/check-docker-md.mjs --strict  # Docker 11 篇 Markdown：frontmatter/六小节/字数/配置清单/Dockerfile 与 Compose 合法性/带注释示例/来源白名单/篇目清单/related
node scripts/check-java-md.mjs --strict  # Java 核心 12 篇 Markdown：六段结构/字数/关键点表格/带注释示例/真实 JDK API/来源白名单/篇目清单/related
node scripts/check-java-draft.mjs   # Java 面经：每段 ```java 围栏用 javac --release 17 真编译
node scripts/validate-topics.mjs --check-coords  # 额外实测 Maven 坐标存在
node scripts/check-project-draft.mjs src/data/topics-project-a.json src/data/topics-project-b.json --all  # 项目实例两文件草稿自查（13 篇）
node tools/project-example/verify.mjs  # 全栈示例工程端到端验证：构建 + 启动 jar + 47 条 http 断言 + 前端产物检查
node tools/project-example/check-compose.mjs  # compose 静态校验（零依赖；无 Docker 时验证三服务/端口/healthcheck/变量）
node scripts/validate-sql.mjs       # SQL：七模块条数/id/语法首词/示例/破坏性语句/来源域名
node scripts/validate-redis.mjs     # Redis 知识：5+5 篇结构/固定四小节/字数/来源白名单/跨文件 id
node scripts/validate-redis.mjs --check-links    # 额外逐个检查 redis.io / github 来源链接
node scripts/validate-methods.mjs   # 常用类与方法：24 个类的 id/fqcn/methods 覆盖/示例/来源白名单
node scripts/validate-sql.mjs --check-links      # 额外逐个检查 MySQL 手册链接
npm run render-check                # 无头 Chrome 打开构建产物，查控制台错误和手机横向溢出
node scripts/render-check.mjs --all # 额外把所有注解/文章/命令/专题/SQL 详情页扫一遍
```

`npm run audit:summary` 会从真实 JSON 现场统计数量，生成 `src/data/audit-summary.json`，供「关于」页展示核查数据，避免页面出现手填的假数字。

## 目录结构

```
src/
├── components/     # 顶栏、侧栏、搜索弹层、代码块、卡片、目录
├── composables/    # 主题、收藏、搜索（Fuse.js）
├── data/           # 内容 JSON（按作者拆分）+ 分类定义 + 聚合入口
├── router/         # hash 路由
├── styles/         # 设计 token、明暗主题、全部样式
├── utils/          # highlight.js 封装
└── views/          # 首页、注解、知识、SQL、命令、专题、收藏、关于、404
docs/
├── CONTENT-SPEC.md       # 注解 + 知识文章的内容规范（作者契约）
├── COMMAND-SPEC.md       # Linux / Git 命令模块的内容规范（作者契约）
├── TOPIC-SPEC.md         # 工程实战 + 求职面试七个专题的内容规范（作者契约）
├── SPRING-MD-SPEC.md     # Spring 全家桶 36 篇 Markdown 的内容规范（作者契约）
├── DOCKER-MD-SPEC.md     # Docker 11 篇 Markdown 的内容规范（作者契约）
├── JAVA-MD-SPEC.md       # Java 核心 12 篇 Markdown 的内容规范（作者契约）
├── DOCKER-MD-V6-REPORT.md # Docker 知识线 v6 的交付报告与验收记录
├── STRUCTURE-TOPIC-V7-REPORT.md # Spring 项目结构专题 v7 的交付报告与验收记录
├── JAVA-V8-REPORT.md     # Java 核心知识线 v8 的交付报告与验收记录
├── PROJECT-SPEC.md       # 全栈项目实例分块 + examples/task-board 的契约与验收口径
├── METHOD-SPEC.md        # 常用类与方法模块的内容规范（作者契约）
├── SQL-SPEC.md           # SQL / MySQL 语句模块的内容规范（作者契约）
├── REDIS-SPEC.md         # Redis 知识模块的内容规范（作者契约）
├── QA-REPORT.md          # 注解与知识的独立核查报告
├── COMMAND-QA-REPORT.md  # 命令模块的独立核查报告
├── TOPIC-QA-REPORT.md    # 实战专题的独立核查报告
├── JAVA-QA-REPORT.md     # Java 面经 14 篇的独立事实核查报告
├── SPRING-QA-REPORT.md   # Spring 全家桶 30 篇的独立事实核查报告
├── PROJECT-EVIDENCE.md   # 全栈示例工程验证汇总（指向下面三份分证据）
├── PROJECT-BACKEND-EVIDENCE.md  # 后端证据（42 测试 / H2+MySQL curl 矩阵）
├── PROJECT-FRONTEND-EVIDENCE.md # 前端证据（构建输出 / 页面清单 / Chrome E2E）
├── PROJECT-DEPLOY-EVIDENCE.md   # 部署证据（compose 静态校验 / verify 实测 / Docker 缺失说明）
├── PROJECT-QA-REPORT.md  # 项目实例（10 篇时期）的独立核查报告
├── PROJECT-QA-V2-REPORT.md # 全栈项目实例 v2 的独立核查报告
├── SQL-QA-REPORT.md      # SQL 模块的独立核查报告
└── REDIS-QA-REPORT.md    # Redis 知识模块的独立核查报告
scripts/
├── validate-data.mjs        # 注解与知识数据校验
├── validate-commands.mjs    # 命令数据校验（含两模块隔离检查）
├── validate-topics.mjs      # 专题数据校验（含 Maven 坐标实测）
├── check-java-draft.mjs     # Java 面经代码围栏 javac --release 17 编译校验
├── check-spring-md.mjs      # Spring 全家桶 Markdown 契约校验（六段结构/配置清单/带注释示例/属性名对照官方附录）
├── check-docker-md.mjs      # Docker Markdown 契约校验（六段结构/配置清单/Dockerfile 与 Compose 合法性/带注释示例）
├── check-java-md.mjs        # Java 核心 Markdown 契约校验（六段结构/关键点表格/真实 JDK API/带注释示例）
├── check-project-draft.mjs  # 项目实例单文件草稿自查（writer 用）
├── validate-sql.mjs         # SQL 数据校验（含手册链接检查）
├── validate-redis.mjs       # Redis 知识校验（结构/字数/来源白名单/链接检查）
├── validate-methods.mjs     # 常用类与方法数据校验（含方法签名覆盖）
├── render-check.mjs         # 页面渲染检查
└── build-audit-summary.mjs  # 核查数据汇总
```

## 技术栈

Vue 3 + Vite + Vue Router（hash 模式）+ marked + DOMPurify + highlight.js + Fuse.js，无后端、无数据库，全部内容随构建产物打包。搜索在构建期把内容整理成轻量索引，按键查询完全在浏览器内完成（Fuse.js 懒加载，单次约 14ms）。

站点本身不依赖后端、无数据库；仓库里的 `examples/task-board/` 是工程实战线配套的全栈示例工程（Spring Boot 后端 + Vue 3 前端 + Docker Compose），不是站点运行依赖，按它自己的 README 单独启动。

## 版本口径

注解与知识文章以 **Spring Boot 3.5.x / Spring Framework 6.2.x** 为准（`jakarta.*` 命名空间，对应主流生产版本）。与 Boot 4.x 相关的差异只写官方文档能证实的部分，并在对应条目的 `versionNote` 中标注。

SQL 模块以 **MySQL 8.0 官方手册**（dev.mysql.com/doc/refman/8.0/en/）为准，示例在 MySQL 8.0.46 上执行过；MySQL 8.4 的差异只在有官方原文时写进条目的「版本提示」。

Redis 知识以 **redis.io 官方文档**（`redis.io/docs/latest/`、`redis.io/commands/`）为准，默认值取 Redis 7.4 官方 `redis.conf`；单线程、RDB/AOF、淘汰策略、16384 槽等机制都对照官方原文，缓存穿透/击穿/雪崩这类业界术语只写通用定义并挂可证的官方来源。本机没有 redis-server，命令示例未实机执行，故标注为可粘贴到 `redis-cli` 的命令而非「已跑通」。

命令模块以 **GNU/Linux man 页（man7.org）与 git-scm.com 官方文档**为准，选项表按 GNU 工具写；`sed -i`、`stat` 等 GNU/BSD 行为差异会在「容易踩的坑」里单独提示。

实战专题以 **Spring Boot 3.5 / Framework 6.2 / Jakarta EE / Maven Central** 为准：规范与面试题的说法能落到官方文档；Maven 坐标的 groupId:artifactId 逐个查 Central，BOM 管理的依赖不写版本，非 BOM 的版本必须真实存在。Java 面经以 **Java SE 17** 为准：机制先讲 JLS / JVMS 规范再讲 HotSpot 实现，来源只用 `docs.oracle.com` 的 Java SE 17 API / 规范页与 `openjdk.org` 的 JEP，每段代码围栏用 `javac --release 17` 编译通过。Spring 全家桶 36 篇 Markdown 以 **Spring Boot 3.5 / Framework 6.2 / Spring Cloud 2025.x** 为基线：机制区分「文档承诺」与「源码实现」，来源只用官方参考文档具体页（`docs.spring.io` 等），不编造类名、配置项与默认值；v5 契约进一步要求每个配置项能在官方属性附录或参考页查到、每个知识点配一段带中文注释的 Spring 示例、底层机制只讲「它是干嘛的」。

Docker 知识线以 **Docker Engine 27.x / Compose v2 / BuildKit** 为基线：命令、选项与默认值对照 docs.docker.com 的 reference 页与 Compose Spec 官方页（统一 `docker compose` v2 写法，不写已废弃的 `version:`），Spring Boot 容器化部分对照 docs.spring.io 的 tools 分层镜像（`-Djarmode=tools`）说明；本机没有 Docker，命令示例标注为可粘贴执行而非「已实机跑通」。

项目实例与 `examples/task-board/` 以 **Spring Boot 3.5.16** 为父版本、**Java 17** 为编译目标（本机 JDK 25.0.2 / Maven 3.9.15 实际编译运行），后端默认 H2 内存库、`mysql` profile 指向真实 MySQL 8.0.46（3307），前端为 Vue 3.5 + Vite 7，部署为 docker compose 三服务；文章里的类名、方法签名、文件路径、接口行为都以该工程源码为准。所有数字（42 测试、66 断言、47 条 verify、21/21 E2E、build 体积）来自 `docs/PROJECT-EVIDENCE.md` 与三份分证据的真实执行记录。

常用类与方法以 **Spring Boot 3.5.16 真实依赖的 class 文件**为准：方法签名用 `javap` 逐个核对，示例在 `tools/methods-audit/` 证据工程里 `mvn compile` 通过，Javadoc 链接指向 `docs.spring.io` 的官方 API 页面。