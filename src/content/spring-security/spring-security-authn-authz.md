---
id: spring-security-authn-authz
topic: spring-security
title: 认证与授权：谁在验身份、谁在判权限
level: 入门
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

认证回答「你是谁」：`AuthenticationManager` 把认证请求交给某个 `AuthenticationProvider`（常见是 `DaoAuthenticationProvider`），Provider 用 `UserDetailsService` 查用户、用 `PasswordEncoder` 校验密码，成功后产出带权限的 `Authentication` 放进 SecurityContext。授权回答「你能做什么」：URL 级靠 `authorizeHttpRequests` 规则，方法级靠 `@PreAuthorize` 这类注解。记住 `hasRole` 会自动补 `ROLE_` 前缀，`hasAuthority` 不会。

## 配置清单

认证与授权的配置一半在 `HttpSecurity` 的 DSL 里，一半在注解和少量属性上，下面这些是最常出现的：

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `@EnableMethodSecurity` | 无 | 开启方法级安全 | 不开启时 @PreAuthorize 完全不会生效 |
| `@PreAuthorize` | 无 | 方法执行前校验 | 支持 SpEL，可以调用容器里的 Bean |
| `@PostAuthorize` | 无 | 方法返回后校验 | 能拿到返回值，适合判断资源归属 |
| `@Secured` | 无 | 旧的注解式角色校验 | 不支持 SpEL，表达式能力弱 |
| `spring.security.user.name` | user | 自动配置的内存用户名 | 只在没有自定义 UserDetailsService 时生效 |
| `spring.security.user.password` | 空（启动时随机生成） | 默认用户密码 | 不配置会打印随机密码到启动日志 |
| `spring.security.user.roles` | 空 | 默认用户的角色 | 这里不带 ROLE_ 前缀，比较时框架自动补 |
| `@EnableWebSecurity` | 无 | 开启 Web 安全配置 | 声明 SecurityFilterChain 的配置类上常用 |
| `authorizeHttpRequests` | 无 | URL 级授权规则入口 | 规则按声明顺序匹配，先声明先赢 |
| `logging.level.org.springframework.security` | INFO | 安全调试日志 | 排查 401 与 403 时调到 DEBUG |

## 用法与示例

### 用 UserDetailsService 对接数据库用户

`UserDetailsService` 只负责「按用户名加载用户」，密码比对由 `DaoAuthenticationProvider` 用 `PasswordEncoder` 完成，所以不要把校验逻辑塞进这里。返回的 `UserDetails` 至少要有用户名、密码哈希、状态和权限。

```java
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@Configuration
public class UserDetailsConfig {

    @Bean
    public UserDetailsService userDetailsService(JdbcTemplate jdbcTemplate) {
        // 按用户名查一行记录，密码列里存的是 BCrypt 哈希，不是明文
        return username -> jdbcTemplate.queryForObject(
                "select username, password, enabled from sys_user where username = ?",
                (rs, rowNum) -> User.withUsername(rs.getString("username"))
                        .password(rs.getString("password"))
                        .disabled(!rs.getBoolean("enabled"))
                        .authorities("ROLE_USER")
                        .build(),
                username);
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        // BCrypt 自带随机盐，同一个密码每次编码结果都不同，校验只能用 matches
        return new BCryptPasswordEncoder();
    }
}
```

### 自定义 AuthenticationProvider 支持短信登录

想加短信验证码、LDAP 这类认证方式，正确做法是新增一个 `AuthenticationProvider`，而不是把判断塞进 `UserDetailsService`。`ProviderManager` 会遍历所有 Provider，用 `supports()` 决定谁能处理这种认证请求。

```java
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.stereotype.Component;

@Component
public class SmsAuthenticationProvider implements AuthenticationProvider {

    private final UserDetailsService userDetailsService;
    private final SmsCodeService smsCodeService;

    public SmsAuthenticationProvider(UserDetailsService userDetailsService, SmsCodeService smsCodeService) {
        this.userDetailsService = userDetailsService;
        this.smsCodeService = smsCodeService;
    }

    @Override
    public Authentication authenticate(Authentication authentication) {
        SmsAuthenticationToken token = (SmsAuthenticationToken) authentication;
        // 先校验验证码，码错直接抛认证异常，不必再查用户
        if (!smsCodeService.verify(token.getPhone(), token.getCode())) {
            throw new BadCredentialsException("验证码错误或已过期");
        }
        UserDetails user = userDetailsService.loadUserByUsername(token.getPhone());
        // 认证成功后回填权限，并把对象标记为已认证，否则拿到的仍是未认证 token
        return new SmsAuthenticationToken(user, user.getAuthorities());
    }

    @Override
    public boolean supports(Class<?> authentication) {
        // 只有自定义的 token 类型才交给本 Provider，其余继续找下一个
        return SmsAuthenticationToken.class.isAssignableFrom(authentication);
    }
}
```

### 方法级安全注解怎么用

`@EnableMethodSecurity` 打开后，`@PreAuthorize` 会通过 AOP 拦截方法调用，和 URL 规则共用同一套 `AuthorizationManager`。区别是方法级能拿到参数和返回值，更适合做资源归属判断；注意同类内部自调用不走代理，注解不会生效。

```java
import org.springframework.context.annotation.Configuration;
import org.springframework.security.access.prepost.PostAuthorize;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.stereotype.Service;

@Configuration
@EnableMethodSecurity
public class MethodSecurityConfig {
}

@Service
public class OrderService {

    // 用权限点判断，比角色粒度细，且不受 ROLE_ 前缀规则影响
    @PreAuthorize("hasAuthority('order:read')")
    public Order find(long id) {
        return orderRepository.findById(id);
    }

    // 方法返回后再判断归属，只能看自己创建的订单
    @PostAuthorize("returnObject.ownerName == authentication.name")
    public Order findOwn(long id) {
        return orderRepository.findById(id);
    }
}
```

### 用规则顺序表达 URL 级授权

`authorizeHttpRequests` 里的规则是按声明顺序匹配的，第一条命中就结束，所以精确规则要写在前面，`anyRequest()` 这种兜底规则放最后。权限点用 `hasAuthority`，角色用 `hasRole`，混用时先想清楚数据里存的是哪一种。

```java
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Bean
public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
    http.authorizeHttpRequests(auth -> auth
                    // 登录、注册入口必须放行，否则用户永远进不来
                    .requestMatchers("/login", "/register").permitAll()
                    // hasRole('ADMIN') 会自动比较 ROLE_ADMIN，数据库里存 ADMIN 即可
                    .requestMatchers("/admin/**").hasRole("ADMIN")
                    // 用权限点和角色解耦，后续调整角色映射不用改代码
                    .requestMatchers(HttpMethod.GET, "/api/orders/**").hasAuthority("order:read")
                    .anyRequest().authenticated())
            .formLogin(form -> form.permitAll());
    return http.build();
}
```

### 本地调试用的默认用户

没有自定义 `UserDetailsService` 时，Boot 会用 `spring.security.user.*` 生成一个内存用户，适合本地快速联调。一旦应用里出现 UserDetailsService 或 SecurityFilterChain 的自定义 Bean，这组配置就退让，别忘了线上的账号体系归你管。

```yaml
spring:
  security:
    user:
      # 本地调试账号，只在没有自定义 UserDetailsService 时生效
      name: dev
      # 生产环境禁止使用默认密码，这里仅为本地起服务
      password: dev-pass
      # 角色列表不要带 ROLE_ 前缀，框架比较时会自动补
      roles: ADMIN, USER
logging:
  level:
    # 排查 401/403 时打开，日志会打印命中的规则与当前权限
    org.springframework.security: DEBUG
```

## 底层它是干嘛的

认证链路的核心是 `AuthenticationManager`，默认实现 `ProviderManager` 自己不比对密码，而是遍历注册的 Provider，用 `supports()` 挑出能处理当前认证类型的那个。`DaoAuthenticationProvider` 负责最常见的用户名密码认证：它调用 `UserDetailsService` 取回 `UserDetails`，先做锁定与过期检查，再用 `PasswordEncoder.matches` 比对密码，成功后把权限回填进 `Authentication`。授权链路在认证之后运行，URL 级由 `AuthorizationFilter` 调用 `AuthorizationManager`，方法级由 AOP 拦截器调用同一套 `AuthorizationManager`，两者判断模型一致，只是触发时机和可见上下文不同。

## 追问与加分点

- **认证失败为什么总是 BadCredentialsException**：`DaoAuthenticationProvider` 默认开启 `hideUserNotFoundExceptions`，会把「用户不存在」包装成凭据错误，避免被别人枚举账号；排查时看 debug 日志才能分辨。
- **UserDetailsService 返回 null 会怎样**：接口契约要求返回非 null，违约时抛的是 `InternalAuthenticationServiceException`，代表认证服务自身出错，和用户不存在的含义完全不同。
- **hasRole 和 hasAuthority 怎么选**：角色用 `hasRole`（不写 ROLE_ 前缀），权限点用 `hasAuthority`（写完整字符串），一套系统里最好只用一种。
- **数字签名验证为什么不用查库**：资源服务器验 JWT 时走 `JwtAuthenticationProvider`，不查 `UserDetailsService`，权限来自令牌里的 claim。
- **方法级安全的性能代价**：每个方法调用多一次代理与 SpEL 求值，热点方法上大量使用时要确认表达式足够简单。

## 别踩的坑

- **现象**：给 admin 配了 `hasRole("ROLE_ADMIN")`，访问一直 403。**原因**：`hasRole` 会无条件再加 `ROLE_` 前缀，实际比较的是 `ROLE_ROLE_ADMIN`。**修法**：写成 `hasRole("ADMIN")`，或统一改用 `hasAuthority("ROLE_ADMIN")`。
- **现象**：加了新规则却完全不生效，所有请求都能匿名访问。**原因**：规则顺序反了，`anyRequest().permitAll()` 写在了前面。**修法**：精确规则放前、兜底规则放最后，用 DEBUG 日志确认命中的规则。
- **现象**：`@PreAuthorize` 写了但方法照常执行。**原因**：没有 `@EnableMethodSecurity`，或者调用发生在同类内部自调用、绕过了代理。**修法**：开启注解支持，并通过代理对象调用目标方法。
- **现象**：日志里只看到 `InternalAuthenticationServiceException`，定位不到具体用户。**原因**：在 UserDetailsService 里抛了自定义异常。**修法**：用户不存在就抛 `UsernameNotFoundException`，其他异常保留原样并记录日志。
- **现象**：数据库里出现明文密码。**原因**：编码器配成了 `NoOpPasswordEncoder`，或自己实现了弱哈希。**修法**：统一用 `BCryptPasswordEncoder`，历史数据用 `DelegatingPasswordEncoder` 平滑迁移。