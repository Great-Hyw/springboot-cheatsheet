---
id: spring-security-jwt
topic: spring-security
title: JWT 认证：签发、校验与失效
level: 进阶
readingMinutes: 8
summary: 讲清 JWT 的签名与过期校验、资源服务器如何用 JwtDecoder 验令牌、刷新与黑名单的做法，以及哪些信息不该放进令牌。
tags: [JWT, 资源服务器, 令牌校验]
sources:
  - https://docs.spring.io/spring-security/reference/6.5/servlet/oauth2/resource-server/jwt.html
  - https://docs.spring.io/spring-security/reference/6.5/servlet/authentication/session-management.html
  - https://docs.spring.io/spring-authorization-server/reference/1.5/protocol-endpoints.html
related: [spring-security/spring-security-oauth2, project/project-auth, spring-mvc/spring-mvc-request-flow]
---

## 一句话答案

JWT 是一个用密钥签名过的自包含令牌：资源服务器验证签名，再检查 exp、nbf、iss 这些声明，全部通过就确定了「这个请求是谁」，不需要查会话。Spring Security 的资源服务器用 JwtDecoder（默认基于 Nimbus）做校验，把 scope 映射成带 `SCOPE_` 前缀的权限，principal 是 Jwt 对象、名字取 sub。签名和过期是它唯一的防伪手段，退出登录和主动失效必须自己补。

## 展开讲

**结构。** header、payload、signature 三段 Base64URL。payload 是明文可读的 JSON，别把手机号、身份证、密码放进去；签名只保证内容没被改，不保证内容保密。用 RS256、ES256 这类非对称算法时，资源服务器只需要公钥（JWK 集），授权服务器用私钥签名，密钥轮换也方便；HS256 共享密钥简单，但每个验证方都能签发，多服务场景慎用。

**校验什么。** 官方文档说得很清楚：验证签名（JWK 集）、exp 和 nbf 时间戳、iss 签发者。Spring Security 的默认 JwtDecoder 会做这些（iss 校验需要显式配置 issuer），失败时抛 JwtException 的子类，资源服务器返回 401。默认不检查 JOSE 的 typ，也不校验 audience；要加这类检查得自己注册 `OAuth2TokenValidator`（例如 `JwtClaimValidator`）。scope 映射成 `SCOPE_` 前缀的 authority，所以 `hasAuthority("SCOPE_read")` 才匹配，`hasRole` 那套前缀在这里不适用。

**过滤器在哪。** `BearerTokenAuthenticationFilter` 从 `Authorization: Bearer` 头取令牌，交给 `JwtAuthenticationProvider`（JwtDecoder 加 JwtAuthenticationConverter）产出 Authentication 并放进 SecurityContext。整条链应配成无状态，否则默认会建 session，白白多一层状态。

**资源服务器校验令牌的时序：**

1. `BearerTokenAuthenticationFilter` 从 `Authorization: Bearer ` 头取出令牌，包装成 `BearerTokenAuthenticationToken` 交给 `AuthenticationManager`。
2. `ProviderManager` 命中 `JwtAuthenticationProvider`，调用 `JwtDecoder.decode(token)`。
3. `NimbusJwtDecoder` 先验签名（对称密钥用 `withSecretKey`，非对称用 `withPublicKey` 或 `withJwkSetUri`），再执行 `JwtValidators.createDefaultWithIssuer(issuer)`，默认校验 exp、nbf 和 iss。
4. 校验通过后，`JwtAuthenticationConverter` 把 scope 映射成带 `SCOPE_` 前缀的 authorities，principal 是 `Jwt`。
5. 任一步失败都抛 `JwtException` 的子类，被包装成 `InvalidBearerTokenException`，由 `ExceptionTranslationFilter` 交给 `BearerTokenAuthenticationEntryPoint` 返回 401，并附带 `WWW-Authenticate` 响应头。

**与 session、透明令牌的差异。** Session 认证靠服务端存储和 JSESSIONID，能随时踢人；JWT 自包含，校验不查库、水平扩展容易，但撤销困难。和不透明令牌比，JWT 本地验签省掉一次网络调用，代价是体积大、无法即时失效；确实需要强撤销时，用令牌自省或者「短过期 + 刷新令牌」组合。

下面的纯 Java 代码手工实现 HS256 的签发与校验，把签名、过期、篡改检测拆开看：

```java
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public class JwtDemo {
    static String sign(String headerAndPayload, String secret) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString(mac.doFinal(headerAndPayload.getBytes(StandardCharsets.UTF_8)));
    }

    static String issue(String subject, long expiresAt, String secret) throws Exception {
        Base64.Encoder encoder = Base64.getUrlEncoder().withoutPadding();
        String header = encoder.encodeToString("{\"alg\":\"HS256\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8));
        String payload = encoder.encodeToString(
                ("{\"sub\":\"" + subject + "\",\"exp\":" + expiresAt + "}").getBytes(StandardCharsets.UTF_8));
        String content = header + "." + payload;
        return content + "." + sign(content, secret);
    }

    static boolean verify(String token, String secret) throws Exception {
        String[] parts = token.split("\\.");
        if (parts.length != 3) {
            return false;
        }
        String content = parts[0] + "." + parts[1];
        if (!sign(content, secret).equals(parts[2])) {
            System.out.println("签名不匹配");
            return false;
        }
        String payload = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8);
        long exp = Long.parseLong(payload.replaceAll(".*\"exp\":(\\d+).*", "$1"));
        if (Instant.now().getEpochSecond() > exp) {
            System.out.println("令牌已过期");
            return false;
        }
        return true;
    }

    public static void main(String[] args) throws Exception {
        String secret = "dev-secret";
        String token = issue("alice", Instant.now().getEpochSecond() + 60, secret);
        System.out.println("合法令牌: " + verify(token, secret));
        System.out.println("换密钥: " + verify(token, "other-secret"));
        String expired = issue("alice", Instant.now().getEpochSecond() - 1, secret);
        System.out.println("过期令牌: " + verify(expired, secret));
    }
}
```

**刷新与失效。** JWT 天生无状态，没法撤销单个令牌。常见做法是短过期加 refresh token：refresh token 有独立生命周期、存在服务端、可撤销，换新 access token 时校验它是否仍然有效；授权服务器的令牌端点通常也提供 `refresh_token` 授权类型。主动登出或封号要么维护黑名单（存 jti 或令牌哈希，TTL 覆盖到过期时间），要么用版本号、密钥轮换让旧令牌整体失效。黑名单等于把状态又带回来了，只适合少量、短窗口的场景。

## 追问与加分点

- **为什么不在 JWT 里放权限列表**：权限变更后旧令牌仍带旧权限直到过期；放少量 scope 可以，细粒度权限建议查库或缩短过期时间。
- **exp 和 nbf 的时钟偏差**：默认允许一定 clock skew，多机器部署要校时。
- **kid 有什么用**：JWK 集里可能有多个公钥，kid 指定用哪个，支持密钥轮换。
- **principal 为什么是 Jwt**：Controller 里可以直接 `@AuthenticationPrincipal Jwt jwt` 取 sub 和 claims。
- **SupplierJwtDecoder 解决什么**：延迟到首次请求才拉取 JWK，避免启动时强依赖授权服务器可用。
- **注销要不要服务端参与**：无状态 JWT 下客户端删掉令牌即可，但服务端拦不住已泄露令牌，敏感操作要二次校验。

## 别踩的坑

- **现象**：抓包或解码后发现用户隐私出现在令牌里。**原因**：payload 只是 Base64URL 编码，不是加密。**修法**：只放 sub、角色、scope 这类非敏感声明，敏感数据放服务端按需查。
- **现象**：一个服务被攻破后，所有服务都能伪造令牌。**原因**：HS256 共享密钥分发给了所有验证方，验证方天然能签发。**修法**：多服务用 RS256/ES256，资源服务器只拿公钥。
- **现象**：只在网关验了 JWT，内部接口被绕过。**原因**：内网请求可能来自横向移动，网关之外的服务不设防。**修法**：关键服务保留资源服务器配置，至少做签名与 issuer 校验。
- **现象**：封号后旧令牌还能用很久。**原因**：access token 过期时间太长，又没有撤销机制。**修法**：access token 缩短到分钟级，配 refresh token；必须立即失效时加 jti 黑名单。
- **现象**：黑名单表越来越大，还泄露了令牌。**原因**：存了令牌原文，且 TTL 没跟过期时间对齐。**修法**：存 jti 或哈希，TTL 设置到令牌过期即自动清理。
- **现象**：令牌放在 localStorage 被 XSS 一锅端。**原因**：前端把令牌暴露给了任意脚本。**修法**：敏感场景把令牌放 HttpOnly、Secure、SameSite 的 Cookie，或至少做 CSP 与输入转义。