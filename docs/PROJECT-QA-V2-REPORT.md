# 全栈 v2「项目实例」与专题两条线 · 独立 QA 报告

- 核查者：project-qa（独立核查，不参与写作与集成）
- 日期：2026-11-30
- 共享任务：task-12「全栈 v2 项目实例与两条线独立 QA」（writeScope 仅本文件）
- 仓库：`D:\windowsisland\springboot-cheatsheet`，HEAD `04eb182`（核查期间工作区 dirty，见 §7.10）
- 范围：`src/data/topics-project-a.json`（1–6 章）、`src/data/topics-project-b.json`（7–12 章）、`examples/task-board/{backend,frontend,docker-compose.yml,.env.example,README.md}`、`tools/project-example/verify.mjs`、4 份证据文档、前端两条线集成与渲染。

---

## 一、结论

**通过**（0 个 P0 / 0 个 P1 / 7 个 P2）。

硬性验收全部通过，且数字均在本轮独立复跑：49 篇结构校验 0 错误、12 篇文章 0 错误、后端 `mvn clean test` 42/42、`verify.mjs` 47 PASS/0 FAIL/1 SKIP（exit 0）、H2 与 MySQL 8.0.46 双环境 curl 矩阵各 66/66、前端 `npm run build` 成功且产物体积与证据一致、`render-check --all` 424 页 0 问题。

7 个 P2 均为**文案准确性、证据可复现性与仓库卫生**问题，不阻断发布；其中 QA-V2-01/02/03 是文章读者按文字操作会困惑的「-q 输出」与「5MB 限制位置」表述，建议下一轮修掉。Docker 未安装、JDK 17 运行未实跑两项如实列为遗留风险，不按缺陷计。

---

## 二、环境与方法

### 2.1 实测环境

| 项 | 值 |
|---|---|
| OS / Shell | Windows 11 + Git Bash（MSYS） |
| Node / npm | v20.19.0 / 10.8.2 |
| Maven | Apache Maven 3.9.15 |
| JDK | Temurin 25.0.2（仅用于运行 Maven；产物为 Java 17 字节码，`major version 61`） |
| MySQL | 8.0.46（临时实例 `127.0.0.1:3307`，root 空密码；本次新建 `taskboard_qa` 并在结束后 DROP） |
| Docker | **未安装**（`docker` 不可用，compose 只能静态核对） |
| 后端端口 | 18080（8080 被另一进程 PID 44060 占用） |
| 站点预览 | `http://127.0.0.1:4173`（已有 vite preview，核查期间保持运行、未重启） |
| 浏览器自动化 | 本机 Chrome headless + puppeteer-core |

### 2.2 方法

1. **只信自己跑出来的数字**：writer A/B、Lead、ops 的自检数字全部当作待验证声明；关键项至少跑两次（如 `verify.mjs` 内含 12 处真实 HTTP 断言，另有独立 curl 矩阵与 Puppeteer 冒烟交叉验证）。
2. 结构类：`node scripts/validate-topics.mjs`、`node scripts/check-project-draft.mjs <a> <b>`；文章元数据、围栏逐字比对、行内路径存在性用 node 脚本机械核验。
3. 工程类：`mvn clean test`、`mvn clean package`、`node tools/project-example/verify.mjs`、`backend/scripts/curl-matrix.sh`（H2 与 MySQL 各一遍）、`npm run build`（frontend）。
4. 数据类：MySQL 建干净库 `taskboard_qa` → 以 `--spring.profiles.active=mysql` 启动 jar → 核对 Flyway 迁移、表结构、种子数据、curl 矩阵、清理副作用。
5. 前端类：`node scripts/render-check.mjs --all`（全站 424 页）+ Puppeteer 定向抽查（两条线分组、搜索徽标、12 篇详情页上下篇、390px、暗色、控制台错误）。
6. 证据类：逐条对照 4 份证据文档的版本、命令、字节数、测试数、断言数；无法复现的明确标注（见 §5、§7）。
7. 全程只读工程与数据；唯一写操作是本报告（见 §8）。

---

## 三、逐项结果表

### A. 结构与学生数据

| # | 检查项 | 结果 | 证据（本轮真实执行） |
|---|---|---|---|
| A1 | `validate-topics.mjs` | ✅ 0 错误 | 5 块：conventions 10 / interview 12 / layers 9 / coordinates 6 / project 12 = **49 篇**；`✅ 校验通过：0 个错误`，EXIT 0 |
| A2 | `check-project-draft.mjs` 两文件 | ✅ 0 错误 | 条目数 12，两条线内 id 顺序与契约一致；`✅ 项目实例文章校验通过`，EXIT 0 |
| A3 | 站点 `npm run build` | ✅ | `✓ built in 3.36s`，EXIT 0（仅既有 chunk >1200 kB 警告） |
| A4 | 12 篇元数据 | ✅ | 每篇 4 个 `##`（这一章做什么/代码怎么写/怎么验证/常见坑）；开头导语 38–115 汉字（契约 20–120）；正文 CJK 506–793（契约 500–1800）；sources 各 2 条 |
| A5 | 文章围栏逐字比对 | ✅ | 12 篇共 75 个围栏：51 个非 `text` 代码围栏全部在工程源码/README 中逐字命中；24 个 `text` 为流程图/命令演示，按结构核对 |
| A6 | 行内文件路径 | ✅ 0 坏路径 | 全部反引号路径在 `examples/task-board/` 下真实存在（含 backend/frontend 两侧） |
| A7 | sources 白名单与可达性 | ✅ | project 24 个唯一 URL 全在白名单（docs.spring.io/spring.io/maven/vite/flyway/hibernate/jakarta/vuejs/docs.docker.com），逐个 `curl` 200；`docs.docker.com` 走 IPv6 会 TLS reset，`curl -4` 200（环境网络抖动，非链接失效） |

### B. 后端工程

| # | 检查项 | 结果 | 证据 |
|---|---|---|---|
| B1 | `mvn clean test` | ✅ 42/42 | `Tests run: 42, Failures: 0, Errors: 0, Skipped: 0`；6 类：Attachment 6 / Auth 7 / Comment 7 / SecurityRules 6 / TaskApi 12 / TaskRepository 4 |
| B2 | 是否有 @Disabled / 空断言 | ✅ 无 | 测试源码无 `@Disabled`、无 `assertTrue(true)` 之类的空断言；断言均检查状态码+响应体/数据库副作用 |
| B3 | `verify.mjs` | ✅ 47/0/1，exit 0 | `PASS 47 / FAIL 0 / SKIP 1`、`全部通过（exit 0）`；SKIP 为 `docker compose config`（本机无 Docker），脚本如实标注 |
| B4 | verify 覆盖的真实断言 | ✅ | 非法 sort 400（detail「不支持的排序字段: password」）、size>50 errors.size、status 非法 400、id 类型 400、筛选分页 totalElements/totalPages、PUT version 0→1、过期 version 409「任务已被他人修改，请刷新后重试」、状态机 409/合法链路、USER/ADMIN stats、403/404、评论增删、附件 49 B 下载一致、>5MB 400、删任务 204→404、frontend/dist、compose 三服务、.env 9 变量 |
| B5 | 端口清理 | ✅ | verify 结束后 18080 已释放；本轮另起的手工 jar 亦已 kill，`netstat` 无 18080 监听 |
| B6 | jar 事实 | ✅ | `backend/target/task-board-1.0.0.jar` = **69,692,449** 字节（与证据一致）；manifest `Spring-Boot-Version: 3.5.16`、`Start-Class: com.example.taskboard.TaskBoardApplication`；`javap` major 61 |
| B7 | 上传限制实现位置 | ⚠️ 文章表述有误 | 真正限制在 `AttachmentServiceImpl.java:62`（`"附件大小不能超过 5MB"`）、`GlobalExceptionHandler.java:108`（`"文件大小超过 5MB 限制"`）与 `application.yml`；Controller 无大小校验。见 QA-V2-03 |

### C. 数据库与双环境

| # | 检查项 | 结果 | 证据 |
|---|---|---|---|
| C1 | MySQL profile 启动 + Flyway | ✅ | 干净库 `taskboard_qa`；日志 `Successfully applied 2 migrations to schema taskboard_qa, now at version v2`；`/actuator/health` → 200 `{"status":"UP"}` |
| C2 | MySQL 表结构 | ✅ | `users / tasks / comments / attachments / flyway_schema_history` 五表；`flyway_schema_history` version 1(init)、2(seed) 均 `success=1` |
| C3 | MySQL curl 矩阵 | ✅ 66/66 | `TOTAL checks=66 fails=0`（`target/curl-mysql-qa.log`）；覆盖登录/建任务/筛选/状态机/评论/附件下载/清理 |
| C4 | H2 curl 矩阵 | ✅ 66/66 | `TOTAL checks=66 fails=0`（`target/curl-h2-qa.log`），与证据「双环境各 66/66」一致 |
| C5 | 种子数据 | ✅ | 2 个账号（admin ADMIN / demo USER，BCrypt `$2a$10$`）+ 6 个任务（admin 3、demo 3，状态 TODO/DOING/DONE 混合） |
| C6 | 矩阵后清理 | ✅ | 矩阵跑完 users 4（admin/demo/两个临时用户）、tasks 8、comments 0、attachments 0；`target/qa-uploads` 为空（级联清理生效） |
| C7 | 数据库收尾 | ✅ | 核查结束已 `DROP DATABASE taskboard_qa`；原有 `taskboard` 库未动 |

### D. 前端

| # | 检查项 | 结果 | 证据 |
|---|---|---|---|
| D1 | `npm run build` | ✅ | `✓ 37 modules transformed`、`✓ built in 1.20s`；`dist/index.html 0.56 kB`、`index-RVX00mWk.css 21.23 kB (gzip 5.17)`、`index-COjmt-c2.js 140.44 kB (gzip 52.01)` |
| D2 | 产物体积与证据一致 | ✅ | 文件名与字节数逐项一致；证据记录耗时 958 ms/1.48 s，属正常波动 |
| D3 | 全栈冒烟（真实浏览器） | ✅ 基本链路 | backend(H2)+frontend preview(5175)+Chrome：`/` 跳 `/login` → `demo/Demo@123` 登录 → 看板「任务看板」、统计「全部 3｜待办 1｜进行中 1｜已完成 1｜已逾期 2」、三列各 1 卡、状态按钮可用 |
| D4 | 冒烟控制台 | ⚠️ 1 个 404 | 唯一错误为 `/favicon.ico` 404（`frontend/index.html` 无 icon 声明、无 `public/`）；见 QA-V2-05 |
| D5 | preview 绑定 | ℹ️ 注意 | Vite 7 preview 默认绑定 `[::1]:5175`，`http://127.0.0.1:5175` 返回 000，需用 `http://localhost:5175`；CORS 默认只放行 `localhost:5175` |

### E. 文档站渲染与两条线

| # | 检查项 | 结果 | 证据 |
|---|---|---|---|
| E1 | `render-check --all` | ✅ 424 页 0 问题 | `共检查 424 个页面，问题 0 个`，EXIT 0；`tmp/render-report.json`（problems=[]），截图 `tmp/screens/`（465 个文件） |
| E2 | `/topics` 两条线分组 | ✅ | 标题「从「能跑」到「能上线」」；「工程实战 4 块 · 37 篇」（规范 10/分层 9/坐标 6/实例 12）+「求职面试 1 块 · 12 篇」；统计「2 条线｜5 个分块｜49 篇内容」；无「五块平铺」 |
| E3 | 搜索「任务看板」 | ✅ | 2 条结果（项目全景、服务层），行内徽标均为「实例」 |
| E4 | 12 个详情页上下篇 | ✅ 无断链 | overview→skeleton→database→auth→entity→repository→service→controller→frontend→board→test→deploy，12 页首尾正确；每页 TOC 4 条；控制台错误 0 |
| E5 | `/topics/project` 列表 | ✅ | 12 个详情链接、页面含「12 篇」 |
| E6 | About / Home | ✅ | About：「49 篇企业实战专题 / 5 块专题分块 / 1 个可运行示例工程」，正文含「全栈完整项目实例…两条线各查各的」；Home：标题「工程实战四块 + 求职面试一块」、统计「49 篇企业实战专题」 |
| E7 | `/methods` | ✅ | h1「方法记不住，按类查就行。」、24 张卡 |
| E8 | 移动端 / 暗色 | ✅ | 390×844 下 `/topics`、`/topics/project/project-deploy` scrollWidth=390 无横向溢出；暗色主题（`html.dark`）背景 `rgb(11,17,16)`、无溢出、无控制台错误 |
| E9 | 旧口径残留 | ✅ 仅合法命中 | grep「四个分块/五块平铺/47 篇/12 个测试/12 条断言」在 `src/`、`README.md`、`index.html` 均无命中；仅「前端四块骨架」（指 api/router/auth/vite 四文件）、`main.css:3166` 注释与 `HomeView.vue:177`「工程实战四块 + 求职面试一块」为正确表述，README/About「10 篇 Redis」合法 |

### F. 证据文档真实性

| # | 证据文档声明 | 本轮实测 | 结论 |
|---|---|---|---|
| F1 | 后端 `mvn clean test` 42/42 | 42/42，0 fail/error/skip | ✅ 一致 |
| F2 | jar `69,692,449` 字节、Boot 3.5.16 | 69,692,449 B；manifest Boot 3.5.16 | ✅ 一致 |
| F3 | H2 与 MySQL 各 66/66 curl 断言 | H2 66/0、MySQL 66/0 | ✅ 一致 |
| F4 | `verify.mjs` 47 PASS / 0 FAIL / 1 SKIP、exit 0 | 47/0/1、exit 0 | ✅ 一致 |
| F5 | 前端 build 产物体积 | index 0.56 kB、CSS 21.23 kB、JS 140.44 kB，同名同体积 | ✅ 一致（耗时波动） |
| F6 | 前端真实 Chrome E2E 21/21 | **未独立复现**：仓库内未找到 E2E 脚本，本轮仅做登录→看板冒烟 | ⚠️ 见 §7.3 |
| F7 | 前端 API 联调 34/34 | **未独立复现**（冒烟覆盖登录/列表/统计/状态按钮） | ⚠️ 见 §7.4 |
| F8 | compose 静态校验 15/15 | 脚本在 gitignore 的 `tmp/` 未入库，无法按原脚本复跑；按 SPEC 自写 19 项结构断言 19/19 PASS | ⚠️ 见 §7.5 |
| F9 | Docker 未实跑、JDK 17 运行未验证 | 与实测一致（本机无 Docker；仅 class major 61） | ✅ 如实声明 |
| F10 | 正文未把未验证写成已验证 | 逐篇抽查 12 篇，「Docker 未跑」「Java 17 只是编译目标」均如实表述 | ✅ |

---

## 四、12 篇文章逐篇核对

| 章 | 标题 | 导语/CJK/围栏 | 机械核对 | 内容断言核对 | 问题 |
|---|---|---|---|---|---|
| 1 | 全栈项目全景：一条请求如何穿过四层 | 115/793/9 | 围栏命中；4 个 `##`；路径真实 | 42 tests、双环境 66、expiresIn 7200、18080/8080 说明、compose 非必需：真实 | QA-V2-02（-q 与 BUILD SUCCESS） |
| 2 | 多目录工程骨架：backend/frontend 怎么摆放 | 85/636/8 | 命中；路径真实 | Vite 5175 strictPort、后端 18080、Java 17 仅为字节码目标：真实 | — |
| 3 | Flyway 管数据：四张表、索引与种子账号 | 82/713/7 | 命中（SQL 片段） | V1 四表+索引、V2 两账号+6 任务、H2 console 18080、MySQL 3307：真实 | — |
| 4 | JWT 与 Spring Security：无状态登录全流程 | 96/755/9 | 命中；路径真实 | 注册规则（3–50 字母数字下划线、密码 8–72 且含字母数字）、3 个认证接口、13 个认证/安全用例、401/403 ProblemDetail：真实 | — |
| 5 | 实体与 DTO：JPA 映射、乐观锁与防泄露 | 73/745/11 | 命中；路径真实 | title≤120/description≤2000、version 可选、旧 version 409、TODO→DONE 409：真实 | — |
| 6 | 仓储与查询：派生方法、@Query 与 Specification | 81/714/9 | 命中；路径真实 | page≥0、size 1–50、sort 白名单、PageResponse 7 字段、4 个仓储用例：真实 | — |
| 7 | 服务层与事务：状态机、乐观锁与级联删除 | 68/669/5 | 命中；路径真实 | 7 个服务方法、readOnly、附件→评论→任务删除顺序、requireVisible 404/403：真实 | — |
| 8 | 控制器与 REST：校验、分页与 ProblemDetail | 48/509/5 | 命中；路径真实 | 路由集合、@Min/@Max 分页、errors 结构、NoResourceFound→404：真实 | QA-V2-03（5MB 位置） |
| 9 | 前端请求层：Vite 代理、路由守卫与 Bearer | 47/564/4 | 命中（js 片段）；路径真实 | 路由 /login、/、/tasks/:id、404；api.js BASE `/api`、401 清态跳登录、204；auth 键名；代理：真实 | — |
| 10 | 看板页：三列视图、统计与状态流转 | 54/546/2 | 命中；路径真实 | PAGE_SIZE=50、三列并行、5 个统计数字、状态机按钮：真实 | — |
| 11 | 测试与验收：42 个测试与 verify.mjs | 64/537/2 | 命中；路径真实 | 42 构成 6/7/7/6/12/4、verify 47 PASS/1 SKIP：真实 | **QA-V2-01**（`-q` 输出 Tests run 不成立） |
| 12 | 部署：MySQL profile、Dockerfile 与 compose | 38/506/4 | 命中；路径真实 | 三服务/健康检查/卷/端口/nginx 反代/两阶段非 root：结构与 SPEC 一致 | — |

补充：12 篇的「怎么验证」命令均可执行（`mvn clean test`、`mvn -q -B test`、`npm run build`、`node tools/project-example/verify.mjs`、`bash scripts/curl-matrix.sh`、`curl` 示例均实测可跑）；`mvn -q -B test -Dtest=TaskApiIntegrationTest` 会实际执行接口测试（仅不打印汇总行）。第 9 章「前端四块骨架」是 api/router/auth/vite 四文件的正常表述，不属旧口径。

---

## 五、证据文档核对结论汇总

- `docs/PROJECT-BACKEND-EVIDENCE.md`：42 tests、6 类明细、jar 字节数、manifest、class major 61、H2/MySQL 66/66、Flyway 版本、种子数据、偏差说明（size>50、sort 白名单、CORS 默认、乐观锁 409 等）——**全部与实测一致**；未验证项（Docker、JRE17 实跑、并发压测）声明如实。
- `docs/PROJECT-FRONTEND-EVIDENCE.md`：build 产物体积/文件名/gzip、路由、api.js 401 逻辑、auth 键名、分页 50、响应式断点——**与源码/实测一致**；其中「真实 Chrome E2E 21/21」「API 联调 34/34」为作者自检，本轮**无法从仓库复现**（E2E 脚本未入库）。
- `docs/PROJECT-DEPLOY-EVIDENCE.md`：verify 47/0/1、jar 字节数、compose 2,305 B、.env 9 变量、三服务结构、1 项 SKIP、Docker 未跑——**与实测/静态核对一致**；「compose 15/15」校验脚本位于 gitignore 的 `tmp/`，不可复跑（替换为我方 19 项结构断言 19/19）。
- `docs/PROJECT-EVIDENCE.md`（汇总）：上述数字与命令指向——**与实测一致**；无编造迹象。

一个小口径差异：compose 文件 2,305 字节、`wc -l` 计 71 个换行（末行无换行，按行显示 72 行）；证据与文章写「72 行」，属行数计法差异，不构成缺陷。

---

## 六、缺陷清单（全部 P2）

### QA-V2-01｜`-q` 下不会输出 `Tests run` 汇总（P2）

- 位置：`src/data/topics-project-b.json:123`（第 11 章 project-test「怎么验证」）
- 现象：文章写「`mvn -q -B test` 应输出 `Tests run: 42, Failures: 0, Errors: 0, Skipped: 0`」。实测 `mvn -q -B test` 退出码 0，但日志中 `Tests run` 出现 **0 次**（`-q` 抑制 surefire 汇总与 BUILD SUCCESS）。同文件第 7 章（`b.json:27`）也用了 `mvn -q -B test`，但只描述「会执行 42 个测试」，不构成错误。
- 复现：
  ```bash
  cd examples/task-board/backend
  mvn -q -B test 2>&1 | grep -c "Tests run"   # 输出 0
  ```
- 修复建议：把该处命令改为 `mvn -B test`（去掉 `-q`）；或保留 `-q` 但把预期改为「退出码 0；失败时会打印失败详情」，不承诺汇总行。

### QA-V2-02｜overview 的「BUILD SUCCESS 之后打包启动」在 `-q` 下不成立（P2）

- 位置：`src/data/topics-project-a.json:27`（第 1 章「怎么验证」）
- 现象：文中先给 `mvn -q clean test`，紧接着写「BUILD SUCCESS 之后打包启动」。实测 `-q` 不打印 BUILD SUCCESS（同 QA-V2-01 机制），读者会以为命令没成功。
- 复现：
  ```bash
  cd examples/task-board/backend
  mvn -q clean test 2>&1 | grep -c "BUILD SUCCESS"   # 输出 0
  ```
- 修复建议：去掉 `-q`（`mvn clean test`），或把句子改为「退出码为 0 即通过，不打印汇总行」，与 QA-V2-01 统一口径。

### QA-V2-03｜「上传大小上限同时出现在 Controller 与 application.yml」不准确（P2）

- 位置：`src/data/topics-project-b.json:51`（第 8 章 project-controller「这一章做什么」末句）
- 现象：Controller 没有文件大小校验；5MB 限制实际在 `AttachmentServiceImpl.java:62`（`ApiException(BAD_REQUEST, "附件大小不能超过 5MB")`）、`GlobalExceptionHandler.java:108`（`"文件大小超过 5MB 限制"`）以及 `application.yml` 的 multipart 配置。
- 复现：
  ```bash
  grep -rn "5MB" examples/task-board/backend/src/main/java
  # AttachmentServiceImpl.java:62、GlobalExceptionHandler.java:108；Controller 无命中
  ```
- 修复建议：改为「上传上限由 `application.yml` 的 multipart 配置兜底，Service 层再显式校验，全局异常处理器统一转 ProblemDetail」。

### QA-V2-04｜README 的「104 个唯一来源 URL」把条目数写成了唯一数（P2）

- 位置：`README.md:37`（核查结论段）
- 现象：写「两条线五个分块（含 project 12 篇）共 104 个唯一来源 URL」。实测 5 块 sources 共 **104 条**，去重后唯一 URL **87 个**；project 12 篇 24 条 / 24 个唯一（这一半正确）。
- 复现：
  ```bash
  node -e "
  const fs=require('fs');
  const files=fs.readdirSync('src/data').filter(f=>/^topics.*\.json$/.test(f));
  let e=0;const u=new Set();
  for(const f of files){
    const j=JSON.parse(fs.readFileSync('src/data/'+f,'utf8'));
    for(const it of (j.items||j)) for(const s of it.sources||[]){ const url=typeof s==='string'?s:s.url; e++; u.add(url); }
  }
  console.log('entries',e,'unique',u.size);
  "
  # 输出：entries 104 unique 87
  ```
- 佐证：project 两个文件 entries 24 / unique 24（README 写「project 24 个」正确）；6 个专题文件为 `topics-conventions/-interview/-layers/-coordinates/-project-a/-project-b.json`。
- 修复建议：改为「共 104 条来源（87 个唯一 URL），其中 project 24 条/24 唯一」。

### QA-V2-05｜前端缺 favicon，每次加载产生 404 控制台错误（P2）

- 位置：`examples/task-board/frontend/index.html:1-10`（`<head>` 无 `<link rel="icon">`；`frontend/` 无 `public/` 目录）
- 现象：任意页面加载都会请求 `/favicon.ico` 并 404，是冒烟中唯一控制台错误；不影响功能，但影响「控制台 0 错误」的验收观感。
- 复现：启动前端 preview 后 headless 打开页面，`page.on('console')` 记录 `Failed to load resource: the server responded with a status of 404 (/favicon.ico)`；或 `curl -s -o /dev/null -w '%{http_code}' http://localhost:5175/favicon.ico` → 404。
- 修复建议：在 `index.html` 增加 `<link rel="icon" href="/favicon.svg" type="image/svg+xml">` 并添加 `public/favicon.svg`（或直接在 head 内联 data URI）。

### QA-V2-06｜`tmp/` 仍有 341 个文件被跟踪，`dist/` 被跟踪且每次构建变脏（P2）

- 位置：仓库根 `.gitignore:1-5`（已含 `node_modules/`、`tmp/`）；`tmp/` 与 `dist/` 历史已被 `git add`
- 现象：根 `.gitignore` 只对**未跟踪**文件生效；`git ls-files tmp | wc -l` = **341**，render-check 每次运行都会产生 ` M tmp/...`；`dist/` 被跟踪，站点 build 本次造成 **47 项** `M/D`。核查期间工作区 `git status --porcelain` 为 66 `??` / 19 `D` / 51 `M`。
- 复现：
  ```bash
  git ls-files tmp | wc -l          # 341
  git status --porcelain dist | wc -l  # 47
  ```
- 修复建议：`git rm -r --cached tmp/` 让新 `.gitignore` 生效；`dist/` 若要作为发布产物保留则明确约定「build 后提交」，否则同样 `git rm -r --cached dist/` 并忽略。属仓库卫生，不影响站点运行。

### QA-V2-07｜`examples/` 整体未纳入版本控制（P2）

- 位置：`examples/`（`git status --porcelain examples/` → `?? examples/`）
- 现象：全栈示例工程（backend/frontend/compose/README/.env.example）全部未跟踪；若提交时只 `git add` 已跟踪改动，交付物会丢失。`examples/task-board/.gitignore` 已正确忽略 `target/`、`uploads/`、`node_modules/` 等，不存在产物泄漏。
- 复现：
  ```bash
  git status --porcelain examples/   # ?? examples/
  git check-ignore -v examples/task-board/backend/target   # examples/task-board/.gitignore:1:target/
  ```
- 修复建议：按交付范围 `git add examples/`（确认 `target/`、`uploads/`、`node_modules/`、`dist/` 均被忽略后提交）；是否提交由 Lead/用户决定，本报告只提示风险。

---

## 七、遗留风险

1. **Docker 未实跑**：本机无 Docker，`docker compose up`、镜像构建、容器网络/健康检查均未执行；compose/Dockerfile/nginx 仅做静态核对（见 §3-F8）。CI 或具备 Docker 的机器上需补一次 `docker compose config` + `up` 烟测。
2. **JDK 17 运行未实跑**：Maven 运行在 JDK 25.0.2，仅确认产物 `major version 61`（Java 17 字节码目标）；`eclipse-temurin:17-jre` 镜像内真实运行未验证。
3. **前端 E2E 21/21 未独立复现**：仓库内未找到 E2E 脚本（`tools/`、`scripts/` 下无对应文件），本轮只做了真实 Chrome 的登录→看板冒烟（通过）。建议把 E2E 脚本入库，否则该数字不可复跑。
4. **前端 API 联调 34/34 未独立复现**：冒烟覆盖登录、列表、统计、状态按钮；评论/附件浏览器侧交互未逐条重放（后端 curl 矩阵已覆盖同等接口）。
5. **compose「15/15」校验脚本未入库**：位于 `tmp/`（gitignored），无法按原脚本复跑；本轮以 SPEC 自写 19 项结构断言（服务/镜像/健康检查/端口/JDBC/依赖/卷/网络/env/JWT）全部 PASS，结论等价但口径不同。
6. **网络抖动**：`docs.docker.com` 首次请求 IPv6 TLS reset，`curl -4` 200；来源可达性属环境网络问题，非链接失效。
7. **MySQL 为临时实例**：3307 上的 MySQL 8.0.46 非持久部署；本轮新建 `taskboard_qa` 并已 DROP，证据中的 MySQL 矩阵依赖该临时实例，换机不可直接重放。
8. **前端 preview 绑定 `[::1]`**：Vite 7 默认 localhost，`127.0.0.1:5175` 不可达；CORS 默认仅 `localhost:5175`，preview 换 5176 会被 403（证据已声明，属配置口径）。
9. **8080 被其他进程占用**（PID 44060）：后端必须用 18080；不影响交付，但影响「默认端口」演示。
10. **核查期间仓库被并发修改**：另有 agent 在改 Redis/README/dist/scripts，`git status` 与 build 产物在核查窗口内变化（本报告数字取 2026-11-30 10:06–10:2x 的快照）；`dist/` 被跟踪会放大这类噪声。
11. **Windows 文件锁**：后端 jar 运行中执行 `mvn clean` 可能因 Windows 锁文件失败（证据已声明）；本轮均在进程退出后执行，未复现。

---

## 八、只读声明与清理

- 本轮**只新建了本报告** `docs/PROJECT-QA-V2-REPORT.md`；未修改任何文章 JSON、代码、数据、脚本、前端或配置；未 `git commit`；未覆盖旧 `docs/PROJECT-QA-REPORT.md`。
- 清理：MySQL 临时库 `taskboard_qa` 已 DROP；后端 jar 进程与前端 preview（5175）已退出，18080/5175 无监听；站点预览 4173 未动（仍返回 200）。构建产物（`backend/target`、`frontend/dist`、站点 `dist`、`tmp/`）属既有构建目录，未提交。

---

## 附录 A：本轮关键真实输出摘录

```
$ node scripts/validate-topics.mjs
conventions 10 篇 / interview 12 篇 / layers 9 篇 / coordinates 6 篇 / project 12 篇
✅ 校验通过：0 个错误

$ cd examples/task-board/backend && mvn clean test
Tests run: 42, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS

$ node tools/project-example/verify.mjs
断言：PASS 47 / FAIL 0 / SKIP 1
结果：全部通过（exit 0）

$ (H2 jar 18080) bash scripts/curl-matrix.sh
TOTAL checks=66 fails=0

$ (MySQL 3307 taskboard_qa) bash scripts/curl-matrix.sh
TOTAL checks=66 fails=0
flyway: Successfully applied 2 migrations ... now at version v2

$ cd examples/task-board/frontend && npm run build
✓ 37 modules transformed.
dist/index.html                   0.56 kB
dist/assets/index-RVX00mWk.css   21.23 kB │ gzip:  5.17 kB
dist/assets/index-COjmt-c2.js   140.44 kB │ gzip: 52.01 kB
✓ built in 1.20s

$ node scripts/render-check.mjs --all
共检查 424 个页面，问题 0 个。

$ stat -c %s examples/task-board/backend/target/task-board-1.0.0.jar
69692449
```

## 附录 B：核查脚本与方法说明

- 文章元数据/围栏/路径：Node 一次性脚本读取两个 JSON，统计 `##`、CJK、sources，并将每个非 `text` 围栏与 `examples/task-board` 全量源码做「整体子串」比对（归一化 CRLF），误差 0 才记命中。
- 浏览器检查：puppeteer-core + 本机 Chrome；点击、输入、滚动均用真实事件；暗色通过 `localStorage sb-theme=dark` + `html.dark` 注入。
- MySQL 矩阵：`LOG=target/curl-mysql-qa.log B=http://127.0.0.1:18080 bash scripts/curl-matrix.sh`，脚本自带清理；数据核对用 `mysql -h 127.0.0.1 -P 3307 -u root taskboard_qa -e "..."`。
- 本报告所有数字来自上述命令的原始输出（保存于 `tmp/` 与 `target/*.log` 的既有构建目录，注意 `tmp/` 当前跟踪状态异常，见 QA-V2-06）。