> ⚠️ **本报告是 v4 契约时期的历史记录（30 篇 / 四小节 / java 围栏 javac 编译），已不再代表当前状态。**
> v5 重写后 36 篇的结构、配置清单、带注释示例与验收结果见 `docs/SPRING-MD-V5-REPORT.md`，当前契约见 `docs/SPRING-MD-SPEC.md`。

# Spring 全家桶 30 篇 Markdown 独立事实核查报告

> 核查员：spring-qa（独立核查，未参与写作） · 时间：2026-11-30 22:35（Asia/Shanghai）
> 范围：`src/content/` 下 spring-core(5)、spring-boot(5)、spring-mvc(5)、spring-cloud(6)、spring-security(4)、spring-data(5)，共 30 篇
> 唯一写入文件：`docs/SPRING-QA-REPORT.md`。未修改 `src/`、未修改 `scripts/`、未 commit。工作区中 README.md 与 dist/ 的既有改动非本次核查产生。
> 契约基准：`docs/SPRING-MD-SPEC.md` §2/§3/§4/§5/§6（版本基线 Boot 3.5 / Framework 6.2 / JDK 17+）。

## 一、结论

**总体通过：结构、字数、可编译性、链接、跨篇一致性、无面经式搬运均通过；需修 16 项 —— P1 事实错误 1 项、P2 不准确/依据不足 5 项、P3 建议修改 10 项（其中 3 项为「存疑，需作者确认」）。**

- 唯一硬事实错误：`spring-security-authn-authz` 把「UserDetailsService 返回 null」的异常写错（见 P1-1）。
- 其余问题集中在三类：① 无官方出处的绝对化断言（BeanFactory 懒加载、初始化死锁风险、starter POM 依赖清单、网关 URI path 被忽略）；② 表述/前提不精确（异步拦截器时序、Filter 的 FORWARD、Config 重试前提、Security 默认链、OkHttp 切换条件）；③ 关键断言缺少可引用的白名单来源（Seata、Sentinel），以及 19/30 篇 source 未锁版本（latest 已漂移到 Boot 4.2 / Framework 7.1）。
- 30 篇未发现互相矛盾（唯一相关处是异步 postHandle 两篇表述不同，已归入 P3-7 要求统一）；未发现整段搬运 `topics-interview.json`；未发现 Java SE 面经式内容。

## 二、核查范围与方法

1. 契约：通读 `docs/SPRING-MD-SPEC.md` 全文（frontmatter 字段、4 个固定 H2、CJK 600–1400、java 围栏 `javac --release 17`、sources 白名单与「必须支撑关键断言」、§6 版本与「文档承诺 vs 实现细节」红线）。
2. 30 篇正文逐篇通读（`src/content/<topic>/<id>.md`，全部 30 个文件存在、文件名=id）。
3. 高风险断言逐条用官方页面原文核对（Boot 3.5 / Framework 6.2-7.1 / Spring Security 6.5 / Spring Cloud 4.3 / Spring Data 3.5 / javadoc），不以记忆为准；未能取得原文的列入「存疑」。
4. 官方依据来源：
   - Boot 3.5 版本化文档 `https://docs.spring.io/spring-boot/3.5/reference/...`、`https://docs.spring.io/spring-boot/3.5/api/java/...`；
   - Framework `https://docs.spring.io/spring-framework/reference/...` 与 `https://docs.spring.io/spring-framework/docs/6.2.x/javadoc-api/...`；
   - Spring Security `https://docs.spring.io/spring-security/reference/...`；
   - Spring Cloud Commons/Config/Gateway/OpenFeign/CircuitBreaker 4.3/3.3 版本化文档；
   - Spring Data JPA/Redis 文档；Spring Boot 3.5.0 `spring-boot-starter-parent` POM 与 `spring-security-core-6.5.0-sources.jar`（Maven Central 官方构件）。
5. 自动化：`node scripts/check-spring-md.mjs --strict`、`node scripts/validate-topics.mjs`。
6. 链接：抽取全部 30 篇 frontmatter 的 sources 共 73 条、去重 65 条，逐条 `curl -sL -o /dev/null -w '%{http_code}' --max-time 40`。
7. 交叉污染：以 `src/data/topics-interview.json`（30425 字符）为源，抽取全部 ≥20 汉字的连续窗口，逐篇正文（去代码围栏）比对；另 grep Java SE 面经关键词。
8. 渲染：阅读 `src/data/topics-md.js`（frontmatter 解析）与 `src/views/TopicDetailView.vue`（渲染管线）；Lead 亦已实测 md 详情页（4 小节正常、无 raw frontmatter），本报告将站点集成记为「抽检通过」。

## 三、命令与自动化检查结果

| 命令 | 结果 | 关键输出 |
|---|---|---|
| `node scripts/check-spring-md.mjs --strict` | **exit 0，全部通过** | 检查 30 个 Markdown 文件；逐篇 `[level] CJK=856–1192`、`java=1`、`sources=2–3`；汇总「文章 30 篇，正文合计 29422 汉字，java 围栏 30 段 ✅ 全部通过」，无 warning/error。脚本对每段 java 围栏执行 `javac --release 17 -encoding UTF-8`（本机 javac 25.0.2），并校验 frontmatter、4 个 H2 顺序、sources 白名单/非首页、禁用话术正则。 |
| `node scripts/validate-topics.mjs` | **exit 0，0 个错误** | 「✅ 校验通过：0 个错误」；6 个既有分块：conventions 10、interview 12、java-a+b 14、layers 9、coordinates 6、project-a+b 12。 |

## 四、链接状态

- **总数与唯一数**：30 篇 sources 共 **73 条**，唯一 URL **65 条**（清单 `tmp/spring-sources.txt`，结果 `tmp/spring-http.txt`）。
- **HTTP 状态**：65/65 全部 **200**，**非 200 清单为空**（无 4xx/5xx）。批量测了 64 条，`redis-cache.html` 因 while 读取细节漏测，补测 200 后覆盖全部 65 条。
- **版本化 URL 探测**（用于判断 source 是否锁版本）：
  - `200`：`https://docs.spring.io/spring-boot/3.5/reference/features/aop.html`、`https://docs.spring.io/spring-security/reference/6.5/...`、`https://docs.spring.io/spring-data/redis/reference/3.5/`、`https://docs.spring.io/spring-cloud-gateway/reference/4.3/...`；
  - `404`：`https://docs.spring.io/spring-framework/reference/6.2/` 及其子页（Framework 参考文档没有 6.2 版本化路径，6.2 只有 `docs/6.2.x/javadoc-api` 这类 javadoc 路径）。
- **链接均可达**，但 19/30 篇的 source 未带版本段，指向 latest（footer 显示 Boot 4.2.0、Framework 7.1.0/7.0.11、Spring Data Redis 4.2.0、Spring-Cloud-CircuitBreaker 5.1.0），与基线 Boot 3.5/Framework 6.2 存在版本漂移风险，见 P3-10。

## 五、问题清单

### P1（事实错误，必改）

#### P1-1 `src/content/spring-security/spring-security-authn-authz.md`（篇目 id：`spring-security-authn-authz`）L102
- 原文（短引）：「UserDetailsService 返回 null 会怎样：DaoAuthenticationProvider 会包成 UsernameNotFoundException」
- 问题：与 Spring Security 6.5 实现不符。`DaoAuthenticationProvider.retrieveUser` 对 null 返回**不会**包成 `UsernameNotFoundException`，而是抛 `InternalAuthenticationServiceException`（消息即「interface contract violation」）；`UsernameNotFoundException` 只在 `loadUserByUsername` 自己抛出时原样透传。这会把「认证服务配置错误」误描述成「用户不存在」，排查方向完全不同。
- 官方依据（经 Maven Central 官方 sources jar 核对；canonical 位置为 GitHub `spring-projects/spring-security` 6.5.x）：
  - URL：`https://repo1.maven.org/maven2/org/springframework/security/spring-security-core/6.5.0/spring-security-core-6.5.0-sources.jar`（`spring-security-core-6.5.0-sources.jar`，status 200）
  - 原文（`org/springframework/security/authentication/dao/DaoAuthenticationProvider.java` 第 121–126 行）：
    ```java
    121: UserDetails loadedUser = this.getUserDetailsService().loadUserByUsername(username);
    122: if (loadedUser == null) {
    123:     throw new InternalAuthenticationServiceException(
    124:         "UserDetailsService returned null, which is an interface contract violation");
    125: }
    126: return loadedUser;
    ```
  - 另：`UserDetailsService#loadUserByUsername` Javadoc 约定返回非 null（「never null」），null 属实现违约。
- 修复建议：改为「`UserDetailsService` 返回 null 违反接口契约，`DaoAuthenticationProvider` 会抛 `InternalAuthenticationServiceException`（认证服务异常），不会被当成 `UsernameNotFoundException`」。如保留示例代码，异常类型同步改掉。

### P2（不准确 / 依据不足，建议改）

#### P2-1 `src/content/spring-mvc/spring-mvc-interceptor-filter.md`（`spring-mvc-interceptor-filter`）L102
- 原文（短引）：「OncePerRequestFilter 保证一次请求只执行一次，默认忽略 FORWARD 派发」
- 问题：「默认忽略 FORWARD」无 Javadoc 依据，且把两种机制混在一起。`OncePerRequestFilter` 只保证「同一请求的一次 dispatch 内只执行一次」；它特殊处理的是 **ASYNC**（`shouldNotFilterAsyncDispatch()` 默认 true）与 **ERROR**（`shouldNotFilterErrorDispatch()`）派发。FORWARD 派发是否经过 Filter，取决于 Servlet 注册的 dispatcherTypes（默认只有 REQUEST），不是该类的默认行为。
- 官方依据 URL：`https://docs.spring.io/spring-framework/docs/6.2.x/javadoc-api/org/springframework/web/filter/OncePerRequestFilter.html`
  - 原文：「guarantee a single execution per request dispatch」；类文档只定义 async/error 两个 `shouldNotFilter*Dispatch` 开关，未定义 FORWARD 语义。
- 修复建议：改为「保证同一请求的一次派发只执行一次；异步/错误派发默认跳过（可分别用 `shouldNotFilterAsyncDispatch`、`shouldNotFilterErrorDispatch` 调整）；FORWARD 派发是否经过本 Filter 由注册的 DispatcherType 决定」。

#### P2-2 `src/content/spring-security/spring-security-jwt.md`（`spring-security-jwt`）L23
- 原文（短引）：「Spring Security 的默认 JwtDecoder 会做这些并检查令牌类型」
- 问题：默认校验只覆盖签名、`exp`/`nbf`、`iss`；**没有**「检查令牌类型（JOSE `typ`）」这一步。`JwtValidators.createDefault()` 只组合 `JwtTimestampValidator` 与 `JwtIssuerValidator`（后者还需配置 issuer），Nimbus `JwtDecoder` 默认不校验 `typ`。「检查令牌类型」属无依据断言。
- 官方依据 URL：`https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html`
  - 原文：「Validate the JWT's `exp` and `nbf` timestamps as well as its `iss` claim.」
- 修复建议：删除「并检查令牌类型」；若确需检查 `typ`/audience，注明要自定义 `OAuth2TokenValidator`（例如 `JwtClaimValidator`）。

#### P2-3 `src/content/spring-data/spring-data-cache.md`（`spring-data-cache`）L72
- 原文（短引）：「@CachePut 和 @Cacheable 能标在同一个方法上吗？能，但顺序是先更新缓存再走缓存逻辑，容易写出意料之外的结果」
- 问题：官方原文是「generally strongly discouraged」（强烈不建议），原因是「they have different behaviors... leads to unexpected results」；「先更新缓存再走缓存逻辑」这一具体顺序没有出处，属于自造机制描述。
- 官方依据 URL：`https://docs.spring.io/spring-framework/reference/integration/cache/annotations.html`
  - 原文：「Using `@CachePut` and `@Cacheable` annotations on the same method is generally strongly discouraged because they have different behaviors... leads to unexpected results.」
- 修复建议：改成「技术上可以同时标注，但官方强烈不建议：两者语义不同（一个先查缓存跳过方法，一个总是执行并更新缓存），组合后行为容易出人意料；一个方法只标一个注解」。

#### P2-4 `src/content/spring-data/spring-data-redis.md`（`spring-data-redis`）L24
- 原文（短引）：「TTL 只在创建或更新写入时重置，读不会续期；TTI 每次读也会重置，适合会话这类『活跃就不过期』的数据。」
- 问题：在 Redis 文章语境里把 TTI 当成 Redis 缓存的原生能力。官方原文明确：Redis **不支持**真正的 TTI；Spring Data Redis 只能通过每次读取时重设 TTL 等手法实现「类似 TTI」的行为；`RedisCacheConfiguration` 只暴露 `entryTtl`。
- 官方依据 URL：`https://docs.spring.io/spring-data/redis/reference/redis/redis-cache.html`
  - 原文：「Redis itself does not support the concept of true, time-to-idle (TTI) expiration. Still, using Spring Data Redis’s Cache implementation, it is possible to achieve time-to-idle (TTI) expiration-like behavior.」
- 修复建议：改为「Redis 本身只有 TTL，没有真正的 TTI；需要『活跃就不过期』时要自己做每次读取续期的逻辑（如 GETEX / TtlFunction），不能靠 `RedisCacheConfiguration` 配置出来」。

#### P2-5 `src/content/spring-cloud/spring-cloud-distributed-tx.md`（`spring-cloud-distributed-tx`）全文
- 原文（短引）：「一阶段业务 SQL 与 undo_log 在同一个本地事务里提交并注册分支；二阶段提交异步删日志、回滚用 undo_log 的反向 SQL」「TC、TM、RM 三个角色，@GlobalTransactional 开启全局事务」
- 问题：Seata AT/undo_log/TC-TM-RM 是该文核心断言，但 sources 只有 Martin Fowler 两阶段提交与 Spring Framework 事务/事件两页，**没有任何来源支撑 Seata 的实现细节**（SPEC §6 要求 sources 真正支撑关键断言）。这属「依据不足 / 无依据断言」，不是与 Seata 官方冲突（内容与 Seata 官方描述大体一致，但按本报告规则不臆造官方原文，标为需作者补源）。
- 官方依据（现有来源能支撑的部分）：
  - URL：`https://martinfowler.com/articles/patterns-of-distributed-systems/two-phase-commit.html`（2PC 的阻塞、协调者单点、恢复慢）
  - URL：`https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html`（AFTER_COMMIT 事务事件，用于本地消息表）
  - Seata 侧来源：`seata.io` 不在 SPEC 白名单，故需作者二选一：① 在 SPEC 白名单内补 Seata 官方仓库（`https://github.com/apache/incubator-seata` / `apache/xxx`，需 SPEC 允许 apache 组织），② 把 Seata 细则收敛为「实现细节，需以 Seata 官方文档为准」并降级表述。
- 修复建议：补 1 条能支撑 AT 两阶段与 undo_log 的可信来源，或按上述②改写；不要把无来源的机制细节写成定论。

### P3（文案 / 精确度 / 出处，建议改）

#### P3-1 `src/content/spring-core/spring-ioc-di.md`（`spring-ioc-di`）L23
- 原文（短引）：「BeanFactory 默认懒加载，第一次 getBean 才创建对象」
- 问题：所引 `beanfactory.html` 未找到该原文（该页讲接口能力，不承诺默认实例化时机）。这句话作为实现行为成立（`DefaultListableBeanFactory` 不调用 `preInstantiateSingletons()` 时按需创建），但不是官方文档承诺；前半句「ApplicationContext 预实例化单例」有出处（context-introduction：「singletons are pre-instantiated」）。
- 官方依据 URL：`https://docs.spring.io/spring-framework/reference/core/beans/introduction.html`（原文：「Here, 'initialized' means that all beans are loaded, post-processor beans are detected and activated, singletons are pre-instantiated, and the ApplicationContext object is ready for use.」）
- 修复建议：把「BeanFactory 默认懒加载」标注为「实现行为」（或删掉），避免与 SPEC §6「文档承诺 vs 实现细节」相混。

#### P3-2 `src/content/spring-core/spring-bean-lifecycle.md`（`spring-bean-lifecycle`）L32
- 原文（短引）：「@PostConstruct 在容器的单例创建锁内执行……否则有初始化死锁风险」
- 问题：「单例创建锁内执行」有官方原文；「初始化死锁风险」是推断，官方只说「bean 只有在 @PostConstruct 返回后才算完全初始化、可发布给他人」。建议标注为推断，避免被当作文档承诺。
- 官方依据 URL：`https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html`
  - 原文：「Be aware that `@PostConstruct` and initialization methods in general are executed within the container’s singleton creation lock. The bean instance is only considered as fully initialized and ready to be published to others after returning from the `@PostConstruct` method.」
- 修复建议：改为「在单例创建锁内执行，可能拖慢启动/放大启动期串行等待（死锁风险属工程推断）」或删掉「死锁」二字。

#### P3-3 `src/content/spring-boot/spring-boot-starter.md`（`spring-boot-starter`）L80
- 原文（短引）：「autoconfigure 模块依赖 spring-boot-autoconfigure 与目标库，starter 模块依赖 spring-boot-starter、autoconfigure 模块和目标库」
- 问题：官方 only 定性说明——starter 提供「autoconfigure 模块 + 目标库 + 其他通常是够用的依赖」；「starter 模块依赖 spring-boot-starter」是常见工程约定，官方文档没有逐字依赖清单（存疑，需作者确认出处）。
- 官方依据 URL：`https://docs.spring.io/spring-boot/3.5/reference/features/developing-auto-configuration.html`
  - 原文（Naming 段）：「If you only have one module that combines the two, name it `acme-spring-boot-starter`. If 'acme' also has a test-scoped starter, name it `acme-spring-boot-starter-test`.」；另「others can rely only on the autoconfigure module and craft their own starter with different opinions」（支撑 L88 的「只引 autoconfigure 也支持」）。
- 修复建议：把 starter 的依赖清单改成「官方建议 starter 依赖 autoconfigure 模块与目标库（`spring-boot-starter` 属常见约定）」，或补 POM 出处。

#### P3-4 `src/content/spring-cloud/spring-cloud-config.md`（`spring-cloud-config`）L53
- 原文（短引）：「Config Client 的重试也有默认值——默认重试 6 次、初始间隔 1000ms、指数乘数 1.1，都可用 spring.cloud.config.retry.* 调整」
- 问题：数字正确，但**前提缺失**：官方要求先 `spring.cloud.config.fail-fast=true`，并把 `spring-retry` 与 `spring-boot-starter-aop` 加入 classpath，否则根本不会重试。现有写法会让读者以为「默认就会重试 6 次」。
- 官方依据 URL：`https://docs.spring.io/spring-cloud-config/reference/4.3/client.html`
  - 原文：「First, you need to set `spring.cloud.config.fail-fast=true`. Then you need to add `spring-retry` and `spring-boot-starter-aop` to your classpath. The default behavior is to retry six times with an initial backoff interval of 1000ms and an exponential multiplier of 1.1 for subsequent backoffs.」
- 修复建议：补前提（fail-fast + spring-retry/aop 依赖），再给默认值。

#### P3-5 `src/content/spring-cloud/spring-cloud-gateway.md`（`spring-cloud-gateway`）L21
- 原文（短引）：「URI 里不写端口时，HTTP 默认 80、HTTPS 默认 443；URI 上带 path 会被忽略」
- 问题：「URI 上带 path 会被忽略」在本文所引 `glossary.html` 中未找到（grep「ignored」0 次），无法用现有 source 核对；路径改写应交给 `StripPrefix`/`RewritePath` 的说法本身成立。存疑，需作者确认出处。
- 官方依据 URL：`https://docs.spring.io/spring-cloud-gateway/reference/4.3/spring-cloud-gateway-server-webflux/glossary.html`
  - 原文（可核对部分）：「Route: ... It is defined by an ID, a destination URI, a collection of predicates, and a collection of filters. A route is matched if the aggregate predicate is true.」
- 修复建议：补一条能支撑「URI path 被忽略」的官方原文，或删去该从句、只保留「路径改写用 StripPrefix/RewritePath」。

#### P3-6 `src/content/spring-cloud/spring-cloud-circuit-breaker.md`（`spring-cloud-circuit-breaker`）L25
- 原文（短引）：「Sentinel 则把流控、熔断降级、热点参数限流、系统自适应保护都放进一个组件，规则可以在控制台改完实时推到应用，也能持久化到 Nacos」
- 问题：Sentinel 对比段属于无来源断言（本文 3 条 sources 全是 spring-cloud-circuitbreaker 官方 Resilience4j 页，无法支撑 Sentinel 行为；Sentinel 文档不在白名单）。内容与 Sentinel 官方能力一致，但按 SPEC 要求应补源或降级为「工程实践/对比」。
- 官方依据 URL（本文可核对部分）：`https://docs.spring.io/spring-cloud-circuitbreaker/reference/3.3/spring-cloud-circuitbreaker-resilience4j.html`
- 修复建议：补 Sentinel 官方来源（需 SPEC 白名单支持），或把该段改为「以 Sentinel 官方文档为准」的对比性表述。

#### P3-7 异步拦截器时序：`src/content/spring-mvc/spring-mvc-interceptor-filter.md` L112 与 `src/content/spring-mvc/spring-mvc-request-flow.md` L110
- 原文（短引）：interceptor-filter L112「异步请求下，preHandle 仍在原始请求线程执行，handler 返回异步结果后，postHandle 和 afterCompletion 会在异步线程上执行」；request-flow L110「handler 返回 Callable、DeferredResult 后，postHandle 和视图渲染会推迟到异步结果就绪」。
- 问题：两篇方向一致但缺关键前提，且表述不统一。官方 Javadoc 明确：handler 启动异步后，**首轮 dispatch 不调用 postHandle 和 afterCompletion**，改调 `afterConcurrentHandlingStarted`；异步完成后容器重新 dispatch，此时才调用 `preHandle`、`postHandle`、`afterCompletion`；异步超时/网络错误不再 dispatch，postHandle/afterCompletion 不会被调用。
- 官方依据 URL：`https://docs.spring.io/spring-framework/docs/6.2.x/javadoc-api/org/springframework/web/servlet/AsyncHandlerInterceptor.html`
  - 原文：「When a handler starts an asynchronous request, the DispatcherServlet exits without invoking `postHandle` and `afterCompletion` as it normally does for a synchronous request... `afterConcurrentHandlingStarted` ... is invoked instead... When asynchronous handling completes, the request is dispatched to the container for further processing. At this stage the DispatcherServlet invokes `preHandle`, `postHandle`, and `afterCompletion`.」
- 修复建议：两篇统一为「首轮 dispatch 只到 `afterConcurrentHandlingStarted`；异步完成后重新 dispatch 才走 `preHandle/postHandle/afterCompletion`；超时/错误不回放」。

#### P3-8 `src/content/spring-security/spring-security-filter-chain.md`（`spring-security-filter-chain`）L23
- 原文（短引）：「一条都不命中时走默认链，具体行为取决于配置」
- 问题：措辞模糊且容易误解。`FilterChainProxy` 用一个都没匹配上的 RequestMatcher 时**不会**套任何安全链（请求直接进入后续 Servlet 链）；Boot 自动配置的兜底链是匹配 `/**` 的默认 `SecurityFilterChain`，不是「未命中后的默认链」。
- 官方依据 URL：`https://docs.spring.io/spring-security/reference/servlet/architecture.html`
- 修复建议：改为「若没有任何 SecurityFilterChain 匹配，FilterChainProxy 不套安全链；Boot 自动配置会提供一条匹配 `/**` 的默认链兜底，自定义链按顺序优先匹配」。

#### P3-9 `src/content/spring-cloud/spring-cloud-openfeign.md`（`spring-cloud-openfeign`）L26
- 原文（短引）：「底层默认用 Feign 自带客户端；classpath 上有 OkHttp 或 HttpClient 5 时可以切换」
- 问题：HttpClient 5 仅需在 classpath（可再用 `spring.cloud.openfeign.httpclient.hc5.enabled=false` 关闭）；OkHttp 需同时设 `spring.cloud.openfeign.okhttp.enabled=true` 才会启用，不能只靠 classpath。两者条件不同，现表述会让读者以为 OkHttp 自动生效。
- 官方依据 URL：`https://docs.spring.io/spring-cloud-openfeign/reference/4.3/spring-cloud-openfeign.html`
  - 原文：「To use OkHttpClient-backed Feign clients and Http2Client Feign clients, make sure that the client you want to use is on the classpath and set `spring.cloud.openfeign.okhttp.enabled` or `spring.cloud.openfeign.http2client.enabled` to true respectively. When it comes to the Apache HttpClient 5-backed Feign clients, it’s enough to ensure HttpClient 5 is on the classpath...」
- 修复建议：区分两种客户端的启用条件；可补一句「OkHttp 需显式开启」。

#### P3-10 系统性：source 未锁版本（19/30 篇）
- 涉及文件（sources 全部为无版本段 URL）：`spring-aop`、`spring-bean-lifecycle`、`spring-circular-dependency`、`spring-ioc-di`、`spring-transaction`、`spring-data-cache`、`spring-data-jpa-basics`、`spring-data-mybatis`、`spring-data-redis`、`spring-data-transaction-propagation`、`spring-mvc-argument-binding`、`spring-mvc-exception`、`spring-mvc-interceptor-filter`、`spring-mvc-request-flow`、`spring-security-authn-authz`、`spring-security-filter-chain`、`spring-security-jwt`、`spring-security-oauth2`、`spring-cloud-distributed-tx`。
- 问题：这些 URL 指向 latest，本次抓取时 latest 已漂移（Boot 4.2.0、Framework 7.1.0/7.0.11、Spring Data Redis 4.2.0、Spring-Cloud-CircuitBreaker 5.1.0），与项目基线 Boot 3.5 / Framework 6.2 不一致；页面内容一旦随大版本变化，正文断言与 source 的对应关系会失效（本次逐条核对时内容成立，属风险而非已发生错误）。
- 可锁版本的写法（已验证 200）：Boot `/spring-boot/3.5/...`、Security `/spring-security/reference/6.5/...`、Spring Data Redis `/spring-data/redis/reference/3.5/...`、Cloud Gateway `/spring-cloud-gateway/reference/4.3/...`；Framework 参考文档无 6.2 版本化路径（`/spring-framework/reference/6.2/` = 404），只能改用 `docs/6.2.x/javadoc-api` 或在正文明确标注基线版本。
- 修复建议：优先给 Boot / Security / Data / Cloud 篇的 source 补版本段；Framework 类 source 保持 latest 时，在正文或 source 后以文字标注「以 6.2 基线核对」。

## 六、30 篇逐篇结论表

| # | 文件（相对 src/content） | 篇目 id | 结论 | 备注 |
|---|---|---|---|---|
| 1 | spring-core/spring-ioc-di.md | spring-ioc-di | 通过* | P3-1（BeanFactory 懒加载出处） |
| 2 | spring-core/spring-bean-lifecycle.md | spring-bean-lifecycle | 通过* | P3-2（死锁风险属推断） |
| 3 | spring-core/spring-aop.md | spring-aop | 通过 | Boot 默认 CGLIB、JDK/CGLIB 条件、Objenesis 均有官方原文 |
| 4 | spring-core/spring-circular-dependency.md | spring-circular-dependency | 通过 | 三级缓存明确标为 DefaultSingletonBeanRegistry 实现细节；Boot 2.6 默认禁止循环依赖正确 |
| 5 | spring-core/spring-transaction.md | spring-transaction | 通过 | 回滚规则、REQUIRES_NEW 连接池告警有原文 |
| 6 | spring-boot/spring-boot-auto-config.md | spring-boot-auto-config | 通过 | imports 机制、三类条件、@AutoConfigure* 语义、--debug 均正确 |
| 7 | spring-boot/spring-boot-starter.md | spring-boot-starter | 通过* | P3-3（starter 依赖清单无原文） |
| 8 | spring-boot/spring-boot-config-binding.md | spring-boot-config-binding | 抽检通过 | 单构造器隐式绑定 / @ConstructorBinding / @DefaultValue / @Validated 与文档一致（未逐条抓原文） |
| 9 | spring-boot/spring-boot-startup.md | spring-boot-startup | 通过 | 四步=SpringApplication Javadoc 原文；事件顺序、Runner 优先于 @PostConstruct 有原文 |
| 10 | spring-boot/spring-boot-actuator.md | spring-boot-actuator | 通过 | 默认只暴露 health；除 shutdown/heapdump 外 unrestricted；自定义链让位均有 3.5 原文 |
| 11 | spring-mvc/spring-mvc-request-flow.md | spring-mvc-request-flow | 通过* | 九组件+doDispatch 五步正确；P3-7（异步表述统一） |
| 12 | spring-mvc/spring-mvc-argument-binding.md | spring-mvc-argument-binding | 通过 | @RequestBody 表单警告有原文；-parameters 经 3.5.0 starter-parent POM 证实 |
| 13 | spring-mvc/spring-mvc-exception.md | spring-mvc-exception | 通过 | @ExceptionHandler root/cause 与 advice 优先级、ProblemDetail 均有原文 |
| 14 | spring-mvc/spring-mvc-interceptor-filter.md | spring-mvc-interceptor-filter | **需修** | P2-1（FORWARD）、P3-7（异步） |
| 15 | spring-mvc/spring-mvc-validation.md | spring-mvc-validation | 通过 | Framework 6.1 内建方法校验、类级 @Validated 退回 AOP 路径正确 |
| 16 | spring-cloud/spring-cloud-service-discovery.md | spring-cloud-service-discovery | 抽检通过* | loadbalancer 段全部有原文；Ordered/autoRegister 两条存疑 |
| 17 | spring-cloud/spring-cloud-config.md | spring-cloud-config | 通过* | P3-4（重试前提） |
| 18 | spring-cloud/spring-cloud-openfeign.md | spring-cloud-openfeign | 通过* | P3-9（OkHttp 启用条件） |
| 19 | spring-cloud/spring-cloud-gateway.md | spring-cloud-gateway | 通过* | P3-5（URI path 忽略存疑） |
| 20 | spring-cloud/spring-cloud-circuit-breaker.md | spring-cloud-circuit-breaker | 通过* | P3-6（Sentinel 段无来源） |
| 21 | spring-cloud/spring-cloud-distributed-tx.md | spring-cloud-distributed-tx | 通过* | P2-5（Seata 断言无来源） |
| 22 | spring-security/spring-security-filter-chain.md | spring-security-filter-chain | 通过* | P3-8（默认链措辞） |
| 23 | spring-security/spring-security-authn-authz.md | spring-security-authn-authz | **需修** | P1-1（null 异常类型错误） |
| 24 | spring-security/spring-security-jwt.md | spring-security-jwt | 通过* | P2-2（检查令牌类型） |
| 25 | spring-security/spring-security-oauth2.md | spring-security-oauth2 | 抽检通过 | 授权码+PKCE 流程、resource server、授权服务器 artifact 一致（未逐条抓原文） |
| 26 | spring-data/spring-data-jpa-basics.md | spring-data-jpa-basics | 通过 | 分页 countQuery/JSqlParser、null→IS NULL、@Modifying 有原文 |
| 27 | spring-data/spring-data-mybatis.md | spring-data-mybatis | 抽检通过 | #{} vs ${}、RowBounds 逻辑分页、SqlSession/一级缓存、自调用一致（mybatis.org 未逐条抓） |
| 28 | spring-data/spring-data-transaction-propagation.md | spring-data-transaction-propagation | 通过 | 传播语义、连接池 +1、NESTED savepoint、validateExistingTransaction 有原文 |
| 29 | spring-data/spring-data-redis.md | spring-data-redis | 通过* | P2-4（TTI） |
| 30 | spring-data/spring-data-cache.md | spring-data-cache | 通过* | P2-3（@CachePut+@Cacheable 同方法） |

> 结论标记：通过 = 未发现需修问题；通过* = 有 P3 级建议；抽检通过 = 核心断言一致，但部分细节未取得可直接引用的原文；需修 = 含 P1/P2。

## 七、已核对项（官方原文对照，节选）

- **Boot 3.5 SpringApplication 四步**（`spring-boot-startup` L16）：Javadoc 原文「By default class will perform the following steps to bootstrap your application: Create an appropriate ApplicationContext instance (depending on your classpath) Register a CommandLinePropertySource to expose command line arguments as Spring properties Refresh the application context, loading all singleton beans Trigger any CommandLineRunner beans」→ 文章四步与之一致。URL：`https://docs.spring.io/spring-boot/3.5/api/java/org/springframework/boot/SpringApplication.html`
- **启动事件顺序**（L74）：Starting→EnvironmentPrepared→ContextInitialized→Prepared→Started→Ready 与 Boot 3.5 spring-application 页原文一致（Started 在 refresh 后、Runner 前；Ready 在 Runner 后）。
- **Runner vs @PostConstruct**（L83）：原文「Tasks expected to run during startup should be executed by CommandLineRunner and ApplicationRunner components instead of using Spring component lifecycle callbacks such as @PostConstruct.」URL：`https://docs.spring.io/spring-boot/3.5/reference/features/spring-application.html`
- **自动配置 imports 文件**（`spring-boot-auto-config` L26）：原文「META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports」；开发自定义自动配置页明确该文件。URL：`https://docs.spring.io/spring-boot/3.5/reference/features/developing-auto-configuration.html`
- **自动配置类不得被组件扫描**（L83）：原文「Make sure that they are defined in a specific package space and that they are never the target of component scanning... auto-configuration classes should not enable component scanning」。
- **@ConditionalOnBean/@ConditionalOnMissingBean 的官方建议**（L85）：原文「we recommend using only @ConditionalOnBean and @ConditionalOnMissingBean annotations on auto-configuration classes (since these are guaranteed to load after any user-defined bean definitions have been added)」→ 文章表述正确。
- **@ConditionalOnClass 不宜直接写 @Bean 方法**（L84）：原文「This mechanism does not apply the same way to @Bean methods... before the condition on the method applies, the JVM will have loaded the class and potentially processed method references which will fail if the class is not present.」
- **Boot 3.5 Actuator 默认暴露**（`spring-boot-actuator` L16）：原文「By default, only the health endpoint is exposed over HTTP and JMX.」
- **Actuator access 默认**（L39）：原文「By default, access to all endpoints except for shutdown and heapdump is unrestricted.」→ 文章「除 shutdown 和 heapdump 外 unrestricted」正确。
- **Actuator 与 Security 的关系**（L97）：原文「If Spring Security is on the classpath and no other SecurityFilterChain bean is present, all actuators other than /health are secured by Spring Boot auto-configuration. If you define a custom SecurityFilterChain bean, ... backs off...」URL：`https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html`
- **Boot 默认 CGLIB**（`spring-aop` L17）：原文「By default, Spring Boot’s auto-configuration configures Spring AOP to use CGLib proxies. To use JDK proxies instead, set spring.aop.proxy-target-class to false.」URL：`https://docs.spring.io/spring-boot/3.5/reference/features/aop.html`
- **AOP 代理选择与 Objenesis**（L23/L70/L77）：原文「If the target object to be proxied implements at least one interface, a JDK dynamic proxy is used... If the target object does not implement any interfaces, a CGLIB proxy is created... The constructor of your proxied object will not be called twice, since the CGLIB proxy instance is created through Objenesis.」URL：`https://docs.spring.io/spring-framework/reference/core/aop/proxying.html`
- **@PostConstruct 在单例创建锁内**（`spring-bean-lifecycle` L32）：原文「@PostConstruct and initialization methods in general are executed within the container’s singleton creation lock.」URL：`https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html`（但「死锁」为推断，见 P3-2）
- **ApplicationContext 预实例化单例**（`spring-ioc-di` L23 前半）：原文「singletons are pre-instantiated」。URL：`https://docs.spring.io/spring-framework/reference/core/beans/introduction.html`
- **事务传播**（`spring-transaction` L29、`spring-data-transaction-propagation` L20/L24/L26）：REQUIRES_NEW 原文「Do not use PROPAGATION_REQUIRES_NEW unless your connection pool is appropriately sized, exceeding the number of concurrent threads by at least 1.」；NESTED「typically mapped onto JDBC savepoints, so it works only with JDBC」；内层隔离/超时/只读「silently ignoring the local isolation level, timeout value, or read-only flag... validateExistingTransaction... also rejects read-only mismatches」。URL：`https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html`
- **@RequestBody 与表单**（`spring-mvc-argument-binding` L76）：原文「Form data should be read using @RequestParam, not with @RequestBody which can't always be used reliably since in the Servlet API, request parameter access causes the request body to be parsed, and it can't be read again.」
- **-parameters 默认开启**（L80）：`spring-boot-starter-parent-3.5.0.pom` 中 maven-compiler-plugin 配置 `<parameters>true</parameters>`（第 90 行）→ 文章断言成立（但文章未给 source）。URL：`https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-starter-parent/3.5.0/spring-boot-starter-parent-3.5.0.pom`
- **@ExceptionHandler 优先级**（`spring-mvc-exception` L28）：原文「When multiple exception methods match, a root exception match is generally preferred to a cause exception match... While a root exception match is preferred to a cause, this is defined among the methods of a given controller or @ControllerAdvice class. This means a cause match on a higher-priority @ControllerAdvice bean is preferred to any match (for example, root) on a lower-priority @ControllerAdvice bean.」URL：`https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-exceptionhandler.html`
- **MVC 6.1 内建方法校验 / 类级 @Validated**（`spring-mvc-validation` L16/L32）：原文「If a controller has a class level @Validated, then method validation is applied through an AOP proxy. In order to take advantage of the Spring MVC built-in support for method validation added in Spring Framework 6.1, you need to remove the class level @Validated annotation from the controller.」+「Applications should handle both MethodArgumentNotValidException and HandlerMethodValidationException」→ 文章正确。
- **Security 6 上下文不自动保存**（`spring-security-filter-chain` L27）：原文「In Spring Security 6, the default behavior is that the SecurityContextHolderFilter will only read the SecurityContext from SecurityContextRepository and populate it in the SecurityContextHolder. Users now must explicitly save the SecurityContext...」；「the SecurityContextPersistenceFilter has been deprecated to be replaced with the SecurityContextHolderFilter」。URL：`https://docs.spring.io/spring-security/reference/servlet/authentication/session-management.html`
- **OncePerRequestFilter 语义**（P2-1 依据）：只保证 per request dispatch 一次；ASYNC 默认跳过；未定义 FORWARD。URL：`https://docs.spring.io/spring-framework/docs/6.2.x/javadoc-api/org/springframework/web/filter/OncePerRequestFilter.html`
- **AsyncHandlerInterceptor 时序**（P3-7 依据）：URL：`https://docs.spring.io/spring-framework/docs/6.2.x/javadoc-api/org/springframework/web/servlet/AsyncHandlerInterceptor.html`
- **Config Client 接入与刷新**（`spring-cloud-config` L23/L25/L27）：import 优先于 uri（「The location in the import property has precedence over the uri property.」）；bootstrap 需系统属性/环境变量（「The property is spring.cloud.bootstrap.enabled=true. It must be set as a System Property or environment variable.」）；refresh scope 原文「... proxies that initialize when they are used (that is, when a method is called), and the scope acts as a cache of initialized values... The RefreshScope is a bean in the context and has a public refreshAll() method... @RefreshScope works (technically) on a @Configuration class, but it might lead to surprising behavior. For example, it does not mean that all the @Beans defined in that class are themselves in @RefreshScope.」→ 文章 L25 与官方一致。URL：`https://docs.spring.io/spring-cloud-config/reference/4.3/client.html`、`https://docs.spring.io/spring-cloud-commons/reference/4.3/spring-cloud-commons/application-context-services.html`
- **Config 加密 invalid 前缀**（L27）：原文「If a value cannot be decrypted, it is removed from the property source and an additional property is added with the same key but prefixed with invalid...」。URL：`https://docs.spring.io/spring-cloud-config/reference/4.3/server/encryption-and-decryption.html`
- **LoadBalancer 默认与接入方式**（`spring-cloud-service-discovery` L24）：原文「The ReactiveLoadBalancer implementation that is used by default is RoundRobinLoadBalancer.」；「we provide ReactorLoadBalancerExchangeFilterFunction (which can be used with WebClient) and BlockingLoadBalancerClient (which works with RestTemplate and RestClient)」；「the basic, non-cached, implementation is useful for prototyping and testing... If the caching is already done by the DiscoveryClient implementation, for example EurekaDiscoveryClient, the load-balancer caching should be disabled to prevent double caching.」→ 文章正确。URL：`https://docs.spring.io/spring-cloud-commons/reference/4.3/spring-cloud-commons/loadbalancer.html`
- **OpenFeign 默认不重试 / 属性解析 / HttpClient 4**（`spring-cloud-openfeign` L16/L20/L26）：原文「A bean of Retryer.NEVER_RETRY with the type Retryer is created by default, which will disable retrying.」；「If you need the attributes to be resolved lazily, set the spring.cloud.openfeign.lazy-attributes-resolution property value to true.」；「Starting with Spring Cloud OpenFeign 4, the Feign Apache HttpClient 4 is no longer supported.」URL：`https://docs.spring.io/spring-cloud-openfeign/reference/4.3/spring-cloud-openfeign.html`
- **Gateway 路由与限流**（`spring-cloud-gateway` L21/L25）：Route 定义、aggregate predicate、`RequestRateLimiter` 默认 `PrincipalNameKeyResolver`、取不到 key 拒绝、不支持 shortcut、默认 429、`replenishRate`=`burstCapacity` 得平稳速率，均有原文。URL：`https://docs.spring.io/spring-cloud-gateway/reference/4.3/spring-cloud-gateway-server-webflux/glossary.html`、`.../requestratelimiter-factory.html`
- **熔断器配置优先级 / TimeLimiter**（`spring-cloud-circuit-breaker` L23）：原文「Property configuration has higher priority than Java Customizer configuration. Descending priority from top to bottom. Method(id) config ... Service(group) config ... Global default config」「By default, the TimeLimiter ... can be globally disabled by setting spring.cloud.circuitbreaker.resilience4j.disable-time-limiter to true」→ 文章正确。URL：`https://docs.spring.io/spring-cloud-circuitbreaker/reference/3.3/spring-cloud-circuitbreaker-resilience4j/circuit-breaker-properties-configuration.html`
- **JPA 复杂分页**（`spring-data-jpa-basics` L26）：原文「Spring Data can rewrite simple queries for pagination and sorting. More complex queries require either JSqlParser to be on the class path or a countQuery declared in your code.」URL：`https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html`
- **Spring Cache 注解规则**（`spring-data-cache` L21/L23/L25）：SimpleKeyGenerator 规则、key/keyGenerator 与 cacheManager/cacheResolver 互斥且同时指定会抛异常、sync 可选能力、Optional 返回时 #result 指业务对象，均有原文；仅 L72 同方法组合表述不准确（P2-3）。URL：`https://docs.spring.io/spring-framework/reference/integration/cache/annotations.html`
- **Redis 默认序列化与 TTL**（`spring-data-redis` L16/L24）：默认 key `StringRedisSerializer`、value `JdkSerializationRedisSerializer`；TTL 支持；Redis 无真正 TTI（P2-4）。URL：`https://docs.spring.io/spring-data/redis/reference/redis/redis-cache.html`
- **DaoAuthenticationProvider null 处理**（P1-1 依据）：源码见上（spring-security-core 6.5.0 sources jar）。
- **站点集成**（抽检通过）：`src/data/topics.js` 第 77–132 行注册 6 个 spring 分块（`spring-core`、`spring-boot`、`spring-mvc`、`spring-cloud`、`spring-security`、`spring-data`，`group: 'spring'`）；`src/data/topics-md.js` 第 8 行用 `import.meta.glob('../content/*/*.md', { query: '?raw', import: 'default', eager: true })` 自动收集全部 30 篇，并映射为既有 item 结构（id/topic/title/level/readingMinutes/summary/tags/sources/content），新增 md 无需逐条注册；Detail 页渲染链见 §三/§九（frontmatter 已被 `parseFrontmatter` 剥离，不会泄漏）。

## 八、存疑项（需作者确认，不臆造官方原文）

1. `spring-cloud-service-discovery` L22：`DiscoveryClient` 继承 `Ordered`、`autoRegister=false` 关闭自动注册。Spring Cloud Commons 4.3 的 `discovery.html`/`service-registry.html` 及 `docs/4.3.x/api` 均返回 404，未能定位可引用原文；建议作者确认 source 或补 Commons 对应页面。
2. `spring-cloud-gateway` L21：「URI 上带 path 会被忽略」——glossary 页 grep「ignored」0 次，未能在来源页核对（P3-5）。
3. `spring-boot-starter` L80：starter 模块 POM 依赖 `spring-boot-starter` 的逐字清单，官方文档无此表述（P3-3）。
4. `spring-core/spring-ioc-di` L23：「BeanFactory 默认懒加载」——官方文档未见对应承诺，属实现行为（P3-1）。
5. `spring-core/spring-bean-lifecycle` L32：「初始化死锁风险」——官方仅说在单例创建锁内执行，死锁属推断（P3-2）。
6. Framework 参考文档无 6.2 版本化路径（`/spring-framework/reference/6.2/` = 404），因此 Framework 类 source 只能指向 latest（7.x）或改用 `docs/6.2.x/javadoc-api`；本次核对内容与 6.2 语义一致，但无法给出「6.2 版本化参考页」链接（P3-10）。

## 九、附：核查方法与限制

- 官方页面抓取方式：`curl -sL` + 去标签/实体解码后 grep 关键句，保留原文于本报告；未凭记忆改写官方原文。
- Maven Central 官方构件用于核对源码级断言（Spring Security 6.5.0 sources、Spring Boot 3.5.0 starter-parent POM），避免「凭印象说源码」。
- 限制：① 部分页面（mybatis.org、Spring Cloud Commons 部分子页、GitHub raw）在本机网络下未取得原文，相关篇目记为「抽检通过」或「存疑」；② 未运行前端 dev server 做逐页截图，渲染结论基于源码阅读（`topics-md.js` 剥离 frontmatter、`TopicDetailView.vue` 用 `marked.parse(article.content)` 渲染）与 Lead 实测；③ 未修改任何被核查内容，所有修复建议由作者执行。