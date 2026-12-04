---
id: spring-security-jwt
topic: spring-security
title: JWT：无状态登录与刷新令牌
level: 进阶
readingMinutes: 9
summary: 讲清 JWT 的签名与过期校验、资源服务器如何用 JwtDecoder 验令牌、刷新与黑名单怎么做，以及哪些信息不该放进令牌。
tags: [JWT, 资源服务器, 令牌校验, 无状态]
sources:
  - https://docs.spring.io/spring-security/reference/6.5/servlet/oauth2/resource-server/jwt.html
  - https://docs.spring.io/spring-security/reference/6.5/servlet/authentication/session-management.html
  - https://docs.spring.io/spring-authorization-server/reference/1.5/protocol-endpoints.html
related: [spring-security/spring-security-oauth2, spring-security/spring-security-filter-chain, project/project-auth]
---

## 一句话答案

JWT 是用密钥签名过的自包含令牌：资源服务器验证签名，再检查 exp、nbf、iss 这些声明，全部通过就确定了「这个请求是谁」，不需要查会话。Spring Security 的资源服务器用 `JwtDecoder`（默认基于 Nimbus）做校验，把 scope 映射成带 `SCOPE_` 前缀的权限，principal 是 `Jwt` 对象、名字取 sub。签名和过期是它唯一的防伪手段，退出登录和主动失效必须自己补。

## 配置清单

JWT 本身不是 Boot 的配置项，资源服务器的校验参数走 `spring.security.oauth2.resourceserver.jwt.*`，签发侧则通常把密钥和有效期做成自定义前缀：

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `spring.security.oauth2.resourceserver.jwt.issuer-uri` | 无 | 指定签发者并自动发现 JWK 集 | 最省事，启动时会访问授权服务器元数据 |
| `spring.security.oauth2.resourceserver.jwt.jwk-set-uri` | 无 | 直接指定 JWK 集地址 | 适合访问不到 issuer 元数据的环境 |
| `spring.security.oauth2.resourceserver.jwt.public-key-location` | 无 | 使用本地公钥文件验签 | 完全不依赖网络，密钥轮换要自己管 |
| `spring.security.oauth2.resourceserver.jwt.audiences` | 空（不校验） | 校验 aud 声明 | 为空时不会检查受众，多系统共用密钥时很危险 |
| `spring.security.oauth2.resourceserver.jwt.jws-algorithms` | RS256 | 允许的签名算法 | 换算法时这里不改会一直验签失败 |
| `spring.security.oauth2.resourceserver.jwt.principal-claim-name` | sub | principal 名字用哪个 claim | 想让 principal 变成自定义用户 ID 时改这里 |
| `jwt.secret` | 无（自定义前缀） | 业务配置：签名密钥 | 生产放密钥管理，不要写进仓库 |
| `jwt.expiration` | 无（自定义前缀） | 业务配置：access token 有效秒数 | 短过期配合 refresh token 才能兜住撤销 |
| `@EnableMethodSecurity` | 无 | 开启方法级校验 | 配合 SCOPE_ 权限点使用 |
| `SessionCreationPolicy.STATELESS` | 无 | 会话策略：不创建 session | 无状态链的必备项，否则会白建 session |

## 用法与示例

### 无状态资源服务器的最小链

资源服务器的职责只有一件：从 `Authorization: Bearer` 头取令牌、验证、把 Authentication 放进上下文。配置上只需要打开 `oauth2ResourceServer`，再把会话策略改成无状态，否则框架会默认创建 session，白白多一层状态。

```java
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class ResourceServerConfig {

    @Bean
    public SecurityFilterChain apiChain(HttpSecurity http) throws Exception {
        http.authorizeHttpRequests(auth -> auth
                        // 健康检查这类探针接口不需要令牌
                        .requestMatchers("/actuator/health").permitAll()
                        // 其余接口都要求已认证，权限判断交给 SCOPE_ 或方法注解
                        .anyRequest().authenticated())
                // 开启 Bearer 令牌解析，内部会注册 BearerTokenAuthenticationFilter
                .oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> {
                }))
                // 不创建 session，每个请求都靠令牌重建上下文
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS));
        return http.build();
    }
}
```

### 把自定义角色 claim 映射成权限

默认映射只认 scope 声明，而很多团队把角色写在 `roles` claim 里。这时提供一个 `JwtAuthenticationConverter`，让 `JwtGrantedAuthoritiesConverter` 改读哪个 claim、加什么前缀，`@PreAuthorize` 才能按角色判断。

```java
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;

@Configuration
public class JwtConverterConfig {

    @Bean
    public JwtAuthenticationConverter jwtAuthenticationConverter() {
        JwtGrantedAuthoritiesConverter authoritiesConverter = new JwtGrantedAuthoritiesConverter();
        // 改读令牌里的 roles 声明，而不是默认的 scope
        authoritiesConverter.setAuthoritiesClaimName("roles");
        // 前缀补上 ROLE_，之后 hasRole('ADMIN') 才能匹配
        authoritiesConverter.setAuthorityPrefix("ROLE_");
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(authoritiesConverter);
        return converter;
    }
}
```

### 自己写过滤器校验令牌

不用 `oauth2ResourceServer` 而手工验令牌的场景通常出现在网关或极简服务里，原理就是写一个 `OncePerRequestFilter`：取 Bearer 头、用 `JwtDecoder` 解码、把 `JwtAuthenticationToken` 写进上下文。链路要配成无状态，而且解码失败必须中止请求，不能放行成匿名。

```java
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

public class JwtAuthFilter extends OncePerRequestFilter {

    private final JwtDecoder jwtDecoder;

    // 角色映射交给转换器，默认按 scope 声明生成 SCOPE_ 前缀的权限
    private final JwtGrantedAuthoritiesConverter authoritiesConverter = new JwtGrantedAuthoritiesConverter();

    public JwtAuthFilter(JwtDecoder jwtDecoder) {
        this.jwtDecoder = jwtDecoder;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        // 没有 Bearer 头就交给后面的链处理，匿名访问由授权规则兜底
        if (header == null || !header.startsWith("Bearer ")) {
            chain.doFilter(request, response);
            return;
        }
        try {
            // decode 内部会验签名、exp、nbf 和 iss，任何一项失败都会抛 JwtException
            Jwt jwt = jwtDecoder.decode(header.substring(7));
            SecurityContext context = SecurityContextHolder.createEmptyContext();
            // Jwt 本身不是 Authentication，要自己转出权限再装进上下文
            context.setAuthentication(new JwtAuthenticationToken(jwt, authoritiesConverter.convert(jwt)));
            SecurityContextHolder.setContext(context);
        } catch (RuntimeException ex) {
            // 令牌非法要直接回 401，绝不能吞掉异常继续放行
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            return;
        }
        chain.doFilter(request, response);
    }
}
```

### 用 JwtDecoder 补 aud 校验

默认的 `JwtDecoder` 只校验签名、时间戳和 issuer，不校验 audience。多系统共用一套签发密钥时，必须加一个 `OAuth2TokenValidator`，否则别的系统签出来的令牌在你这里也能用。

```java
import java.util.List;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.JwtClaimNames;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

@Configuration
public class JwtDecoderConfig {

    @Bean
    public JwtDecoder jwtDecoder() {
        // 从 JWK 集构建解码器，公钥由授权服务器提供并自动缓存
        NimbusJwtDecoder decoder = NimbusJwtDecoder
                .withJwkSetUri("https://auth.example.com/oauth2/jwks")
                .build();
        // 默认校验器只认签名、exp、nbf，iss 要在 createDefaultWithIssuer 里显式给
        var defaultValidator = JwtValidators.createDefaultWithIssuer("https://auth.example.com");
        // 追加 aud 校验，audiences 不含本服务名就判为无效令牌
        var audienceValidator = new JwtClaimValidator<List<String>>(
                JwtClaimNames.AUD, aud -> aud != null && aud.contains("order-service"));
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(defaultValidator, audienceValidator));
        return decoder;
    }
}
```

### 签发令牌：用 JwtEncoder 而不是手拼字符串

签发端用 `JwtEncoder` 把 claims 和签名算法交给框架处理。声明里只放 sub、角色、过期时间这类非敏感信息，payload 只是 Base64URL 编码，任何人解开都能看到内容。

```java
import java.time.Instant;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

import com.nimbusds.jose.jwk.source.ImmutableSecret;

import java.nio.charset.StandardCharsets;

@Configuration
public class JwtIssueConfig {

    @Bean
    public JwtEncoder jwtEncoder(@Value("${jwt.secret}") String secret) {
        // HS256 用对称密钥，长度至少 256 位；多服务验签时改用 RSA 私钥更安全
        return new NimbusJwtEncoder(new ImmutableSecret<>(secret.getBytes(StandardCharsets.UTF_8)));
    }

    @Bean
    public TokenService tokenService(JwtEncoder jwtEncoder,
                                     @Value("${jwt.expiration}") long expiration) {
        return new TokenService(jwtEncoder, expiration);
    }
}

class TokenService {

    private final JwtEncoder jwtEncoder;
    private final long expiration;

    TokenService(JwtEncoder jwtEncoder, long expiration) {
        this.jwtEncoder = jwtEncoder;
        this.expiration = expiration;
    }

    public String issue(String username, List<String> roles) {
        Instant now = Instant.now();
        // 只放身份、角色、有效期这类非敏感声明，手机号身份证别放进来
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .subject(username)
                .issuer("https://auth.example.com")
                .issuedAt(now)
                .expiresAt(now.plusSeconds(expiration))
                .claim("roles", roles)
                .build();
        // 签名算法要和密钥类型匹配，HS256 对应 MacAlgorithm
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return jwtEncoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }
}
```

### 资源服务器的配置文件

校验相关的参数都在 `spring.security.oauth2.resourceserver.jwt` 下，签发侧的密钥与有效期是自定义配置，用 `@Value` 或 `@ConfigurationProperties` 读取即可。生产环境里密钥从环境变量或密钥管理系统注入，不要留在仓库里。

```yaml
spring:
  security:
    oauth2:
      resourceserver:
        jwt:
          # 指向授权服务器，启动时自动拉取 JWK 集，并校验令牌里的 iss
          issuer-uri: https://auth.example.com
          # 校验 aud，防止别的系统签发的令牌被拿到本服务使用
          audiences: order-service
jwt:
  # 自定义前缀的业务配置，不在 Boot 附录里，由 @Value 或 @ConfigurationProperties 绑定
  secret: ${JWT_SECRET}
  # access token 有效期（秒），短过期配合刷新令牌才能兜住撤销
  expiration: 900
```

## 底层它是干嘛的

资源服务器的校验链路是「取令牌、验签、验声明、建上下文」：`BearerTokenAuthenticationFilter` 从请求头拿到令牌后交给 `JwtAuthenticationProvider`，后者调用 `JwtDecoder.decode`，Nimbus 实现先按 JWK 验证签名，再执行 `JwtValidators` 校验 exp、nbf 和 issuer，最后 `JwtAuthenticationConverter` 把 claim 转成 authorities。任何一步失败都会抛 `JwtException` 的子类，被包装成认证失败，由 `BearerTokenAuthenticationEntryPoint` 返回 401 并带 `WWW-Authenticate` 头。签发侧则相反，把 claims 交给 `JwtEncoder` 用私钥或共享密钥签出三段式字符串，服务端不保存任何状态。

## 追问与加分点

- **JWT 能主动失效吗**：本身不能。常见做法是短有效期加 refresh token，refresh token 存服务端可撤销；必须立即封禁时维护 jti 黑名单，TTL 覆盖到令牌过期时间。
- **为什么不在 JWT 里放权限列表**：权限变更后旧令牌仍带旧权限直到过期，放少量 scope 可以，细粒度权限建议查库或缩短有效期。
- **kid 有什么用**：JWK 集里可能同时存在多个公钥，kid 指定这次该用哪把，是密钥轮换的关键。
- **principal 为什么是 Jwt**：Controller 里可以直接用 `@AuthenticationPrincipal Jwt jwt` 取 sub 和自定义 claim，不用再查库。
- **HS256 和 RS256 怎么选**：单服务自签自验用 HS256 省事；多服务共享验签方时用 RS256，验证方只拿公钥，无法伪造令牌。

## 别踩的坑

- **现象**：抓包解码发现用户手机号、身份证出现在令牌里。**原因**：payload 只是 Base64URL 编码，不是加密。**修法**：只放 sub、角色、scope 这类非敏感声明，敏感数据放服务端按需查。
- **现象**：一个服务被攻破后所有服务都能伪造令牌。**原因**：HS256 共享密钥分发给了所有验证方，拿到密钥就能签发。**修法**：多服务改用 RS256 或 ES256，资源服务器只配置公钥。
- **现象**：令牌能通过校验，但别的系统签发的也能用。**原因**：只配了 `jwk-set-uri`，没有校验 iss 和 aud。**修法**：配 issuer 或注册自定义 `OAuth2TokenValidator` 校验 aud。
- **现象**：封号后旧令牌还能继续访问很久。**原因**：access token 有效期太长且没有撤销机制。**修法**：access token 缩短到分钟级，配 refresh token，必要时加 jti 黑名单。
- **现象**：令牌放在 localStorage，XSS 一次就被全部拿走。**原因**：前端把令牌暴露给了任意脚本。**修法**：放 HttpOnly、Secure、SameSite 的 Cookie，或至少做 CSP 与输入转义。