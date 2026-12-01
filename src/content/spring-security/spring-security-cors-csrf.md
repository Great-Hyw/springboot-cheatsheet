---
id: spring-security-cors-csrf
topic: spring-security
title: CORS 与 CSRF：前后端分离怎么配才安全
level: 进阶
readingMinutes: 8
summary: 讲清预检请求与 CORS 配置、CSRF 何时开关、SameSite 的取舍，以及 JWT 场景下怎样配才安全。
tags: [CORS, CSRF, SameSite, 预检]
sources:
  - https://docs.spring.io/spring-security/reference/6.5/servlet/integrations/cors.html
  - https://docs.spring.io/spring-security/reference/6.5/servlet/exploits/csrf.html
  - https://docs.spring.io/spring-security/reference/6.5/servlet/oauth2/resource-server/jwt.html
related: [spring-security/spring-security-filter-chain, project/project-auth, spring-mvc/spring-mvc-interceptor-filter]
---

## 一句话答案

CORS 是浏览器同源策略的一部分：页面里的脚本跨源请求时，浏览器会拦截响应，服务端必须用 `Access-Control-Allow-*` 明确声明放行，预检请求（OPTIONS）要能在鉴权之前被放行。CSRF 则是利用浏览器会自动携带 Cookie 的特点，诱导已登录用户发出非预期请求。Spring Security 里 CORS 靠 `CorsConfigurationSource` 加 `http.cors()` 配置；CSRF 默认开启，基于 Cookie、Session 的应用必须保留，纯 Bearer JWT 且不依赖 Cookie 的无状态 API 才适合关闭。

## 展开讲

**先分清两个问题。** CORS 管的是「响应能不能被跨源页面读取」，规则由浏览器执行，服务端只负责声明；CSRF 管的是「请求是不是用户本意」，是服务端必须校验的东西。两者常被放在一起讨论，因为都涉及跨站，但一个防数据被别的站点读，另一个防用用户身份写数据，混淆了就会配错。

**CORS 的触发条件。** 请求的协议、域名、端口任一与页面不同就是跨源。简单请求（GET、POST、HEAD，只用安全首部，表单类型 content-type）浏览器直接发出，回来核对 `Access-Control-Allow-Origin`；带自定义头、`application/json`、PUT、PATCH、DELETE 的请求会先发 OPTIONS 预检，服务端要用 `Access-Control-Allow-Methods`、`Access-Control-Allow-Headers` 回应，并用 `Access-Control-Max-Age` 减少重复预检。携带 Cookie 时还要 `Access-Control-Allow-Credentials: true`，此时 `Allow-Origin` 不能是 `*`。

**一次跨源预检在 Spring Security 里的时序：**

1. 请求先到 Servlet 容器，由 `http.cors()` 注册的 `CorsFilter` 处理；它在安全链最前面，命中预检就直接返回 200，不进入认证。
2. 非预检请求进入 `FilterChainProxy`，走认证过滤器，此时 `Origin` 头已经由 `CorsProcessor` 记录。
3. `authorizeHttpRequests` 判断权限，跨域响应头在过滤阶段就已写入，所以 401/403 响应也能被前端读到。
4. `CorsConfigurationSource` 按路径匹配 `CorsConfiguration`，决定允许哪些来源、方法与请求头。

如果只加 `@CrossOrigin` 而没有在安全链上启用 `http.cors()`，预检会先被认证拦下返回 401，浏览器控制台却只报 CORS 错误，很容易查错方向。

**CorsConfigurationSource 怎么配。** 注册一个 `UrlBasedCorsConfigurationSource` Bean，为 `/api/**` 绑定 `CorsConfiguration`：来源列表从配置读，不写死；需要 Cookie 会话时 `setAllowCredentials(true)`；用 `setMaxAge` 缓存预检结果。生产环境的白名单不要用 `*`，多环境用 `@ConfigurationProperties` 绑定。

**CSRF 什么时候开、什么时候关。** Spring Security 默认开启，因为默认认证依赖 Session Cookie；攻击者从别的站点提交表单，浏览器会自动带上 Cookie。开启后每个非安全请求都要带 token，默认存 `HttpSession`；前后端分离可以用 `CookieCsrfTokenRepository.withHttpOnlyFalse()` 让前端从 `XSRF-TOKEN` Cookie 读出，再放进 `X-XSRF-TOKEN` 头。关闭 CSRF 只在「请求不依赖浏览器自动携带的凭据」时才安全，例如 `Authorization: Bearer` 头里的 JWT；一旦把 JWT 放进 Cookie，就必须把 CSRF 开回来，因为 Cookie 照样自动发送。

**与相邻机制的差异。** CSRF token 不是权限，它不判断用户是谁，只证明请求来自你自己的页面；CORS 也不是访问控制，它只约束浏览器，用 curl 或服务端直连不受影响，真正的鉴权仍要靠 `authorizeHttpRequests` 和方法级安全。SameSite Cookie 是浏览器层的补充：`Lax` 默认拦截跨站 POST，`Strict` 更严，`None` 必须配合 `Secure` 且需要 HTTPS。

下面这段纯 Java 代码模拟 `CorsConfiguration` 的判定过程，把来源白名单、方法、请求头与凭证限制拆开看：

```java
import java.util.List;
import java.util.Set;

public class CorsPreflightDemo {
    // 对应 CorsConfiguration.setAllowedOrigins 的配置
    private static final Set<String> ALLOWED_ORIGINS = Set.of("http://localhost:5175", "https://app.example.com");
    private static final List<String> ALLOWED_METHODS = List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS");
    private static final List<String> ALLOWED_HEADERS = List.of("authorization", "content-type", "x-xsrf-token");

    static final class Decision {
        final boolean allowed;
        final String detail;

        Decision(boolean allowed, String detail) {
            this.allowed = allowed;
            this.detail = detail;
        }

        public String toString() {
            return (allowed ? "允许" : "拒绝") + "：" + detail;
        }
    }

    static Decision preflight(String origin, String method, String requestedHeaders, boolean credentials) {
        if (origin == null || !ALLOWED_ORIGINS.contains(origin)) {
            return new Decision(false, "来源不在白名单");
        }
        if (!ALLOWED_METHODS.contains(method)) {
            return new Decision(false, "请求方法不允许");
        }
        for (String header : requestedHeaders.toLowerCase().split(",")) {
            if (!header.isBlank() && !ALLOWED_HEADERS.contains(header.trim())) {
                return new Decision(false, "请求头不允许: " + header.trim());
            }
        }
        // 规范要求：允许凭证时不能回显通配符，只能回显具体来源
        if (credentials && ALLOWED_ORIGINS.contains("*")) {
            return new Decision(false, "允许凭证时不允许使用通配符来源");
        }
        return new Decision(true, "回显 Origin=" + origin + "，允许凭证=" + credentials);
    }

    public static void main(String[] args) {
        System.out.println(preflight("http://localhost:5175", "PATCH", "Authorization, X-XSRF-TOKEN", true));
        System.out.println(preflight("https://evil.example.net", "GET", "", true));
        System.out.println(preflight("https://app.example.com", "GET", "x-custom", false));
    }
}
```

## 追问与加分点

- **为什么 `Allow-Origin: *` 和带凭证不能共存**：规范规定凭证请求必须回显具体来源，`*` 会被浏览器当成「未授权」，表现为服务端明明返回了头，脚本依然拿不到响应。
- **预检为什么会被 401**：OPTIONS 预检不携带 Cookie 和 Authorization，如果安全链把它当普通请求，就会先被认证拦下；正确做法是启用 `http.cors()` 让 `CorsFilter` 前置，或显式对 OPTIONS 放行。
- **CSRF token 放哪里**：表单放隐藏字段，AJAX 放请求头；token 要随会话更新，不要缓存到静态 HTML 里，否则等于公开。
- **网关做了 CORS，后端还要不要做**：要。网关加响应头，但预检是否放行、异常响应是否也带跨域头，仍需后端确认，否则会出现「正常请求能通、一报错就变成 CORS error」。
- **SameSite=None 的代价**：必须 HTTPS 且带 Secure，第三方 Cookie 还被浏览器持续收紧，跨站嵌入场景要提前评估替代方案。
- **纯 JWT 前后端分离到底关不关 CSRF**：令牌放 Authorization 头就关，放 Cookie 就开，没有中间态。

## 别踩的坑

- **现象**：浏览器报「No 'Access-Control-Allow-Origin' header」，但 curl 直接请求返回 200。**原因**：curl 不受同源策略约束，看不到预检失败，真正原因是 OPTIONS 被安全链拦了。**修法**：启用 `http.cors()` 或对 OPTIONS 显式 permitAll，再用 DevTools 看预检请求的状态码。
- **现象**：配了 `setAllowCredentials(true)` 又写 `allowedOrigins("*")`，启动即报错或响应头不生效。**原因**：规范禁止凭证请求使用通配符。**修法**：改成具体来源列表，仅在受控场景使用 `allowedOriginPatterns` 并立即收紧。
- **现象**：前端加上 `Authorization` 头后所有接口失败，后端日志里没有请求记录。**原因**：自定义头触发预检，预检没通过。**修法**：确认 `CorsFilter` 在最前、`Access-Control-Allow-Headers` 包含 Authorization，并让 OPTIONS 免认证。
- **现象**：JWT 放进 Cookie 后仍关着 CSRF，出现伪造请求。**原因**：Cookie 会自动携带，关闭 CSRF 的前提已经不存在。**修法**：改回 `CookieCsrfTokenRepository` 让前端回传 token，或继续用 Authorization 头携带令牌。
- **现象**：`SameSite=None` 的 Cookie 在部分浏览器里被直接丢弃。**原因**：没有同时设置 Secure，或页面不是 HTTPS。**修法**：生产强制 HTTPS，Cookie 加 Secure，会话 Cookie 再加 HttpOnly。
- **现象**：以为关了 CSRF 就安全了，结果仍被 XSS 或会话固定攻击。**原因**：CSRF 只解决一类问题，不能替代输入转义与令牌管理。**修法**：分层防护，CORS 白名单、CSRF token、SameSite、CSP 与输入转义一起上。