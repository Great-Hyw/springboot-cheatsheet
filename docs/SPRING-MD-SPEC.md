# Spring 全家桶内容规范（Markdown，v5）

> 发布前同时遵守[全站内容发布门槛（§1.1）](./CONTENT-SPEC.md#publication-gate)；本文规定本模块的数据格式、示例结构和专项校验。

本文件是「Spring 全家桶」37 篇 Markdown 的写作契约，校验脚本 `scripts/check-spring-md.mjs` 按本文件实现。写作前先读 `docs/TOPIC-SPEC.md` §2（文风）、§4（红线）、§5（来源白名单），本文在其基础上补充结构、配置与示例要求。

## v5 改版要点（来自用户反馈，必须逐条落实）

1. **不要纯 Java**：删掉「用纯 JDK 模拟」「手写一个 XxxDemo」这类演示。示例必须是 Spring 真实写法（注解、配置类、Bean、过滤器链、starter 配置），让人能直接照着用。
2. **配置讲全**：每篇新增「配置清单」表格，逐项写清配置名、默认值、作用。Actuator 必须逐端点列（暴露/访问/开关/健康详情/探针/指标），不能再用大段散文代替。
3. **每个知识点配一个示例**：正文「用法与示例」按知识点分 `###` 小节，每节先一句话说清用途，再给一段**带详细中文注释**的示例，注释解释「这行在干嘛、为什么这么配」。
4. **底层只讲用途**：太底层的内容放进「底层它是干嘛的」一节，只回答「这个组件/这一步在链路里负责什么」，不抄源码、不展开算法。

## 1. 目标与范围

6 个专题共 37 篇，放在站点「Spring 全家桶」线里：

| topic id | 专题名 | 篇数 | 内容边界 |
| --- | --- | --- | --- |
| spring-core | Spring Core | 6 | IoC/DI、Bean 生命周期、AOP、循环依赖、事务机制、容器 refresh |
| spring-boot | Spring Boot | 6 | 自动配置、Starter、配置绑定、启动流程、Actuator、条件装配 |
| spring-mvc | Spring MVC | 6 | DispatcherServlet、参数绑定、异常处理、拦截器/Filter、参数校验、内容协商 |
| spring-cloud | Spring Cloud | 7 | 注册发现、配置中心、OpenFeign、Gateway、熔断限流、分布式事务、负载均衡 |
| spring-security | Spring Security | 6 | 过滤器链、认证授权、JWT、OAuth2/OIDC、CORS/CSRF、密码存储与数据加密 |
| spring-data | Spring Data | 6 | JPA、MyBatis、事务传播、Redis、Spring Cache、JdbcTemplate |

与既有分块的边界：`interview` 分块是「Spring 面试题」清单，`java` 分块只写 Java SE；本线写**全家桶的知识体系与配置方式**，同一篇不要照搬既有 topics-*.json 正文（禁止 20 字以上连续重合）。

## 2. 文件与命名

- 路径：`src/content/<topic>/<id>.md`，一个文件一篇，UTF-8、LF。
- `id` 全局唯一，必须以所属 topic 的语义前缀开头；完整清单见 §5，**不得增删改 id**。
- 只改自己 topic 目录下的 `.md`；不改脚本、JSON、UI 或其他 topic（需要联动时告诉 Lead）。

## 3. frontmatter（必须严格按此格式）

```markdown
---
id: spring-ioc-di
topic: spring-core
title: IoC 与 DI：容器到底帮你做了什么
level: 入门
readingMinutes: 7
summary: 用「谁创建、谁注入、什么时候创建」三个问题讲清 IoC 与 DI 的区别和收益。
tags: [IoC, DI, Bean]
sources:
  - https://docs.spring.io/spring-framework/reference/core/beans/introduction.html
  - https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html
related:
  - spring-boot/spring-boot-auto-config
  - project/project-lifecycle
---
```

字段规则：

- `id`、`topic`：见 §5，逐字符一致。
- `title`：6–34 个字符，不用「！」「必看」「全网最全」，不写公司名。
- `level`：只能是 `入门` 或 `进阶`。
- `readingMinutes`：4–12 的整数（v5 内容更多，偏低会显得不真实）。
- `summary`：8–60 个汉字，一句话说清「这篇解决什么问题」，不要复制正文第一句。
- `tags`：2–5 个，内联数组，中文或英文术语均可。
- `sources`：1–3 条，`https://`，必须是非首页的具体文档页；域名只允许：
  `docs.spring.io`、`spring.io`、`github.com/spring-projects/…`、`mybatis.org`、`hibernate.org`、`jakarta.ee`、`redis.io`、`martinfowler.com`、`docs.oracle.com`、`openjdk.org`。
  禁止博客、掘金/CSDN、任意 github 仓库、百度百科。配置类文章建议把「端点文档 / 属性附录 / 官方参考页」中**最能支撑配置表**的 1–3 页放进 sources。
- `related`：1–4 条（校验允许到 6，但别堆），内联数组，格式 `<topic>/<id>`（如 `spring-core/spring-ioc-di`）或 `knowledge/<id>`；目标必须真实存在，不能引用自己。定位：原理↔项目、原理↔面经各至少 1 条。

## 4. 正文结构

**固定 6 个二级小节，标题文字与顺序不可变**（校验脚本按此精确匹配，多一个少一个都报错）：

```markdown
## 一句话答案

## 配置清单

## 用法与示例

## 底层它是干嘛的

## 追问与加分点

## 别踩的坑
```

- 正文（不含 frontmatter 与代码围栏）汉字数 **700–2800**。
- 代码围栏**只能出现在「用法与示例」里**；其余小节不允许代码块。
- 文风照旧：说人话、先结论、每个结论跟一句解释或例子；不写「首先/其次/最后」式空话。

### 4.1 一句话答案

3–5 句、40–200 汉字：它解决什么问题、默认行为是什么、最关键的 1–2 个配置或结论。这一段决定读者要不要继续读，别写定义复读。

### 4.2 配置清单

本篇所有相关配置的总表，读者查配置只看这一节。

- 表格列固定为 4 列：`| 配置项 | 默认值 | 作用 | 备注 |`（Actuator 端点总表见下，列可不同）。
- 至少 **8 行数据**；Actuator 篇至少 **24 行**（端点表 + 全局配置表两张）。
- 「配置项」用反引号包住**真实存在**的属性名 / 注解属性 / 端点 id / 关键扩展点类名，例如 `` `spring.mvc.problemdetails.enabled` ``、`` `@RequestParam(required)` ``、`` `health` ``。
- 「默认值」写官方默认值（`true`/`false`/`none`/`health`/`never` 等），没有默认值写「无」；不确定就查官方文档，**不许编**。
- 「作用」一句话说人话；「备注」写版本差异、覆盖关系、常见误用。
- 只列本篇主题相关的配置，不要罗列全站属性。Boot 属性可在仓库内 `tmp/all-props35.txt` 核对（原始出处：Boot 3.5 application-properties 附录）；Spring Cloud / MyBatis / Resilience4j 等第三方配置以各自官方文档为准。

**Actuator 篇的硬要求**（这是这次反馈的重点）：

1. 「端点总表」必须覆盖 Boot 3.5 全部内置端点，一个不漏：
   `auditevents`、`beans`、`caches`、`conditions`、`configprops`、`env`、`flyway`、`health`、`httpexchanges`、`info`、`integrationgraph`、`loggers`、`liquibase`、`metrics`、`mappings`、`quartz`、`sbom`、`scheduledtasks`、`sessions`、`shutdown`、`startup`、`threaddump`、`heapdump`、`logfile`、`prometheus`。
   每行写：端点 id、干嘛的、默认是否通过 HTTP 暴露、默认 access、默认 enabled、关键配置（如 `show-details`、`cache.time-to-live`、依赖的 bean）。
2. 另给「全局配置表」：`management.endpoints.web.exposure.include/exclude`、`management.endpoints.web.base-path`、`management.endpoints.access.default`、`management.endpoints.access.max-permitted`、`management.endpoint.<id>.enabled/access`、`management.endpoints.web.cors.*`、`management.endpoints.jmx.*`、`management.server.port` 等。
3. 默认值必须准确：默认只有 `health` 通过 HTTP/JMX 暴露；除 `shutdown`、`heapdump` 外 access 默认 `unrestricted`；`health.show-details` 默认 `never`。

### 4.3 用法与示例

- 至少 **4 个 `###` 知识点小节**（Actuator ≥6 个）。每个小节结构固定：
  1. 1–3 句说明：这个知识点在干嘛、什么时候用（正文汉字 ≥15）；
  2. 一段代码围栏（语言从 `java` / `yaml` / `properties` / `xml` / `sql` / `bash` 中选）。
- 每段示例必须带 **≥2 行中文注释**（java 用 `//`，yaml/properties/bash 用 `#`，xml 用 `<!-- -->`，sql 用 `--`），注释要解释「这行在干嘛、为什么这么配」，不要写「// 设置属性」这种废话。
- **Java 示例必须是 Spring 真实写法**：
  - 必须出现 `org.springframework` 的 import（或同等的 Spring 注解使用）；示例要能看出是配置类、Bean、Controller、Aspect、过滤器链、`SecurityFilterChain`、`@Transactional` 方法等真实用法。
  - 禁止 `System.out.println`、`public class XxxDemo`、纯 JDK 集合/线程/反射演示；需要输出用日志或返回值。
  - 带 `public static void main` 的只允许是 `@SpringBootApplication` 启动类。
- 配置示例用 `yaml` 或 `properties`，键名真实、可直接粘进 `application.yml`；YAML 里 `*` 要加引号。
- 示例与上一节表格对得上：表格里的关键配置，至少在一个示例里出现并解释。
- 允许 `###` 小节带列表补充，但每个知识点必须有示例，不能只写文字。

### 4.4 底层它是干嘛的

- 60–400 汉字，**只回答「它在链路里负责什么」**：一条职责一句话，可用无序列表。
- 不贴源码、不写代码围栏、不讲数据结构/算法细节；需要点名时写清类名（如 `RequestMappingHandlerMapping`）即可。
- 目的是让读者知道「这块是干嘛的、什么时候会碰到」，而不是复制一份源码分析。

### 4.5 追问与加分点

至少 4 条无序列表项，每条：问题（加粗）+ 一两句回答。回答要能直接用于面试表达，别绕。

### 4.6 别踩的坑

至少 3 条无序列表项，每条必须同时包含 **现象**、**原因**、**修法** 三个要素（可用 `**现象**…**原因**…**修法**…` 格式）。写真实的坑，不写「注意配置错误」这种正确的废话。

## 5. 篇目清单（37 篇；原有 36 篇 id 保持不变）

> 每篇的「必须覆盖」既包括知识点，也包括配置与示例要求；写作时逐项对照，宁多勿漏。

### spring-core（6）

| id | title | level | 必须覆盖 |
| --- | --- | --- | --- |
| spring-ioc-di | IoC 与 DI：容器到底帮你做了什么 | 入门 | 控制反转与依赖注入的区别；构造器/Setter/字段注入；`@Component`/`@Bean`/`@Autowired`/`@Qualifier`/`@Primary`；BeanFactory 与 ApplicationContext；为什么推荐构造器注入；配置清单含 `@Autowired(required)`、`@Qualifier`、`@Primary`、`@ComponentScan`、`spring.main.allow-bean-definition-overriding` |
| spring-bean-lifecycle | Bean 生命周期：从实例化到销毁 | 进阶 | 实例化→属性填充→Aware→BeanPostProcessor→初始化→使用→销毁；`@PostConstruct`/`@PreDestroy`；`InitializingBean`/`DisposableBean`；`@Scope` 与 prototype 销毁；配置清单含 `@Bean(initMethod/destroyMethod)`、`@Scope`、`@Lazy`、`spring.main.lazy-initialization`；示例给自定义 `BeanPostProcessor` |
| spring-aop | AOP：代理、切点与自调用失效 | 进阶 | JDK 动态代理 vs CGLIB；`@Aspect`/`@Pointcut`/`@Around`/`@AfterReturning`/`@AfterThrowing`；自调用失效；`this()` 与 `target()`；配置清单含 `spring.aop.auto`、`spring.aop.proxy-target-class`、`@EnableAspectJAutoProxy(proxyTargetClass/exposeProxy)`、`@Order`；示例给完整切面类与 `AopContext.currentProxy()` 修法 |
| spring-circular-dependency | 循环依赖：三级缓存到底解决了什么 | 进阶 | 三级缓存各自作用；构造器注入循环依赖为何失败；`@Lazy` 与 setter 注入修法；`spring.main.allow-circular-references`；为什么不要把它当设计目标；示例给 setter 循环依赖 + `@Lazy` 两种写法 |
| spring-transaction | @Transactional 原理与失效场景 | 进阶 | 事务代理；传播行为与只读事务；自调用/private/final/异常类型/多线程导致失效；`rollbackFor`；配置清单含 `@Transactional` 的 propagation/isolation/readOnly/rollbackFor/noRollbackFor/timeout、`spring.transaction.default-timeout`、`spring.transaction.rollback-on-commit-failure`；示例给正确回滚配置 |
| spring-container-refresh | refresh() 十二步：容器启动时到底做了什么 | 进阶 | `AbstractApplicationContext.refresh` 的 12 个步骤；`BeanFactoryPostProcessor` 与 `BeanPostProcessor` 时机；事件与监听器；启动失败定位（`ConditionEvaluationReport`、`FailureAnalyzer`）；配置清单含 `ApplicationContextInitializer`、`ApplicationListener`、`spring.main.lazy-initialization`、`spring.main.banner-mode` 等扩展点/属性；示例给 `ApplicationRunner` 与自定义 `BeanFactoryPostProcessor` |

### spring-boot（6）

| id | title | level | 必须覆盖 |
| --- | --- | --- | --- |
| spring-boot-auto-config | 自动配置原理：从 @EnableAutoConfiguration 到条件装配 | 进阶 | `@SpringBootApplication` 组合注解；`AutoConfiguration.imports`；`@Conditional` 家族；自动配置覆盖顺序；`spring.autoconfigure.exclude`；`debug` 条件报告；配置清单含 `spring.autoconfigure.exclude`、`spring.autoconfigure.exclude` 等排除方式、`debug`、`spring.main.web-application-type`；示例给自定义自动配置类 + 条件 |
| spring-boot-starter | Starter 机制：依赖聚合与自动配置注册 | 入门 | starter 与 autoconfigure 的分工；自定义 starter 目录结构与 `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`；`spring-configuration-metadata.json`；不要滥用 starter；配置清单含 `spring-boot-dependencies` BOM、`spring-boot-starter-parent`、依赖坐标与版本管理、`spring-boot-maven-plugin`；示例给最小 starter 的 pom + imports 文件 |
| spring-boot-config-binding | @ConfigurationProperties 与配置绑定 | 入门 | `@Value` 与 `@ConfigurationProperties` 对比；松散绑定；`@Validated` 校验；嵌套对象与集合；配置元数据；`@EnableConfigurationProperties`/`@ConfigurationPropertiesScan`；配置清单含 `@ConfigurationProperties(prefix/ignoreUnknownFields/ignoreInvalidFields)`、`@Validated`、`spring-boot-configuration-processor`；示例给带校验的配置类 + yaml |
| spring-boot-startup | 启动流程：SpringApplication.run 做了什么 | 进阶 | 准备环境→创建容器→refresh→runner；`ApplicationContextInitializer`/`ApplicationListener`；`ApplicationRunner`/`CommandLineRunner`；启动失败排查；配置清单含 `spring.main.banner-mode`、`spring.main.log-startup-info`、`spring.main.lazy-initialization`、`spring.main.allow-circular-references`、`spring.main.allow-bean-definition-overriding`、`spring.main.register-shutdown-hook`、`spring.main.web-application-type`、`spring.main.keep-alive`；示例给启动类 + Runner + 监听器 |
| spring-boot-actuator | Actuator：端点、配置与安全 | 进阶 | 见 §4.2 Actuator 硬要求：25 个端点逐个列默认暴露/access/enabled；exposure 与 access 两个维度；health 状态映射与 `show-details`/`show-components`；liveness/readiness 探针；Micrometer 指标与 prometheus；端点安全（`EndpointRequest`）；自定义 `@Endpoint`；配置清单两张表（端点表 + 全局配置表） |
| spring-boot-conditional | 条件装配：@Conditional 家族怎么决定加不加载 | 进阶 | `@Conditional` 与 `@ConditionalOnClass`/`@ConditionalOnMissingBean`/`@ConditionalOnProperty`/`@ConditionalOnWebApplication`；条件评估顺序；自定义 `Condition`；`ConditionEvaluationReport` 与 `conditions` 端点；配置清单含各条件注解、`debug`、`management.endpoint.conditions.access`、`spring.autoconfigure.exclude`；示例给 `@ConditionalOnProperty` + 自定义 Condition |

### spring-mvc（6）

| id | title | level | 必须覆盖 |
| --- | --- | --- | --- |
| spring-mvc-request-flow | 一个请求的旅程：DispatcherServlet 做了什么 | 入门 | 九大组件与主流程；`HandlerMapping`/`HandlerAdapter`/`ViewResolver`；`@ResponseBody` 返回值处理；`spring.mvc.*` 关键开关；配置清单含 `spring.mvc.problemdetails.enabled`、`spring.mvc.static-path-pattern`、`spring.mvc.contentnegotiation.favor-parameter`、`spring.web.resources.*`（`spring.mvc.throw-exception-if-no-handler-found` 3.2 起弃用、3.5 已移除，只能在追问里讲清来龙去脉，不要当可用配置写进表）；示例给 `@RestController` + `HandlerInterceptor` |
| spring-mvc-argument-binding | 参数绑定：@RequestParam、@PathVariable 与 @RequestBody | 入门 | 三类来源与选择；日期/枚举转换；`@RequestBody` 与表单区别；`-parameters` 参数名丢失问题；配置清单含 `@RequestParam(required/defaultValue/name)`、`@PathVariable(required)`、`@RequestBody(required)`、`@ModelAttribute`、`@RequestHeader`、`spring.mvc.format.date/date-time/time`；示例给各注解的 controller 方法 |
| spring-mvc-exception | 统一异常处理：@ControllerAdvice 与 ProblemDetail | 进阶 | `@ExceptionHandler` 优先级；`@RestControllerAdvice`；ProblemDetail（RFC 9457）；`ResponseEntityExceptionHandler`；异常日志与脱敏；配置清单含 `spring.mvc.problemdetails.enabled`、`@ControllerAdvice(basePackages/assignableTypes/annotations)`、`@ExceptionHandler`、`server.error.include-message/include-stacktrace`；示例给全局异常处理器 |
| spring-mvc-interceptor-filter | 拦截器 vs Filter：顺序与典型用途 | 进阶 | 执行顺序与作用域；`OncePerRequestFilter`；`FilterRegistrationBean`；`WebMvcConfigurer#addInterceptors`；鉴权/日志/跨域放哪层；异步请求注意事项；配置清单含 `@Order`、`FilterRegistrationBean(order/urlPatterns)`、`addInterceptors(order)`、`spring.mvc.async.request-timeout`、`server.servlet.context-path`；示例给 Filter + Interceptor 各一个 |
| spring-mvc-validation | 参数校验：@Valid、分组校验与全局错误处理 | 入门 | Bean Validation 注解；`@Valid` vs `@Validated`；分组与嵌套校验；`MethodArgumentNotValidException` 处理；配置清单含 `@Valid`、`@Validated(groups)`、`@NotNull`/`@NotBlank`/`@Size`/`@Pattern`/`@Email`/`@Min`/`@Max`、`@Valid` 嵌套、`spring.mvc.problemdetails.enabled`；示例给请求 DTO + 分组接口 + 全局处理 |
| spring-mvc-message-converter | 内容协商：JSON 是怎么写回去的 | 进阶 | `HttpMessageConverter` 选择与 `canWrite`；`Accept`/`produces`/`consumes`；`MappingJackson2HttpMessageConverter`；自定义 Converter 与全局配置；配置清单含 `spring.mvc.contentnegotiation.favor-parameter`、`spring.mvc.contentnegotiation.media-types.*`、`spring.jackson.*`、`@RestController`、`WebMvcConfigurer#extendMessageConverters`；示例给自定义 Converter 或 Jackson 定制 |

### spring-cloud（7）

| id | title | level | 必须覆盖 |
| --- | --- | --- | --- |
| spring-cloud-service-discovery | 服务注册与发现：Nacos 与 Eureka 怎么选 | 进阶 | 注册/心跳/剔除；CAP 取舍；Spring Cloud LoadBalancer 如何拿到实例；配置清单含 `spring.cloud.nacos.discovery.*`（server-addr/namespace/group）、`eureka.client.*`（service-url/register-with-eureka/fetch-registry）、`spring.cloud.loadbalancer.*`；示例给 Nacos 注册配置 + 发现客户端 |
| spring-cloud-config | 配置中心：Nacos Config 与 Spring Cloud Config | 进阶 | 配置拉取与刷新；`@RefreshScope` 的坑；多环境与灰度；配置加密；配置清单含 `spring.cloud.nacos.config.*`（server-addr/namespace/group/file-extension）、`spring.config.import`、`management.endpoint.refresh`（Boot 3.5 无 refresh 端点，需说明）、`spring.cloud.config.*`；示例给 `spring.config.import=optional:nacos:...` + `@RefreshScope` |
| spring-cloud-openfeign | OpenFeign：声明式调用、超时与重试 | 进阶 | 接口代理原理；超时/重试/日志；与 LoadBalancer 集成；重试引发幂等问题；配置清单含 `@EnableFeignClients`、`@FeignClient(name/url/path/configuration/fallback)`、`spring.cloud.openfeign.client.config.<name>.connectTimeout/readTimeout/loggerLevel`、`spring.cloud.openfeign.client.config.default.*`；示例给 Feign 接口 + 配置类 |
| spring-cloud-gateway | Gateway：路由、断言、过滤器与限流 | 进阶 | Route/Filter 链；全局过滤器；限流实现；与 Nginx 的分工；配置清单含 `spring.cloud.gateway.routes[*].id/uri/predicates/filters`、`spring.cloud.gateway.default-filters`、`spring.cloud.gateway.discovery.locator.enabled`、`RequestRateLimiter` 的 `redis-rate-limiter.*`；示例给 yaml 路由 + 自定义 GlobalFilter |
| spring-cloud-circuit-breaker | 熔断限流：Sentinel 与 Resilience4j | 进阶 | 熔断/降级/限流区别；状态机；线程池隔离 vs 信号量；兜底策略；配置清单含 `resilience4j.circuitbreaker.*`（slidingWindowSize/failureRateThreshold/waitDurationInOpenState）、`resilience4j.timelimiter.*`、`spring.cloud.sentinel.*`、`@CircuitBreaker`/`@SentinelResource`；示例给 `@CircuitBreaker` + fallback |
| spring-cloud-distributed-tx | 分布式事务：Seata AT 与最终一致 | 进阶 | 2PC/TCC/Saga/本地消息表；AT 的全局锁与回滚；什么时候不该用强一致；配置清单含 `seata.tx-service-group`、`seata.service.vgroup-mapping.*`、`seata.registry.type`、`@GlobalTransactional`、本地消息表关键字段；示例给 `@GlobalTransactional` 方法 + 消息表补偿 |
| spring-cloud-load-balancer | 客户端负载均衡：实例怎么选、怎么换策略 | 进阶 | `LoadBalancerClient` 与 `ReactorLoadBalancer`；轮询/随机/权重；与 OpenFeign、Gateway 的集成；健康实例过滤；配置清单含 `spring.cloud.loadbalancer.cache.ttl`、`spring.cloud.loadbalancer.health-check.*`、`spring.cloud.loadbalancer.retry.*`、`spring.cloud.loadbalancer.nacos.enabled`、`@LoadBalancerClient`；示例给自定义 `ReactorLoadBalancer` 或配置类 |

### spring-security（6）

| id | title | level | 必须覆盖 |
| --- | --- | --- | --- |
| spring-security-filter-chain | 安全过滤器链：一次请求的鉴权路径 | 进阶 | `DelegatingFilterProxy`；`FilterChainProxy`；`SecurityFilterChain` 匹配；`SecurityContext` 保存；配置清单含 `spring.security.filter.order`、`spring.security.user.name/password/roles`、`@EnableWebSecurity`、`SecurityFilterChain.securityMatcher`、`addFilterBefore/After/At`；示例给自定义过滤器 + 链配置 |
| spring-security-authn-authz | 认证与授权：Authentication 与 Authorization | 入门 | `AuthenticationManager`/`AuthenticationProvider`；`UserDetailsService`；`PasswordEncoder`；授权规则与 `ROLE_` 前缀；方法级安全；配置清单含 `@EnableMethodSecurity`、`@PreAuthorize`、`authorizeHttpRequests` 的 `hasRole/hasAuthority/permitAll/authenticated`、`spring.security.user.*`、`spring.security.filter.order`；示例给 `UserDetailsService` + `PasswordEncoder` + 规则 |
| spring-security-jwt | JWT：无状态登录与刷新令牌 | 进阶 | 签名/过期/续期；过滤器校验；注销与黑名单；不要往 JWT 塞敏感信息；配置清单含 `jwt.secret`/`jwt.expiration` 这类业务配置（标注为自定义）、`spring.security.oauth2.resourceserver.jwt.*`、`SessionCreationPolicy.STATELESS`；示例给 JWT 过滤器 + 无状态链 |
| spring-security-oauth2 | OAuth2 / OIDC：授权码流程与资源服务器 | 进阶 | 四种授权模式取舍；授权码 + PKCE；资源服务器校验 JWT；scope 与角色；配置清单含 `spring.security.oauth2.client.registration.*`（client-id/client-secret/scope/redirect-uri/authorization-grant-type）、`spring.security.oauth2.client.provider.*`、`spring.security.oauth2.resourceserver.jwt.issuer-uri/jwk-set-uri`、`@EnableMethodSecurity`；示例给 client 配置 + resource server 配置 |
| spring-security-cors-csrf | CORS 与 CSRF：前后端分离怎么配才安全 | 进阶 | `CorsConfigurationSource` 与预检请求；CSRF 何时开启/关闭；`CookieCsrfTokenRepository`；SameSite Cookie；JWT 场景下的取舍；配置清单含 `@CrossOrigin`、`CorsConfiguration`（allowedOrigins/allowedMethods/allowedHeaders/allowCredentials/maxAge）、`server.servlet.session.cookie.same-site`、`csrf(csrf -> csrf.disable())`、`CookieCsrfTokenRepository.withHttpOnlyFalse()`；示例给 CORS 配置 + CSRF 取舍 |
| spring-security-cryptography | Spring 下的密码存储与数据加密 | 进阶 | Spring Security `PasswordEncoder` 单向哈希与委托迁移；`Encryptors.stronger` AES-GCM 可逆字段加密；`KeyGenerators` 生成盐；Spring Boot 3.5 SSL Bundle 配置 TLS；明确密钥保管与边界 |

### spring-data（6）

| id | title | level | 必须覆盖 |
| --- | --- | --- | --- |
| spring-data-jpa-basics | Spring Data JPA：Repository 抽象与查询派生 | 入门 | Repository 层次；方法名派生查询；`@Query`；懒加载与 N+1；配置清单含 `spring.jpa.hibernate.ddl-auto`、`spring.jpa.show-sql`、`spring.jpa.open-in-view`、`spring.jpa.properties.hibernate.default_batch_fetch_size`、`spring.jpa.properties.hibernate.jdbc.batch_size`、`@Entity`/`@Id`/`@GeneratedValue`；示例给 Repository + `@Query` + DTO 投影 |
| spring-data-mybatis | MyBatis 集成：Mapper、分页与事务 | 入门 | Mapper 扫描与 XML/注解；`#{}` 与 `${}` 注入风险；分页插件；与 JPA 的取舍；配置清单含 `mybatis.mapper-locations`、`mybatis.type-aliases-package`、`mybatis.configuration.map-underscore-to-camel-case`、`@MapperScan`、`@Mapper`、PageHelper `pagehelper.helper-dialect`；示例给 Mapper 接口 + XML |
| spring-data-transaction-propagation | 事务传播行为：REQUIRED、REQUIRES_NEW 与嵌套 | 进阶 | 七种传播行为；回滚规则；同一事务里的异常吞掉问题；`REQUIRES_NEW` 的连接开销；配置清单含 `@Transactional(propagation/isolation/readOnly/rollbackFor/timeout)`、`spring.transaction.default-timeout`、`spring.transaction.rollback-on-commit-failure`、`spring.datasource.hikari.maximum-pool-size`；示例给两个服务方法对照传播行为 |
| spring-data-redis | Redis 集成：RedisTemplate、缓存与序列化 | 进阶 | `RedisTemplate` 与 `StringRedisTemplate`；序列化器选择；Pipeline/事务；分布式锁的边界；配置清单含 `spring.data.redis.host/port/password/database/timeout/client-type`、`spring.data.redis.lettuce.pool.*`、`spring.cache.type=redis`、`@Cacheable`；示例给 RedisTemplate 配置 + 缓存使用 |
| spring-data-cache | Spring Cache：@Cacheable 与缓存失效 | 进阶 | 缓存抽象与 `CacheManager`；key 生成；缓存穿透/击穿/雪崩；更新与失效策略；配置清单含 `spring.cache.type`、`spring.cache.cache-names`、`spring.cache.redis.time-to-live`、`spring.cache.caffeine.spec`、`@Cacheable`/`@CachePut`/`@CacheEvict`/`@Caching`/`@CacheConfig`；示例给缓存三注解组合 + 自定义 KeyGenerator |
| spring-data-jdbc-template | JdbcTemplate：模板方法、行映射与事务 | 入门 | `JdbcTemplate`/`RowMapper`；批处理与主键回填；与 JPA 的取舍；和 `@Transactional` 的配合；配置清单含 `spring.datasource.url/username/password/driver-class-name`、`spring.datasource.hikari.maximum-pool-size`、`spring.datasource.hikari.connection-timeout`、`spring.sql.init.*`、`NamedParameterJdbcTemplate`；示例给 RowMapper + batchUpdate + `@Transactional` |

## 6. 准确性红线（比 TOPIC-SPEC 更严）

1. 版本基线：Spring Boot 3.5 / Spring Framework 6.2 / JDK 17+。涉及版本差异必须写清版本并给出处（如 Boot 2.6 起循环依赖默认禁止、Boot 3 用 `AutoConfiguration.imports` 取代 `spring.factories`）。
2. 区分**规范/文档承诺**与**实现细节**：例如「@Transactional 自调用失效」是代理机制导致，不是 Javadoc 明文；「HikariCP 默认 maximumPoolSize=10」是实现默认值，引用要标来源。
3. 不编造类名、注解、配置项、默认值、端点名；拿不准就查官方文档，宁可不写。**配置清单里的每个属性名和默认值都要能对到官方文档**。
4. `sources` 必须真正支撑正文关键断言，不要拿泛泛的首页/概览页凑数。
5. 禁止「大厂原题」「必考题」「内部面经」「全网最全」等话术；不写具体公司面试题。
6. 代码示例要语义正确：自调用失效示例要真的体现失效，过滤器链顺序示例要真的能跑，不能是伪代码。
7. 不要抄源码：底层机制只写职责与时机，不贴 `refresh()` 方法体。

## 7. 交付与自检

- 只写自己 topic 目录下的 `.md` 文件；完成后在仓库根目录运行：
  `node scripts/check-spring-md.mjs --dir src/content/<topic>`，必须 0 错误、0 未知属性警告。
- 再跑 `node scripts/check-spring-md.mjs --strict`（37 篇齐全）与 `node scripts/validate-topics.mjs`（不破坏既有专题校验）。
- 逐条核对 `sources` 链接能打开（HTTP 200），配置表属性名在 `tmp/all-props35.txt`（Boot）或对应官方文档里存在。
- 完成后向 Lead 汇报：文件清单、每篇 CJK 字数、示例围栏数量、配置表行数、sources 状态、存疑点。