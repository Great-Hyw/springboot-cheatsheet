---
id: spring-cloud-gateway
topic: spring-cloud
title: Gateway：路由、断言、过滤器与限流
level: 进阶
readingMinutes: 9
summary: 一条路由由 id、目标 URI、断言、过滤器组成；限流是过滤器，顺序比配置更容易出错。
tags: [Gateway, 路由, 限流]
sources:
  - https://docs.spring.io/spring-cloud-gateway/reference/4.3/spring-cloud-gateway-server-webflux/glossary.html
  - https://docs.spring.io/spring-cloud-gateway/reference/4.3/spring-cloud-gateway-server-webflux/global-filters.html
  - https://docs.spring.io/spring-cloud-gateway/reference/4.3/spring-cloud-gateway-server-webflux/gatewayfilter-factories/requestratelimiter-factory.html
related:
  - project/project-auth
  - spring-cloud/spring-cloud-load-balancer
  - spring-security/spring-security-filter-chain
---

## 一句话答案

Spring Cloud Gateway 是建在 WebFlux 上的反向代理：请求进来先匹配路由，一条路由由 id、目标 URI、一组断言、一组过滤器组成，断言全为真才命中；命中后把全局过滤器和路由过滤器合成一条链，按 `Ordered` 排序，先跑所有 pre 逻辑，再发代理请求，回来后按相反顺序跑 post 逻辑。限流在网关里就是一个网关过滤器，`RequestRateLimiter` 默认用 Redis 令牌桶，超限返回 429。它和 Nginx 不是二选一：Nginx 守边缘做 TLS、静态资源和高吞吐转发，Gateway 做和业务、注册中心绑定的动态路由与鉴权。

## 展开讲

以下机制以 Spring Cloud Gateway 4.3（WebFlux 实现）为基线核对；官方参考文档当前展示 latest 版本，语义与 4.3 一致。

### 路由匹配的关键是「聚合断言」

文档的术语表把 Route 定义得很清楚：id、目标 URI、断言集合、过滤器集合，只有断言聚合结果为真才算命中。断言是拿 `ServerWebExchange` 做输入的函数，所以可以按 path、method、header、query、cookie、权重等维度匹配；多个断言是「与」的关系，写在同一条路由里越写越严格。URI 里不写端口时，HTTP 默认 80、HTTPS 默认 443；路径改写交给 `StripPrefix`、`RewritePath` 这类过滤器，不要在 URI 上打主意。

断言由 `RoutePredicateFactory` 提供，常用的一批是 `Path`、`Method`、`Header`、`Query`、`Cookie`、`Host`、`After`/`Before`/`Between`、`Weight`。`Weight` 是灰度发布的常用手段，按比例把流量分到不同路由；但权重只决定「这一批里选哪条」，路由之间的匹配仍然按顺序，第一条命中的就赢。

### 一次请求的完整时序

1. 请求进入 `DispatcherHandler`（WebFlux），交给 `RoutePredicateHandlerMapping`。
2. `RouteLocator` 拿到所有候选路由（静态配置 + 动态来源），逐条评估断言聚合。
3. 第一条断言全真的路由被选中，构造 `FilteringWebHandler` 的过滤器链。
4. 全局过滤器（`GlobalFilter`）与路由过滤器合并，按 `Ordered` 升序执行 pre 逻辑。
5. `NettyRoutingFilter` 用 `HttpClient` 把请求转发到目标 URI，必要时由负载均衡过滤器决定具体实例。
6. 响应回来，`NettyWriteResponseFilter` 写回客户端。
7. post 逻辑按 order 降序执行，越早进入的过滤器越晚收尾。

第 2 步还有一个容易忽略的点：路由按 order 排序，命中第一条即止；两条路由都匹配同一个 path 时，order 小的生效，而不是「合并」。

### 过滤器分两层，顺序由 Ordered 决定

全局过滤器对所有路由生效，路由过滤器只对当前路由生效；请求命中后两者被合成一条链，按 `org.springframework.core.Ordered` 排序。因为 Gateway 区分 pre 和 post 两个阶段，优先级最高的过滤器在 pre 阶段最先执行、在 post 阶段最后执行。自定义过滤器实现 `GlobalFilter` 加 `Ordered` 就够了，`getOrder()` 返回负数表示更靠前。排查「鉴权为什么在限流之后才跑」这类问题，看的就是这些数值，而不是 yaml 里的书写顺序。

内置全局过滤器的顺序大致是固定的：`AdaptCachedBodyGlobalFilter` 先缓存请求体（负数，很早），鉴权类过滤器要读 body 时依赖它；`NettyRoutingFilter` 在最后做真正转发（`Integer.MAX_VALUE` 附近）。所以「读 body 的过滤器」和「转发过滤器」天然被切开，顺序错开就会读到空 body。

### 限流是一个网关过滤器，不是网关内置能力

`RequestRateLimiter` 用 `RateLimiter` 实现判断放行，默认超限返回 429。它还接受可选的 `keyResolver`——一个 `KeyResolver` bean，决定按什么维度限流；默认实现是 `PrincipalNameKeyResolver`，取不到 key 时请求会被拒绝，所以按用户限流前要先保证认证信息已就位，或者自己写一个按 IP、按租户的 `KeyResolver`。Redis 令牌桶的三个参数：`redis-rate-limiter.replenishRate` 是每秒允许多少请求，`burstCapacity` 是单秒最大突发量，`requestedTokens` 是单个请求消耗几个令牌；想要平稳速率就让前两者相等。注意它不支持 shortcut 写法，必须用 `name` 加 `args` 的完整结构，并且强行依赖 Redis。

限流和熔断解决的不是同一个问题：限流保护网关自己不被流量打垮，熔断保护调用方不被下游拖死。两者都开时，429（限流拒绝）和 503（熔断降级）要能区分，否则排查时无法判断是「进不来」还是「出不去」。

### 和 Nginx 的分工

Nginx 在四层到七层边缘做 TLS 终止、静态资源、压缩和超大并发的纯转发；Gateway 的价值是和 Spring 生态、注册中心、鉴权链路绑在一起：路由可以按服务名从 `DiscoveryClient` 动态获取，过滤器能复用 Spring Security 的上下文，限流 key 能取到登录用户。两层都放不是浪费，而是职责不同；但别在 Gateway 上再做一遍 Nginx 已经做的压缩和缓存。

```java
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class FilterChainDemo {

    // 对应 GatewayFilter：order 越小优先级越高
    interface GatewayFilter {
        int order();

        void pre(String path);

        void post(String path);
    }

    record LogFilter(String name, int order) implements GatewayFilter {
        public void pre(String path) {
            System.out.println("[pre ] " + name + " -> " + path);
        }

        public void post(String path) {
            System.out.println("[post] " + name + " <- " + path);
        }
    }

    static void run(List<GatewayFilter> filters, String path) {
        List<GatewayFilter> chain = new ArrayList<>(filters);
        chain.sort(Comparator.comparingInt(GatewayFilter::order));
        // pre 阶段按 order 升序，post 阶段反过来：谁先包住请求，谁最后收尾
        for (GatewayFilter filter : chain) {
            filter.pre(path);
        }
        for (int i = chain.size() - 1; i >= 0; i--) {
            chain.get(i).post(path);
        }
    }

    public static void main(String[] args) {
        run(List.of(new LogFilter("auth", -100), new LogFilter("rate-limit", 0)), "/orders/1");
    }
}
```

### 项目里的落点

`project/project-auth` 的鉴权放在网关层：网关校验令牌后把用户信息放进请求头往下游传，下游服务不再重复解析；路由用 `lb://<serviceName>` 走注册发现动态获取实例，扩缩容不用改配置。`spring-cloud/spring-cloud-load-balancer` 决定选哪个实例，`spring-security/spring-security-filter-chain` 讲过滤器链在 Servlet 侧的对应关系——两套链路的顺序概念一致，但一个是 WebFlux 的 `GlobalFilter`，一个是 Servlet 的 `Chain`，不要混用。

## 追问与加分点

- **断言和过滤器能不能自定义**：可以。断言实现 `RoutePredicateFactory`，过滤器实现 `GatewayFilterFactory`，命名要遵守 `XxxGatewayFilterFactory` 的约定，yaml 里才能用 `Xxx` 简写。全局逻辑优先用 `GlobalFilter`，别为每个路由重复配。
- **动态路由怎么来**：路由定义本身可以从注册中心的服务实例生成，也可以走配置中心推送；这样扩缩容不用改网关配置，但要注意实例上下线时的路由刷新延迟。
- **限流为什么有时候根本不生效**：常见原因是没引 Redis、key 解不出来导致全拒，或过滤器的 order 让它在鉴权前执行、拿不到用户。先看 429 有没有出现，再看 key 是什么。
- **Gateway 和 Nginx 都做限流吗**：边缘用 Nginx 的 `limit_req` 做粗粒度保护，业务维度的精细限流放 Gateway，因为只有它知道用户和接口语义。
- **网关要不要做响应缓存**：一般不做。WebFlux 的背压与流式响应和缓存语义容易冲突，缓存放 Nginx 或 CDN 更合适。
- **`lb://` 和 `http://` 有什么区别**：`lb://` 的目标是服务名，交给 `ReactiveLoadBalancerClientFilter` 选实例；写死 `http://` 就绕过了注册发现，扩缩容与灰度全部失效。

## 别踩的坑

- 在 URI 上写 path 想改转发路径：现象是配置看着生效但实际请求路径没变，原因是 URI 只决定目标、不改路径，修法是用 `StripPrefix` 或 `RewritePath` 过滤器。
- 以为 yaml 里过滤器从上到下执行：现象是鉴权跑在限流之后、读不到用户，原因是实际按 `Ordered` 排序，修法是给自定义过滤器显式设 order。
- 按用户限流却没确认认证过滤器先执行：现象是 `KeyResolver` 拿不到 principal，所有请求都被拒，原因是 key 解析失败，修法是调整鉴权过滤器顺序或改用 IP/租户维度。
- 把 Gateway 当成 Servlet 应用引入 `spring-boot-starter-web`：现象是 WebFlux 与 MVC 冲突、网关起不来，原因是两者不能共存于同一个应用，修法是去掉 web starter。
- 读请求体的过滤器在缓存过滤器之前执行：现象是 body 为空、校验或验签总失败，原因是 `AdaptCachedBodyGlobalFilter` 的顺序更晚，修法是调整 order 或改用 `ServerRequest` 的缓存方法。
- 路由 order 全用默认值：现象是多条路由匹配时随机生效、灰度规则失灵，原因是命中顺序不确定，修法是给路由显式指定 order。