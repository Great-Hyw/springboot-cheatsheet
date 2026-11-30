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
---

## 一句话答案

认证回答「你是谁」：`AuthenticationManager` 把认证请求交给某个 `AuthenticationProvider`（常见是 `DaoAuthenticationProvider`），Provider 用 `UserDetailsService` 查用户、用 `PasswordEncoder` 校验密码，成功后产出带权限的 `Authentication` 放进 SecurityContext。授权回答「你能做什么」：URL 级靠 `authorizeHttpRequests` 规则，方法级靠 `@PreAuthorize` 这类注解。记住 `hasRole` 会自动加 `ROLE_` 前缀，`hasAuthority` 不会。

## 展开讲

**认证链路。** `AuthenticationManager` 是入口，默认实现 `ProviderManager`，它遍历 provider，谁能处理这个 Authentication 类型就交给谁。`DaoAuthenticationProvider` 依赖 `UserDetailsService` 和 `PasswordEncoder`：UserDetailsService 只负责按用户名加载 UserDetails（用户名、密码哈希、权限、是否锁定或过期），密码比对由 Provider 完成，所以别把校验逻辑塞进 UserDetailsService。

**Provider 和 UserDetailsService 的分工。** Provider 决定「怎么认证」，UserDetailsService 决定「用户从哪来」。想接数据库就换 UserDetailsService 实现；想加短信验证码、LDAP，就新增自定义 AuthenticationProvider，而不是硬改 UserDetailsService。密码编码用 BCrypt 或 Argon2，不要自己搓哈希。

**授权链路。** URL 级在 `authorizeHttpRequests` 里按声明顺序匹配，先写的先赢，所以精确规则放前面，兜底规则放最后。`hasRole("ADMIN")` 默认会转成 `ROLE_ADMIN` 去比较；`hasAuthority("ROLE_ADMIN")` 才是不加前缀的直接匹配。方法级用 `@EnableMethodSecurity` 开启，`@PreAuthorize` 在方法执行前检查，`@PostAuthorize` 可以拿到返回值做判断，老注解 `@Secured` 表达力更弱。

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

- `hasRole("ROLE_ADMIN")` 会变成 `ROLE_ROLE_ADMIN`，永远不匹配。
- 规则顺序写反，把 `anyRequest().permitAll()` 放前面，后面所有规则都失效。
- 只做 URL 级授权，忘了服务层方法可能被别的入口调用，敏感操作要用方法级注解兜底。
- 在 UserDetailsService 里抛自定义异常掩盖原始问题，排查认证失败会非常痛苦。
- 密码编码器配成 NoOpPasswordEncoder 上生产，或者用 MD5 加盐自己搓。
- 没开 `@EnableMethodSecurity` 就写 `@PreAuthorize`，注解静默不生效。