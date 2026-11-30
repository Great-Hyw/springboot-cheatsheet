---
id: spring-cloud-gateway
topic: spring-cloud
title: Gateway：路由、断言、过滤器与限流
level: 进阶
readingMinutes: 7
summary: 一条路由由 id、目标 URI、断言、过滤器组成；限流是过滤器，顺序比配置更容易出错。
tags: [Gateway, 路由, 限流]
sources:
  - https://docs.spring.io/spring-cloud-gateway/reference/4.3/spring-cloud-gateway-server-webflux/glossary.html
  - https://docs.spring.io/spring-cloud-gateway/reference/4.3/spring-cloud-gateway-server-webflux/global-filters.html
  - https://docs.spring.io/spring-cloud-gateway/reference/4.3/spring-cloud-gateway-server-webflux/gatewayfilter-factories/requestratelimiter-factory.html
---

## 一句话答案

Spring Cloud Gateway 是建在 WebFlux 上的反向代理：请求进来先匹配路由，一条路由由 id、目标 URI、一组断言、一组过滤器组成，断言全为真才命中；命中后把全局过滤器和路由过滤器合成一条链，按 `Ordered` 排序，先跑所有 pre 逻辑，再发代理请求，回来后按相反顺序跑 post 逻辑。限流在网关里就是一个网关过滤器，`RequestRateLimiter` 默认用 Redis 令牌桶，超限返回 429。它和 Nginx 不是二选一：Nginx 守边缘做 TLS、静态资源和高吞吐转发，Gateway 做和业务、注册中心绑定的动态路由与鉴权。

## 展开讲

**路由匹配的关键是「聚合断言」。** 文档的术语表把 Route 定义得很清楚：id、目标 URI、断言集合、过滤器集合，只有断言聚合结果为真才算命中。断言是拿 `ServerWebExchange` 做输入的函数，所以可以按 path、method、header、query、cookie、权重等维度匹配；多个断言是「与」的关系，写在同一条路由里越写越严格。URI 里不写端口时，HTTP 默认 80、HTTPS 默认 443；路径改写交给 `StripPrefix`、`RewritePath` 这类过滤器，不要在 URI 上打主意。

**过滤器分两层，顺序由 `Ordered` 决定。** 全局过滤器对所有路由生效，路由过滤器只对当前路由生效；请求命中后两者被合成一条链，按 `org.springframework.core.Ordered` 排序。因为 Gateway 区分 pre 和 post 两个阶段，优先级最高的过滤器在 pre 阶段最先执行、在 post 阶段最后执行。自定义过滤器实现 `GlobalFilter` 加 `Ordered` 就够了，`getOrder()` 返回负数表示更靠前。排查「鉴权为什么在限流之后才跑」这类问题，看的就是这些数值，而不是 yaml 里的书写顺序。

**限流是一个网关过滤器，不是网关内置能力。** `RequestRateLimiter` 用 `RateLimiter` 实现判断放行，默认超限返回 429。它还接受可选的 `keyResolver`——一个 `KeyResolver` bean，决定按什么维度限流；默认实现是 `PrincipalNameKeyResolver`，取不到 key 时请求会被拒绝，所以按用户限流前要先保证认证信息已就位，或者自己写一个按 IP、按租户的 `KeyResolver`。Redis 令牌桶的三个参数：`redis-rate-limiter.replenishRate` 是每秒允许多少请求，`burstCapacity` 是单秒最大突发量，`requestedTokens` 是单个请求消耗几个令牌；想要平稳速率就让前两者相等。注意它不支持 shortcut 写法，必须用 `name` 加 `args` 的完整结构，并且强行依赖 Redis。

**和 Nginx 的分工。** Nginx 在四层到七层边缘做 TLS 终止、静态资源、压缩和超大并发的纯转发；Gateway 的价值是和 Spring 生态、注册中心、鉴权链路绑在一起：路由可以按服务名从 `DiscoveryClient` 动态获取，过滤器能复用 Spring Security 的上下文，限流 key 能取到登录用户。两层都放不是浪费，而是职责不同；但别在 Gateway 上再做一遍 Nginx 已经做的压缩和缓存。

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

## 追问与加分点

- **断言和过滤器能不能自定义？** 可以。断言实现 `RoutePredicateFactory`，过滤器实现 `GatewayFilterFactory`，命名要遵守 `XxxGatewayFilterFactory` 的约定，yaml 里才能用 `Xxx` 简写。全局逻辑优先用 `GlobalFilter`，别为每个路由重复配。
- **动态路由怎么来？** 路由定义本身可以从注册中心的服务实例生成，也可以走配置中心推送；这样扩缩容不用改网关配置，但要注意实例上下线时的路由刷新延迟。
- **限流为什么有时候根本不生效？** 常见原因是没引 Redis、key 解不出来导致全拒，或过滤器的 order 让它在鉴权前执行、拿不到用户。先看 429 有没有出现，再看 key 是什么。
- **Gateway 和 Nginx 都做限流吗？** 边缘用 Nginx 的 `limit_req` 做粗粒度保护，业务维度的精细限流放 Gateway，因为只有它知道用户和接口语义。

## 别踩的坑

- 在 URI 上写 path 想改转发路径，实际被忽略，正确做法是 `StripPrefix` 或 `RewritePath`。
- 以为 yaml 里过滤器从上到下执行，实际按 `Ordered` 排序，自定义过滤器不设 order 就落在默认值上。
- 按用户限流却没确认认证过滤器先执行，`KeyResolver` 拿不到 principal，请求全被拒。
- 把 Gateway 当成 Servlet 应用引入 `spring-boot-starter-web`，WebFlux 与 MVC 冲突，网关起不来。