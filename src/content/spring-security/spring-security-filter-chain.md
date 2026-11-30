---
id: spring-security-filter-chain
topic: spring-security
title: 过滤器链：请求是怎么被安检的
level: 进阶
readingMinutes: 8
summary: 从 DelegatingFilterProxy 讲到 FilterChainProxy 与 SecurityFilterChain 匹配，并说明 Spring Security 6 里 SecurityContext 为什么要显式保存。
tags: [Spring Security, 过滤器链, SecurityContext]
sources:
  - https://docs.spring.io/spring-security/reference/6.5/servlet/architecture.html
  - https://docs.spring.io/spring-security/reference/6.5/servlet/authentication/session-management.html
  - https://docs.spring.io/spring-security/reference/6.5/servlet/authorization/authorize-http-requests.html
---

## 一句话答案

请求先进入 Servlet 容器的 Filter 链，`DelegatingFilterProxy` 把调用转交给 Spring 容器里的 `FilterChainProxy`；后者按顺序找出第一个匹配的 `SecurityFilterChain`，在这条链里依次执行认证、授权、异常处理等过滤器，最后才到 Controller。Spring Security 6 里 `SecurityContextHolderFilter` 默认只负责「读」上下文，跨请求保持登录态需要显式保存 SecurityContext。

## 展开讲

**为什么要 DelegatingFilterProxy。** Servlet 容器只认自己注册的 Filter，而 Spring Security 的过滤器是 Spring Bean，生命周期由 ApplicationContext 管。`DelegatingFilterProxy` 是一个桥：它注册在 servlet 容器里，收到请求后去容器里找名为 `springSecurityFilterChain` 的 Bean（类型是 `FilterChainProxy`）并转交。这就是「容器注册、Spring 管理」的分工。

**FilterChainProxy 做什么。** 它不做具体安检，而是持有多个 `SecurityFilterChain`，按声明顺序用 RequestMatcher 匹配，命中第一个就用那条链。这种「多链加匹配」让不同路径能有不同规则，比如 `/api/**` 用 JWT 无状态链，`/admin/**` 用表单登录链。若没有任何 SecurityFilterChain 匹配，`FilterChainProxy` 不会套任何安全链，请求直接进入后续 Servlet 链；Spring Boot 自动配置会额外提供一条匹配 `/**` 的默认 `SecurityFilterChain` 兜底，自定义链按 `@Order` 和声明顺序优先匹配。

**一条典型链路。** 顺序由框架编排，不用背全：`SecurityContextHolderFilter` 读取上下文，认证过滤器（`UsernamePasswordAuthenticationFilter`、`BearerTokenAuthenticationFilter` 等）执行认证，`ExceptionTranslationFilter` 把认证和授权异常翻成 401/403，`AuthorizationFilter` 按 `authorizeHttpRequests` 规则判断，最后进入业务代码。授权过滤器排在认证之后，所以判断权限时认证信息已经就绪，这个顺序是框架保证的，不是靠你写注解碰运气。

**SecurityContext 怎么跨请求保存。** Spring Security 6 默认用 `SecurityContextHolderFilter`，它只从 `SecurityContextRepository` 读取上下文，不负责写回；文档明确说应用必须显式保存 SecurityContext，才能让下一个请求看到登录态。以前默认的 `SecurityContextPersistenceFilter` 会在请求结束时自动保存，现在已被弃用。无状态 JWT 场景干脆不保存，每个请求靠令牌重建上下文。

下面这段纯 Java 模拟「链式匹配加线程上下文」，结构上对应 FilterChainProxy 依次调用过滤器的过程：

```java
import java.util.List;

public class FilterChainDemo {
    interface Filter {
        void doFilter(Request request, Response response, Chain chain);
    }

    interface Chain {
        void proceed(Request request, Response response);
    }

    static class Request {
        final String path;
        final String token;
        final boolean admin;

        Request(String path, String token, boolean admin) {
            this.path = path;
            this.token = token;
            this.admin = admin;
        }
    }

    static class Response {
        boolean denied;
    }

    static class SecurityContextHolder {
        private static final ThreadLocal<String> HOLDER = new ThreadLocal<>();

        static void set(String principal) {
            HOLDER.set(principal);
        }

        static String get() {
            return HOLDER.get();
        }

        static void clear() {
            HOLDER.remove();
        }
    }

    static class AuthFilter implements Filter {
        public void doFilter(Request request, Response response, Chain chain) {
            if (request.token != null && !request.token.isEmpty()) {
                SecurityContextHolder.set("user:" + request.token);
                System.out.println("认证过滤器：解析 token，写入 SecurityContext");
            }
            chain.proceed(request, response);
        }
    }

    static class AuthorizationFilter implements Filter {
        public void doFilter(Request request, Response response, Chain chain) {
            if (request.admin && !"user:admin".equals(SecurityContextHolder.get())) {
                response.denied = true;
                System.out.println("授权过滤器：拒绝 " + request.path);
                return;
            }
            System.out.println("授权过滤器：放行 " + request.path);
            chain.proceed(request, response);
        }
    }

    static class DefaultChain implements Chain {
        private final List<Filter> filters;
        private int index;

        DefaultChain(List<Filter> filters) {
            this.filters = filters;
        }

        public void proceed(Request request, Response response) {
            if (index == filters.size()) {
                System.out.println("到达 Controller");
                return;
            }
            filters.get(index++).doFilter(request, response, this);
        }
    }

    public static void main(String[] args) {
        List<Filter> filters = List.of(new AuthFilter(), new AuthorizationFilter());
        new DefaultChain(filters).proceed(new Request("/admin/report", "admin", true), new Response());
        SecurityContextHolder.clear();
    }
}
```

## 追问与加分点

- **为什么不靠 @Order 排安全过滤器**：顺序已经在 `HttpSecurity` 里定好，需要插自己的过滤器时用 `addFilterBefore`、`addFilterAfter`。
- **SecurityContextHolder 的策略**：默认 `MODE_THREADLOCAL`；`MODE_INHERITABLETHREADLOCAL` 让子线程继承；`MODE_GLOBAL` 不推荐。异步场景更推荐用 `DelegatingSecurityContextExecutor`。
- **401 和 403 是谁返回的**：`ExceptionTranslationFilter` 区分「没认证」和「认证了但没权限」，分别交给 `AuthenticationEntryPoint` 和 `AccessDeniedHandler`。
- **多条 SecurityFilterChain 怎么排**：按 `@Order` 和声明顺序生效，数字小的先匹配；排错了会出现前一条链兜住所有请求，后一条永远不生效。
- **无状态 API 怎么配**：`SessionCreationPolicy.STATELESS`，再配合 JWT 过滤器，每个请求重建上下文。

## 别踩的坑

- 自定义 Filter 用 `new` 或者直接 `@Bean` 注册到 Servlet 容器，会绕过 Spring Security 的链，顺序和异常处理都不可控；应该注册成 Bean 再用 `addFilterBefore` 插进去。
- 以为 SecurityContextHolder 里的值下一个请求还在：Spring Security 6 默认不自动保存，跨请求登录态要显式处理。
- 把 SecurityContext 带到异步线程里用，ThreadLocal 拿不到，结果是 null；用包装过的 Executor 或者手动传。
- 路径匹配写错，比如漏了 context-path，或者 `/api/*` 只匹配一层，规则就静默失效。
- 在自定义 Filter 里自己抛异常、自己写响应，结果 401 和 403 的语义全乱了，交给 `ExceptionTranslationFilter` 处理即可。