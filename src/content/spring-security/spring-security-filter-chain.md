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
related: [spring-security/spring-security-authn-authz, spring-mvc/spring-mvc-interceptor-filter, project/project-auth]
---

## 一句话答案

请求先进入 Servlet 容器的 Filter 链，`DelegatingFilterProxy` 把调用转交给 Spring 容器里的 `FilterChainProxy`；后者按顺序找出第一个匹配的 `SecurityFilterChain`，在这条链里依次执行认证、授权、异常处理等过滤器，最后才到 Controller。Spring Security 6 里 `SecurityContextHolderFilter` 默认只负责「读」上下文，跨请求保持登录态需要显式保存 SecurityContext。

## 展开讲

**为什么要 DelegatingFilterProxy。** Servlet 容器只认自己注册的 Filter，而 Spring Security 的过滤器是 Spring Bean，生命周期由 ApplicationContext 管。`DelegatingFilterProxy` 是一个桥：它注册在 servlet 容器里，收到请求后去容器里找名为 `springSecurityFilterChain` 的 Bean（类型是 `FilterChainProxy`）并转交。这就是「容器注册、Spring 管理」的分工。

**FilterChainProxy 做什么。** 它不做具体安检，而是持有多个 `SecurityFilterChain`，按声明顺序用 RequestMatcher 匹配，命中第一个就用那条链。这种「多链加匹配」让不同路径能有不同规则，比如 `/api/**` 用 JWT 无状态链，`/admin/**` 用表单登录链。若没有任何 SecurityFilterChain 匹配，`FilterChainProxy` 不会套任何安全链，请求直接进入后续 Servlet 链；Spring Boot 自动配置会额外提供一条匹配 `/**` 的默认 `SecurityFilterChain` 兜底，自定义链按 `@Order` 和声明顺序优先匹配。

**一条典型链路。** 顺序由框架编排，不用背全：`SecurityContextHolderFilter` 读取上下文，认证过滤器（`UsernamePasswordAuthenticationFilter`、`BearerTokenAuthenticationFilter` 等）执行认证，`ExceptionTranslationFilter` 把认证和授权异常翻成 401/403，`AuthorizationFilter` 按 `authorizeHttpRequests` 规则判断，最后进入业务代码。授权过滤器排在认证之后，所以判断权限时认证信息已经就绪，这个顺序是框架保证的，不是靠你写注解碰运气。

**一次请求穿过安全链的时序：**

1. Servlet 容器先走自己的 Filter 链，命中 `DelegatingFilterProxy`，它按名字找容器里的 `springSecurityFilterChain`（类型 `FilterChainProxy`）。
2. `FilterChainProxy.doFilter` 调 `getFilters(request)`，用各条 `SecurityFilterChain` 的 `RequestMatcher` 找第一条命中的链，取出该链的过滤器列表。
3. `SecurityContextHolderFilter` 从 `SecurityContextRepository` 加载上下文，之后 `SecurityContextHolder` 才有值。
4. 认证过滤器把凭据转成 Authentication 交给 `AuthenticationManager`，成功后写回上下文。
5. `AuthorizationFilter` 调 `AuthorizationManager` 判定，拒绝时抛 `AccessDeniedException`。
6. `ExceptionTranslationFilter` 在最外层兜底：未认证交给 `AuthenticationEntryPoint`（401），已认证但无权交给 `AccessDeniedHandler`（403）。
7. 全部放行后请求才到 `DispatcherServlet`；响应返回时 `SecurityContextHolderFilter` 负责清理线程上下文，避免线程池串号。

**和 MVC 拦截器的差异。** Filter 属于 Servlet 规范，在 `DispatcherServlet` 之前执行，拿不到 Handler 和参数；`HandlerInterceptor` 在 `DispatcherServlet` 内部、HandlerMapping 之后执行，能拿到方法信息。所以跨域、编码、安全这类「与业务无关」的横切放 Filter，登录校验、日志、权限这类需要业务上下文的放 Interceptor。Spring Security 自己选 Filter，是为了在任何 MVC 逻辑之前完成安检。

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

- **现象**：自定义 Filter 里抛的异常没人接，直接 500，401/403 语义也乱了。**原因**：用 `new` 或把 Filter 直接注册成 Servlet Filter，绕过了 `FilterChainProxy`，异常不经过 `ExceptionTranslationFilter`。**修法**：注册成 Spring Bean，用 `http.addFilterBefore(...)` 插进安全链对应位置。
- **现象**：登录成功后下一个请求又变成匿名。**原因**：Spring Security 6 默认的 `SecurityContextHolderFilter` 只读不写，没调 `saveContext`。**修法**：改用 `SecurityContextPersistenceFilter` 已是旧路，正确做法是在认证成功处显式调用 `SecurityContextRepository.saveContext`，或者干脆用无状态 JWT。
- **现象**：`@Async` 或线程池里取 `SecurityContextHolder` 得到 null。**原因**：默认策略是 `MODE_THREADLOCAL`，上下文不在新线程里。**修法**：用 `DelegatingSecurityContextExecutor` 包装线程池，或手动把上下文传进去。
- **现象**：新增的路径规则静默失效。**原因**：`/api/*` 只匹配一层，`requestMatchers` 写的模式与真实路径不一致。**修法**：用 `/api/**` 并开启调试日志 `logging.level.org.springframework.security=DEBUG`，确认链与规则的匹配结果。
- **现象**：访问被 403 而不是 401，前端一直提示无权限。**原因**：匿名请求被某条规则匹配后交给授权判断，认证入口没有被触发。**修法**：确保 `anyRequest().authenticated()` 在最后，并检查 `AuthenticationEntryPoint` 配置。