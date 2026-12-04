# Spring 常用类与方法速查规范（METHOD-SPEC）

> 发布前同时遵守[全站内容发布门槛（§1.1）](./CONTENT-SPEC.md#publication-gate)；本文规定本模块的数据格式、示例结构和专项校验。

> 本文件是「常用 API」模块（站点导航名：**Spring 常用类与方法**，module id `methods`）的唯一内容契约。
> 目标：把日常写 Spring Boot 时真正会调用到的类与方法整理成可查、可抄、可验证的速查表；签名一律以真实 Spring Boot 3.5.16 依赖里的 class 文件为准，不允许凭印象写方法名、参数或返回类型。
> 与 `docs/TOPIC-SPEC.md`、`docs/PROJECT-SPEC.md`、`docs/SQL-SPEC.md` 同级，互不覆盖。

## 1. 模块形态

| 项 | 值 |
| --- | --- |
| module id | `methods` |
| 导航名 | Spring 常用类与方法 |
| 路由 | `/methods`（首页 + 分组列表）、`/methods/:id`（单个类详情） |
| 数据文件 | `src/data/methods.json`（**只有一个文件**） |
| 条目数 | 24 条，id 见第 2 节，顺序固定 |
| 分组 | `web`（Web 与 HTTP）、`client`（HTTP 客户端）、`data`（数据访问）、`core`（容器）、`validation`（参数校验）、`test`（测试）、`util`（工具类） |

## 2. 条目清单（24 条，id 固定）

| # | id | fqcn | group | level | 必须覆盖的方法/用法（至少列出的这些都要出现） |
| --- | --- | --- | --- | --- | --- |
| 1 | `response-entity` | `org.springframework.http.ResponseEntity` | web | 入门 | `ok` / `status` / `body`（Builder）/ `build` / `headers` / `created` / `noContent` / `badRequest` / `of` |
| 2 | `http-headers` | `org.springframework.http.HttpHeaders` | web | 入门 | `setContentType` / `add` / `set` / `setBearerAuth` / `setETag` / `ifNoneMatch` |
| 3 | `http-status` | `org.springframework.http.HttpStatus` | web | 入门 | 常量 `OK` / `CREATED` / `NO_CONTENT` / `BAD_REQUEST` / `NOT_FOUND` / `CONFLICT`；`value` / `valueOf` / `is2xxSuccessful` / `is4xxClientError` / `is5xxServerError` |
| 4 | `media-type` | `org.springframework.http.MediaType` | web | 入门 | 常量 `APPLICATION_JSON` / `APPLICATION_JSON_VALUE` / `TEXT_PLAIN` / `MULTIPART_FORM_DATA`；`parseMediaType` / `includes` / `isCompatibleWith` |
| 5 | `problem-detail` | `org.springframework.http.ProblemDetail` | web | 入门 | `forStatus` / `forStatusAndDetail` / `setTitle` / `setDetail` / `setProperty` / `setInstance` / `getDetail` |
| 6 | `response-entity-exception-handler` | `org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler` | web | 进阶 | `handleExceptionInternal` / `createResponseEntity` / `handleHttpMessageNotReadable`（以 javap 为准）、`ErrorResponse` 的关系；`@ExceptionHandler` 用法只在 example 出现 |
| 7 | `uri-components-builder` | `org.springframework.web.util.UriComponentsBuilder` | web | 入门 | `fromPath` / `fromUriString` / `path` / `queryParam` / `build` / `expand` / `encode` / `toUriString` |
| 8 | `rest-client` | `org.springframework.web.client.RestClient` | client | 入门 | `create` / `builder` / `baseUrl` / `defaultHeader` / `get` / `post` / `retrieve` / `body` / `exchange` / `onStatus` |
| 9 | `rest-template` | `org.springframework.web.client.RestTemplate` | client | 入门 | `getForObject` / `getForEntity` / `postForObject` / `postForEntity` / `put` / `delete` / `exchange` / `setErrorHandler` |
| 10 | `web-client` | `org.springframework.web.reactive.function.client.WebClient` | client | 进阶 | `create` / `builder` / `baseUrl` / `get` / `post` / `retrieve` / `bodyToMono` / `bodyToFlux` / `onStatus` / `exchangeToMono` |
| 11 | `jdbc-template` | `org.springframework.jdbc.core.JdbcTemplate` | data | 入门 | `queryForObject` / `query` / `queryForList` / `update` / `batchUpdate` / `execute` |
| 12 | `jpa-repository` | `org.springframework.data.jpa.repository.JpaRepository` | data | 入门 | `save` / `saveAll` / `findById` / `findAll` / `existsById` / `count` / `deleteById` / `deleteAll` |
| 13 | `pageable-page` | `org.springframework.data.domain.Pageable` | data | 入门 | `PageRequest.of`、`Page.getContent` / `getTotalElements` / `getTotalPages` / `getNumber` / `getSize`、`Sort.by` / `Sort.unsorted` |
| 14 | `jpa-specification` | `org.springframework.data.jpa.domain.Specification` | data | 进阶 | `allOf` / `anyOf` / `and` / `or` / `not`；`JpaSpecificationExecutor.findAll(Specification, Pageable)`（`where` 已 forRemoval，不收录） |
| 15 | `transaction-template` | `org.springframework.transaction.support.TransactionTemplate` | data | 进阶 | `execute` / `executeWithoutResult` / `setPropagationBehavior` / `setTimeout` |
| 16 | `application-event-publisher` | `org.springframework.context.ApplicationEventPublisher` | core | 入门 | `publishEvent(Object)` / `publishEvent(ApplicationEvent)`（该类只有这两个公开方法，允许 2 条；`@EventListener` / `@TransactionalEventListener` 的 phase 值放 example） |
| 17 | `environment` | `org.springframework.core.env.Environment` | core | 入门 | `getProperty` / `getRequiredProperty` / `getProperty(key, Class)` / `getActiveProfiles` / `matchesProfiles`（`acceptsProfiles(String...)` 自 5.1 废弃，不推荐） |
| 18 | `object-provider` | `org.springframework.beans.factory.ObjectProvider` | core | 进阶 | `getIfAvailable` / `getIfUnique` / `getObject` / `orderedStream` / `stream` |
| 19 | `binding-result` | `org.springframework.validation.BindingResult` | validation | 入门 | `hasErrors` / `getErrorCount` / `getFieldError` / `getFieldErrors` / `getGlobalErrors` / `getAllErrors` / `rejectValue`（Errors 接口） |
| 20 | `validator` | `org.springframework.validation.Validator` | validation | 进阶 | `supports` / `validate`；`LocalValidatorFactoryBean` 与 `@Valid` 的关系 |
| 21 | `mock-mvc` | `org.springframework.test.web.servlet.MockMvc` | test | 入门 | `perform` / `get` / `post` / `put` / `patch` / `delete` / `andExpect` / `andDo` / `andReturn` |
| 22 | `test-rest-template` | `org.springframework.boot.test.web.client.TestRestTemplate` | test | 入门 | `getForEntity` / `postForObject` / `exchange` / `getRootUri` / `getRestTemplate` |
| 23 | `assert` | `org.springframework.util.Assert` | util | 入门 | `notNull` / `hasText` / `hasLength` / `notEmpty` / `isTrue` / `state` |
| 24 | `string-utils` | `org.springframework.util.StringUtils` | util | 入门 | `hasText` / `hasLength` / `collectionToDelimitedString` / `tokenizeToStringArray`（`trimWhitespace` 自 6.0 起废弃，改用 JDK `String#strip()`，不收录） |

> 上表的行是**最小覆盖集**，可以多写，但不能少。每条 `methods` 数组 2–10 项：只有两个公开方法的 API（如 `ApplicationEventPublisher`）允许 2 项，不要求凑数；同一条 `signature` 只写一个方法，不把两个方法合并成一行。优先列「高频、易混、有返回值语义」的方法；不要为了凑数把 Object 继承来的方法写进来。

## 3. JSON 结构（`src/data/methods.json`）

```json
{
  "generatedBy": "methods-writer",
  "module": "methods",
  "items": [
    {
      "id": "response-entity",
      "groupId": "web",
      "title": "ResponseEntity",
      "fqcn": "org.springframework.http.ResponseEntity",
      "since": "3.0",
      "level": "入门",
      "readingMinutes": 4,
      "summary": "一句话讲清这个类解决什么问题（8–60 个汉字）",
      "tags": ["Web", "响应"],
      "methods": [
        { "signature": "static <T> ResponseEntity<T> ok(T body)", "desc": "200 + 响应体" },
        { "signature": "static BodyBuilder status(HttpStatusCode status)", "desc": "指定状态码，链式 body/headers" }
      ],
      "example": "```java\n// 可直接抄进 Controller 的示例\n```",
      "pitfalls": "1. ……\n2. ……",
      "sources": [
        { "label": "ResponseEntity Javadoc", "url": "https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/http/ResponseEntity.html" }
      ]
    }
  ]
}
```

### 3.1 字段要求

| 字段 | 要求 |
| --- | --- |
| `id` | 必须等于第 2 节清单里的 id，kebab-case，不改名、不加序号 |
| `groupId` | `web` / `client` / `data` / `core` / `validation` / `test` / `util` |
| `title` | 类的简单名，如 `ResponseEntity`；不加「详解」「大全」 |
| `fqcn` | 真实全限定名，必须以 `org.springframework.` 开头（唯一例外：第 14 条里的 `JpaSpecificationExecutor` 只作正文提及，不进 fqcn） |
| `since` | 该类**首次引入**的 Spring Framework 版本（以 Javadoc 的 `@since` 为准，如 `3.0`、`4.0`、`5.0`、`6.0`）；查不到就写 `3.x`，不许编 |
| `level` | `入门` 或 `进阶` |
| `readingMinutes` | 2–10 的整数 |
| `summary` | 8–60 个汉字，讲清「什么时候用它」 |
| `tags` | 2–5 个，每个 ≤12 字 |
| `methods[].signature` | 真实方法签名（含返回类型、泛型、参数类型），从 `javap` / Javadoc 抄；不要写 `xxx(...)` 省略参数 |
| `methods[].desc` | 4–60 个汉字，说明「什么时候用、返回什么」；有副作用（抛异常、发请求、改事务）要写出来 |
| `example` | 1 段 ```java 围栏，Spring Boot 3.5 语境下可编译（在证据工程里编译过）；不要出现 import 通配符和编造的类 |
| `pitfalls` | ≥2 条常见误用，用 `1. ` `2. ` 编号；写清错误现象，不写空话 |
| `sources` | 1–3 条 `{label,url}`，优先该类的 Javadoc 页面；域名白名单与 `validate-topics.mjs` 一致（docs.spring.io、spring.io、github.com/spring-projects、maven.apache.org、repo1.maven.org、jakarta.ee、hibernate.org 等），github 只允许 `spring-projects` 组织，不能只链首页 |

### 3.2 内容红线

- 签名必须来自真实 class 文件：`javap -classpath <jar> <fqcn>` 或官方 Javadoc，不得把接口方法记到实现类上、不得把 `WebClient` 的方法记到 `RestClient` 上。
- `ResponseEntity`/`ProblemDetail`/`MockMvc` 这类「链式调用」类，示例要能顺着链写到 `build()`/`andExpect(...)` 收尾。
- 不要写成注解大全：本模块讲「类与方法怎么调」，注解本身归 `annotations` 模块；两者不互相搬运。
- 不收录取已废弃/已移除 API（`WebSecurityConfigurerAdapter`、`@Deprecated(forRemoval=true)` 的 `Specification.where`、`StringUtils.trimWhitespace` 等）；替代写法放 pitfalls / example，不写进 methods 签名。
- 不写「某公司内部规范」「全网最全」这类不可证实话术。

## 4. 证据要求（写作者必须自己跑）

1. 在 `tools/methods-audit/` 建一个**独立 Maven 工程**：`spring-boot-starter-parent` 3.5.16，Java 17，依赖 `spring-boot-starter-web`、`spring-boot-starter-data-jpa`、`spring-boot-starter-validation`、`spring-boot-starter-test`、`spring-boot-starter-webflux`（为 `WebClient`）、`spring-boot-starter-jdbc`、`h2`。
2. 写 `tools/methods-audit/src/main/java/audit/MethodsProbe.java`：对 24 个类每个至少写 2 处**真实调用/引用**（能编译即证明签名存在；不能真实调用的 test 类可用 `MockMvcBuilders`、`PageRequest.of` 等构造），`mvn -q compile` 通过。
3. 对 24 个 fqcn 逐个跑 `javap -classpath <boot-jar>`，把方法清单落到 `docs/METHOD-EVIDENCE.md`（每类至少 5 行关键签名 + 版本信息 + 编译输出摘要 + JDK/Maven 版本）。
4. 完成标准：`mvn -q compile` 退出 0；24 个 fqcn 全部能在依赖 classpath 中找到；每个条目的 `methods` 签名都能在 javap 输出里对应上。

## 5. 交付与汇报

- 只写 `src/data/methods.json`、`tools/methods-audit/**`、`docs/METHOD-EVIDENCE.md`；不改 `src/views`、`src/router`、`src/data/index.js`、`README.md`（这些由 Lead 集成）。
- 写完后运行 `node scripts/validate-methods.mjs`，必须 0 错误；向 Lead 汇报：条目数、分组分布、每篇 methods 条数、javap/编译证据位置、自查输出。
- 不 git commit。发现契约与实际 Spring 版本冲突，报告 Lead 后再动。

## 6. 验收清单（Lead / QA 用）

- [ ] `src/data/methods.json` 24 条，id、顺序、分组与第 2 节一致
- [ ] 每篇 methods 2–10 条（2 条仅限只有两个公开方法的 API），signature 能在 javap 输出里找到；example 编译过
- [ ] 每个 fqcn 真实存在，前缀 `org.springframework.`，`since` 有出处
- [ ] sources 域名白名单、1–3 条、非首页
- [ ] `node scripts/validate-methods.mjs` 0 错误
- [ ] `docs/METHOD-EVIDENCE.md` 含 24 个类的 javap 摘录与 `mvn -q compile` 成功输出
- [ ] 站点 `/methods` 与 `/methods/:id` 可访问，搜索能搜到，明暗主题/手机宽度无横向溢出
- [ ] README / 关于页 / 首页模块卡片出现「常用类与方法」且统计数字准确