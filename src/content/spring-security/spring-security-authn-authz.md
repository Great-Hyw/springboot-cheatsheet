---
id: spring-security-authn-authz
topic: spring-security
title: 认证与授权：谁在验身份、谁在判权限
level: 进阶
readingMinutes: 8
summary: 拆开 AuthenticationManager、AuthenticationProvider、UserDetailsService 的职责，讲清授权规则与 ROLE_ 前缀、方法级注解的使用边界。
tags: [认证, 授权, UserDetailsService, 方法安全]
sources:
  - https://docs.spring.io/spring-security/reference/6.5/servlet/authentication/architecture.html
  - https://docs.spring.io/spring-security/reference/6.5/servlet/authorization/authorize-http-requests.html
  - https://docs.spring.io/spring-security/reference/6.5/servlet/authorization/method-security.html
related: [spring-security/spring-security-filter-chain, spring-security/spring-security-jwt, project/project-auth]
---

## 一句话答案

认证回答「你是谁」：`AuthenticationManager` 把认证请求交给某个 `AuthenticationProvider`（常见是 `DaoAuthenticationProvider`），Provider 用 `UserDetailsService` 查用户、用 `PasswordEncoder` 校验密码，成功后产出带权限的 `Authentication` 放进 SecurityContext。授权回答「你能做什么」：URL 级靠 `authorizeHttpRequests` 规则，方法级靠 `@PreAuthorize` 这类注解。记住 `hasRole` 会自动加 `ROLE_` 前缀，`hasAuthority` 不会。

## 展开讲

**认证链路。** `AuthenticationManager` 是入口，默认实现 `ProviderManager`，它遍历 provider，谁能处理这个 Authentication 类型就交给谁。`DaoAuthenticationProvider` 依赖 `UserDetailsService` 和 `PasswordEncoder`：UserDetailsService 只负责按用户名加载 UserDetails（用户名、密码哈希、权限、是否锁定或过期），密码比对由 Provider 完成，所以别把校验逻辑塞进 UserDetailsService。

**认证在源码里的时序**（以数据库用户加 BCrypt 为例）：

1. 登录过滤器把用户名、密码包装成未认证的 `UsernamePasswordAuthenticationToken`，交给 `AuthenticationManager`。
2. `ProviderManager.authenticate` 遍历已注册的 provider，用 `supports()` 挑出 `DaoAuthenticationProvider`。
3. 父类 `AbstractUserDetailsAuthenticationProvider.authenticate` 调 `retrieveUser()`，最终走到 `UserDetailsService.loadUserByUsername`。
4. 拿到 UserDetails 后先做 `preAuthenticationChecks`（锁定、过期、启用状态），再执行 `additionalAuthenticationChecks`，用 `PasswordEncoder.matches` 比对密码。
5. `createSuccessAuthentication` 把 authorities 回填进 Authentication，并标记为已认证。
6. `SecurityContextHolderStrategy.setContext` 写入线程上下文；要跨请求保持登录态时，还得调 `SecurityContextRepository.saveContext` 显式保存。

**Provider 和 UserDetailsService 的分工。** Provider 决定「怎么认证」，UserDetailsService 决定「用户从哪来」。想接数据库就换 UserDetailsService 实现；想加短信验证码、LDAP，就新增自定义 AuthenticationProvider，而不是硬改 UserDetailsService。密码编码用 BCrypt 或 Argon2，不要自己搓哈希。

**授权链路。** URL 级在 `authorizeHttpRequests` 里按声明顺序匹配，先写的先赢，所以精确规则放前面，兜底规则放最后。`hasRole("ADMIN")` 默认会转成 `ROLE_ADMIN` 去比较；`hasAuthority("ROLE_ADMIN")` 才是不加前缀的直接匹配。方法级用 `@EnableMethodSecurity` 开启，`@PreAuthorize` 在方法执行前检查，`@PostAuthorize` 可以拿到返回值做判断，老注解 `@Secured` 表达力更弱。

**与相邻机制的差异。** URL 级授权最终由 `AuthorizationFilter` 调 `AuthorizationManager.check` 完成；方法级是由 `AuthorizationManagerBeforeMethodInterceptor` 在 AOP 代理里调用同一套 `AuthorizationManager`，所以规则模型一致，区别是方法级能拿到参数、返回值，适合做资源归属判断。OAuth2 资源服务器则不走这条链路：它不查 UserDetailsService，由 `JwtAuthenticationProvider` 验完令牌直接构造 Authentication。

下面这段纯 Java 模拟 Provider 加 UserDetailsService 的认证过程：

```java
import java.util.List;
import java.util.Map;

public class AuthnDemo {
    static class UserDetails {
        final String username;
        final String passwordHash;
        final List<String> authorities;

        UserDetails(String username, String passwordHash, List<String> authorities) {
            this.username = username;
            this.passwordHash = passwordHash;
            this.authorities = authorities;
        }
    }

    interface UserDetailsService {
        UserDetails loadUserByUsername(String username);
    }

    interface PasswordEncoder {
        boolean matches(String raw, String encoded);
    }

    static class InMemoryUserDetailsService implements UserDetailsService {
        private final Map<String, UserDetails> users;

        InMemoryUserDetailsService(Map<String, UserDetails> users) {
            this.users = users;
        }

        public UserDetails loadUserByUsername(String username) {
            return users.get(username);
        }
    }

    static class InternalAuthenticationServiceException extends RuntimeException {
        InternalAuthenticationServiceException(String message) {
            super(message);
        }
    }

    static class BadCredentialsException extends RuntimeException {
        BadCredentialsException(String message) {
            super(message);
        }
    }

    static class DaoAuthenticationProvider {
        private final UserDetailsService userDetailsService;
        private final PasswordEncoder passwordEncoder;

        DaoAuthenticationProvider(UserDetailsService userDetailsService, PasswordEncoder passwordEncoder) {
            this.userDetailsService = userDetailsService;
            this.passwordEncoder = passwordEncoder;
        }

        List<String> authenticate(String username, String rawPassword) {
            UserDetails user = userDetailsService.loadUserByUsername(username);
            if (user == null) {
                throw new InternalAuthenticationServiceException(
                        "UserDetailsService returned null, which is an interface contract violation");
            }
            if (!passwordEncoder.matches(rawPassword, user.passwordHash)) {
                throw new BadCredentialsException("Bad credentials");
            }
            return user.authorities;
        }
    }

    public static void main(String[] args) {
        UserDetails admin = new UserDetails("alice", "bcrypt-hash", List.of("ROLE_ADMIN"));
        UserDetailsService service = new InMemoryUserDetailsService(Map.of("alice", admin));
        PasswordEncoder encoder = (raw, encoded) -> raw.equals("secret");
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider(service, encoder);
        List<String> authorities = provider.authenticate("alice", "secret");
        System.out.println("认证成功，权限: " + authorities);
        System.out.println("hasRole('ADMIN') 匹配: " + authorities.contains("ROLE_ADMIN"));
        System.out.println("hasAuthority('ADMIN') 匹配: " + authorities.contains("ADMIN"));
    }
}
```

最后两行输出很关键：`hasRole('ADMIN')` 之所以匹配，是因为 Spring Security 会把角色名加上默认前缀 `ROLE_` 再比较；`hasAuthority('ADMIN')` 原样比较，所以是 false。这个前缀差异是最高频的配置错误来源。

## 追问与加分点

- **认证失败为什么看起来都是 BadCredentialsException**：`loadUserByUsername` 主动抛出的 `UsernameNotFoundException` 会被 `DaoAuthenticationProvider` 默认隐藏（`hideUserNotFoundExceptions`），改抛 `BadCredentialsException`，再交给 `ExceptionTranslationFilter` 转成 401，这样不会向用户暴露「用户不存在」和「密码错误」的区别。
- **UserDetailsService 返回 null 会怎样**：接口契约要求返回非 null，违约返回 null 时 `DaoAuthenticationProvider` 抛的是 `InternalAuthenticationServiceException`（消息为 interface contract violation），不是 `UsernameNotFoundException`——前者说明认证服务自身有问题，后者才表示用户不存在，排查方向完全不同。
- **同时支持密码和短信登录**：加一个 AuthenticationProvider，或者按请求类型选择不同 AuthenticationManager，别塞进一个 Provider 里判断。
- **方法级安全能用在 Controller 吗**：能，但 URL 规则已覆盖时没必要重复；Controller 更适合放涉及资源归属的细粒度判断。
- **表达式里能调 Bean 吗**：能，`@PreAuthorize("@authz.canEdit(#id)")` 常用来做资源级鉴权。
- **内存用户换数据库用户**：换 UserDetailsService 实现即可，其余链路不动。

## 别踩的坑

- **现象**：给 admin 用户配了 `hasRole("ROLE_ADMIN")`，访问一直 403。**原因**：`hasRole` 会无条件再补一个 `ROLE_` 前缀，实际比较的是 `ROLE_ROLE_ADMIN`。**修法**：`hasRole("ADMIN")`，或者统一改用 `hasAuthority("ROLE_ADMIN")`。
- **现象**：加了新规则却不生效，所有请求都能匿名访问。**原因**：规则按声明顺序匹配，`anyRequest().permitAll()` 写在了前面。**修法**：精确规则放前、兜底规则放最后，改完用 `/actuator/...` 或日志确认命中的是哪条链。
- **现象**：接口被隐藏入口调用后越权。**原因**：只做了 URL 级授权，服务层方法本身没有校验。**修法**：敏感方法补 `@PreAuthorize`，资源归属用 `@PreAuthorize("@authz.canEdit(#id)")` 这类表达式。
- **现象**：认证失败时日志只看到 `InternalAuthenticationServiceException`，定位不到用户。**原因**：在 UserDetailsService 里抛了自定义异常，被包装成「认证服务故障」。**修法**：用户不存在就返回 null 或抛 `UsernameNotFoundException`，其余异常照原样向上抛并记日志。
- **现象**：数据库里能看到明文密码。**原因**：编码器配成了 `NoOpPasswordEncoder`，或者用了自己写的弱哈希。**修法**：统一用 `BCryptPasswordEncoder` 或 `Argon2PasswordEncoder`，历史数据迁移时用 `DelegatingPasswordEncoder` 兜底。
- **现象**：`@PreAuthorize` 写了但完全不起作用。**原因**：没加 `@EnableMethodSecurity`，注解不会被代理拦截。**修法**：在配置类开注解，同时确认调用方是通过代理进来的，不是同类内部自调用。