# 项目实例分块（project）独立 QA 报告

| 项 | 值 |
| --- | --- |
| 核查任务 | 共享任务 task-5（首轮 revision 3、复审 revision 6，owner: project-qa） |
| 核查对象 | 第五分块「Spring Boot Web 项目实例」10 篇文章（`src/data/topics-project-a.json` 5 篇 + `src/data/topics-project-b.json` 5 篇）、示例工程 `examples/task-board/`、验证脚本 `tools/project-example/verify.mjs`、证据 `docs/PROJECT-EVIDENCE.md`、前端集成（`src/`、`index.html`、`README.md`） |
| 核查者 | project-qa（独立于内容作者与 Lead） |
| 核查时间 | 首轮 2026-11-29 23:17–23:52；复审 2026-11-30 00:09–00:30（Asia/Shanghai） |
| 仓库 | `D:\windowsisland\springboot-cheatsheet`，HEAD `04eb182`，工作区含大量未提交改动 |
| 报告关系 | 本报告整体覆盖 2026-11-27 verifier 的 task-24 旧版报告；旧版工程侧结论本轮已独立复跑确认 |

## 一、结论

**最终结论（复审后，2026-11-30）：通过。0 个 P0、0 个 P1。**

首轮（2026-11-29）判「不通过：2 个 P1」；Lead 已按报告修复 QA-01～QA-09，本轮独立复跑静态校验、构建、全站渲染与浏览器抽查，确认两个 P1 全部修复、7 个 P2 全部落地（QA-09 部分，见第六节），未发现新的 P0/P1。剩余 P2 观察（QA-09 跟踪残留、QA-10、QA-11）不阻断发布。

### 1.1 首轮结论（历史，2026-11-29）

**首轮不通过：2 个 P1 缺陷，0 个 P0。**（以下保留首轮原始记录）

工程侧与运行时验证全部通过（构建、12 个测试、verify 12 条断言、17 次手工 HTTP 探针、412 个页面渲染检查、47 篇统计、来源链接、证据真实性）。不通过的原因是内容契约与验收口径各有 1 项未满足：

1. **QA-01（P1）**：专题列表页仍写「四块怎么分」——`src/views/TopicsView.vue:43`，同区块 `:52` 的边界说明也只列「规范/面经/分层/坐标」四块，漏第五块「实例」。直接违反 `docs/PROJECT-SPEC.md:471`（§4 验收第 5 条：专题页等六处口径全部改为五个）。
2. **QA-02（P1）**：`src/data/topics-project-b.json` 五篇（service / controller / error / test / run）的 `content` 均直接以 `## 这一章做什么` 开头，没有 `docs/PROJECT-SPEC.md:410` 要求的开头导语（1 段、2–4 句）。A 文件五篇均有导语（73–227 字），B 文件五篇导语长度为 0，10 篇中 5 篇不符合内容契约。

两处修复均不涉及 Java 工程代码；Lead 已修复（QA-02 另在 `scripts/check-project-draft.mjs` 增加导语硬校验），本轮复审已独立确认。

### 1.2 复审结论（2026-11-30）

- **QA-01 已修**：`src/views/TopicsView.vue:43` 改为「五块怎么分」、`:52` 补「实例回答『一个能跑通的工程长什么样』」；puppeteer 实测 `/#/topics` 含「五块怎么分」「实例回答」，不含「四块」。
- **QA-02 已修**：B 五篇均补 2–3 句导语（渲染首段 CJK 78–92），`scripts/check-project-draft.mjs:237-240` 新增「首个 `##` 前 ≥20 汉字」硬校验。
- **QA-03～QA-08 逐项复验通过**；**QA-09 部分修复**：根 `.gitignore` 已生效，但已跟踪的 tmp 产物需 Lead 另行决策（见 6.4）。
- **回归**：`validate-topics` 0 错误；`validate:project` 10 篇 0 错误（2 条 bash 围栏人工确认警告）；`mvn clean test` 12/12；`verify.mjs` 12 PASS / exit 0；`npm run build` ✓；`render-check --all` 422 页，project 11 页 0 问题。

## 二、环境与方法

### 2.1 环境（实测）

| 组件 | 版本/位置 |
| --- | --- |
| OS | Windows 11（Git Bash / MSYS） |
| Node.js | v20.19.0（npm 10.8.2） |
| JDK | OpenJDK 25.0.2 LTS（Temurin 25.0.2+10） |
| Maven | Apache Maven 3.9.15（`D:\MAVEN_HOME\apache-maven-3.9.15`） |
| Spring Boot | 3.5.16（`examples/task-board/pom.xml` parent） |
| H2 | 2.3.232（测试启动日志实测） |
| 浏览器自动化 | puppeteer-core 24.43.1 + 本机 Chrome（headless） |
| 预览站 | `http://127.0.0.1:4173`（Lead 已启动的 vite preview，HTTP 200 正常；未重启、未 kill） |

### 2.2 方法（全部为本轮真实执行，非引用文档）

1. **静态校验**：`node scripts/validate-topics.mjs`、`node scripts/check-project-draft.mjs`（A/B 两文件各跑一次）。
2. **文章逐篇对照源码**：10 篇全部打开，逐项核对类名/方法名/HTTP 状态码/字段名/配置键/状态机流转/ProblemDetail 结构；用脚本机械比对 34 个代码围栏与 `examples/task-board/` + `README.md` 的原文（归一化 CRLF 后逐字包含），统计 33 个逐字命中、1 个非逐字（overview 目录树，见 QA-05）。
3. **工程独立复跑**：`examples/task-board` 下 `mvn clean test`（12 用例）、`mvn -q clean test`（验证 `-q` 输出行为）、`mvn -q clean package -DskipTests`（复核 jar 大小 60861107 bytes）。
4. **端到端验证**：`node tools/project-example/verify.mjs`（12 条断言；脚本自建 jar、18080 启动、taskkill 清理），单独执行，未与 `mvn test` 并发。
5. **手工 HTTP 探针**：独立启动 jar（18080，H2 空库），用 curl 覆盖创建/查询/更新/删除/状态流转/筛选分页/统计/健康检查/坏 JSON/类型错误/未知路径等 17 个场景，逐条比对状态码、`Content-Type`、ProblemDetail title/detail/instance/errors。
6. **前端**：`npm run build`；`node scripts/render-check.mjs --all`（412 页）；puppeteer 直查 `/#/topics/project`、`/#/topics/project/project-dto`、`/#/topics/project/project-error`、`/#/topics`、`/#/about`、首页的 h1/卡片/控制台错误/横向溢出；搜索对话框实测；详情页 TOC/复制/上一篇下一篇实测；桌面 1440px 与移动 390px 双端抽查。
7. **口径与数字**：`grep -rn "四个分块\|四块\|四篇\|四种写法\|37 篇" src/ README.md index.html docs/TOPIC-SPEC.md`（排除历史 QA 报告）；脚本重算注解/知识/SQL/命令/篇目数字；核对 `AboutView` 的「可运行示例工程 1 个」等数据。
8. **证据与仓库**：对照 `docs/PROJECT-EVIDENCE.md` 的命令/输出逐项复核；`git status --porcelain`、`git check-ignore -v`、`git ls-files` 检查 target 泄漏与未跟踪面；10 篇文章 15 个唯一来源 URL 逐个 `curl -sL` 验证可达性。

### 2.3 说明

- MySQL profile 未在本轮复跑：核查时本机 3307 无 LISTENING（`mysql` 客户端在 PATH，见 5.1），只做了配置静态核对。
- 无头 Chrome 默认拒绝剪贴板写入，属浏览器限制；用 CDP `Browser.grantPermissions` 显式授权后复测通过（见 QA 结果表第 13 项），未据此判定缺陷。

## 三、逐项结果表

> 下表为首轮（2026-11-29）结果，保留历史记录；复审后的状态与证据见第六节。

| # | 检查项 | 命令/方式 | 结果 | 关键证据 |
| --- | --- | --- | --- | --- |
| 1 | 任务领取 | `team_task_get task-5` → `team_task_update claim` | 通过 | revision 2→3，owner=project-qa |
| 2 | 分块注册校验 | `node scripts/validate-topics.mjs` | 通过 | `✅ 校验通过：0 个错误`；5 块 10/12/9/6/10 = 47 篇 |
| 3 | 项目文章草稿校验 | `node scripts/check-project-draft.mjs src/data/topics-project-a.json`（B 同） | 通过 | 两个文件各 5 条，均 `✅ 项目实例文章校验通过`，exit 0 |
| 4 | 元数据/结构/来源白名单 | 脚本 + 人工对照 `PROJECT-SPEC.md` §2.2/§2.3 | 通过 | 10 篇 id/标题/顺序/难度/阅读时长与 spec 一致；每篇恰好 4 个 `##`；sources 全在白名单 |
| 5 | 开头导语 | 数据层统计每篇 content 首个 `##` 前的文字 | **失败** | A 五篇导语 73–227 字；B 五篇均为 0 字（QA-02） |
| 6 | 文章与工程代码一致性 | 逐篇人工核对 + 34 个围栏机械比对 | 通过（1 处 P2） | 33/34 围栏逐字命中；类名/方法名/状态码/字段名/配置键/状态机/ProblemDetail 全部与源码一致（QA-05 目录树例外） |
| 7 | 文章命令可执行性与预期输出 | 在工程内实际执行 `mvn`/`java`/`curl` 命令 | 部分失败 | 所有命令可执行；entity/repository 的 `mvn -q clean test` 预期汇总行不成立（QA-03） |
| 8 | 独立 `mvn clean test` | `cd examples/task-board && mvn clean test` | 通过 | `Tests run: 12, Failures: 0, Errors: 0, Skipped: 0`，BUILD SUCCESS，19.622 s；Boot 3.5.16 / Java 25.0.2 / H2 2.3.232 |
| 9 | 端到端 verify | `node tools/project-example/verify.mjs` | 通过 | `PASS 12 / FAIL 0（共 12 条）`，exit 0；构建、18080 探活、12 条断言、清理全部正常 |
| 10 | 手工 HTTP 探针 | 独立启动 jar，curl 17 个场景 | 通过 | 201+Location、200、204、400×6、404×2、409；`application/problem+json`；detail 文案与代码一致（见附录 A） |
| 11 | 构建 | `npm run build` | 通过 | exit 0，`✓ built in 3.10s` |
| 12 | 全站渲染检查 | `node scripts/render-check.mjs --all` | 通过 | exit 0，`共检查 412 个页面，问题 0 个`；problems=[]；project 列表/10 个详情页 consoleErrors=[]、overflow=[] |
| 13 | 详情页功能（project） | puppeteer 实测 | 通过 | TOC 4 条；复制按钮 5 个，CDP 授权剪贴板后点击 →「已复制 ✓」，读到 683 字符（`package com.example.taskboard.task.dto;…`）；上一篇/下一篇 href 正确；代码高亮 span 54 个 |
| 14 | 第五块入口与页面 | 浏览器 + 源码 | 通过（文案 P1） | `/#/topics/project` h1「Spring Boot Web 项目实例」、cards=10；侧栏 5 条「实例 10」链接；Home/About/index.html/README 均五块口径；**专题页小节标题仍「四块怎么分」（QA-01）** |
| 15 | 搜索第五块标签 | 打开搜索，输入「任务看板」 | **失败（P2，QA-06）** | 结果只有分组「实战专题」、行 badge「专题」，不显示「实例」；`useSearch.js` 已算 `topicLabel` 但模板未渲染 |
| 16 | 文案残留 grep | 指定 grep（排除历史 QA 报告） | 失败 | `src/views/TopicsView.vue:43`「四块怎么分」、`:52` 四块边界说明；`docs/TOPIC-SPEC.md:20/33` 的「四個分块」属该文件声明的四块历史范围（其第 3 行写明 project 契约另见 PROJECT-SPEC），不计缺陷；无「37 篇」「四种写法」「四篇」残留 |
| 17 | 统计数字 | 脚本重算 + `audit-summary.json` | 通过 | annotations 144、knowledge 20、sql 70、commands 79、topics 47（10/12/9/6/10）；README「47 篇」「项目实例 10 篇」正确 |
| 18 | 示例工程 pom/配置 | 通读 + 构建 | 通过 | parent 3.5.16、Java 17、7 个依赖均无显式版本；`application.yml`（H2 MODE=MySQL、create-drop、open-in-view false、h2 console、health/info/metrics）与 `application-mysql.yml`（3307/taskboard_example、ddl-auto update、MySQLDialect）与文章一致 |
| 19 | target 泄漏 | `git check-ignore -v examples/task-board/target`、`git ls-files examples/task-board/target` | 通过 | 被 `examples/task-board/.gitignore:1:target/` 忽略；tracked 0 条；`.verify.lock` 已清理 |
| 20 | 证据真实性 | 对照 `docs/PROJECT-EVIDENCE.md` 逐项复核 | 通过（1 处表述 P2） | 12 测试用例名/统计一致；jar 60861107 bytes 实测一致；H2 13 条 curl 的 title/detail 与实测一致；源码 mtime ≤ 2026-11-27 13:13，早于声明的 13:23 冻结时间；MySQL 矩阵无法复跑（5.1）；「两种 profile 下 13 条用例」措辞不准（QA-08） |
| 21 | 来源链接 | 15 个唯一 URL 逐个 `curl -sL -o /dev/null -w "%{http_code}"` | 通过 | 15/15 HTTP 200 |
| 22 | 提交面/仓库卫生 | `git status --porcelain`、`git rev-parse` | 风险项 | `examples/` 整体未跟踪、`tools/project-example/` 与 project JSON/docs 未跟踪、根目录无 `.gitignore`、`tmp/` 26 MB 未跟踪、`dist/` 已被跟踪且 build 后有改动（QA-09） |

### 3.1 10 篇文章逐篇核对

| 文章 | 关键断言核对（与工程源码/实测对照） | 围栏命中 | 结论 |
| --- | --- | --- | --- |
| project-overview | 8 条接口表、状态机 4 条合法边与 `TaskStatus`/`ALLOWED_TRANSITIONS` 一致；启动命令与 README 一致 | 2/3（text 目录树非逐字 → QA-05） | 通过（含 P2） |
| project-skeleton | pom `parent`/依赖两段 XML、主类、`application.yml`、`application-mysql.yml` 与工程逐字一致 | 7/7 | 通过 |
| project-entity | `Task` 映射与 `@PrePersist/@PreUpdate` 逐字一致；字段/长度/索引/审计时间与 1.3 表一致 | 4/4 | 通过（-q 汇总行 → QA-03；8080 口径 → QA-07） |
| project-dto | 6 个 record、校验注解、`PageResponse` 字段与源码一致；空 title 400 的 `errors[0].field=title` 实测一致 | 5/5 | 通过 |
| project-repository | 派生查询、`Specification`、`PageRequest.of(..., Sort.DESC createdAt)`、keyword trim+escape 与源码一致；`size=101`/`page=-1` 400 实测一致 | 4/4 | 通过（-q 汇总行 → QA-03） |
| project-service | `ALLOWED_TRANSITIONS`、`updateStatus`（`saveAndFlush`、类级 readOnly 上的 `@Transactional`）逐字一致；TODO→DONE 实测 409 detail「不允许的状态流转: TODO -> DONE」 | 2/2 | 通过（缺导语 → QA-02） |
| project-controller | 7 个映射、POST 201+Location、DELETE 204、`validatePaging` 与源码一致；`size=101` 400 实测一致 | 2/2 | 通过（缺导语 → QA-02） |
| project-error | 7 类异常→状态码表、`problem()/respond()`、`application/problem+json`、errors 结构一致；未知路径 500 实测与文章「常见坑」描述一致 | 2/2 | 通过（缺导语 → QA-02） |
| project-test | 10+2 用例名称/矩阵与测试源码一致；`-Dtest=TaskApiIntegrationTest`、相对日期写法一致；本篇正确地用 `mvn clean test` 看汇总行 | 2/2 | 通过（缺导语 → QA-02） |
| project-run | README 启动/curl 生命周期命令、MySQL profile 配置、Actuator 探活与工程一致；MySQL 建库命令可复制 | 3/3 | 通过（缺导语 → QA-02；Actuator 措辞 → QA-04） |

## 四、缺陷清单

> 复审状态（2026-11-30）：QA-01～QA-08 已修复并通过独立复验，QA-09 部分修复；逐项证据见第六节。

> 严重级定义：P0 = 阻断发布（构建/运行/核心功能不可用）；P1 = 违反明确验收项或内容契约，发布前必须修；P2 = 准确性/一致性/体验问题，建议本轮修。所有复现命令均在仓库根 `D:\windowsisland\springboot-cheatsheet` 下执行（注明 `cd` 的除外）。

### QA-01（P1）专题页残留「四块怎么分」，第五块边界缺失

- **位置**：`src/views/TopicsView.vue:43`（小节标题「四块怎么分 别把内容搞混」）、`:52` 附近的说明（只写「规范 / 面经 / 分层 / 坐标」四块边界）。
- **复现**：
  ```bash
  grep -n "四块" src/views/TopicsView.vue
  # 43: 四块怎么分 ...
  # 52: ...（四块边界说明，未提「实例」）
  ```
  浏览器打开 `http://127.0.0.1:4173/#/topics`，正文可检索到「四块怎么分」，但同一页 hero 写的是「五个分块」。
- **实际**：页面自相矛盾（五块入口、四块说明）。
- **期望**：`docs/PROJECT-SPEC.md:471` 验收第 5 条要求专题页口径改为五个；标题与说明应覆盖第五块「实例」。
- **修复建议**：标题改为「五块怎么分」；边界说明补一句：「实例：照着敲能跑通的可运行工程，讲端到端实现，不重复规范/面经/分层/坐标的内容」；同时复核同区块「最近更新」的 `topics.slice(-4)`（当前按分块顺序取末 4 篇，project 加入后语义是否需要改成跨块最近更新，建议 Lead 确认，不强制）。
- **修复后验证**：`npm run build && node scripts/render-check.mjs --all`，并 grep 确认 `src/views/TopicsView.vue` 不再出现「四块」。

### QA-02（P1）B 文件五篇缺开头导语

- **位置**：`src/data/topics-project-b.json` 五篇 `content` 起始行 `22`（service）、`45`（controller）、`68`（error）、`87`（test）、`114`（run），均以 `## 这一章做什么` 开头，首个 `##` 之前没有任何文字。
- **复现**：
  ```bash
  grep -c '"content": "## 这一章做什么' src/data/topics-project-b.json   # 5
  node -e "const fs=require('fs');JSON.parse(fs.readFileSync('src/data/topics-project-b.json','utf8')).items.forEach(x=>console.log(x.id, x.content.indexOf('## 这一章做什么')))"
  # 5 篇均输出 0
  ```
- **实际**：5 篇导语长度 0；A 文件五篇导语 73–227 字，形成同分块内不一致。
- **期望**：`docs/PROJECT-SPEC.md:410`「开头用 1 段（2–4 句）说清『这一章解决什么问题、读完能做什么』，不写『本章将介绍』式空话」。
- **修复建议**：给五篇各补 2–4 句导语后，再接原 `## 这一章做什么`。可直接沿用 A 篇模板：先给场景/痛点，再说读完能做什么。例（service）：「任务看板最容易写乱的是事务边界和状态流转……读完这一章，你能把这两件事分别收到 Service 层和一处状态机里。」另建议 Lead 评估在 `scripts/check-project-draft.mjs` 中把「首个 `##` 前必须有 1 段」变成硬校验，避免同类问题复发（该脚本属工具面，修复由 Lead 决定）。
- **修复后验证**：`node scripts/validate-topics.mjs`、`node scripts/check-project-draft.mjs src/data/topics-project-b.json`，再抽查 `/#/topics/project/project-service` 正文。

### QA-03（P2）`mvn -q clean test` 的「预期汇总行」不成立

- **位置**：`src/data/topics-project-a.json:72`（entity 的「怎么验证」）、`:118`（repository 的「怎么验证」）。
- **现象与证据**：文章写 `mvn -q clean test` 后「预期汇总行 `Tests run: 12, Failures: 0, Errors: 0, Skipped: 0`」。实测：
  ```bash
  cd examples/task-board
  mvn -q clean test > /tmp/qa-mvnq.log 2>&1
  echo $?                                  # 0
  grep -c "Tests run" /tmp/qa-mvnq.log     # 0
  ```
  `-q` 抑制了 surefire 汇总行，12 个用例虽全绿，但读者看不到文章承诺的汇总行。
- **修复建议**：把两处命令改为 `mvn clean test`；或保留 `-q` 时改写预期为「退出码 0；要看 `Tests run: 12…` 请用 `mvn clean test`」。`src/data/topics-project-b.json:87`（test 篇）已是正确写法，可作为模板。
- **修复后验证**：重跑项目草稿校验脚本（它会比对围栏与源码，但 bash 围栏需人工确认），并人工执行一次。

### QA-04（P2）Actuator 默认端点表述不准确

- **位置**：`src/data/topics-project-b.json:114`（run 篇）。
- **原文**：「Actuator 默认只暴露 health、info、metrics 三个端点，范围由 `application.yml` 里的 `management.endpoints.web.exposure.include` 决定。」
- **实际**：Spring Boot 3.x 默认 web 暴露仅 `health`；`health,info,metrics` 是本工程在 `application.yml` 中显式配置的 `include` 结果（`examples/task-board/src/main/resources/application.yml`）。文章把「工程配置」说成了「Boot 默认」。
- **修复建议**：改为「本工程在 `application.yml` 里显式暴露 health、info、metrics；Spring Boot 默认只暴露 health，生产环境按需收窄」。
- **修复后验证**：对照 `application.yml` 的 `management.endpoints.web.exposure.include` 一行即可，无需重跑。

### QA-05（P2）overview 目录树树线错位、缺测试目录

- **位置**：`src/data/topics-project-a.json:26`（project-overview 的 ```text 目录树围栏）。
- **现象**：
  ```
  │   └── common/
  │   │   ├── TaskNotFoundException.java
  ```
  `└── common/` 的子项仍用 `│   │   ├──` 前缀，树线层级画错（应为 `    ├──` / `│       ├──`）；且目录树未列 `README.md`、`.gitignore`、`src/test/`，读者会误以为工程没有测试目录（实际有 `src/test/java/com/example/taskboard/task/TaskApiIntegrationTest.java`、`TaskRepositoryTest.java`）。
- **修复建议**：修正树线；补 `├── README.md` 与 `└── src/test/java/...`（可写「（两个测试类，见第 9 章）」）。该围栏是全文唯一非逐字代码围栏，修好后 10 篇 34 个围栏可全部与工程对上。
- **修复后验证**：`node scripts/check-project-draft.mjs src/data/topics-project-a.json`（脚本的目录树检查如不覆盖，需人工比对 README 的目录树）。

### QA-06（P2）搜索结果不区分第五块「实例」

- **位置**：`src/components/SearchDialog.vue:18`（结果分组 label 硬编码 `label: '实战专题'`）、`:105`（`if (item.type === 'topic') return '专题'`）；`src/composables/useSearch.js:42-45`（`topicIndex` 已计算 `topicLabel: t.topicShort`，但模板未展示）；`src/data/topics.js:4`（注释要求「搜索分组分开，任何时候都不做跨块合并展示」）。
- **复现**：预览站点击搜索 → 输入「任务看板」→ 唯一结果「项目全景：要做一个什么 API」出现在「实战专题」分组下，行尾 badge 仅「专题」，用户无法判断它属于第五块「实例」。同理搜「实例」时项目实例文章也没有独立分组/标签。
- **修复建议**：结果行 badge 渲染 `item.topicLabel`（或 `topicShort`，即「实例」/「规范」等）；分组标题用「实战专题 · 实例」或按 topic 再分组；若坚持按 type 分组，至少 badge 显示 topicShort。改动属前端集成面，由 Lead 执行；改完跑 build + render-check。
- **修复后验证**：浏览器搜索「任务看板」「实例」，确认结果行出现「实例」标签。

### QA-07（P2）H2 console 端口口径不一致（8080 vs 18080）

- **位置**：`src/data/topics-project-a.json:72`（entity 篇）：「启动后打开 `http://127.0.0.1:8080/h2-console`」。
- **实际**：同分块 overview/skeleton 的启动命令统一用 `--server.port=18080`，verify 脚本也用 18080；entity 篇没有给出启动命令，却使用默认端口 8080。读者若按 skeleton 的 18080 启动，再访问 8080 会连不上。
- **修复建议**：entity 篇改成「若按前面的命令用 18080 启动，则打开 `http://127.0.0.1:18080/h2-console`；用默认配置启动则是 8080」；或统一直说 18080。
- **修复后验证**：人工核对；该 URL 本身可用（H2 console 已开启，jar 实跑 `GET /h2-console` 返回 302 到 `/h2-console/`）。

### QA-08（P2）EVIDENCE 中接口用例数量表述不准

- **位置**：`docs/PROJECT-EVIDENCE.md:6`。
- **原文**：「H2 与 MySQL 两种 profile 下 13 条接口用例全部符合 spec」。
- **实际**：H2 profile 是 13 条 curl（H1–H13）；MySQL profile 是 7 条（M1–M7，见该文件 `:135-141`），合计 20 次调用；`verify.mjs` 的自动化断言是 12 条。三组数字被压成了一句「13 条」。
- **修复建议**：改为「H2 profile 13 条 curl、MySQL profile 7 条 curl 全部符合 spec；`verify.mjs` 12 条断言 PASS / 退出 0」。
- **修复后验证**：人工核对 `docs/PROJECT-EVIDENCE.md` 第 6 行与两张用例表。

### QA-09（P2，提交面风险）示例工程与新增资产整体未跟踪

- **现象/证据**（HEAD `04eb182`）：
  ```bash
  git status --porcelain examples/        # ?? examples/（整个示例工程未跟踪）
  git status --porcelain | grep -E "topics-project|PROJECT-SPEC|PROJECT-EVIDENCE|project-example"  # 均 ??
  git check-ignore -v examples/task-board/target   # examples/task-board/.gitignore:1:target/
  git ls-files examples/task-board/target | wc -l  # 0（target 未泄漏，符合要求）
  ls .gitignore                            # 不存在（仓库根无 .gitignore）
  du -sh tmp/                              # 26M，111 个未跟踪项（render-check 截图/报告）
  ```
- **影响**：`target/` 已被示例工程自带 `.gitignore` 正确忽略，未泄漏；但 `examples/` 整目录、`tools/project-example/`、两个 project JSON、`docs/PROJECT-SPEC.md`、`docs/PROJECT-EVIDENCE.md` 均未跟踪，若提交时只 `git add -u` 会漏掉整个第五分块；`tmp/` 26 MB 与 `dist/` 构建改动也需决定是否入库。
- **建议**：提交时显式 `git add examples tools/project-example src/data/topics-project-a.json src/data/topics-project-b.json docs/PROJECT-SPEC.md docs/PROJECT-EVIDENCE.md docs/PROJECT-QA-REPORT.md`；仓库根新增 `.gitignore` 至少忽略 `tmp/`；`dist/` 若继续作为发布产物跟踪，需确认本次 build 改动是否应一并提交。**不要求删除任何文件。**
- **验证**：`git status --short` 确认无 `target/`、无 `tmp/` 进入暂存区。

## 五、遗留风险与未覆盖项

1. **MySQL profile 未复跑**：核查时本机 3307 无 LISTENING，无法复现 `docs/PROJECT-EVIDENCE.md` 的 M1–M7。已静态核对 `application-mysql.yml`（3307/taskboard_example、`ddl-auto: update`、MySQLDialect）与文章描述一致，且 H2 与测试侧未发现编造痕迹；但「MySQL 端到端」仍是唯一未被本轮实测的工程面。建议 Lead 在能启动 MySQL 的环境复跑一次 M1–M7（或明确标注该矩阵为 2026-11-27 一次性证据）。
2. **render-check 对详情页只跑移动宽度**：脚本按 `isDetail = route.split('/').length > 2` 判定，`--all` 时详情页只渲染 390×844。本轮另用 puppeteer 抽查 `/#/topics/project/project-error` 桌面 1440 px 无横向溢出、无 console 错误，但未逐篇覆盖 10 个详情页的桌面宽度；建议后续把详情页桌面端纳入 render-check。
3. **复制功能只实测一篇**：`project-dto` 已确认按钮/反馈/剪贴板内容（683 字符）正常；其余 9 篇共用同一渲染与复制逻辑，未逐篇点击。另外无头浏览器需 CDP 授权剪贴板，真实浏览器无此问题。
4. **围栏逐字比对的边界**：34 个围栏中 33 个按「归一化 CRLF 后整体包含」命中；bash 围栏与 README/yml 的对应关系靠人工确认，overview 目录树是人工判断为「简化示意」而非逐字代码。若后续作者改动工程代码，需重跑 `check-project-draft.mjs`（它会给不一致 warning，但不阻断）。
5. **未知路径 500 的取舍**：`GET /api/nope` 实测返回 500 `application/problem+json`（`GlobalExceptionHandler.java:81` 的 `@ExceptionHandler(Exception.class)` 接住 `NoResourceFoundException`）。`project-error` 篇已把它作为「常见坑」如实写出并给出修复方向，属于文档与示例一致，不计缺陷；但示例工程未落地该 404 映射，若追求「示例即最佳实践」，可作为后续增强（非本轮发布门槛）。
6. **来源链接只验可达性**：15 个唯一 URL 全部 HTTP 200，但未逐条核对锚点与文章引用点是否精确对应；白名单由 `validate-topics.mjs` 保证。
7. **旧报告被整体覆盖**：`docs/PROJECT-QA-REPORT.md` 原为 2026-11-27 verifier 的 task-24 报告（7096 B，结论 pass，未覆盖前端/render-check/导语/`-q` 行为）。本报告覆盖该文件；旧版工程侧数据（12 测试、13 条 H2 curl、verify 12 断言）本轮已独立复跑一致。
8. **tmp/ 与 dist/ 已跟踪产物的提交噪音（复审新增）**：仓库根 `.gitignore` 只对未跟踪文件生效；`git ls-files tmp | wc -l` = 341，`dist/` 同样被跟踪，执行 `render-check`/`build` 后会出现大量 ` M`（均为生成物，无人工内容修改）。不影响功能与发布内容，建议 Lead 决策是否 `git rm -r --cached tmp/` 或把截图产物移出仓库。
9. **README 来源链接统计口径（复审新增）**：`README.md:35` 的「66/66 来源链接 200」是四块时代 `docs/TOPIC-QA-REPORT.md:14` 的去重口径，当前五块 source entries 99、唯一 URL 72（project 15 个）；建议按 QA-11 澄清，不影响内容正确性。

## 六、复审记录（2026-11-30）

### 6.1 复审范围与方法

- **触发**：Lead 按首轮报告修复 QA-01～QA-09 后要求独立复验（任务板 task-5 复审，revision 6，owner: project-qa）。
- **方法（全部本轮真实执行）**：重跑 `node scripts/validate-topics.mjs`、`node scripts/check-project-draft.mjs`（A/B 两文件）、`npm run validate:project`、`npm run build`、`node scripts/render-check.mjs --all`、`node tools/project-example/verify.mjs`；用 puppeteer-core 独立抽查 `/#/topics`、`/#/topics/project`、搜索对话框、`/#/about` 与 10 个 project 详情页（移动 390×844，桌面 1440×900 抽查）；对照源码与 `git` 状态逐条核对修复。
- **环境**：同 2.1（node v20.19.0、Maven 3.9.15、JDK 25.0.2、Boot 3.5.16、puppeteer-core 24.43.1）；预览站仍是 Lead 启动的 `http://127.0.0.1:4173`（未重启、未 kill）。复审期间有并发 agent 在更新 Redis 模块并重建 `dist/`。

### 6.2 修复项逐条复验

| 缺陷 | 修复内容（Lead） | 独立复验证据 | 复审结果 |
| --- | --- | --- | --- |
| QA-01（P1） | `TopicsView.vue:43` 改「五块怎么分」；`:52` 边界说明补「实例」 | `grep -n "四块" src/views/TopicsView.vue` 无输出；puppeteer `/#/topics` innerText 含「五块怎么分」「实例回答」，不含「四块」；桌面/移动 overflow=false | 通过 |
| QA-02（P1） | B 五篇各补 2–3 句导语；`check-project-draft.mjs:237-240` 加硬校验 | 数据层导语 118–134 字符；10 个详情页首个子元素均为 `P`，B 五篇首段 CJK 78–92；`npm run validate:project` 0 错误 | 通过 |
| QA-03（P2） | entity/repository/service 的 `mvn -q clean test` 改 `mvn clean test` | `grep -n "mvn -q clean test" src/data/topics-project-a.json src/data/topics-project-b.json` 无命中；`mvn clean test` 实跑输出 `Tests run: 12, Failures: 0, Errors: 0, Skipped: 0`（19.622 s） | 通过 |
| QA-04（P2） | run 篇改为「本工程 `application.yml` 显式暴露 health/info/metrics；Boot 默认只 health」 | `b.json:114` 文案已改；与 `examples/task-board/src/main/resources/application.yml` 的 `management.endpoints.web.exposure.include` 一致 | 通过 |
| QA-05（P2） | overview 目录树重画，补 README/.gitignore/src/test、修树线 | `a.json:26` 目录树无 `│   │` 错位；列出的路径全部真实存在；test 行注明「两个测试类，见第 9 章」 | 通过（1 处小观察 QA-10） |
| QA-06（P2） | 搜索徽标 `item.topicLabel \|\| '专题'`，`useSearch.js:45` 提供 topicShort | puppeteer 搜索「任务看板」→ 2 条结果徽标均为「实例」，无「专题」旧徽标；`SearchDialog.vue:105` 已改 | 通过 |
| QA-07（P2） | entity 篇 H2 console 改 18080 并说明不传 `--server.port` 时是 8080 | `a.json:72` 文案已改 | 通过 |
| QA-08（P2） | EVIDENCE:6 改「H2 13 条、MySQL 7 条 curl；verify 12 断言 PASS/exit 0」 | 对照 `docs/PROJECT-EVIDENCE.md:6` 与 H1–H13 / M1–M7 表一致 | 通过 |
| QA-09（P2） | 新建仓库根 `.gitignore`（`node_modules/`、`tmp/`） | `.gitignore` 5 行存在；`git check-ignore --no-index -v tmp/ tmp/render-report.json` → `.gitignore:5:tmp/`；`examples/task-board/target` 仍由 `examples/task-board/.gitignore:1:target/` 忽略 | 部分通过（跟踪残留见 6.4） |

### 6.3 回归验证结果

| # | 检查项 | 命令 | 结果 | 关键输出 |
| --- | --- | --- | --- | --- |
| 1 | 分块校验 | `node scripts/validate-topics.mjs` | 通过 | 5 块 10/12/9/6/10，`✅ 校验通过：0 个错误`，exit 0 |
| 2 | 项目草稿校验 | `node scripts/check-project-draft.mjs a.json`；B 同；`npm run validate:project` | 通过 | 10 条 0 错误；A 2 条 bash 围栏「命令非源码」警告（预期，人工确认） |
| 3 | 导语硬校验 | 源码审阅 `scripts/check-project-draft.mjs:237-240` | 通过 | `cjkCount(lead) < 20` 即 `fail(...)`，B 五篇均通过 |
| 4 | 构建 | `npm run build` | 通过 | `✓ built in 3.06s`，exit 0 |
| 5 | 全站渲染 | `node scripts/render-check.mjs --all` | 基本通过 | 422 页，2 个问题均为 `mobile__commands_linux_linux-ss` 的 404（并发重建 `dist/` 的瞬时故障；复测该路由 h1「ss」、无 404/console 错误）；project 11 页 `overflow=[]`、`consoleErrors=[]` |
| 6 | project 页面 | puppeteer：列表 + 10 详情 | 通过 | 列表 h1「Spring Boot Web 项目实例」、cards=10、侧栏「实例 10」；详情 h1 正确、TOC 4 条、复制按钮数=代码块数（2–7）、首段 `P`；无 console 错误 |
| 7 | 搜索徽标 | puppeteer 输入「任务看板」 | 通过 | 2 条结果徽标均为「实例」 |
| 8 | About 数据 | puppeteer `/#/about` | 通过 | 「47篇 企业实战专题 5块 专题分块 1个 可运行示例工程」 |
| 9 | 端到端 verify | `node tools/project-example/verify.mjs` | 通过 | `PASS 12 / FAIL 0（共 12 条）`，exit 0；`.verify.lock` 已清理 |
| 10 | 口径 grep | `grep -rn "四个分块\|四块\|四篇\|四种写法\|37 篇" src/ README.md index.html docs/TOPIC-SPEC.md` | 通过 | 仅命中 `docs/TOPIC-SPEC.md:20/:33`，该文件第 3 行声明只覆盖前四个分块（project 契约见 PROJECT-SPEC），属合法历史范围；`src/` 无残留 |

### 6.4 复审新观察（P2，均不阻断）

- **QA-09 残留（P2）**：根 `.gitignore` 对已跟踪文件无效——`git ls-files tmp | wc -l` = 341（`tmp/` 下 341 个文件已被 git 跟踪，`render-check` 会持续修改并产生 ` M tmp/...`）；`dist/` 同样被跟踪。建议 Lead 决策是否 `git rm -r --cached tmp/`（或把截图产物移出仓库），并确认 dist 发布产物的提交策略。`examples/` 整体仍未跟踪（Lead 已说明用户未要求提交，属待提交清单风险而非泄漏）。
- **QA-10（P2）**：`src/data/topics-project-a.json:26` 目录树中 `dto/` 行无子项注释（README 的目录树列出了 6 个 DTO 文件），与 `src/test` 行「两个测试类，见第 9 章」的粒度不一致，读者可能误以为 dto 为空。建议补 `TaskCreateRequest.java` 等子项，或注「6 个 record，见第 4 章」。
- **QA-11（P2）**：`README.md:35`「专题模块自动审计 0 错误，66/66 来源链接 200」中的 66 是四块时代 `docs/TOPIC-QA-REPORT.md:14` 的去重数；当前五块 source entries 99、唯一 URL 72（project 15 个）。数字不用于内容统计，但「专题模块」已含五块，建议改写为「前四块 66/66（TOPIC-QA）+ 项目实例 15/15（本报告）」以免误读。
- **render-check 的 2 个问题（非 project，瞬时）**：`mobile__commands_linux_linux-ss` 的 404 控制台错误发生在并发 agent 重建 `dist/` 期间；复测该路由正常，判为环境瞬时故障而非站点缺陷。提示：并发构建期间全站冒烟可能误报，建议 QA 与 build 错开。
- **A/B 篇导语长度差异（观察，不记缺陷）**：A 五篇首段 CJK 51–76、B 五篇 78–92，均满足「1 段、2–4 句」要求。

### 6.5 复审结论

**通过。** 首轮 2 个 P1（QA-01、QA-02）已修复并经独立复验；7 个 P2 中 6 个完全修复，QA-09 部分修复（根 `.gitignore` 已生效，已跟踪的 tmp 产物需 Lead 决策）；新发现 2 个 P2 观察（QA-10、QA-11）与 1 个非 project 的环境瞬时问题，均不阻断发布。建议发布前处理 QA-09 的跟踪策略，并按 QA-10/QA-11 做两处小文案修正。

## 附录 A：关键命令与真实输出摘录

```text
$ node scripts/validate-topics.mjs
...（5 块明细：conventions 10 / interview 12 / layers 9 / coordinates 6 / project 10）...
✅ 校验通过：0 个错误        # exit 0

$ node scripts/check-project-draft.mjs src/data/topics-project-a.json
==== 项目实例文章校验 ====
- 检查文件：topics-project-a.json
- 条目数：5
✅ 项目实例文章校验通过      # exit 0；B 文件同样通过

$ cd examples/task-board && mvn clean test
Tests run: 12, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
Total time: 19.622 s

$ node tools/project-example/verify.mjs
PASS mvn clean package 产出 examples\task-board\target\task-board-1.0.0.jar
PASS 启动并探活 /actuator/health -> 200 {"status":"UP"}
PASS 1 创建任务 -> 201 + Location + status=TODO + createdAt
...
==> 断言结果：PASS 12 / FAIL 0（共 12 条）   # exit 0

$ npm run build
✓ built in 3.10s             # exit 0

$ node scripts/render-check.mjs --all
共检查 412 个页面，问题 0 个   # exit 0，problems=[]

# 手工探针（jar --server.port=18080，H2 空库）
GET  /actuator/health                    -> 200 {"status":"UP"}
POST /api/tasks                          -> 201, Location: http://127.0.0.1:18080/api/tasks/1
GET  /api/tasks/99999                    -> 404 {"title":"任务不存在","detail":"任务不存在: 99999"}
PATCH /api/tasks/1/status {"status":"DONE"}  -> 409 {"title":"状态流转不合法","detail":"不允许的状态流转: TODO -> DONE"}
PATCH /api/tasks/1/status {"status":"DOING"} -> 200, status=DOING
GET  /api/tasks?size=101                 -> 400 {"title":"请求参数不合法","detail":"size 必须在 1 到 100 之间"}
GET  /api/tasks?page=-1                  -> 400 {"title":"请求参数不合法","detail":"page 不能小于 0"}
GET  /api/tasks/abc                      -> 400 {"title":"请求参数类型错误","detail":"参数 id 类型不正确"}
POST /api/tasks {"title":"   "}          -> 400 {"title":"参数校验失败","errors":[{"field":"title","message":"title 不能为空"}]}
POST /api/tasks 坏 JSON                   -> 400 {"title":"请求体无法解析"}
DELETE /api/tasks/1                      -> 204（无 body），再 GET -> 404
GET  /api/nope                           -> 500 {"title":"服务器内部错误", ...}   # 与 error 篇「常见坑」一致
GET  /h2-console                         -> 302 /h2-console/
stats                                    -> {"total":1,"byStatus":{"TODO":1,"DOING":0,"DONE":0},"overdue":0}

$ cd examples/task-board && mvn -q clean test >/tmp/qa-mvnq.log 2>&1; echo $?
0
$ grep -c "Tests run" /tmp/qa-mvnq.log
0                            # -q 抑制汇总行（QA-03 证据）

$ ls -l examples/task-board/target/task-board-1.0.0.jar
-rw-r--r-- 1 ... 60861107 Nov 29 23:50 ...   # 与 PROJECT-EVIDENCE 记录一致

$ git check-ignore -v examples/task-board/target
examples/task-board/.gitignore:1:target/     # target 被忽略，未泄漏
```

### A.2 复审（2026-11-30）关键输出

```text
$ node scripts/validate-topics.mjs
✅ 校验通过：0 个错误        # 5 块 10/12/9/6/10，exit 0

$ node scripts/check-project-draft.mjs src/data/topics-project-a.json
⚠️  2 个警告（bash 围栏不来自源码，人工确认）
✅ 项目实例文章校验通过      # exit 0；B 文件无警告
$ npm run validate:project
- 条目数：10；✅ 项目实例文章校验通过   # 0 错误

$ npm run build
✓ built in 3.06s             # exit 0

$ node scripts/render-check.mjs --all
共检查 422 个页面，问题 2 个  # 2 条均为 mobile__commands_linux_linux-ss 的 dist 并发重建 404；复测正常
# project 11 页（列表 + 10 详情）：consoleErrors=[]、overflow=[]、scrollWidth=innerWidth

$ node tools/project-example/verify.mjs
PASS 1 创建任务 -> 201 + Location + status=TODO + createdAt
...
PASS 12 size=101 -> 400
==> 断言结果：PASS 12 / FAIL 0（共 12 条）；退出码 0；.verify.lock 已清理

# puppeteer 复验（预览站 4173）
/#/topics innerText 含「五块怎么分」=true、「四块」=false
/#/topics/project h1=「Spring Boot Web 项目实例」，cards=10，侧栏「实例 10」
搜索「任务看板」→ 2 条结果，徽标均为「实例」
10 个详情页：首段 P（CJK 51–92）、TOC 4、复制按钮数=代码块数（2–7）、console 错误 0
/#/about：「47篇 企业实战专题 5块 专题分块 1个 可运行示例工程」
```

## 附录 B：本轮核查未修改的文件

本报告是唯一人工编写的文件（`docs/PROJECT-QA-REPORT.md`）。未修改文章 JSON、示例工程源码、脚本、前端代码；未执行 `git commit`。按任务要求执行 `npm run build`、`node scripts/render-check.mjs --all` 会重写 `dist/` 与 `tmp/` 下的构建/截图产物（这些路径在核查开始前就已处于 dirty 状态，未做额外改动、未提交）；核查过程中启动的临时 jar 已在 18080 端口清理（`taskkill`），预览站 4173 未动。

复审轮（2026-11-30）同样只写本报告；重跑 `build`/`render-check`/`verify.mjs` 会重写 `dist/`、`tmp/` 与 `examples/task-board/target/` 下的生成物（`tmp/` 中 341 个文件已被 git 跟踪、`dist/` 亦被跟踪，故 `git status` 会出现 ` M`，均为生成物，无人工内容修改；`target/` 已被 `.gitignore` 忽略）。复审未改动文章、源码、脚本与前端。