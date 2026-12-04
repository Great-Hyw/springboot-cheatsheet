---
id: spring-cloud-gateway
topic: spring-cloud
title: Gateway：路由、断言、过滤器与限流
level: 进阶
readingMinutes: 9
summary: 一条路由由 id、目标 URI、断言、过滤器四部分组成，理清过滤器链顺序与限流配置，就不容易配错。
tags: [Gateway, 路由, 断言, 限流]
sources:
  - https://docs.spring.io/spring-cloud-gateway/reference/4.3/spring-cloud-gateway-server-webflux/glossary.html
  - https://docs.spring.io/spring-cloud-gateway/reference/4.3/spring-cloud-gateway-server-webflux/global-filters.html
  - https://docs.spring.io/spring-cloud-gateway/reference/4.3/spring-cloud-gateway-server-webflux/gatewayfilter-factories/requestratelimiter-factory.html
related:
  - project/project-auth
  - project/project-service
  - interview/interview-filter-interceptor
---

## 一句话答案

Spring Cloud Gateway 是跑在 WebFlux 上的 API 网关，核心模型只有四个字段：一条路由由 `id`、目标 `uri`、若干 `predicates` 断言和若干 `filters` 过滤器组成。断言负责「这个请求归我管」，过滤器负责「转发前后改点什么」，两者按配置顺序串成链。限流也是过滤器，靠 `RequestRateLimiter` 加 Redis 令牌桶实现，光配参数不够，还必须提供 KeyResolver 决定按什么维度限流。4.3 起产物更名为 `spring-cloud-starter-gateway-server-webflux`，配置前缀用 `spring.cloud.gateway.server.webflux.*`。它和 Nginx 的分工是：Nginx 守入口、做四层转发和静态资源，Gateway 做七层业务路由、鉴权、灰度与限流。

## 配置清单

路由、过滤器、发现与 HTTP 客户端四类配置都在这一张表里，排查 404 和限流问题优先看前五行。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `spring.cloud.gateway.server.webflux.routes[0].id` | 无 | 路由唯一标识 | 同名会冲突，建议用业务名 |
| `spring.cloud.gateway.server.webflux.routes[0].uri` | 无 | 转发目标地址 | 可写 `lb://服务名` 走注册中心负载均衡 |
| `spring.cloud.gateway.server.webflux.routes[0].predicates` | 无 | 匹配条件列表 | 常用 Path、Method、Header、Query |
| `spring.cloud.gateway.server.webflux.routes[0].filters` | 无 | 路由级过滤器列表 | `StripPrefix=1` 去前缀最常用 |
| `spring.cloud.gateway.server.webflux.routes[0].metadata` | 无 | 路由元数据 | 供自定义过滤器读取，不参与匹配 |
| `spring.cloud.gateway.server.webflux.default-filters` | 无 | 对所有路由生效的过滤器 | 适合统一加请求头、去重 |
| `spring.cloud.gateway.server.webflux.enabled` | `true` | 是否启用网关功能 | 只想引入依赖暂不启用时设 false |
| `spring.cloud.gateway.server.webflux.discovery.locator.enabled` | `false` | 按注册中心服务名自动生成路由 | 请求路径为 `/服务名/**`，生产慎用 |
| `spring.cloud.gateway.server.webflux.httpclient.connect-timeout` | `30s` | 连接后端服务的超时 | 单位毫秒或带单位字符串，与 response-timeout 分开配 |
| `spring.cloud.gateway.server.webflux.httpclient.response-timeout` | 无默认 | 等待后端响应的超时 | 长任务接口要单独放大 |
| `@Bean` | 无 | 用 Java DSL 声明 RouteLocator 或过滤器 | 适合按条件动态拼路由 |
| `@Order` | 默认 LOWEST_PRECEDENCE | 控制全局过滤器执行顺序 | 数值越小越先执行，一般显式指定 |
| `@Component` | 无 | 注册自定义 GlobalFilter | 实现接口后自动进入过滤器链 |

## 用法与示例

### yaml 写一条带前缀剥离与限流的路由

最常见的一条路由：按路径断言匹配，去掉一层前缀再转发，同时挂上 Redis 限流过滤器。

```yaml
spring:
  cloud:
    gateway:
      server:
        webflux:
          routes:
            - id: order-route
              uri: lb://order-service      # lb:// 表示从注册中心取实例并做负载均衡
              predicates:
                - Path=/api/order/**        # 只有这个前缀的请求才进入本条路由
              filters:
                - StripPrefix=1             # 去掉 /api 一层前缀，后端服务收到 /order/**
                - name: RequestRateLimiter  # 限流过滤器，按下面参数走 Redis 令牌桶
                  args:
                    redis-rate-limiter.replenishRate: 10   # 每秒补充 10 个令牌，等于平均放行速率
                    redis-rate-limiter.burstCapacity: 20   # 桶容量 20，允许短时突发到 20
                    key-resolver: "#{@userKeyResolver}"    # 按用户维度限流，指向自定义 Bean
```

### RouteLocator：用 Java DSL 拼装路由

路由数量多、需要按条件动态生成时，用 `RouteLocatorBuilder` 比 yaml 更灵活，也能复用常量。

```java
import org.springframework.cloud.gateway.route.RouteLocator;
import org.springframework.cloud.gateway.route.builder.RouteLocatorBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class GatewayRouteConfig {

    @Bean
    public RouteLocator customRoutes(RouteLocatorBuilder builder) {
        return builder.routes()
                // 按路径断言生成路由，order 值越小优先级越高
                .route("payment-route", r -> r.path("/api/pay/**")
                        // 去前缀后转发到支付服务，lb:// 走注册中心负载均衡
                        .filters(f -> f.stripPrefix(1))
                        .uri("lb://payment-service"))
                // 静态地址路由适合灰度环境，直接转发到指定实例，跳过注册中心
                .route("gray-route", r -> r.path("/api/gray/**")
                        .uri("http://10.0.0.8:8080"))
                .build();
    }
}
```

### 自定义 GlobalFilter：统一鉴权与染色

全局过滤器对所有路由生效，适合做登录校验、链路染色、统一响应头这类横切逻辑。

```java
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

@Component
public class AuthGlobalFilter implements GlobalFilter, Ordered {

    private static final Logger log = LoggerFactory.getLogger(AuthGlobalFilter.class);

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        // 从请求头取 token，取不到就直接返回 401，不再往下转发
        String token = exchange.getRequest().getHeaders().getFirst("Authorization");
        if (token == null) {
            log.warn("缺少鉴权头，拒绝访问 {}", exchange.getRequest().getPath());
            exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
            return exchange.getResponse().setComplete();
        }
        // 校验通过后把用户信息写进请求头，再交给下游过滤器与目标服务
        ServerWebExchange mutated = exchange.mutate()
                .request(r -> r.header("X-User", resolveUser(token)))
                .build();
        return chain.filter(mutated);
    }

    @Override
    public int getOrder() {
        // 数值越小越先执行，鉴权要排在限流之前，避免匿名请求耗尽令牌
        return -100;
    }

    private String resolveUser(String token) {
        // 生产环境应在这里做验签和过期校验，示例只返回占位用户
        return "unknown";
    }
}
```

### KeyResolver：决定限流按什么维度切

`RequestRateLimiter` 必须配 key-resolver，限流才真正生效；空实现或返回固定常量会导致全局限流或完全不限。

```java
import org.springframework.cloud.gateway.filter.ratelimit.KeyResolver;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import reactor.core.publisher.Mono;

@Configuration
public class RateLimitConfig {

    @Bean
    public KeyResolver userKeyResolver() {
        // 按用户维度限流：从请求头取用户标识，不同用户各自一个令牌桶
        return exchange -> {
            String user = exchange.getRequest().getHeaders().getFirst("X-User");
            return Mono.just(user == null ? "anonymous" : user);
        };
    }

    @Bean
    public KeyResolver ipKeyResolver() {
        // 按来源 IP 限流：适合登录、短信验证码这类防刷接口
        return exchange -> Mono.just(
                exchange.getRequest().getRemoteAddress().getAddress().getHostAddress());
    }
}
```

### 发现路由与超时：yaml 全局开关

服务多到不值得逐条写路由时，可以开启发现路由自动生成；同时把后端超时配好，避免长请求被默认值截断。

```yaml
spring:
  cloud:
    gateway:
      server:
        webflux:
          discovery:
            locator:
              enabled: true        # 默认 false；开启后按 /服务名/** 自动生成路由，仅建议内网或测试环境
              lower-case-service-id: true   # 服务名转小写，避免 /ORDER-SERVICE/ 这种别扭路径
          httpclient:
            connect-timeout: 3000    # 连接后端服务的超时，单位毫秒，防止建连慢拖垮网关
            response-timeout: 20s    # 等待响应的超时；导出、报表类接口要单独放宽
```

## 底层它是干嘛的

Gateway 建立在 WebFlux 的响应式链路上：请求进来后由 RoutePredicateHandlerMapping 按配置顺序逐条匹配路由的断言，匹配到就交给该路由的过滤器链。过滤器分两种，GatewayFilter 只作用于当前路由，GlobalFilter 对所有路由生效，二者会被合并后按 Order 排序执行；`StripPrefix`、`RequestRateLimiter` 这类内置过滤器就是通过修改请求或短路响应来工作。过滤器链走完后，请求被转发到目标 URI，响应再沿过滤器链反向回写。限流过滤器则从 Redis 读取令牌桶状态，决定放行还是返回 429。网关本身不存业务状态，所以它更像个按顺序执行规则的转发器。

## 追问与加分点

- **GateWay 和 Nginx 怎么分工？** Nginx 做入口层的 TLS、静态资源、四层代理和粗粒度限流；Gateway 做七层业务路由、按用户鉴权、灰度、细粒度限流，两者串联而不是互相替代。
- **断言和过滤器有什么区别？** 断言只做匹配判断，决定请求是否走这条路由；过滤器能修改请求和响应，甚至短路请求，作用在执行阶段。
- **GlobalFilter 和 GatewayFilter 的区别？** GlobalFilter 对所有路由生效，适合横切逻辑；GatewayFilter 只在配置它的路由上生效，适合路由级改写。
- **限流不生效先查什么？** 先查 Redis 是否连通，再查 key-resolver 是否真的注入了；没有 KeyResolver 时 RedisRateLimiter 无法计算 key，限流会失效或报错。
- **为什么网关项目不能引 spring-boot-starter-web？** Gateway 基于 WebFlux，引了 Servlet 的 web starter 会启动 Servlet 容器并导致冲突；排障时用 `spring.main.web-application-type=reactive` 固定类型。
- **4.3 为什么改了 starter 名和配置前缀？** 官方把 WebFlux 版与 Web MVC 版拆成了两个独立产品，产物名分别带 `-server-webflux`、`-server-webmvc` 后缀，配置前缀也收进 `spring.cloud.gateway.server.webflux.*`，避免两套网关共用一套键。升级时依赖、前缀一起换，旧键能兜住一部分但没有必要继续用。

## 别踩的坑

- **路由 404**：现象是所有请求都返回 404。原因是断言路径写错、路由顺序被更宽泛的路由抢先匹配，或者服务名前缀与 Path 不一致；修法是打开 `logging.level.org.springframework.cloud.gateway=DEBUG` 看实际匹配，或引 actuator 后查 `/actuator/gateway/routes`，再收窄断言表达式。
- **升级 4.3 后路由配置不生效**：现象是原样照抄旧配置，启动后网关没有任何路由。原因是 4.3 更名了 starter 与配置前缀，旧前缀里部分键虽然兼容，但新示例统一用 `spring.cloud.gateway.server.webflux.*`。修法是换 `spring-cloud-starter-gateway-server-webflux` 依赖，并把 `routes`/`discovery`/`httpclient` 整体挪到新前缀下。
- **限流完全不起作用**：现象是压测请求全放行。原因是没配 `key-resolver`，或 Redis 连不上导致令牌桶读不到；修法是补上 KeyResolver Bean 并确认 Redis 连通，再看 429 是否出现。
- **转发后后端收到错误路径**：现象是后端 404 或鉴权失败。原因是 `StripPrefix` 去掉的层数与实际前缀不匹配，或 `PrefixPath` 又加了一层；修法是数清前缀层级，用 `filters` 顺序配合调整，别同时叠两个改路径的过滤器。
- **大文件或慢接口被截断**：现象是长请求偶发超时。原因是全局 `response-timeout` 太小，或后端线程池被占满；修法是给这类路由单独放宽超时，并检查下游是否该走异步任务。
- **路由命中却返回 503**：现象是网关日志出现 `org.springframework.cloud.gateway.support.NotFoundException: Unable to find instance for xxx`，响应 503。原因是 `lb://` 后面的服务名在注册中心里不存在，或 `discovery.locator` 与手写路由的 serviceId 不一致。修法是核对注册中心实例名，并打开 gateway 的 DEBUG 日志确认实际解析出的 URI。