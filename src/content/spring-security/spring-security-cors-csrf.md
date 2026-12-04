---
id: spring-security-cors-csrf
topic: spring-security
title: CORS 与 CSRF：前后端分离怎么配才安全
level: 进阶
readingMinutes: 8
summary: 讲清预检请求与 CORS 配置、CSRF 何时开启何时关闭、Cookie 的 SameSite 取舍，以及 JWT 场景下怎样配才安全。
tags: [CORS, CSRF, SameSite, 预检]
sources:
  - https://docs.spring.io/spring-security/reference/6.5/servlet/integrations/cors.html
  - https://docs.spring.io/spring-security/reference/6.5/servlet/exploits/csrf.html
  - https://docs.spring.io/spring-security/reference/6.5/servlet/oauth2/resource-server/jwt.html
related: [spring-security/spring-security-filter-chain, project/project-auth, spring-mvc/spring-mvc-interceptor-filter]
---

## 一句话答案

CORS 是浏览器同源策略的一部分：页面里的脚本跨源请求时，浏览器会拦截响应，服务端必须用 `Access-Control-Allow-*` 明确声明放行，预检请求（OPTIONS）要能在认证之前被放行。CSRF 则是利用浏览器会自动携带 Cookie 的特点，诱导已登录用户发出非预期请求。Spring Security 里 CORS 靠 `CorsConfigurationSource` 加 `http.cors()` 配置；CSRF 默认开启，基于 Cookie 或 Session 的应用必须保留，纯 Bearer 令牌且不依赖 Cookie 的无状态 API 才适合关闭。

## 配置清单

CORS 的规则写在 `CorsConfiguration` 对象里，CSRF 的令牌仓库和 Cookie 属性则分散在安全链与 `server.servlet.session.cookie.*` 上：

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `@CrossOrigin` | 无 | 给单个 Controller 或方法声明跨域 | 只声明接口级 CORS，安全链不开 cors 时预检仍会被拦 |
| `CorsConfiguration.allowedOrigins` | 空（拒绝所有跨源） | 允许的来源白名单 | 携带凭证时不能用通配符 |
| `CorsConfiguration.allowedMethods` | 空 | 允许的 HTTP 方法 | 预检按这个列表回 Access-Control-Allow-Methods |
| `CorsConfiguration.allowedHeaders` | 空 | 允许的请求头 | 自定义头不在列表里，预检直接失败 |
| `CorsConfiguration.allowCredentials` | false | 是否允许浏览器携带 Cookie | 置 true 后响应必须回显具体来源 |
| `CorsConfiguration.maxAge` | 1800 | 预检结果缓存秒数 | 改了白名单要等缓存过期才生效 |
| `server.servlet.session.cookie.same-site` | 无（容器默认） | 会话 Cookie 的同站策略 | Lax 拦跨站 POST，None 必须配 Secure |
| `server.servlet.session.cookie.secure` | false | Cookie 只经 HTTPS 传输 | 生产环境必须开启 |
| `server.servlet.session.cookie.http-only` | true | 会话 Cookie 禁止脚本读取 | 降低 XSS 直接偷会话的风险，保持默认即可 |
| `@EnableWebSecurity` | 无 | 开启安全配置 | CORS 与 CSRF 的定制都挂在 SecurityFilterChain 上 |
| `logging.level.org.springframework.security` | INFO | 安全调试日志 | 预检被 401 或 CSRF 被 403 时调到 DEBUG |

## 用法与示例

### 注册全局 CORS 配置

跨域规则要集中管理，注册一个 `CorsConfigurationSource` Bean 再在安全链上开 `http.cors()`，这样 `CorsFilter` 会排在认证之前，预检请求不需要令牌就能通过。来源列表从配置中心读，别写死在代码里。

```java
import java.util.List;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
public class CorsConfig {

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        // 来源白名单从配置读，带凭证时写通配符会被浏览器直接拒绝
        config.setAllowedOrigins(List.of("https://app.example.com"));
        // 预检按这个列表回 Access-Control-Allow-Methods
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        // 自定义头必须在白名单里，否则带 Authorization 的请求卡在预检
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-XSRF-TOKEN"));
        // 需要带 Cookie 时才打开凭证，同时来源不能是通配符
        config.setAllowCredentials(true);
        // 预检结果缓存 30 分钟，减少重复的 OPTIONS 请求
        config.setMaxAge(1800L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        // 只对 API 路径生效，静态资源不需要跨域声明
        source.registerCorsConfiguration("/api/**", config);
        return source;
    }
}
```

### 接口级用 @CrossOrigin 精细控制

只有个别接口需要跨域、其余同源时，用 `@CrossOrigin` 标注最省事。但要注意它只是声明 CORS 规则，请求仍然要走安全链；如果在 Spring Security 里没有启用 `http.cors()`，预检会先被当成未认证请求拦成 401。

```java
import java.util.List;

import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ReportController {

    // 方法级声明只影响这个接口，来源与方法都要写清楚，别图省事写通配符
    @CrossOrigin(origins = "https://app.example.com", methods = {RequestMethod.GET})
    @GetMapping("/api/report")
    public List<String> report() {
        // 业务逻辑不变，跨域处理全部由框架在过滤器层完成
        return reportService.list();
    }
}
```

### 前后端分离但用 Cookie 会话：保留 CSRF

只要认证依赖浏览器自动携带的 Cookie，CSRF 就必须开着。前后端分离的常见做法是用 `CookieCsrfTokenRepository.withHttpOnlyFalse()` 把令牌写进 `XSRF-TOKEN` Cookie，前端读出来放进 `X-XSRF-TOKEN` 请求头，服务端 `CsrfFilter` 负责比对。

```java
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;

@Configuration
public class CsrfConfig {

    @Bean
    public SecurityFilterChain webChain(HttpSecurity http) throws Exception {
        http.authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                .csrf(csrf -> csrf
                        // 令牌写入 XSRF-TOKEN Cookie；withHttpOnlyFalse 允许前端脚本读取
                        .csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
                        // SPA 显式用基础处理器，Cookie 里放原始令牌值，前端读出来直接回填请求头
                        .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler()));
        return http.build();
    }
}
```

### 纯令牌 API：关闭 CSRF 的前提

只有当请求完全靠 `Authorization` 头里的 Bearer 令牌、并且链路是无状态时，关闭 CSRF 才安全，因为浏览器不会自动把请求头带上。一旦把令牌放进 Cookie，关闭 CSRF 的前提就消失了，必须打开。

```java
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class StatelessApiConfig {

    @Bean
    public SecurityFilterChain apiChain(HttpSecurity http) throws Exception {
        http.securityMatcher("/api/**")
                .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                // 令牌只走 Authorization 头，浏览器不会自动携带，CSRF 攻击不成立
                .csrf(csrf -> csrf.disable())
                // 必须同时是无状态，残留会话 Cookie 就还有被借用的可能
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS));
        return http.build();
    }
}
```

### Cookie 属性兜底：SameSite 与 Secure

除了应用层校验，浏览器层的 Cookie 属性是最后一道防线：`SameSite=Lax` 能拦住跨站 POST，`Secure` 保证 Cookie 不会走明文 HTTP，`HttpOnly` 让脚本读不到会话 Cookie。Spring Boot 里这三项都可以直接配。

```yaml
server:
  servlet:
    session:
      cookie:
        # Lax 会拦掉跨站 POST，是浏览器普遍接受的默认安全值
        same-site: lax
        # 生产必须开启，否则 Cookie 会随明文请求被截获
        secure: true
        # 脚本读不到会话 Cookie，XSS 也偷不走登录态
        http-only: true
```

## 底层它是干嘛的

CORS 是浏览器执行的同源策略：页面脚本发起跨源请求时，浏览器检查响应里的 `Access-Control-Allow-*` 头是否放行，服务端只负责声明。带自定义头或非简单方法的请求会先发 OPTIONS 预检，Spring Security 的 `CorsFilter` 挂在安全链最前面，命中预检就直接返回 200，不进入认证。CSRF 是另一回事：攻击者不用拿到 Cookie，只靠浏览器自动携带就能冒用身份发请求，所以服务端要用 `CsrfFilter` 校验每个非安全请求带的令牌。两者都只约束浏览器行为，真正的访问控制仍由 `authorizeHttpRequests` 与方法级安全负责。

## 追问与加分点

- **为什么 Allow-Origin 通配符和凭证不能共存**：规范要求凭证请求必须回显具体来源，`*` 会被浏览器当作未授权，现象是服务端返回了头但脚本仍然拿不到响应。
- **预检为什么会被 401**：OPTIONS 不携带 Cookie 和 Authorization，安全链把它当普通请求就会先要求认证；正确做法是启用 `http.cors()` 让过滤器前置。
- **CSRF 令牌放哪里**：表单放隐藏字段，AJAX 放请求头；令牌要随会话更新，不能缓存进静态 HTML。
- **网关做了 CORS 后端还要不要做**：要。预检是否放行、异常响应是否也带跨域头，仍需后端确认，否则会出现正常请求能通、一报错就变 CORS 错误。
- **SameSite=None 的代价**：必须 HTTPS 且带 Secure，第三方 Cookie 还被浏览器持续收紧，跨站嵌入场景要提前评估替代方案。

## 别踩的坑

- **现象**：浏览器报没有 Access-Control-Allow-Origin 头，但 curl 直接请求返回 200。**原因**：curl 不受同源策略约束，看不到预检失败，真正原因是 OPTIONS 被安全链拦了。**修法**：启用 `http.cors()` 让过滤器前置，或用 DevTools 看预检请求的状态码。
- **现象**：配了 `setAllowCredentials(true)` 又写 `allowedOrigins("*")`，启动即报错或响应头不生效。**原因**：规范禁止凭证请求使用通配符来源。**修法**：改成具体来源列表，或改用 permitted 的 origin patterns 并立即收紧。
- **现象**：前端加上 Authorization 头后所有接口失败，后端日志里没有请求记录。**原因**：自定义头触发了预检，预检没通过。**修法**：确认 CorsFilter 在最前、允许头包含 Authorization，并让 OPTIONS 免认证。
- **现象**：JWT 放进 Cookie 后仍关着 CSRF，出现伪造请求。**原因**：Cookie 会自动携带，关闭 CSRF 的前提已经不存在。**修法**：改回 `CookieCsrfTokenRepository` 让前端回传令牌，或继续用 Authorization 头携带。
- **现象**：SameSite=None 的 Cookie 在部分浏览器里被直接丢弃。**原因**：没有同时设置 Secure，或页面不是 HTTPS。**修法**：生产强制 HTTPS，Cookie 加 Secure，会话 Cookie 再加 HttpOnly。