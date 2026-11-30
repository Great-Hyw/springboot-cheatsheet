# 「Spring 常用类与方法」模块独立 QA 报告

- 任务：`task-8`（共享任务板）
- 核查人：methods-qa（独立 QA，不参与该模块实现）
- 核查日期：2026-11-30
- 被测对象：`src/data/methods.json`（65,906 bytes，sha256 `f03ac8af7ab477b1b60998928bfdaa3392786306905cf9552c339aaa34ad6c34`）、`docs/METHOD-SPEC.md`、`scripts/validate-methods.mjs`、`tools/methods-audit/`、`docs/METHOD-EVIDENCE.md`（sha256 `9c55740194db8180c7491460081ede819e2e28d45fd71b4b8e6643ee31b67664`）、methods 聚合与视图、前端集成与全站文案
- 环境快照：核查开始时 `git status --short` 为空；预览站 `http://127.0.0.1:4173`

> **复审提示（2026-11-30）**：§1–§6 为首轮记录（结论「不通过」），保留原文；methods-writer 已按报告修复，复审记录与**最终结论见 §7**。

## 1. 结论

**不通过。**

站点功能层面全部通过：构建成功，`/methods` 首页、24 个详情页、搜索、侧栏分组、Home 模块卡、About 统计、明暗主题、手机宽度均正常，无横向溢出、无控制台错误。但数据内容存在 **2 处真实签名错误（P1）** 与 **3 处 Deprecated API 被主推（P1，违反 SPEC 红线）**，其中签名错误会让读者按文档写出的链式代码直接编译失败，因此本轮判定不通过，需修复 P1（并建议一并处理 P2）后复检。

| 维度 | 结果 |
| --- | --- |
| 结构校验 `validate-methods.mjs` | ✅ 0 错误（24/24，分组 7/3/5/3/2/2/2）；但仅校验结构/字段/hints 子串，不校验 API 真伪 |
| javap 签名核对（24 fqcn） | ❌ 158 条 signature（按 `;` 拆 164 个声明）中发现 2 处真实签名错，另有若干“方法归属/声明类型”不精确 |
| `since` 字段 | ❌ 1 处错（validator 2.0 应为 1.0）；20 处与源码/历史构件一致，3 处日期式 `@since` 采用 `1.0` 约定（注记） |
| pitfalls 事实核对 | ❌ 3 条错误（rest-client、rest-template、web-client）、2 条基础假设/推荐错误（jpa-specification、jpa-repository） |
| example 可编译性 | ✅ 独立编译 3 段全部通过（Java 17）；项目证据工程 24/24 通过 |
| `npm run build` | ✅ exit 0（4.36s，仅有既有 chunk 体积警告） |
| `render-check --all` | ✅ 422 页，仅 1 个与 methods 无关的 SQL 模块 404 控制台问题 |
| 文案与数字 | ✅ About「24 个类」、Home hero「24 个常用类」、README 规模 24、index.html meta 均正确；无「24 条 SQL」错位表述；❌ README.md:35 单位写成「24 条」且预写“核查通过”结论 |
| 与 annotations 模块搬运 | ✅ 无内容搬运（5-gram 余弦均值 23.5%、最高 44.8%，最长公共子串 ≤50 字符且均为代码行） |

逐项判定汇总：**✓ 通过 9 条 / △ 基本通过（有注记）6 条 / ✗ 不通过 9 条**（见第 4 节）。

## 2. 环境与方法

### 2.1 环境

| 项 | 值 |
| --- | --- |
| OS / Shell | Windows 10，Git Bash |
| Node / npm | v20.19.0 / 10.8.2 |
| JDK / javap | OpenJDK 25.0.2 Temurin（`javap` 25.0.2） |
| Maven | 3.9.15 |
| 依赖 classpath | Spring Framework 6.2.19、Spring Data 3.5.13、Spring Boot 3.5.16（`tools/methods-audit/target/cp.txt`） |
| 预览站 | `http://127.0.0.1:4173`（vite preview，核查期间未重启/未 kill） |

### 2.2 方法（均为实际执行，不只看项目脚本）

1. **静态结构校验**：`node scripts/validate-methods.mjs`。通读该脚本确认其只校验 24 条固定顺序/fqcn/字段/hints 子串/来源 URL 白名单，**不校验 javap 真实性**——因此 0 错误只能证明结构合格。
2. **javap 独立复核**：进入 `tools/methods-audit` 执行 `mvn -q -DskipTests compile`（exit 0），用 `javap -classpath "$(cat target/cp.txt)" <fqcn>` 对 **24 个 fqcn 全部**逐个核对（含 `ResponseEntity$BodyBuilder`、`RestClient$RequestHeadersSpec` 等嵌套类型，以及 Slice/Page/PageRequest/Sort/PropertyResolver/TransactionOperations 等父类型），并自写解析器对 164 个签名声明片段做期望/实际比对，人工分诊。
3. **`since` 溯源**：读取 `D:\maven\repository` 下 113 个 `-sources.jar` 的类级 `@since`；对无 `@since` 或存疑的类，从 Maven Central 下载历史构件（`spring-1.0.jar`、`spring-context-1.1.5.jar`、`spring-context-2.0.jar`、`spring-data-jpa-1.0.0.RELEASE`、`spring-data-commons-core-1.0.0.RELEASE` 等）检查类是否存在。
4. **Deprecated 扫描**：`javap -v` 检查每个被列方法的 `Deprecated: true` 与 `RuntimeVisibleAnnotations`，并对照 sources 的 `@Deprecated(since=...)` 文本。
5. **pitfalls 成立性**：阅读 Spring sources（spring-web/spring-core/spring-beans/spring-data-jpa 6.2.19/3.5.13）与 Javadoc，逐条对照行为。
6. **example 独立编译**：在仓库外临时目录 `/tmp/mqa/ex3` 自写最小 fixture/harness（`User`、`UserRepository`，将 3 段 example 包进 `@RestController`/`@RestControllerAdvice`），执行
   `cd tools/methods-audit && javac --release 17 -encoding UTF-8 -cp "$(cat target/cp.txt)" -d /tmp/mqa/ex3/classes /tmp/mqa/ex3/src/*.java` → exit 0。未向主工程写入任何临时文件。
7. **构建与整站渲染**：`npm run build` → exit 0；`node scripts/render-check.mjs --all` → 422 页（含 `/methods`、24 个 `/methods/:id`、`/about`，桌面 1440x900 + 手机 390x844），截图在 `tmp/screens/`。
8. **定向 UI 核查**：自写 puppeteer-core 脚本（仓库外临时目录）实际点击/输入：`/methods` 首页 24 卡与 7 分组、侧栏「常用类与方法」8 个链接与锚点滚动、Home 模块卡计数、About 统计、搜索面板输入「ResponseEntity」并进入详情、明暗主题切换、手机宽度侧栏，43 项断言全部通过，截图在 `C:/TEMP/mqa/ui/`。脚本退出码 1 仅因结果 JSON 写入了 Git Bash 风格的 `/tmp/...`（Node 在 Windows 解析为 `D:\tmp\...`）失败，不影响断言结果。
9. **文案与搬运核查**：全站 grep 统计数字与「24 条 SQL」类错位表述；用 5-gram 余弦相似度与最长公共子串，将 methods 正文与 144 条 annotation 正文比对。

### 2.3 复现命令汇总

```bash
cd /d/windowsisland/springboot-cheatsheet

# 结构校验（注意：不校验 API 真伪）
node scripts/validate-methods.mjs

# 证据工程编译 + javap
cd tools/methods-audit && mvn -q -DskipTests compile
javap -classpath "$(cat target/cp.txt)" 'org.springframework.http.ResponseEntity$BodyBuilder'
javap -classpath "$(cat target/cp.txt)" org.springframework.data.jpa.repository.JpaSpecificationExecutor

# 构建与整站渲染
cd /d/windowsisland/springboot-cheatsheet
npm run build
node scripts/render-check.mjs --all

# example 独立编译（仓库外 harness）
javac --release 17 -encoding UTF-8 -cp "$(cat tools/methods-audit/target/cp.txt)" \
  -d /tmp/mqa/ex3/classes /tmp/mqa/ex3/src/*.java
```

## 3. 核查执行记录

| 核查项 | 命令/方法 | 结果 |
| --- | --- | --- |
| 结构校验 | `node scripts/validate-methods.mjs` | exit 0；24/24，分组 7/3/5/3/2/2/2，0 错误、0 警告 |
| 证据工程编译 | `mvn -q -DskipTests compile` | exit 0（javap 25.0.2 可用） |
| javap 全量复核 | 24 fqcn + 嵌套/父类型 | 164 个声明片段：自动比对 147 通过 / 17 标记；人工分诊后真实错误 2 处（均为返回类型），其余为继承声明、JSON 省略 `static`、用户自定义示例方法等 |
| `since` 核对 | sources `@since` + Maven Central 历史构件 | 20 处一致/可解释（含 5 处补丁号截断），3 处日期式 `@since` 用 1.0 约定，1 处错误（validator） |
| Deprecated 扫描 | `javap -v` + sources `@Deprecated` | 3 处被列方法已废弃（trimWhitespace、acceptsProfiles、Specification.where），且 where 仍被 pitfall 推荐 |
| 3 段 example 编译 | `javac --release 17`（仓库外 harness） | exit 0（response-entity / problem-detail / rest-client） |
| 项目 24 段 example | `tools/methods-audit/target/example-compile.txt` | 24/24 OK（作为佐证，非本次独立执行） |
| 构建 | `npm run build` | exit 0，4.36s；仅既有 chunk 体积警告（index-*.js 1,226.31 kB，gzip 383.80 kB） |
| 整站渲染 | `node scripts/render-check.mjs --all` | 422 页，1 problem（SQL 模块 `sql-create-database` 404 控制台错误，与 methods 无关）；24 个 methods 详情页 0 溢出 / 0 控制台错误 / 标题统一 |
| 定向 UI | puppeteer-core 43 项断言 | 全部通过（详见 5.4） |
| 文案数字 | grep + 组件源码 | 见 5.1 |
| 与 annotations 搬运 | 5-gram 余弦 + 最长公共子串 | 见 5.5 |
| 工作区完整性 | `git status --short`（核查开始时） | 为空；本 QA 全程仅新增本报告文件（并发核查/构建产生的 `dist/`、`tmp/` 等差异不属于本 QA 的修改） |

## 4. 逐项结果表（24 条）

图例：✓ 通过；△ 基本通过但有注记（归属/写法/风格等，不误导核心用法）；✗ 存在需修复的缺陷。

| # | id（类） | 分组 | since 核对 | 方法数 | 签名/事实核对 | pitfalls | 判定 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | response-entity（ResponseEntity） | web | 3.0 ✓（源码 3.0.2，按 x.y 截断） | 8 | ✗ 第 8 条 `BodyBuilder body(T)` 返回类型错（真实为 `ResponseEntity<T>`） | ✓（其 pitfall 2 反而正确指出 BodyBuilder 不是 ResponseEntity） | ✗ |
| 2 | http-headers（HttpHeaders） | web | 3.0 ✓ | 8 | ✓（`IF_NONE_MATCH`/`getIfNoneMatch`/`setIfNoneMatch` 均存在） | ✓ | ✓ |
| 3 | http-status（HttpStatus） | web | 3.0 ✓ | 6 | ✓（`valueOf` 非标准码抛 `IllegalArgumentException`、`isError()` 在 `HttpStatusCode`） | ✓ | ✓ |
| 4 | media-type（MediaType） | web | 3.0 ✓ | 7 | ✓（`includes`/`isCompatibleWith`/`getQualityValue` 由 MediaType 声明） | ✓ | ✓ |
| 5 | problem-detail（ProblemDetail） | web | 6.0 ✓ | 7 | ✓（构造器 protected，只能工厂方法） | ✓ | ✓ |
| 6 | response-entity-exception-handler（ResponseEntityExceptionHandler） | web | 3.2 ✓ | 6 | ✓（`handleException` 为 final）；△ 第 1 条是用户自定义 `@ExceptionHandler` 写法，不是基类方法 | ✓ | △ |
| 7 | uri-components-builder（UriComponentsBuilder） | web | 3.1 ✓ | 8 | △ 第 6 条 `expand(Object...)` 实际声明在 `UriComponents`，不在 builder | ✓（build/buildAndExpand 返回类型核对成立） | △ |
| 8 | rest-client（RestClient） | client | 6.1 ✓ | 8 | △ 第 5–8 条（retrieve/body/onStatus/exchange）是 `RequestHeadersSpec`/`ResponseSpec`/`RequestBodySpec` 的方法，RestClient 接口本身没有 | ✗ pitfall 3 说 exchange 回调后要自己关闭响应（实际自动关闭） | ✗ |
| 9 | rest-template（RestTemplate） | client | 3.0 ✓ | 8 | ✓ | ✗ pitfall 1 说默认处理器把响应体打进日志（实际无 logger，只拼进异常 message） | ✗ |
| 10 | web-client（WebClient） | client | 5.0 ✓ | 8 | △ 第 4–8 条为嵌套 Spec 接口方法，未标声明类型 | ✗ desc 说 exchange() 已移除（6.2.19 仍在，仅 deprecated）；pitfall 3 说忘记消费会泄漏连接（实际 exchangeToMono 完成时自动释放） | ✗ |
| 11 | jdbc-template（JdbcTemplate） | data | 1.0 △（源码 `@since` 为日期 “May 3, 2001”，采用首个正式版 1.0 约定） | 6 | ✓ | ✓ | ✓ |
| 12 | jpa-repository（JpaRepository） | data | 1.0 ✓（1.0.0.RELEASE 已含） | 8 | △ `saveAll` 的 `List` 返回由 `ListCrudRepository` 声明（归属注记，不算错） | ✗ `deleteById` 不存在时默认抛异常/抛 `EmptyResultDataAccessException` 均不成立（实际静默 no-op） | ✗ |
| 13 | pageable-page（Pageable 与 Page） | data | 1.0 ✓（1.0.0.RELEASE 已含 Pageable/Page） | 8 | △ 混列 `PageRequest.of`/`Sort.by`/`Sort.unsorted` 静态方法及 `Slice`/`Page` 方法（`getContent/getNumber/getSize` 属 Slice，`getTotalElements/getTotalPages` 属 Page） | ✓ | △ |
| 14 | jpa-specification（Specification/JpaSpecificationExecutor） | data | 1.0 ✓（1.0.0.RELEASE 已含；当前源码类级 `@since` 标 2.0，属注解差异） | 7 | ✗ 第 7 条 2 参 `findAll` 返回 `List<T>` 错（真实为 `Page<T>`；示例自己写的就是 `Page<User>`）；△ 多条冗余 `Specification.` 前缀 | ✗ pitfall 1 说 `and` 组合会 NPE（3.5 的 `and(@Nullable)` 是 null-safe）；pitfall 3 “全表扫描”措辞过强 | ✗ |
| 15 | transaction-template（TransactionTemplate） | data | 1.0 △（源码 `@since` 为日期 “17.03.2003”，1.0 约定） | 4 | △ `executeWithoutResult` 是 `TransactionOperations` 的 default；`setTimeout`/`setPropagationBehavior` 继承自 `DefaultTransactionDefinition`（final） | △ pitfall 1 的“回调抛受检异常”前提不成立（`TransactionCallback` 不声明受检异常） | △ |
| 16 | application-event-publisher（ApplicationEventPublisher） | core | 1.1 ✓（源码 1.1.1，截断） | 5 | △ 第 3–5 条是用户自定义 `@EventListener` 写法，不是该接口方法 | ✓ | △ |
| 17 | environment（Environment） | core | 3.1 ✓ | 6 | △ 第 1–3 条由 `PropertyResolver` 继承 | ✗ 第 5 条 `acceptsProfiles(String...)` 已废弃（as of 5.1）却未标注，且第 6 条已有替代 `matchesProfiles` | ✗ |
| 18 | object-provider（ObjectProvider） | core | 4.3 ✓ | 5 | ✓ | ✓（`getIfUnique` 多实现返回 null 成立） | ✓ |
| 19 | binding-result（BindingResult） | validation | 2.0 ✓ | 7 | ✓ | ✓（类级错误进 globalErrors 成立） | ✓ |
| 20 | validator（Validator） | validation | ✗ 2.0 错误，应为 1.0 | 4 | ✓（`validateObject`/`forInstanceOf` 在 6.2.19 存在） | ✓ | ✗ |
| 21 | mock-mvc（MockMvc） | test | 3.2 ✓ | 8 | △ 第 2–5 条省略 `static`，且 `get` 漏了 `Object... uriVariables`（javap：`public static get(String, Object...)`） | ✓ | △ |
| 22 | test-rest-template（TestRestTemplate） | test | 1.4 ✓（源码 1.4.0，截断） | 5 | ✓ | ✓（默认不抛 4xx/5xx；相对路径须以 `/` 开头才拼 rootUri） | ✓ |
| 23 | assert（Assert） | util | 1.1 ✓（源码 1.1.2，截断） | 6 | ✓ | ✓（`notEmpty` 只接受数组/集合/Map，字符串用 `hasLength`） | ✓ |
| 24 | string-utils（StringUtils） | util | 1.0 △（源码 `@since` 为日期 “16 April 2001”，1.0 约定） | 5 | ✗ 第 3 条 `trimWhitespace` 自 6.0 起已废弃（替代 `String#strip()`） | △ pitfall 2 未提示废弃 | ✗ |

> 方法数合计 158 条 signature（按 `;` 拆分为 164 个声明片段），与独立解析器计数一致。

## 5. 缺陷清单

### 5.1 P1（必须修复，修复后需复检）

**P1-1 响应体链式方法签名错误——`ResponseEntity` 条目第 8 条**
- 位置：`src/data/methods.json:48`（`response-entity` 的 methods[7]）
- 现状：`"BodyBuilder body(T body); ResponseEntity<T> build()"`，desc 称“链式设置响应体，最后 build() 得到不可变 ResponseEntity”。
- 事实：`ResponseEntity.BodyBuilder` 的声明是 `public abstract <T> ResponseEntity<T> body(T)`；`build()` 由父接口 `HeadersBuilder` 声明（返回 `<T> ResponseEntity<T>`），`body()` 之后已拿到 `ResponseEntity`，**不能再 `build()`**。因此该条会诱导读者写出 `status(...).body(x).build()` 而编译失败；文件名/描述与真实 API 相反。
- 复现：
  ```bash
  cd tools/methods-audit && javap -classpath "$(cat target/cp.txt)" 'org.springframework.http.ResponseEntity$BodyBuilder'
  # 可看到：public abstract <T> ResponseEntity<T> body(T);
  ```
  证据文档 `docs/METHOD-EVIDENCE.md:65` 也摘录为 `public abstract <T> org.springframework.http.ResponseEntity<T> body(T);`，与 data 自相矛盾。
- 修复建议：把签名拆成两条：
  - `ResponseEntity<T> body(T body)`
  - `ResponseEntity<T> build()`（注解说明属于 HeadersBuilder 收尾路径，如 `notFound().build()`）
  desc 改为“body() 直接返回 ResponseEntity；不设置 body 时用 build() 收尾”。

**P1-2 分页查询返回类型错误——`JpaSpecificationExecutor.findAll` 条目第 7 条**
- 位置：`src/data/methods.json:744`（`jpa-specification` 的 methods[6]）
- 现状：`"List<T> JpaSpecificationExecutor.findAll(Specification<T> spec, Pageable pageable)"`。
- 事实：javap 显示 2 参 `findAll(Specification<T>, Pageable)` 返回 `org.springframework.data.domain.Page<T>`；返回 `List<T>` 的是单参 `findAll(Specification<T>)`。同条目的 example 自己写的是 `Page<User> paged = userRepository.findAll(spec, PageRequest.of(0, 20));`，正文与示例直接冲突。
- 复现：
  ```bash
  cd tools/methods-audit && javap -classpath "$(cat target/cp.txt)" org.springframework.data.jpa.repository.JpaSpecificationExecutor
  # 2 参方法返回 org.springframework.data.domain.Page<T>
  ```
- 修复建议：返回类型改为 `Page<T>`（签名可写 `Page<T> JpaSpecificationExecutor.findAll(Specification<T> spec, Pageable pageable)`）。

**P1-3 主推 Deprecated API（违反 SPEC 红线“不得主推 Deprecated API”）**
- 位置与问题：
  1. `src/data/methods.json:1196`（`string-utils` methods[2]）：`static String trimWhitespace(String str)` 在 Spring 6.2.19 已 `@Deprecated(since="6.0")`（替代 `String#strip()`），desc 仍作为常规方法推荐；`javap -v org.springframework.util.StringUtils` → `Deprecated: true`。
  2. `src/data/methods.json:872`（`environment` methods[4]）：`boolean acceptsProfiles(String...)` 已废弃（as of 5.1，替代 `acceptsProfiles(Profiles)` / `matchesProfiles(String...)`），且同一 item 的第 6 条已经是 `matchesProfiles`，却仍把废弃方法列入并配示例。
  3. `src/data/methods.json:720`（`jpa-specification` methods[0]）：`Specification.where(...)` 自 Spring Data 3.5 起 `@Deprecated(since="3.5.0", forRemoval=true)`（`where(null)` 返回 `unrestricted()`）；更严重的是 `:749` 的 pitfall 1 仍建议“用 where/allOf 包一层”。
- 复现：
  ```bash
  cd tools/methods-audit
  javap -classpath "$(cat target/cp.txt)" -v org.springframework.util.StringUtils | grep -A2 trimWhitespace
  javap -classpath "$(cat target/cp.txt)" -v org.springframework.core.env.Environment | grep -B2 -A2 acceptsProfiles
  javap -classpath "$(cat target/cp.txt)" -v org.springframework.data.jpa.domain.Specification | grep -B3 -A6 where
  ```
- 修复建议：
  - `trimWhitespace`：从推荐 methods 中移除，或明确标注“已废弃，用 `String#strip()`”；至少不得出现在示例主路径。
  - `acceptsProfiles(String...)`：移除，统一推荐 `matchesProfiles(String...)`（第 6 条）。
  - `where`：移除该条 pitfall 推荐，改用 `Specification.unrestricted()` / `allOf`；方法表可保留但必须标注 deprecated 与 forRemoval，不得作为推荐写法。

### 5.2 P2（应修复）

**P2-1 rest-client pitfall 3 事实错误 + 方法归属**
- 位置：`src/data/methods.json:425`（rest-client pitfalls 第 3 条）、`:404-:420`（methods 5–8 条）
- 问题：pitfall 写“exchange() 的回调里要自己读完并关闭响应”。Spring 6.2.19 `RestClient$RequestHeadersSpec.exchange` 的 Javadoc 明写：*"The response is closed after the exchange function has been invoked"*（回调结束后框架自动关闭），错误建议会让读者重复关闭/误解生命周期。另：`retrieve()/body()/onStatus()/exchange()` 实际声明在 `RequestHeadersSpec`/`ResponseSpec`，不在 `RestClient` 接口上，当前签名为“挂在 RestClient 名下”。
- 复现：`javap -classpath "$(cat target/cp.txt)" 'org.springframework.web.client.RestClient$RequestHeadersSpec'`（可见 `retrieve()`、`default <T> T exchange(ExchangeFunction<T>)` 及 Javadoc）。
- 修复建议：改写 pitfall 3 为“exchange 回调结束后 response 自动关闭，不要缓存/重复消费”；签名区加声明类型前缀（如 `RequestHeadersSpec.retrieve()`），或在条目内拆分“RestClient 入口”与“请求/响应规格”。

**P2-2 rest-template pitfall 1 事实错误**
- 位置：`src/data/methods.json:481`（rest-template pitfalls 第 1 条）
- 问题：“默认处理器会把响应体打进日志”不成立。`DefaultResponseErrorHandler` 没有 logger，响应体经 `getResponseBody` 拼进 `HttpClientErrorException`/`HttpServerErrorException` 的 message（spring-web 6.2.19 源码 :180-199），不会写日志；风险在于大响应体撑大异常信息。
- 复现：在 sources jar 中查 `org/springframework/web/client/DefaultResponseErrorHandler.java`（无 logger 字段，`getErrorMessage` 拼 body），或 `javap -p` 看字段。
- 修复建议：改为“默认不写日志，响应体会进异常 message，大响应体可能被完整带出，注意脱敏/截断”。

**P2-3 web-client desc 与 pitfall 3 均与 6.2.19 不符**
- 位置：`src/data/methods.json:533`（desc）、`:537`（pitfalls 第 3 条）
- 问题：desc 称 `exchange()` “已移除”；javap 显示 `WebClient$RequestHeadersSpec.exchange()` 仍存在且 `Deprecated: true`（未移除）。pitfall 3 称 exchangeToMono “忘记消费会让连接无法释放”；Javadoc 明确：*"After the returned Mono completes, the response body is automatically released if it hasn't been consumed."*（完成时自动释放）。
- 复现：`javap -classpath "$(cat target/cp.txt)" -v 'org.springframework.web.client.WebClient$RequestHeadersSpec'` 与 sources `WebClient.java` 中 `exchangeToMono` Javadoc。
- 修复建议：desc 改为“替代已废弃的 exchange()（尚未移除）”；pitfall 改为“exchangeToMono 完成时自动释放未消费 body；若需读取 body 应在链内消费，避免订阅后遗弃”。

**P2-4 jpa-specification pitfall 1 的 NPE 结论错误**
- 位置：`src/data/methods.json:749`（jpa-specification pitfalls 第 1 条）
- 问题：Spring Data 3.5.13 的 `Specification.and(@Nullable Specification<T>)` 明确允许 null（`SpecificationComposition.composed` 对 lhs/rhs 的 `toPredicate` 返回 null 做合并处理），不会因 null 直接 NPE；该 pitfall 还把已废弃的 `where` 作为解决方案（见 P1-3）。另外第 3 条“全表扫描”表述过强：未分页会全量加载，但并非必然全表扫描（有过滤条件时仍可能走索引）。
- 修复建议：改为“3.5 的 and/or 接受 null（@Nullable），但 4.0 计划移除 null 语义，推荐 `unrestricted()`/`allOf` 明确表达；`where` 已 deprecated forRemoval 不建议再用于新代码”；第 3 条改为“不带 Pageable 会一次性加载全部匹配结果，线上应分页或强过滤”。

**P2-5 jpa-repository deleteById 描述错误**
- 位置：`src/data/methods.json:633`（desc）、`:641`（pitfall 3）
- 问题：`SimpleJpaRepository.deleteById` 实现为 `findById(id).ifPresent(this::delete)`（spring-data-jpa 3.5.13 源码 :197-202），id 不存在时静默 no-op，不抛 `EmptyResultDataAccessException`；docs 写“默认抛异常/抛 EmptyResultDataAccessException”均不成立。
- 复现：sources 中查 `org/springframework/data/jpa/repository/support/SimpleJpaRepository.java` 的 `deleteById`。
- 修复建议：desc 改为“按主键删除，id 不存在时静默忽略”；pitfall 改为“不存在不报错，若需强校验先 existsById；批量删除用 deleteAllByIdInBatch”。

**P2-6 validator `since` 错误**
- 位置：`src/data/methods.json:990`
- 问题：`org.springframework.validation.Validator` 在 Spring 1.0 即存在（`spring-1.0.jar` 内有 `org/springframework/validation/Validator.class`；`spring-context-1.1.5.jar` 亦有），JSON 写 2.0。`BindingResult` 才是 2.0 出现（2.0 前不存在），不能作为 Validator 的首次版本。
- 复现：
  ```bash
  unzip -l spring-1.0.jar | grep validation/Validator.class
  unzip -l spring-1.1.5.jar | grep validation/Validator.class   # 需先下载/准备该历史构件
  ```
- 修复建议：`"since": "1.0"`。

**P2-7 方法归属/声明类型不精确（易误导读者以为方法定义在标题类上）**
- 位置与事实：
  - `src/data/methods.json:404-:420`（rest-client 5–8 条）：`RequestHeadersSpec.retrieve()`、`ResponseSpec.body(Class)`、`ResponseSpec.onStatus(...)`、`RequestHeadersSpec.exchange(...)`。
  - `:512-:532`（web-client 4–8 条）：`RequestHeadersSpec.retrieve/bodyToMono/bodyToFlux`、`RequestHeadersSpec.exchangeToMono`、`ResponseSpec.onStatus` 等。
  - `:356`（uri-components-builder 第 6 条）：`expand(Object...)` 属于 `UriComponents`。
  - `:664/:688/:692`（pageable-page）：`PageRequest.of`、`Sort.by`、`Sort.unsorted` 是其他类型的静态方法；`:668/:672/:676/:680/:684` 分别属于 `Slice`/`Page`。
  - `:776/:780/:784`（transaction-template）：`executeWithoutResult` 是 `TransactionOperations` 的 default，`setTimeout`/`setPropagationBehavior` 继承自 `DefaultTransactionDefinition`。
  - `:852-:872`（environment）：`getProperty` 等来自 `PropertyResolver`。
- 修复建议：在 signature 前加声明类型（如 `RequestHeadersSpec.retrieve()`、`Slice.getContent()`、`UriComponents.expand(...)`），或按类型分组/拆条目；同时在 desc 说明继承来源。

**P2-8 mock-mvc 静态性/参数缺失**
- 位置：`src/data/methods.json:1044` 起（methods 2–5 条）
- 问题：`MockMvcRequestBuilders.get/post/put/patch/delete` 在 javap 中是 `public static`，JSON 省略 `static`；且 `get` 漏了 `Object... uriVariables`（javap：`get(String, Object...)`），同条目第 1 条是实例方法 `perform`，易被误读为实例调用。
- 复现：`javap -classpath "$(cat target/cp.txt)" org.springframework.test.web.servlet.request.MockMvcRequestBuilders`
- 修复建议：补 `static` 与 `Object... uriVariables`（或统一注明“静态工厂”）。

**P2-9 README.md:35 文案错误**
- 位置：`README.md:35`
- 问题：(a) 单位写成“常用类与方法（24 条）”，应为“24 个类”；(b) 在 `docs/METHOD-QA-REPORT.md` 尚不存在（mtime 晚于该行写入）时即预写“按 … 核查：签名逐个对照 javap、示例编译通过、24 个 fqcn 全部真实存在”，把未发生的核查写成已通过；本次核查发现 P1 签名错误，该表述与事实不符。
- 修复建议：改为“24 个类”，结论改为“以 `docs/METHOD-QA-REPORT.md` 为准（本轮结论：不通过，需修复后复检）”。

**P2-10 `docs/METHOD-EVIDENCE.md` 与 SPEC §4 的偏差**
- 位置：`docs/METHOD-EVIDENCE.md:65`、`:481` 起（jpa-specification 节）、`:25-30`（§2 编译证据）
- 问题：(a) `:65` 的 BodyBuilder 摘录是 `public abstract <T> org.springframework.http.ResponseEntity<T> body(T);`，与 `methods.json:48` 的 `BodyBuilder body(T)` 矛盾——证据文档已显示真实签名，但 data 未按证据修正；(b) jpa-specification 节只摘 `Specification`（not/where/and/or/allOf/anyOf），未摘 `JpaSpecificationExecutor.findAll`，因此 P1-2 的 `Page<T>` 返回没有证据覆盖；(c) SPEC §4 要求贴 `mvn -q compile` 成功输出，文档仅声明退出码 0 并指向 `tools/methods-audit/target/example-compile.txt`，未贴原始日志。
- 修复建议：更新 data 后同步修订证据摘录；补 `JpaSpecificationExecutor` 的 javap 摘录；粘贴实际 `mvn` 成功输出（或 `BUILD SUCCESS` 关键行）与 24/24 example 编译结果。

### 5.3 P3（建议修复）

1. **SiteFooter 统计遗漏 methods**：`src/components/SiteFooter.vue:12` 的「共收录」未计入 24 个类（About/Home 已计入），造成全站统计不一致。
2. **Methods 首页硬编码数字/版本**：`src/views/MethodsHomeView.vue:13` 写死「Spring Boot 3.5.16 · 24 个类 · 按类查方法」，数据变更后会漂移；建议从 `methodsStats`/常量取。
3. **transaction-template pitfall 1 前提不成立**：`TransactionCallback.doInTransaction` 不声明受检异常，“回调抛受检异常默认不回滚”无法直接发生（仅 RuntimeException/Error 回滚，或手动 `status.setRollbackOnly()`/包装）。建议改写。
4. **pageable-page 标题范围**：标题只写「Pageable 与 Page」，却列出 `PageRequest`/`Sort` 静态方法；建议标题补全或方法加声明类型（同 P2-7）。
5. **jpa-specification 冗余前缀**：`static Specification<T> Specification.where/allOf/...` 与其他条目风格不一致（其他条目把声明类型放签名外），建议统一。
6. **示例方法与 API 方法混排**：`response-entity-exception-handler` 第 1 条、`application-event-publisher` 第 3–5 条是用户自定义 `@ExceptionHandler`/`@EventListener` 写法（desc 已说明），但放在 API 签名区容易被当成框架方法；建议标注“用法示例（非 API 方法）”。

## 6. 遗留风险

1. **校验器不防真实 API 错误**：`scripts/validate-methods.mjs` 只做结构/hints 子串/URL 校验，未来同类签名错误仍可能通过 CI。建议（可选）在 validator 或独立 CI 步骤中加入 javap 对照（可复用 `tools/methods-audit`），至少把 `docs/METHOD-EVIDENCE.md` 的摘录与 data 做一致性比对。
2. **`since` 约定不唯一**：3 处日期式 `@since`（JdbcTemplate、TransactionTemplate、StringUtils）以 1.0 表示首个正式版，jpa-specification 以构件 1.0 覆盖当前源码 `@since 2.0` 注解；建议在 SPEC 写死“x.y 截断 + 日期式取首个 GA 版本”的规则，避免后续争议。
3. **Deprecated/forRemoval 的升级风险**：`Specification.where` 已 forRemoval，`trimWhitespace`、`acceptsProfiles(String...)`、`WebClient.exchange()` 等在未来 Spring 版本移除/收紧；即使本轮只报告，站点升级 4.x/7.x 时必须复检。
4. **UI 覆盖仍属抽样**：搜索只验证了「ResponseEntity」一个词，未穷举 24 类与其他关键词；整站 422 页渲染唯一 problem 来自 SQL 模块（`sql-create-database` 404），若该资源确缺失应另案修复，不属于 methods 缺陷。
5. **example 编译覆盖**：本次独立编译 3 段（response-entity/problem-detail/rest-client，Java 17 通过），其余 21 段仅依赖项目 `compile-examples.mjs` 产物（24/24 OK），未逐段在仓库外独立验证；建议后续复检时扩大独立编译样本。
6. **证据文档为事后补写**：首轮发现 `docs/METHOD-EVIDENCE.md` 的 mtime 晚于 data 生成且存在与 data 不一致的摘录（见 §5 P2-10），说明「数据 → 证据」流程没有强校验；修复时应以证据文档回改 data，而不是反向覆盖证据。本轮证据已重生成并补齐（§7.2 已复核）。

## 7. 复审记录（2026-11-30，methods-writer 修复后）

### 7.1 复审范围与快照

- **触发**：Lead 转达 methods-writer 已按首轮报告修复 P1/P2（详见 7.3/7.4 的修复摘要），要求仍归 `task-8` 做独立复审。`task-8` 已 reopen 并重新 claim（revision 5）。
- **本轮快照**（复审开始时）：
  - `src/data/methods.json` 67,353 bytes，sha256 `ae3c241cf48f3018e5ee1310bb77ee7d51a5b2dc52500fdd8b8fd827edb1dcb7`（首轮为 `f03ac8…`，共 24 条）；`methods` 数组条目 **157 条**（`environment` 删去 `acceptsProfiles` 后 6→5），按 `;` 拆为 **163 个声明片段**（含 6 条「一条字符串写两个方法」的合并项，见 7.5-2）。
  - `docs/METHOD-EVIDENCE.md` 917 行、63,779 bytes，sha256 `bb4e9d70aa42574f306acd2eb745a3cb4176a2d22432a66fd8788fc1243b8c76`；README.md sha256 `22e1a9a3…`；SPEC 已同步最小集（`docs/METHOD-SPEC.md:35/38/45`）。
  - 本 QA 本轮只写本报告，不修改数据/视图/脚本，不 git commit。
- **方法**：与首轮相同（javap 直查 + sources/Javadoc 对照 + 独立 javac + 构建/渲染/定向 UI），全部为本轮重新执行，不沿用首轮结果。

### 7.2 独立重跑结果（全部为实际执行）

| 项 | 命令 / 方式 | 本轮结果 |
| --- | --- | --- |
| 结构校验 | `node scripts/validate-methods.mjs` | ✅ exit 0；24/24，分组 7/3/5/3/2/2/2，0 错误 |
| javap 关键声明 | `javap -classpath "$(cat tools/methods-audit/target/cp.txt)" <fqcn>` | ✅ 见 7.3；BodyBuilder/HeadersBuilder、JpaSpecificationExecutor、where/trimWhitespace/acceptsProfiles 均与修复后数据一致 |
| 独立编译（本 QA harness） | `javac --release 17 -encoding UTF-8 -cp "$(cat target/cp.txt)" -d C:/TEMP/mqa/ex6/classes …`（仓库外临时目录，自写 fixture） | ✅ **8/8**：response-entity、jpa-specification、string-utils、rest-client、mock-mvc、environment、uri-components-builder、web-client |
| 工程示例编译 | `tools/methods-audit/target/example-compile.txt`（`compile-examples.mjs` 产物） | ✅ 24 OK / 0 FAIL |
| 构建 | `npm run build` | ✅ exit 0，4.34s；仅既有 chunk >1200 kB 警告（`index-*.js` 1,230.22 kB，gzip 385.27 kB） |
| 整站渲染 | `node scripts/render-check.mjs --all` | ✅ exit 0；**422 页，0 个问题**；`/methods` 桌面 1440×900 + 手机 390×844 均 `overflow=[]`、`consoleErrors=[]`；24 个 `/methods/:id` 详情页 0 溢出 0 控制台错误；`/about` 同 |
| 定向 UI（本 QA 脚本） | puppeteer-core 实际点击/输入 41 项断言 | ✅ 41/41：/methods 24 卡 7 组、侧栏「常用类与方法」8 链接 + 锚点滚动（scrollY=2929）、Home 7 卡 [7,3,5,3,2,2,2]=24 与 hero「24 个常用类」、About「24 个类」、搜索「ResponseEntity」命中并进入 `/methods/response-entity`、明暗主题切换、手机 390×844 侧栏，全部无溢出/无控制台错误 |
| 证据文档 | 通读 `docs/METHOD-EVIDENCE.md`（917 行） | ✅ §2 有真实 `mvn` 输出（`[INFO] BUILD SUCCESS`、`Total time: 4.878 s`）与 24/24 示例明细；§4 含 24 类 javap（`JpaSpecificationExecutor.findAll` 摘录在 `:901`）；§5（`:806` 起）含 javap -v 弃用/归属证据；§1 声明的 methods.json sha256 与当前文件一致 |

### 7.3 P1 逐项复核（全部已修复）

| 编号 | 修复后位置 | 复核证据 | 结论 |
| --- | --- | --- | --- |
| P1-1 `ResponseEntity` 链式签名 | `src/data/methods.json:44` `ResponseEntity<T> BodyBuilder.body(T body)`；`:48` `ResponseEntity<T> HeadersBuilder.build()`；`:32-33` 把 `noContent()`/`badRequest()` 合并为一条（守 8 条上限，desc 明说 body() 后不能再 build()） | javap：`ResponseEntity$BodyBuilder.<T> ResponseEntity<T> body(T)`；`ResponseEntity$HeadersBuilder.<T> ResponseEntity<T> build()`；`noContent()`→`HeadersBuilder<?>`、`badRequest()`→`BodyBuilder`。证据文档 `:65` 摘录与数据一致 | ✅ 已修复 |
| P1-2 `JpaSpecificationExecutor.findAll` 返回类型 | `src/data/methods.json:744` `Page<T> JpaSpecificationExecutor.findAll(Specification<T> spec, Pageable pageable)`；example 仍用 `Page<User> paged = …findAll(spec, PageRequest.of(0,20))` | javap：2 参 `findAll` 返回 `org.springframework.data.domain.Page<T>`；单参返回 `List<T>`；证据文档 `:901` 有该摘录 | ✅ 已修复 |
| P1-3 主推 Deprecated API | `string-utils:1192` 起：`@Deprecated(since="6.0") static String trimWhitespace(String str)`，desc 指向 `String#strip()`，example 已改 `" Tom ".strip()`；`environment:842` 起 5 条（删 `acceptsProfiles`，主推 `matchesProfiles`，pitfall 3 说明其已废弃）；`jpa-specification:720` `where` 保留（SPEC `:35` 最小集要求）但 desc 标「3.5 forRemoval」、example 改 `unrestricted()+and()`、pitfall 1 不再推荐 where | javap -v：`trimWhitespace` `Deprecated since=6.0`；`acceptsProfiles(String...)` `Deprecated: true`；`where` `Deprecated since=3.5.0 forRemoval=true`；均与证据文档 §5 一致 | ✅ 已修复（`where` 属「必须提则标注」合规） |

### 7.4 P2 逐项复核（10/10 均已处理，P2-7 有可接受残余）

| 编号 | 首轮问题 | 修复情况 | 复核 |
| --- | --- | --- | --- |
| P2-1 | rest-client pitfall 3（exchange 回调要自己关闭）与归属 | pitfall 3 改为「回调结束后框架会自动关闭」；[4]-[8] 加 `RequestHeadersSpec.`/`RequestBodySpec.`/`ResponseSpec.` 前缀 | ✅ |
| P2-2 | rest-template pitfall 1（默认处理器把响应体打进日志） | 改为「默认处理器不写日志，但会把响应体拼进异常 message」 | ✅ |
| P2-3 | web-client desc「已移除的 exchange()」与 pitfall 3 | desc 改「替代已废弃的 exchange()（尚未移除）」；pitfall 3 改为「exchangeToMono 完成时自动释放未消费响应体」 | ✅ |
| P2-4 | jpa-specification pitfall 1「and 组合会 NPE」 | 改为「and/or 接受 @Nullable，4.0 计划移除 null 语义；用 unrestricted()/allOf() 显式表达」 | ✅ |
| P2-5 | jpa-repository `deleteById` 不存在时抛异常 | desc 改「静默忽略（no-op）」，pitfall 3 改「不抛异常，需强校验先 existsById」 | ✅ |
| P2-6 | validator `since` 2.0 | 改为 `1.0`（`spring-1.0.jar`/`spring-context-1.1.5` 已含 `Validator.class` 佐证） | ✅ |
| P2-7 | 方法归属/声明类型不精确 | rest-client/web-client/pageable（`Slice.`/`Page.`）/transaction（`TransactionOperations.`/`DefaultTransactionDefinition.`）/uri（`UriComponents.`）/environment（`PropertyResolver.`）均已加声明类型；`RestClient.Builder` 的 `baseUrl`/`defaultHeader` 未加前缀，但返回类型已表明 Builder | ✅（残余可接受） |
| P2-8 | mock-mvc 缺 `static`、`get` 漏 `Object... uriVariables` | `:1040` 起 `get/post` 补 `static` 与 `Object...`；`put/patch/delete` 同步补齐 | ✅ |
| P2-9 | README 单位「24 条」与预写核查结论 | README `:34` 改「24 个常用类与方法」，`:35` 结论改为「以报告为准」；其中「全站渲染检查通过」已由本轮 422 页 0 问题证实 | ✅ |
| P2-10 | `docs/METHOD-EVIDENCE.md` 不完整/与数据矛盾 | 已补真实 `mvn` 日志、24 类 javap（含 `:901` JpaSpecificationExecutor）、§5 javap -v 弃用与归属证据；`:65` BodyBuilder 摘录与数据一致；§1 hash 同步 | ✅ |

### 7.5 复审新发现（均为 P3 文案/排版/一致性，不影响本轮结论）

1. **`response-entity:32-33` 合并项 desc 精度**：`noContent()` 返回 `HeadersBuilder<?>`（javap 无 `body` 方法，只能 `build()`），只有 `badRequest()` 的 `BodyBuilder` 能继续 `body()`；当前 desc「可直接 build() 收尾或继续 body()」对 `noContent()` 不准确。建议改为「noContent() 用 build() 收尾；badRequest() 可继续 body()」。P3。
2. **6 处「一条 signature 写两个方法」**：`response-entity:32`、`rest-client` 的 `create/builder` 与 `get/post`、`web-client` 的 `create/builder` 与 `get/post`、`mock-mvc:1040`。渲染与 validator 均通过，但若将来按 `signature` 做逐条机器校验会混淆；建议 SPEC 明确允许合并，或改为独立条（受 8 条上限时可拆成多条并删低价值方法）。P3。
3. **SiteFooter 未同步 methods**：`src/components/SiteFooter.vue:13` 统计已含「{{ methodsStats.total }} 个常用类」，但 `:12` tagline（注解/知识/专题/SQL/Linux/Git）与 `:14-20` 页脚链接仍未提「方法」。P3 一致性。
4. **transaction-template pitfall 1 前提仍不成立**：`src/data/methods.json:789` 仍写「回调抛受检异常默认不回滚」，但 `TransactionCallback.doInTransaction` 不声明 `throws`，该场景无法直接发生（首轮 §5.3-3 未处理）。建议改写或删除半句。P3。
5. **pageable-page 标题范围**：`:652` 标题仍只写「Pageable 与 Page」，条目却含 `PageRequest.of`/`Sort.by`/`Sort.unsorted`；方法已加 `Slice.`/`Page.` 前缀，建议标题补「PageRequest / Sort」或拆条。P3。
6. **自定义写法混入签名区（首轮 §5.3-6 未处理）**：`application-event-publisher` 第 3–5 条、`response-entity-exception-handler` 第 1 条是用户自定义 `@EventListener`/`@ExceptionHandler` 写法（desc 已说明「用法示例」），放签名区仍可能被误读为框架 API。P3。
7. **证据可复现性**：`docs/METHOD-EVIDENCE.md` §2 的 24/24 示例明细指向 `tools/methods-audit/target/example-compile.txt`（构建产物、未入库），复现需先跑 `node tools/methods-audit/scripts/compile-examples.mjs`；文档已给出命令，属可接受风险。P3。

### 7.6 最终结论

**通过。**

- 首轮全部 **P1（2 处真实签名 + 3 处 Deprecated API 主推）已修复**，并经本轮独立 javap / javap -v / sources 复核；**P2 10 项均已处理**（P2-7 残余可接受）。
- 本轮独立验证全绿：`validate-methods` 0 错误；8 段关键 example 仓库外独立编译 8/8；工程 24/24；`npm run build` exit 0；`render-check --all` **422 页 0 问题**（`/methods` 桌面+手机、24 个详情页、`/about` 均无溢出/无控制台错误）；定向 UI 41/41；数字文案与首轮一致（About「24 个类」、Home hero「24 个常用类」、README 规模 24、`index.html` meta 含 ResponseEntity 等）；与 annotations 模块无内容搬运。
- 遗留 **6 条 P3**（7.5 的 1–6 与可复现性说明），均为文案精度、导航一致性、合并条格式等建议，不影响模块可用性与「签名不瞎写」的核心承诺，可在后续迭代处理。首轮记录完整保留于 §1–§6。

### 7.7 复审复现命令

```bash
cd /d/windowsisland/springboot-cheatsheet

# 1) 结构校验
node scripts/validate-methods.mjs

# 2) javap 关键声明（classpath 来自证据工程）
cd tools/methods-audit
javap -classpath "$(cat target/cp.txt)" 'org.springframework.http.ResponseEntity$BodyBuilder'
javap -classpath "$(cat target/cp.txt)" 'org.springframework.http.ResponseEntity$HeadersBuilder'
javap -classpath "$(cat target/cp.txt)" org.springframework.data.jpa.repository.JpaSpecificationExecutor
javap -classpath "$(cat target/cp.txt)" -v org.springframework.util.StringUtils | grep -A3 trimWhitespace
javap -classpath "$(cat target/cp.txt)" -v org.springframework.core.env.Environment | grep -A4 acceptsProfiles
javap -classpath "$(cat target/cp.txt)" -v org.springframework.data.jpa.domain.Specification | grep -A6 where
cd ../..

# 3) 独立编译（本 QA 用仓库外 harness：8 段）
node C:/TEMP/mqa/ex6/gen.mjs   # 结果应为 8/8 OK

# 4) 构建 + 整站渲染（422 页；需 preview 已运行在 127.0.0.1:4173）
npm run build
node scripts/render-check.mjs --all

# 5) 定向 UI 41 项（自写 puppeteer-core 脚本，仓库外）
node C:/TEMP/mqa/ui-check.mjs
```
