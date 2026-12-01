# Spring 全家桶内容规范（Markdown）

本文件是新增「Spring 全家桶」专题的唯一写作契约。写作前先读 `docs/TOPIC-SPEC.md` §2（文风）、§4（红线）、§5（来源白名单），本文在其基础上补充 Markdown 与篇目要求。

## 1. 目标与范围

新增 6 个专题，共 36 篇（v4 起从 30 篇扩到 36 篇），放在站点新的「Spring 全家桶」线里：

| topic id | 专题名 | 篇数 | 内容边界 |
| --- | --- | --- | --- |
| spring-core | Spring Core | 6 | IoC/DI、Bean 生命周期、AOP、循环依赖、事务机制、容器 refresh |
| spring-boot | Spring Boot | 6 | 自动配置、Starter、配置绑定、启动流程、Actuator、条件装配 |
| spring-mvc | Spring MVC | 6 | DispatcherServlet、参数绑定、异常处理、拦截器/Filter、参数校验、内容协商 |
| spring-cloud | Spring Cloud | 7 | 注册发现、配置中心、OpenFeign、Gateway、熔断限流、分布式事务、负载均衡 |
| spring-security | Spring Security | 5 | 过滤器链、认证授权、JWT、OAuth2/OIDC、CORS/CSRF |
| spring-data | Spring Data | 6 | JPA、MyBatis、事务传播、Redis、Spring Cache、JdbcTemplate |

与既有分块的边界：`interview` 分块是「Spring 面试题」清单，`java` 分块只写 Java SE；本线写**全家桶的知识体系**，允许比面试题更深，但同一篇不要照搬既有 topics-*.json 正文（禁止 20 字以上连续重合）。

## 2. 文件与命名

- 路径：`src/content/<topic>/<id>.md`，一个文件一篇，UTF-8、LF。
- `id` 全局唯一，必须以所属 topic 的语义前缀开头，例如 `spring-ioc-di`、`spring-boot-auto-config`；完整清单见 §5，**不得增删改 id**。
- 除 `src/content/<你的 topic 目录>/` 外不要改任何文件（不改脚本、不改 JSON、不 git commit）。

## 3. frontmatter（必须严格按此格式）

```markdown
---
id: spring-ioc-di
topic: spring-core
title: IoC 与 DI：容器到底帮你做了什么
level: 入门
readingMinutes: 6
summary: 用「谁创建、谁注入、什么时候创建」三个问题讲清 IoC 与 DI 的区别和收益。
tags: [IoC, DI, Bean]
sources:
  - https://docs.spring.io/spring-framework/reference/core/beans/introduction.html
  - https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html
---
```

字段规则：

- `id`、`topic`：见 §5，逐字符一致。
- `title`：6–34 个字符，不用「！」「必看」「全网最全」，不写公司名。
- `level`：只能是 `入门` 或 `进阶`。
- `readingMinutes`：3–12 的整数。
- `summary`：8–60 个汉字，一句话说清「这篇解决什么问题」，不要复制正文第一句。
- `tags`：2–5 个，内联数组，中文或英文术语均可。
- `sources`：1–3 条，`https://`，必须是非首页的具体文档页；域名只允许：
  `docs.spring.io`、`spring.io`、`github.com/spring-projects/…`、`mybatis.org`、`hibernate.org`、`jakarta.ee`、`redis.io`、`martinfowler.com`、`docs.oracle.com`、`openjdk.org`。
  禁止博客、掘金/CSDN、任意 github 仓库、百度百科。
- `related`（v4 起）：0–4 条关联链接，内联数组，格式 `<topic>/<id>`（如 `spring-core/spring-ioc-di`、`project/project-lifecycle`）或 `knowledge/<id>`；目标必须真实存在，不能引用自己。用于详情页「关联知识」区，**只串相关知识，不合并模块**。定位：原理↔项目、原理↔面经各至少 1 条。

## 4. 正文结构

固定 4 个二级小节，标题文字与顺序不可变：

```markdown
## 一句话答案

## 展开讲

## 追问与加分点

## 别踩的坑
```

- 正文（不含 frontmatter 与代码）汉字数 **600–2200**（v4 起上限放宽，鼓励写细节）。
- v4 扩写优先补：机制时序（编号步骤）、关键源码类与方法名、与相邻模块的差异对比、真实项目里的落点；不要用定义复读凑字数。
- 至少 1 段 ```java 围栏，且必须是**可独立编译的完整单元**：`javac --release 17` 能通过；一段里最多一个 `public` 类型；类名不做要求（校验脚本会自动推断文件名），但不要出现 `public class A` + `public class B` 同类文件两 public 类型。示例要围绕正文讲的东西，不要 `System.out.println("hello")` 充数。
- 需要展示配置时可以加 ```yaml / ```properties / ```xml / ```bash 围栏；命令与配置要真实可用。
- 可以写三级小标题、列表、表格、引用，但不要让正文变成纯提纲：每个结论后面跟一句解释或一个例子。
- 讲清「是什么 → 为什么 → 怎么用 → 边界/坑」，禁止只罗列注解名。

## 5. 篇目清单（36 篇，id 与标题不可改）

### spring-core（5）

| id | title | level | 必须覆盖 |
| --- | --- | --- | --- |
| spring-ioc-di | IoC 与 DI：容器到底帮你做了什么 | 入门 | 控制反转与依赖注入的区别；构造器/Setter/字段注入；BeanFactory 与 ApplicationContext；为什么推荐构造器注入 |
| spring-bean-lifecycle | Bean 生命周期：从实例化到销毁 | 进阶 | 实例化→属性填充→Aware→BeanPostProcessor→初始化→使用→销毁；@PostConstruct/@PreDestroy；prototype 不归容器管销毁 |
| spring-aop | AOP：代理、切点与自调用失效 | 进阶 | JDK 动态代理 vs CGLIB；@Aspect/@Pointcut/@Around；自调用为什么失效；this 与 target |
| spring-circular-dependency | 循环依赖：三级缓存到底解决了什么 | 进阶 | 三级缓存各自作用；构造器注入循环依赖为何失败；@Lazy 与 setter 注入；不要把它当设计目标 |
| spring-transaction | @Transactional 原理与失效场景 | 进阶 | 事务代理、传播行为与只读事务；自调用/private/异常类型/多线程导致失效；rollbackFor |
| spring-container-refresh | refresh() 十二步：容器启动时到底做了什么 | 进阶 | AbstractApplicationContext.refresh 的 12 个步骤；BeanFactoryPostProcessor 与 BeanPostProcessor 时机；容器启动失败怎么定位 |

### spring-boot（5）

| id | title | level | 必须覆盖 |
| --- | --- | --- | --- |
| spring-boot-auto-config | 自动配置原理：从 @EnableAutoConfiguration 到条件装配 | 进阶 | @SpringBootApplication 组合注解；AutoConfiguration.imports；@Conditional 家族；自动配置的覆盖顺序 |
| spring-boot-starter | Starter 机制：依赖聚合与自动配置注册 | 入门 | starter 与 autoconfigure 的分工；自定义 starter 的目录与注册文件；不要滥用 starter |
| spring-boot-config-binding | @ConfigurationProperties 与配置绑定 | 入门 | @Value 与 @ConfigurationProperties 对比；松散绑定、校验、嵌套对象；配置元数据 |
| spring-boot-startup | 启动流程：SpringApplication.run 做了什么 | 进阶 | 准备环境→创建容器→refresh→runner；ApplicationContextInitializer/Listener；启动失败排查 |
| spring-boot-actuator | Actuator：健康检查、指标与端点安全 | 进阶 | 常用端点；health 探针；Micrometer 指标；端点暴露与安全边界 |
| spring-boot-conditional | 条件装配：@Conditional 家族怎么决定加不加载 | 进阶 | @Conditional 与 @ConditionalOnClass/@ConditionalOnMissingBean/@ConditionalOnProperty；条件评估顺序；自定义 Condition；调试条件报告 |

### spring-mvc（5）

| id | title | level | 必须覆盖 |
| --- | --- | --- | --- |
| spring-mvc-request-flow | 一个请求的旅程：DispatcherServlet 做了什么 | 入门 | 九大组件与主流程；HandlerMapping/HandlerAdapter/ViewResolver；@ResponseBody 的返回值处理 |
| spring-mvc-argument-binding | 参数绑定：@RequestParam、@PathVariable 与 @RequestBody | 入门 | 三类来源与选择；日期/枚举转换；@RequestBody 与表单的区别；参数名丢失问题 |
| spring-mvc-exception | 统一异常处理：@ControllerAdvice 与 ProblemDetail | 进阶 | @ExceptionHandler 优先级；@RestControllerAdvice；ProblemDetail（RFC 9457）；异常日志与脱敏 |
| spring-mvc-interceptor-filter | 拦截器 vs Filter：顺序与典型用途 | 进阶 | 执行顺序与作用域；OncePerRequestFilter；鉴权/日志/跨域放哪一层；异步请求注意事项 |
| spring-mvc-validation | 参数校验：@Valid、分组校验与全局错误处理 | 入门 | Bean Validation 注解；@Valid vs @Validated；分组与嵌套校验；MethodArgumentNotValidException 处理 |
| spring-mvc-message-converter | 内容协商：JSON 是怎么写回去的 | 进阶 | HttpMessageConverter 选择与 canWrite；Accept 与 produces；MappingJackson2HttpMessageConverter；自定义 Converter 与全局配置 |

### spring-cloud（6）

| id | title | level | 必须覆盖 |
| --- | --- | --- | --- |
| spring-cloud-service-discovery | 服务注册与发现：Nacos 与 Eureka 怎么选 | 进阶 | 注册/心跳/剔除；CAP 取舍；Spring Cloud LoadBalancer 如何拿到实例 |
| spring-cloud-config | 配置中心：Nacos Config 与 Spring Cloud Config | 进阶 | 配置拉取与刷新；@RefreshScope 的坑；多环境与灰度；配置加密 |
| spring-cloud-openfeign | OpenFeign：声明式调用、超时与重试 | 进阶 | 接口代理原理；超时/重试/日志；与 LoadBalancer 集成；重试引发的幂等问题 |
| spring-cloud-gateway | Gateway：路由、断言、过滤器与限流 | 进阶 | Route/Filter 链；全局过滤器；限流实现；与 Nginx 的分工 |
| spring-cloud-circuit-breaker | 熔断限流：Sentinel 与 Resilience4j | 进阶 | 熔断/降级/限流区别；状态机；线程池隔离 vs 信号量；兜底策略 |
| spring-cloud-distributed-tx | 分布式事务：Seata AT 与最终一致 | 进阶 | 2PC/TCC/Saga/本地消息表；AT 的全局锁与回滚；什么时候不该用强一致 |
| spring-cloud-load-balancer | 客户端负载均衡：实例怎么选、怎么换策略 | 进阶 | LoadBalancerClient 与 ReactorLoadBalancer；轮询/随机/权重；与 OpenFeign、Gateway 的集成；健康实例过滤 |

### spring-security（4）

| id | title | level | 必须覆盖 |
| --- | --- | --- | --- |
| spring-security-filter-chain | 安全过滤器链：一次请求的鉴权路径 | 进阶 | DelegatingFilterProxy；FilterChainProxy；SecurityFilterChain 匹配；SecurityContext 的保存 |
| spring-security-authn-authz | 认证与授权：Authentication 与 Authorization | 入门 | AuthenticationManager/Provider；UserDetailsService；授权规则与角色前缀；方法级安全 |
| spring-security-jwt | JWT：无状态登录与刷新令牌 | 进阶 | 签名/过期/续期；过滤器校验；注销与黑名单；不要往 JWT 塞敏感信息 |
| spring-security-oauth2 | OAuth2 / OIDC：授权码流程与资源服务器 | 进阶 | 四种授权模式取舍；授权码 + PKCE；资源服务器校验 JWT；scope 与角色 |
| spring-security-cors-csrf | CORS 与 CSRF：前后端分离怎么配才安全 | 进阶 | CorsConfigurationSource 与预检请求；CSRF 何时开启/关闭；SameSite Cookie；JWT 场景下的取舍 |

### spring-data（5）

| id | title | level | 必须覆盖 |
| --- | --- | --- | --- |
| spring-data-jpa-basics | Spring Data JPA：Repository 抽象与查询派生 | 入门 | Repository 层次；方法名派生查询；@Query；懒加载与 N+1 |
| spring-data-mybatis | MyBatis 集成：Mapper、分页与事务 | 入门 | Mapper 扫描与 XML/注解；#{} 与 ${} 注入风险；分页插件；与 JPA 的取舍 |
| spring-data-transaction-propagation | 事务传播行为：REQUIRED、REQUIRES_NEW 与嵌套 | 进阶 | 七种传播行为；回滚规则；同一事务里的异常吞掉问题；REQUIRES_NEW 的连接开销 |
| spring-data-redis | Redis 集成：RedisTemplate、缓存与序列化 | 进阶 | RedisTemplate 与 StringRedisTemplate；序列化器选择；Pipeline/事务；分布式锁的边界 |
| spring-data-cache | Spring Cache：@Cacheable 与缓存失效 | 进阶 | 缓存抽象与 CacheManager；key 生成；缓存穿透/击穿/雪崩的应对；更新与失效策略 |
| spring-data-jdbc-template | JdbcTemplate：模板方法、行映射与事务 | 入门 | JdbcTemplate/RowMapper；批处理与主键回填；与 JPA 的取舍；和 @Transactional 的配合 |

## 6. 准确性红线（比 TOPIC-SPEC 更严）

1. 版本基线：Spring Boot 3.5 / Spring Framework 6.2 / JDK 17+。涉及版本差异（例如 Spring Boot 3 用 `AutoConfiguration.imports` 取代 `spring.factories` 自动配置）必须写清版本并给出处。
2. 区分**规范/文档承诺**与**实现细节**：例如「@Transactional 自调用失效」是代理机制导致，不是 Javadoc 明文；「HikariCP 默认 maximumPoolSize=10」是实现默认值，引用要标来源。
3. 不编造类名、注解、配置项、默认值、端点名；拿不准就查官方文档，宁可不写。
4. `sources` 必须真正支撑正文关键断言，不要拿一个泛泛的首页/概览页凑数。
5. 禁止「大厂原题」「必考题」「内部面经」「全网最全」等话术；不写具体公司面试题。
6. 代码示例要能编译、且语义正确（如事务自调用示例要真的体现代理失效，而不是伪代码）。

## 7. 交付与自检

- 只写自己 topic 目录下的 `.md` 文件；完成后在仓库根目录运行：
  `node scripts/check-spring-md.mjs --dir src/content/<topic>`（每个 topic 跑一次），必须 0 错误。
- 再跑 `node scripts/check-spring-md.mjs`（不带参数校验全部已有文件）与 `node scripts/validate-topics.mjs`（确认没有破坏既有校验）。
- 完成后向 Lead 汇报：文件清单、每篇 CJK 字数、java 围栏编译结果、sources 链接 HTTP 状态（逐条 curl 或说明抽查方式）、存疑点。