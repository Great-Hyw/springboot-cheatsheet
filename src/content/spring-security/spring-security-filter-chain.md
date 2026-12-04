---
id: spring-security-filter-chain
topic: spring-security
title: 安全过滤器链：一次请求的鉴权路径
level: 进阶
readingMinutes: 8
summary: 从 DelegatingFilterProxy 讲到 FilterChainProxy 与 SecurityFilterChain 的匹配，拆开一条请求在安全链里的执行顺序，并说明 Spring Security 6 里 SecurityContext 为什么必须显式保存。
tags: [Spring Security, 过滤器链, SecurityContext]
sources:
  - https://docs.spring.io/spring-security/reference/6.5/servlet/architecture.html
  - https://docs.spring.io/spring-security/reference/6.5/servlet/authorization/authorize-http-requests.html
  - https://docs.spring.io/spring-security/reference/6.5/servlet/authentication/session-management.html
related: [spring-security/spring-security-authn-authz, spring-mvc/spring-mvc-interceptor-filter, project/project-auth]
---

## 一句话答案

请求先进入 Servlet 容器的 Filter 链，`DelegatingFilterProxy` 把调用转交给 Spring 容器里的 `FilterChainProxy`；后者按顺序找出第一个匹配的 `SecurityFilterChain`，在这条链里依次执行认证、授权、异常处理等过滤器，全部放行后才到 Controller。Spring Security 6 里 `SecurityContextHolderFilter` 默认只负责「读」上下文，跨请求保持登录态需要显式保存 SecurityContext。

## 配置清单

安全链的大部分行为由 `HttpSecurity` 的 DSL 决定，真正落在配置文件里的属性并不多，下面这些是最常改动的：

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `spring.security.filter.order` | -100 | 安全过滤器链在 Servlet 链中的顺序 | 数字越小越靠前，会决定它和业务 Filter 的相对位置 |
| `spring.security.filter.dispatcher-types` | [async, error, forward, include, request] | 安全链作用于哪些 DispatcherType | 只保留 request 可避免异步和错误派发被重复鉴权 |
| `spring.security.user.name` | user | 自动配置的内存用户名 | 没有自定义 UserDetailsService 时才生效 |
| `spring.security.user.password` | 空（启动时随机生成） | 默认用户密码 | 不配置会把随机密码打印在启动日志里 |
| `spring.security.user.roles` | 空 | 默认用户的角色列表 | 比较时框架会自动补 ROLE_ 前缀 |
| `@EnableWebSecurity` | 无 | 开启 Web 安全配置 | 自定义多条链时通常配合 @Order 使用 |
| `@Order(1)` | 无 | 指定 SecurityFilterChain Bean 的先后 | 数字小的先参与匹配，排错时先看这个 |
| `addFilterBefore` | 无 | 把自定义过滤器插到链上某个位置 | 相对位置由框架固定，不要自己注册成 Servlet Filter |
| `securityMatcher` | 匹配全部请求 | 限定这条链只处理哪些路径 | 写窄一点，才不会一条链兜住所有请求 |
| `logging.level.org.springframework.security` | INFO | 安全链调试日志 | 排查「规则没生效」时临时调到 DEBUG |

## 用法与示例

### 无状态 API 的最小安全链

Spring Boot 3.5 会自动配置一条匹配全部请求的链，但只要业务需要自定义规则，就应该自己声明 `SecurityFilterChain` Bean，自动配置那条会退让。下面给一个纯 API 项目最常见的写法：公开路径放行，其余都要认证，并且不创建 session。

```java
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class ApiSecurityConfig {

    @Bean
    public SecurityFilterChain apiChain(HttpSecurity http) throws Exception {
        http.authorizeHttpRequests(auth -> auth
                        // 精确规则写在前面，否则会被后面的通配规则抢走匹配
                        .requestMatchers("/api/public/**").permitAll()
                        .anyRequest().authenticated())
                // 不建 session，每个请求的上下文由令牌重新构建
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS));
        return http.build();
    }
}
```

### 自定义过滤器插到链上指定位置

日志埋点、租户识别这类横切逻辑适合写成 `OncePerRequestFilter`，再用 `addFilterBefore` 或 `addFilterAfter` 插入安全链。注意别用 `@Component` 之外的 Servlet 注册方式把过滤器塞进容器，那样它会绕过 `FilterChainProxy`，异常也不经过 `ExceptionTranslationFilter`。

```java
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
public class TraceIdFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        // 每个请求透传一个 traceId，排查时能把安全链日志和业务日志串起来
        String traceId = request.getHeader("X-Trace-Id");
        response.setHeader("X-Trace-Id", traceId == null ? "none" : traceId);
        // 必须调用 chain.doFilter，不调用就等于把请求短路了
        chain.doFilter(request, response);
    }
}

@Configuration
class FilterOrderConfig {

    @Bean
    public SecurityFilterChain chain(HttpSecurity http, TraceIdFilter traceIdFilter) throws Exception {
        // 相对位置交给框架：插在用户名密码过滤器之前，后续过滤器都能拿到 traceId
        http.addFilterBefore(traceIdFilter, UsernamePasswordAuthenticationFilter.class);
        // 插入过滤器不会自动带规则，授权规则仍要单独声明
        http.authorizeHttpRequests(auth -> auth.anyRequest().authenticated());
        return http.build();
    }
}
```

### 多条链按路径拆分

一个应用里管理端和 API 端的安全策略往往不同，用 `securityMatcher` 加 `@Order` 拆成多条链是最干净的做法。匹配是「先命中先用」，所以顺序写错时后一条链永远不会生效，这是最常见的配置事故。

```java
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class MultiChainConfig {

    @Bean
    @Order(1)
    public SecurityFilterChain adminChain(HttpSecurity http) throws Exception {
        // securityMatcher 限定这条链只处理 /admin/**，其余路径直接跳过
        http.securityMatcher("/admin/**")
                .authorizeHttpRequests(auth -> auth.anyRequest().hasRole("ADMIN"))
                // 管理端用表单登录，登录页本身要放行
                .formLogin(form -> form.loginPage("/admin/login").permitAll());
        return http.build();
    }

    @Bean
    @Order(2)
    public SecurityFilterChain apiChain(HttpSecurity http) throws Exception {
        // 兜底链：没被上一条匹配的请求都会落到这里
        http.authorizeHttpRequests(auth -> auth.anyRequest().authenticated());
        return http.build();
    }
}
```

### 登录成功后显式保存 SecurityContext

Spring Security 6 默认用 `SecurityContextHolderFilter`，它只从 `SecurityContextRepository` 读取上下文，不会在请求结束时自动写回；文档明确要求应用显式保存，否则下一个请求又变成匿名。用自定义登录接口时，这一步要自己写。

```java
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

@Configuration
class LoginConfig {

    // AuthenticationManager 不会自动成为 Bean，要从 AuthenticationConfiguration 取出来手动声明
    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
        return configuration.getAuthenticationManager();
    }

    // 仓库同理：声明成 Bean 才能注入，这里用会话仓库承接登录态
    @Bean
    public SecurityContextRepository securityContextRepository() {
        return new HttpSessionSecurityContextRepository();
    }
}

@RestController
public class LoginController {

    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository securityContextRepository;

    // 两个协作对象由上面的配置类提供，构造器注入即可
    public LoginController(AuthenticationManager authenticationManager,
                           SecurityContextRepository securityContextRepository) {
        this.authenticationManager = authenticationManager;
        this.securityContextRepository = securityContextRepository;
    }

    @PostMapping("/login")
    public String login(String username, String password,
                        HttpServletRequest request, HttpServletResponse response) {
        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(username, password));
        // Security 6 只读不写，必须手动把上下文写进仓库，否则下一个请求还是匿名
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        securityContextRepository.saveContext(context, request, response);
        // 会话保存给了后续请求，这里只表示登录动作完成
        return "ok";
    }
}
```

### 用配置文件调安全链的全局参数

链的顺序、DispatcherType 和默认用户都可以直接写在配置里，排查环境差异时比翻代码快。`spring.security.user.*` 提供的默认用户只适合本地调试，上线前必须被真正的 `UserDetailsService` 取代。

```yaml
spring:
  security:
    filter:
      # 安全链在 Servlet 链里的顺序，默认 -100，改成更大的值会让部分业务 Filter 先执行
      order: -100
      # 只处理普通请求，避免 ASYNC 与 ERROR 派发被重复鉴权
      dispatcher-types: request
    # 只有在没有自定义 UserDetailsService 时这组默认用户才生效
    user:
      name: admin
      # 生产必须换成数据库用户，这里仅用于本地起服务
      password: change-me
      roles: ADMIN
```

## 底层它是干嘛的

`FilterChainProxy` 是整条安全链的调度器：它持有多条 `SecurityFilterChain`，用每条链的 `RequestMatcher` 做匹配，命中第一条后就把这条链的过滤器依次执行。它自己不做认证也不做授权，只负责「选链」和「顺序」。`DelegatingFilterProxy` 则是 Servlet 容器与 Spring 容器之间的桥，负责把容器里的调用转给名为 `springSecurityFilterChain` 的 Bean。链上的每个过滤器各管一件事，认证、上下文读写、异常翻译、授权判断依次串联，最后由 `ExceptionTranslationFilter` 把未认证和越权分别翻成 401 与 403。

## 追问与加分点

- **为什么不靠 @Order 排安全过滤器**：链内部的顺序已经由 `HttpSecurity` 编排好，自定义过滤器只能用 `addFilterBefore` 这类方法指定相对位置。
- **SecurityContextHolder 的策略**：默认是 `MODE_THREADLOCAL`；子线程继承要用 `MODE_INHERITABLETHREADLOCAL`，异步任务更推荐 `DelegatingSecurityContextExecutor`。
- **401 和 403 分别是谁返回的**：`ExceptionTranslationFilter` 区分「没认证」和「认证了没权限」，分别交给 `AuthenticationEntryPoint` 和 `AccessDeniedHandler`。
- **多条链时如何确认命中了哪条**：打开 `logging.level.org.springframework.security=DEBUG`，日志里会打印每条链的匹配结果和最终过滤器列表。
- **无状态场景还需要保存上下文吗**：不需要，每个请求靠令牌重建上下文，保存反而会引入状态和串号风险。

## 别踩的坑

- **现象**：自定义 Filter 抛的异常没人接，接口直接 500，401 和 403 的语义也乱了。**原因**：用 `new` 创建或直接注册成 Servlet Filter，绕过了 `FilterChainProxy`。**修法**：注册成 Spring Bean，用 `addFilterBefore` 插进安全链。
- **现象**：登录成功后下一个请求又变成匿名用户。**原因**：Spring Security 6 默认的 `SecurityContextHolderFilter` 只读不写，没有调用 `saveContext`。**修法**：在认证成功处显式调用 `SecurityContextRepository.saveContext`，或改用无状态令牌。
- **现象**：新增的路径规则静默失效，所有请求都走同一条链。**原因**：多条链的 `@Order` 或 `securityMatcher` 写错，前一条链兜住了全部请求。**修法**：链的顺序按精确到宽泛排列，用 DEBUG 日志确认匹配结果。
- **现象**：`@Async` 或线程池里取 `SecurityContextHolder` 得到 null。**原因**：默认策略是线程本地变量，上下文不会传播到新线程。**修法**：用 `DelegatingSecurityContextExecutor` 包装线程池，或显式传递上下文。
- **现象**：设置了 `spring.security.filter.order` 后鉴权行为异常。**原因**：安全链被排到了业务 Filter 之后，业务代码先执行了。**修法**：保持默认的 -100，确实要调整时同时确认业务 Filter 的 order。