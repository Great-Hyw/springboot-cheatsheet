# 项目实例专题 v3「代码优先」独立 QA 报告

- 核查者：project-qa（独立于 Lead / writer-a / writer-b）
- 任务：共享任务板 task-18
- 日期：2026-11-30
- 范围：`src/data/topics-project-a.json`（6 篇）+ `src/data/topics-project-b.json`（6 篇），共 12 篇；含写法契约、代码真实性、静态校验、浏览器渲染
- 报告文件：本文件（新建，未覆盖 `docs/PROJECT-QA-V2-REPORT.md`）

## 一、结论

**最终结论（2026-11-30 13:10，复审后）：通过 —— 0 个 P0 / 0 个 P1 / 0 个 P2，仅余 3 条 P3 观察（见 §六）。**

首轮结论为「不通过：0 个 P0、1 个 P1、7 个 P2」；Lead 修复 P1 与全部 P2 后重新打开本任务，本次复审逐项确认修复到位（详见 §六），最终判通过。

重写方向整体有效：静态校验 0 错误；12 篇里有 11 篇抽检代码与工程源码一致；全文代码行占比 54.3%–82.2%（契约要求 ≥35%）；4 个渲染抽查页代码高亮正常、控制台 0 错误、无横向溢出。

阻塞项只有一个：`project-overview` 的「统一异常」围栏**编造了工程中不存在的异常类与 ProblemDetail 标题**（`TaskNotFoundException`、`InvalidStatusTransitionException`、`pd.setTitle("任务不存在")`）。工程实际使用 `NotFoundException` / `ConflictException`，404/409 的 `title` 由 `ProblemDetail` 的 reason phrase 决定（`Not Found` / `Conflict`），该围栏属于「不存在的类 + 与实际行为不符」的双重失真。读者照抄这一小节的代码会编译失败。

修复 P1（建议同批修 P2，特别是 P2-1 的误导性节选与 P2-4 的不可复制命令）后可判通过。

## 二、环境与方法

| 项 | 值 |
|---|---|
| 仓库 | `D:\windowsisland\springboot-cheatsheet`（Git Bash：`/d/windowsisland/springboot-cheatsheet`） |
| HEAD | `04eb182`，核查前工作区已 dirty（并发 agent 仍在改共享文件） |
| 文章 mtime | a.json `2026-11-30 12:54:02`、b.json `2026-11-30 12:50:56` |
| Node / npm | v20.19.0 / 10.8.2 |
| 浏览器 | 本机 Chrome（puppeteer-core headless） |
| 站点 | 4173 preview（`http://127.0.0.1:4173`，核查时 200）；5174 dev server 同时存活 |
| 契约 | `docs/PROJECT-SPEC.md` §7「写法（2026-11-30 起，代码优先）」与 §8 验收 |

方法（全部为独立实跑或程序化比对，未采用 writer/Lead 自检数字）：

1. **代码真实性**：解析 12 篇 content，按小节与语言提取全部代码围栏；去掉本次新增的 `//` 中文注释行后，与 `examples/task-board/backend` / `frontend` 真实文件做「连续块包含」与「逐行覆盖」双重比对；每篇至少人工复核 2–3 段，重点看注解说明。
2. **编造扫描**：对文章中的类名、注解名、`/api` 端点、配置键、反引号路径做批量提取，再与工程源码树逐项核对，人工排除扫描误报。
3. **写法契约**：程序统计每篇的小节数、代码围栏数、代码行占比、导语句数、「这一章做什么」行数、围栏前说明行数、「常见坑」每条行数、纯叙述段落句数。
4. **静态校验**：`node scripts/validate-topics.mjs`、`node scripts/check-project-draft.mjs src/data/topics-project-a.json src/data/topics-project-b.json --all`。
5. **渲染**：`npm run build` 后，对 4173 预览站做 puppeteer 抽查（overview / auth 桌面 1440×900，board / deploy 移动 390×844），记录 h1、`.prose pre` 数、`.code-copy` 数、hljs 高亮 span、TOC、`scrollWidth`、控制台错误与失败请求。
6. **来源检查**：提取 24 条 sources，核对白名单并用 `curl -4` 逐个探活。

说明：`npm run build` 会重写仓库中已被跟踪的 `dist/` 构建产物（核查前该目录已是 dirty 状态）；除此之外本次**未修改任何文章、源码、脚本或数据文件**，也未 git commit。唯一人工新增文件是本报告。

## 三、逐项结果表

| # | 核查项 | 结果 | 证据 / 关键数字 |
|---|---|---|---|
| 1 | 12 篇结构与元数据 | 通过 | 每篇恰好 4 个 `##`（这一章做什么/代码怎么写/怎么验证/常见坑）；正文汉字 500–608；fences 合计 77 段 |
| 2 | `validate-topics.mjs` | 通过 | 5 块 10/12/9/6/12 = 49 篇，`✅ 校验通过：0 个错误`，EXIT 0 |
| 3 | `check-project-draft.mjs --all` | 通过（有噪音警告） | `条目数 12`、`✅ 项目实例文章校验通过`、EXIT 0；同时打印 69 条「代码围栏与源码未逐字匹配…请人工确认」警告，逐条人工判定后均非错误（见 §五） |
| 4 | 代码真实性（每篇 2–3 段） | **部分通过（11/12）** | 11 篇去注释后连续块/逐行比对一致；`project-overview` 编造异常类（P1-1），另有节选失真（P2-1） |
| 5 | 注解说明准确性 | 通过（overview 除外） | `@Version` 乐观锁、`@Enumerated(EnumType.STRING)`、`@Transactional(readOnly=true)`、`@ManyToOne(LAZY)+@JoinColumn`、`@Validated/@Min/@Max`、`@ResponseStatus(201/204)`、`@DataJpaTest+@AutoConfigureTestDatabase(replace=NONE)`、`@PrePersist/@PreUpdate`、JWT HS256/ResourceServer、Flyway `ddl-auto=validate`、Vite `/api` 代理、compose healthcheck 逐项核对与源码一致 |
| 6 | 编造扫描（类/字段/端点/配置键/路径） | **部分通过** | 仅 `project-overview` 命中 2 个不存在的异常类 + 1 个不实标题；端点 `/api/**`、配置键、DTO 字段未发现编造；2 条路径告警为扫描脚本误报（`-f examples/...` 截断、正文反引号注解名） |
| 7 | 行内文件路径真实性 | 通过 | 反引号路径逐个 `fs.existsSync` 对照工程，0 个不存在（排除上述误报） |
| 8 | 命令可复制执行 | **部分通过** | skeleton/database/auth/repository/service/controller/frontend/board/test 的命令路径、端口、脚本名均存在；`project-deploy` 的 bash 围栏 cwd 错误（P2-4） |
| 9 | 写法契约：`## 代码怎么写` ≥4 围栏 | **1 篇不达标** | 11 篇为 4–7 段；`project-test` 仅 3 段（P2-2） |
| 10 | 写法契约：代码行占比 ≥35% | 通过 | 54.3%（database）–82.2%（frontend），全部达标 |
| 11 | 写法契约：导语 2–4 句 | **1 篇不达标** | 11 篇为 2–3 句；`project-deploy` 5 句（P2-3） |
| 12 | 写法契约：`这一章做什么` ≤4 短行 | **1 篇不达标** | 11 篇为 3–4 行；`project-overview` 在 4 条 bullet 后放了 12 行目录树围栏（P2-5） |
| 13 | 写法契约：`常见坑` 每条 ≤1 行 | 通过 | 各篇 3–4 条，均为单行 bullet，无续行 |
| 14 | 写法契约：禁止连续 >3 句纯叙述 | 通过（导语除外） | 正文段落（排除列表/表格/代码）逐段统计，无 >3 句段落；仅 deploy 导语 5 句 |
| 15 | 围栏前说明 ≤1 行 | 通过 | 12 篇代码小节的每段围栏前均为 0–1 行说明 |
| 16 | 桌面/移动无横向溢出 | 通过 | 1440：overview/auth `scrollWidth=innerWidth=1440`；390：board/deploy `scrollWidth=innerWidth=390` |
| 17 | 代码高亮 / 复制按钮 / TOC | 通过 | overview/auth/board/deploy：`pre`=10/7/5/5，`.code-copy` 同数，hljs span 198/132/290/104，TOC 各 4 条 |
| 18 | 控制台错误 / 失败请求 | 通过 | 4 页均为 `consoleErrors: []`、`failedRequests: []` |
| 19 | 站点构建 | 通过 | `npm run build` EXIT 0，`✓ built in 4.41s`（chunk >1200 kB 为既有警告） |
| 20 | sources 白名单与可访问性 | 通过 | 24 条 / 23 唯一 URL，全部 https；域名均在白名单（`router.vuejs.org` 为 `vuejs.org` 子域，checker 按子域放行）；`curl -4` 23/23 返回 200 |

## 四、缺陷清单

### P1-1　project-overview 的异常处理围栏编造了不存在的类与标题

- **文件:行**：`src/data/topics-project-a.json`（entry 第 6 行，`project-overview`；content 第 112、121–137 行）
- **严重级**：P1
- **问题**：
  - content L125–136 的 `GlobalExceptionHandler` 围栏写了 `@ExceptionHandler(TaskNotFoundException.class)`、`@ExceptionHandler(InvalidStatusTransitionException.class)`，工程中**不存在**这两个类。
  - 同一围栏 `pd.setTitle("任务不存在")` 与真实行为不符：实际 `GlobalExceptionHandler.problem(...)` 把 `title` 设为 HTTP reason phrase，404 的 title 是 `Not Found`，409 是 `Conflict`。
  - content L112 的 Service 围栏 `throw new InvalidStatusTransitionException(...)` 同样是编造，实际为 `throw new ConflictException("非法状态流转: " + current + " → " + targetStatus);`（`backend/src/main/java/com/example/taskboard/task/TaskServiceImpl.java:144`）。
- **复现命令**：
  - `grep -rn "TaskNotFoundException\|InvalidStatusTransitionException" examples/task-board/backend/src` → 无输出
  - `grep -n "setTitle" examples/task-board/backend/src/main/java/com/example/taskboard/common/GlobalExceptionHandler.java` → 仅 `problem()` 内 `pd.setTitle(status.getReasonPhrase())`
  - 启动后端后 `curl -i http://127.0.0.1:18080/api/tasks/999999` → 404，ProblemDetail `title` 为 `Not Found`
- **修复建议**：把围栏替换为真实写法（`@ExceptionHandler(ApiException.class)` + 统一的 `problem(status, detail, request)`；标题交给 `getReasonPhrase()`；异常类用 `NotFoundException`/`ConflictException`），或至少改掉两个不存在的类名与 `setTitle("任务不存在")`，并在小节里标明「节选」。

### P2-1　project-overview 多处代码节选失真，容易误导读者

- **文件:行**：`src/data/topics-project-a.json`（entry 第 6 行；content 第 52、99、105、110、145、154、170 行）
- **严重级**：P2
- **问题**：
  - L52 SecurityConfig 只保留 `/api/auth/**`、`/actuator/health` 两个 `permitAll`，注释写「登录、探活放行」，实际还放行 OPTIONS、`/actuator/health/**`、`/v3/api-docs/**`、`/swagger-ui/**`、`/swagger-ui.html`、`/h2-console/**`（`SecurityConfig.java:114-124`）。
  - L110 注释「TODO→DOING→DONE」漏了 `DOING→TODO`、`DONE→DOING` 两条边（`TaskServiceImpl.java:38-41`）。
  - L145 `@Table` 只列 `idx_tasks_owner_status`，实际还有 `idx_tasks_status_priority`（`Task.java:24-27`）。
  - L154 `@ManyToOne` 缺少实际源码中的 `optional = false`。
  - L170 H2 URL 截断为 `jdbc:h2:mem:taskboard;MODE=MySQL`，实际还有 `DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1`。
  - L99 `save(task)` 实际为 `saveAndFlush(task)`；L105 `taskRepository.search(...)` 实际为 `findAll(specification, pageable)`（无 `search` 方法）。
- **复现命令**：`sed -n '110,125p' examples/task-board/backend/src/main/java/com/example/taskboard/config/SecurityConfig.java`；`sed -n '36,42p;98,102p' examples/task-board/backend/src/main/java/com/example/taskboard/task/TaskServiceImpl.java`；`sed -n '23,32p' examples/task-board/backend/src/main/java/com/example/taskboard/task/Task.java`
- **修复建议**：这些点要么补全成真实代码，要么在围栏前明确写「节选」；L110 的注释改成完整的四条边，避免把状态机写成单向链。

### P2-2　project-test 的「代码怎么写」只有 3 段围栏（契约要求 ≥4）

- **文件:行**：`src/data/topics-project-b.json`（entry 第 102 行，`project-test`）
- **严重级**：P2
- **复现命令**：`node -e "const p=require('./src/data/topics-project-b.json');const c=p.items.find(i=>i.id==='project-test').content;const s=c.split('## 代码怎么写')[1].split('## 怎么验证')[0];console.log((s.match(/^\`\`\`/gm)||[]).length/2)"` → 3
- **修复建议**：补一段短围栏（例如 `verify.mjs` 的断言调用、或 `mvn -Dtest=TaskApiIntegrationTest test` 的命令块），达到 ≥4 段。

### P2-3　project-deploy 导语 5 句（契约要求 2–4 句）

- **文件:行**：`src/data/topics-project-b.json`（entry 第 126 行，`project-deploy`，首个 `##` 之前）
- **严重级**：P2
- **复现命令**：`node -e "const p=require('./src/data/topics-project-b.json');const c=p.items.find(i=>i.id==='project-deploy').content;const i=c.indexOf('## ');const t=c.slice(0,i);console.log(t.split(/[。！？]/).filter(s=>s.trim()).length)"` → 5
- **修复建议**：拆成两段（仍属导语），或删 1–2 句并入「这一章做什么」。

### P2-4　project-deploy 的 bash 围栏命令不可直接复制执行（cwd 错误）

- **文件:行**：`src/data/topics-project-b.json`（entry 第 126 行，`project-deploy`；content 第 137–144 行）
- **严重级**：P2
- **问题**：同一围栏里先 `cd examples/task-board/backend`，再 `cd ../../frontend && npm run dev`，随后仍按仓库根相对路径执行 `cp examples/task-board/.env.example examples/task-board/.env` 和 `cd examples/task-board && docker compose up --build`；实际执行到 `cp` 时 cwd 已在 `frontend`，路径失效；且 `npm run dev` 是前台阻塞进程，后续命令不会自动执行。这与契约「命令必须可复制执行」冲突。
- **复现命令**：在干净 shell 中逐行复制该围栏执行，`cp`/`docker compose` 会因路径不存在失败。
- **修复建议**：拆成三段（后端启动 / 前端启动 / 容器启动），或统一改为可从仓库根一次执行的写法（如 `cd examples/task-board && ...`，前端单独一段）。

### P2-5　project-overview 的「这一章做什么」超过 4 条短行（含目录树）

- **文件:行**：`src/data/topics-project-a.json`（entry 第 6 行，`project-overview`）
- **严重级**：P2
- **问题**：该小节为 4 条 bullet + 12 行 `text` 目录树围栏，整节共 15 个非空行，超过契约「≤4 条短行」。
- **复现命令**：解析 content，截取 `## 这一章做什么` 到下一个 `##` 之间的非空行 → 15 行。
- **修复建议**：目录树移到「代码怎么写」或删除；这一章只留 3–4 条 bullet。

### P2-6　project-database 的 V2 种子数据只展示 1/6 条且未标注节选

- **文件:行**：`src/data/topics-project-a.json`（entry 第 54 行，`project-database`）
- **严重级**：P2
- **问题**：正文称「V2：admin/demo 两个账号 + 6 条示例任务」，SQL 围栏只展示 2 个用户和第 1 条任务，围栏中无省略号或「节选」提示，读者容易误以为种子只有 1 条任务。
- **复现命令**：`grep -c "INSERT INTO tasks" examples/task-board/backend/src/main/resources/db/migration/V2__seed.sql` → 6（文章只展示其中 1 条）
- **修复建议**：在围栏前加一句「节选，完整 6 条见 V2__seed.sql」，或用注释标出省略位置。

### P2-7　`docs/PROJECT-SPEC.md` §7 契约整行重复

- **文件:行**：`docs/PROJECT-SPEC.md:194` 与 `:195`
- **严重级**：P2（文档）
- **问题**：「**写法（2026-11-30 起，代码优先）**」这一整条契约在相邻两行重复出现，属编辑错误。
- **复现命令**：`sed -n '194,195p' docs/PROJECT-SPEC.md` → 两行内容相同
- **修复建议**：删除其中一行。

## 五、遗留风险与说明

1. **check-project-draft 的 69 条警告不构成缺陷，但噪音很大**：该脚本不剥 `//` 中文注释、也不识别「节选」，因此所有加注释的 java 围栏与压缩后的节选都会触发「未逐字匹配…请人工确认」。本次逐条人工判定：`project-service` 6/6、`project-controller` 5/5、`project-test` 3/3 的 java 围栏在去注释后连续块 100% 命中；其余警告均为真实节选（SPEC 允许「逐字引用关键行即可，不要求整文件」）。建议脚本改进：比对前先剥掉只含 `//`/`#` 的注释行，并对含 `...` 的围栏按「行级覆盖」而非整段匹配。
2. **渲染覆盖有限**：只抽了 4 页（overview/auth 桌面、board/deploy 移动），未对全部 12 篇做双端截图；`.code-copy` 按钮数量正常但本次未实际点击复制（v2 阶段已用过 CDP 剪贴板权限验证该组件可用）。
3. **未实跑后端测试与前端构建链**：本次是文章重写核查，未改工程代码，故未重跑 `mvn clean test`（v2 QA 已独立复跑 42/42）与 `verify.mjs`（47 PASS）；本次只跑站点 `npm run build` 与浏览器渲染。
4. **并发修改风险**：仓库有另一个 agent 会话在改 Redis 相关内容（README/dist/src 等共享文件），本报告结论基于 2026-11-30 12:50–13:00 的文章状态（a.json 12:54、b.json 12:50）；若之后文章再被修改，需要重新抽查。
5. **节选问题的定级**：P2-1 中部分条目属于「合理节选」，Lead 可以只修真正误导的 L52 注释、L110 状态机注释与 L145 索引；其余可不改。P1-1 必须修。
6. **报告文件状态**：`docs/PROJECT-QA-V3-REPORT.md` 为新建未跟踪文件；未改文章/源码/脚本，未 `git commit`。

## 六、复审记录（2026-11-30 13:05–13:10）

**触发**：Lead 按首轮报告修复 P1/P2 后，将 task-18 reopen 到 revision 4；本次重新 claim（revision 4→5）只复验本次改动，并追加本记录。

**文件状态**：`src/data/topics-project-a.json` mtime `13:04:59`、`-b.json` `13:05:14`；`docs/PROJECT-SPEC.md` 未变（`12:44`）。复验期间未修改文章/源码。

**复验方法**：重新提取 12 篇围栏与正文指标；对改动点做源码逐行比对（`SecurityConfig.java`、`GlobalExceptionHandler.java`、`TaskServiceImpl.java`、`Task.java`、`application.yml`）；全文 grep 首轮编造类名；重跑静态校验、构建与 puppeteer 双端渲染。

### 6.1 首轮缺陷处置

| 首轮编号 | 状态 | 复审证据 |
|---|---|---|
| P1-1 异常处理围栏编造类/标题 | **已修复** | `grep -c "TaskNotFoundException\|InvalidStatusTransitionException"` 两个 JSON 均为 **0**；overview 新围栏使用真实 `ApiException` + `MethodArgumentNotValidException` 两个 handler、`problem(status, detail, request)` 与 `problem.setProperty("errors", errors)`，与 `GlobalExceptionHandler.java:39-55` 一致；Service 围栏改为 `throw new ConflictException("非法状态流转: " + current + " → " + targetStatus)`，与 `TaskServiceImpl.java:144` 逐字一致 |
| P2-1 overview 节选失真 | **已修复（含 1 条 P3 残余）** | SecurityConfig 补 OPTIONS 与 api-docs/swagger/h2；`@Table` 两个索引齐全；状态机注释补成 `TODO→DOING，DOING→TODO/DONE，DONE→DOING`；H2 URL 补全 `MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1`；目录树移入「代码怎么写」；`save`→`saveAndFlush`、`search`→`findAll(specification, pageable)`。残余 P3 见 6.3 |
| P2-2 project-test 围栏不足 | **已修复** | 「代码怎么写」围栏数 3 → **4**（新增非法流转 409 用例），全文围栏 5 段 |
| P2-3 project-deploy 导语超句 | **已修复** | 导语 5 句 → **3 句**（实测 3） |
| P2-4 project-deploy bash cwd 错误 | **已修复** | bash 围栏改为「终端一 / 终端二 / compose」三段场景，各段路径均从仓库根出发；`mvn spring-boot:run`、`npm run dev` 已用注释标明是新终端，不再冒充单条顺序脚本 |
| P2-5 overview 小节超 4 行 | **已修复** | 「这一章做什么」15 行 → **3 条 bullet**；12 行目录树移至「代码怎么写」开头 |
| P2-6 database V2 种子未标节选 | **已修复** | 围栏前新增「节选：V2 实际插入 2 个账号 + 6 条任务，这里只列 1 条任务」 |
| P2-7 SPEC §7 契约行重复 | **撤回（首轮误报）** | `grep -n "写法（2026-11-30 起，代码优先）" docs/PROJECT-SPEC.md` 只有 **1 处**（`:194`）；`PROJECT-SPEC.md` mtime 12:44 早于首轮核查，确认首轮为读取方式导致的误报，向 Lead 更正 |

### 6.2 复审复跑结果

| 项 | 结果 |
|---|---|
| `node scripts/validate-topics.mjs` | `✅ 校验通过：0 个错误`，5 块 10/12/9/6/12 = 49 篇，EXIT 0 |
| `node scripts/check-project-draft.mjs ... --all` | 条目数 12、0 errors、`✅ 项目实例文章校验通过`，EXIT 0；警告 69 → **70** 条，均为「代码围栏未逐字匹配…请人工确认」噪音（不剥注释/不识别节选，逐条人工判定无错误） |
| `npm run build` | EXIT 0，`✓ built in 4.36s` |
| 写作指标（12 篇） | 导语句 2–3（全部合规）；「这一章做什么」3–4 行（全部 ≤4）；「代码怎么写」围栏 4–8 段（全部 ≥4）；代码行占比 **54.7%–82.2%**（全部 ≥35%）；正文汉字 500–608 |
| overview 修正后指标 | 220 行、代码占比 67.7%、围栏 10 段（代码小节 8 段）、导语 2 句、这一章 3 行 |
| project-test 修正后指标 | 148 行、代码占比 77.0%、围栏 5 段（代码小节 4 段） |
| project-deploy 修正后指标 | 156 行、代码占比 77.6%、导语 3 句、围栏 5 段 |
| 编造扫描（复核） | 两个 JSON 中首轮编造类名 grep 均为 0；抽查改动围栏的类名/方法名/配置键均能在工程源码命中 |
| puppeteer（4173，6 次加载） | overview 1440/390：`pre=10 copy=10 hljs=221 toc=4`，`sw=iw`、`overflow=false`、`consoleErrors=[]`；skeleton 1440：`pre=8`；service 1440/390：`pre=7`；deploy 390：`pre=5`；全部控制台错误 0、无横向溢出 |
| 首轮通过项回归 | 7 个 `##` 结构、代码占比、注解中文注释、常见坑每条 1 行、sources 白名单（23/23 HTTP 200）继续成立 |

### 6.3 残余 P3 观察（不阻塞通过）

1. **overview SecurityConfig 仍少 2 条放行路径**：文章列 OPTIONS + 5 条路径（`/api/auth/**`、`/actuator/health`、`/v3/api-docs/**`、`/swagger-ui/**`、`/h2-console/**`），实际 `SecurityConfig.java:115-123` 为 7 条路径，还含 `/actuator/health/**` 与 `/swagger-ui.html`。属允许的「关键行节选」，但 Lead 所说的「真实 7 条」与文章实际不一致；建议补齐或在围栏前注明「节选」。
2. **overview `@ManyToOne` 仍缺 `optional = false`**：实际为 `@ManyToOne(fetch = FetchType.LAZY, optional = false)`；属关键行节选，不影响结论，建议顺手补齐。
3. **`check-project-draft` 警告噪音**：70 条警告全部由「中文注释未剥离 + 节选」触发（b 的 service 6/6、controller 5/5、test 3/3 java 围栏去注释后仍 100% 命中）。建议脚本比对前剥掉纯注释行，并对含 `...` 的围栏按行级覆盖判定——这是工具改进项，不是文章缺陷。

## 附录 A　关键命令输出

```text
$ node scripts/validate-topics.mjs
conventions 10 篇 / interview 12 篇 / layers 9 篇 / coordinates 6 篇 / project 12 篇
✅ 校验通过：0 个错误            (EXIT 0)

$ node scripts/check-project-draft.mjs src/data/topics-project-a.json src/data/topics-project-b.json --all
条目数：12
⚠️  69 个警告（均为“代码围栏未逐字匹配，可能是节选”）
✅ 项目实例文章校验通过          (EXIT 0)

$ npm run build
✓ built in 4.41s

$ 文章指标（程序统计）
id                   totalLines  codeLines  code%   fences  代码怎么写围栏  导语句  CJK
project-overview     200         131        65.5%   10      7               2       582
project-skeleton     161         105        65.2%   8       5               2       505
project-database     116         63         54.3%   7       4               2       521
project-auth         120         69         57.5%   7       5               3       501
project-entity       117         71         60.7%   6       4               2       521
project-repository   122         71         58.2%   7       5               2       510
project-service      177         139        78.5%   7       6               2       608
project-controller   163         128        78.5%   6       5               2       565
project-frontend     174         143        82.2%   5       4               2       599
project-board        172         140        81.4%   5       4               3       509
project-test         133         103        77.4%   4       3  ← 契约要求≥4   3       509
project-deploy       150         117        78.0%   5       4               5 ← 要求2–4句  500

$ sources
articles 12, source entries 24, unique 23; whitelist OK; curl -4 → 23/23 HTTP 200

$ puppeteer（4173 预览站）
overview-1440  h1=全栈项目全景：一条请求如何穿过四层  pre=10  copy=10  hljs=198  toc=4  overflow=false  consoleErrors=[]
auth-1440      h1=JWT 与 Spring Security：无状态登录全流程  pre=7  copy=7  hljs=132  toc=4  overflow=false  consoleErrors=[]
board-390      h1=看板页与联调：三列视图、筛选与评论附件      pre=5  copy=5  hljs=290  toc=4  overflow=false  consoleErrors=[]
deploy-390     h1=部署上线：Dockerfile、compose 与生产注意      pre=5  copy=5  hljs=104  toc=4  overflow=false  consoleErrors=[]
```

## 附录 B　12 篇逐篇结论

| 文章 | 抽检围栏 | 结论 | 备注 |
|---|---|---|---|
| project-overview | SecurityConfig / Service / GlobalExceptionHandler / Task / yml | **不通过** | P1-1 编造异常类与标题；P2-1 多处节选失真；P2-5 小节超行 |
| project-skeleton | pom parent / pom 依赖 / TaskBoardApplication / vite.config.js / application.yml | 通过 | 7/8 行级命中，1 条 bash 为命令；Vite 5175 strictPort、`/api` 代理核对一致 |
| project-database | application.yml / V1 DDL / 索引 / V2 种子 | 通过（1 条观察） | DDL 与 V1 一致；H2 URL 完整；V2 种子节选未标注（P2-6） |
| project-auth | RegisterRequest / JwtTokenService / SecurityConfig / BCrypt | 通过 | 注册 3–50、密码 8–72 字母+数字、JWT HS256/claims、401/403 ProblemDetail 均与源码一致 |
| project-entity | Task 实体 / UserResponse / TaskCreateRequest / @PrePersist| 通过 | 两个索引、@Version、@Enumerated、record 白名单均一致 |
| project-repository | TaskRepository / @Query / PageResponse / parseSort | 通过 | 派生查询、keyword 模糊匹配、排序白名单、7 字段分页一致 |
| project-service | ALLOWED_TRANSITIONS / create/updateStatus / delete 顺序 / requireVisible | 通过 | 状态机四条边、saveAndFlush、删除顺序、404/403 一致 |
| project-controller | 7 个映射 / @Validated / @Min/@Max / DELETE 204 | 通过 | 与 TaskController 一致 |
| project-frontend | api.js / router.js / auth.js / vite 代理 | 通过 | BASE `/api`、401 清态跳登录、token 键名、5175 代理一致 |
| project-board | BoardView 三列并行 / 统计卡 / TaskColumn 状态按钮 / 评论排序 | 通过 | PAGE_SIZE=50、`Promise.all`、5 个统计数字、按钮表一致 |
| project-test | BaseApiTest / TaskApiIntegrationTest / TaskRepositoryTest | 通过 | 42 用例构成、@DataJpaTest+replace=NONE、JWT 登录 helper 一致；P2-2 围栏数不足 |
| project-deploy | Dockerfile / application-mysql.yml / compose / nginx / bash | 通过（2 条 P2） | 文件内容一致；P2-3 导语 5 句、P2-4 bash cwd 错误 |