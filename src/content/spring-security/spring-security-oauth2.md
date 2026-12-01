---
id: spring-security-oauth2
topic: spring-security
title: OAuth2 四种授权模式怎么选
level: 进阶
readingMinutes: 8
summary: 对比授权码、客户端凭证、密码、隐式四种模式的适用场景，讲清授权码加 PKCE 的流程、资源服务器验 JWT，以及 scope 与角色的区别。
tags: [OAuth2, 授权码, PKCE, 资源服务器]
sources:
  - https://docs.spring.io/spring-security/reference/6.5/servlet/oauth2/index.html
  - https://docs.spring.io/spring-authorization-server/reference/guides/how-to-pkce.html
  - https://docs.spring.io/spring-security/reference/6.5/servlet/oauth2/resource-server/jwt.html
related: [spring-security/spring-security-jwt, project/project-auth, spring-security/spring-security-filter-chain]
---

## 一句话答案

OAuth2 解决的是「第三方应用怎么在拿不到你密码的前提下，获得访问你资源的授权」。四种经典模式里，授权码模式配 PKCE 用于有用户参与的 Web 和移动端，客户端凭证用于服务间没有用户的调用，密码模式只适合高度信任的自有客户端且已不推荐，隐式模式因为令牌会暴露在 URL 里已被废弃。Spring Security 里客户端用 oauth2Login 或 OAuth2AuthorizedClientManager，资源服务器用 JwtDecoder 验令牌，scope 和角色是两套概念。

## 展开讲

**四个角色和授权码流程。** 资源所有者（用户）、客户端（你的应用）、授权服务器、资源服务器。授权码模式里，客户端把用户重定向到授权服务器，用户登录同意后回调带上 code，客户端用 code 加 client_secret 换 access token。code 是一次性、短寿命的，令牌不经过浏览器地址栏。

**授权码加 PKCE 的请求时序：**

1. 客户端生成 `state` 和 `code_verifier`，把 `code_challenge`（S256）放进授权请求，重定向到授权服务器的 `/oauth2/authorize`。Spring Security 里由 `OAuth2AuthorizationRequestRedirectFilter` 负责这一步。
2. 用户在授权服务器登录并同意授权，浏览器带着 `code` 和 `state` 回调到客户端。
3. 客户端先校验 `state`，再用 `code + code_verifier + client_id` 请求 `/oauth2/token`；公共客户端不带 client_secret。这一步由 `OAuth2LoginAuthenticationFilter` 触发。
4. 授权服务器校验 PKCE、签发 access token（按需附带 refresh token 与 ID token）。
5. 客户端把结果存进 `OAuth2AuthorizedClientRepository`，之后调用资源服务器前由 `OAuth2AuthorizedClientManager` 注入 `Authorization: Bearer`。
6. 资源服务器验签并校验 iss、exp，把 scope 映射成 `SCOPE_` 前缀的权限。

**为什么要 PKCE。** 公共客户端（SPA、原生 App）没能力保守 client_secret，于是引入 PKCE：客户端先随机生成 code_verifier，把它的 SHA-256 哈希作为 code_challenge 发出去，换令牌时再提交 code_verifier，授权服务器校验两者匹配。这样即使 code 被截获，没有 verifier 也换不到令牌。Spring Authorization Server 的 PKCE 指南给的就是这个流程。

**四种模式怎么取舍。** 授权码加 PKCE 是默认选择；客户端凭证没有用户身份，token 代表客户端本身，适合后台任务和服务间调用；密码模式把用户密码直接交给客户端，违背了「不暴露密码」的初衷，只在自家高度信任的客户端上用，规范已不推荐；隐式模式令牌直接出现在重定向 URL 的 fragment 里，容易被历史记录和脚本拿到，现在用授权码加 PKCE 替代。设备码、令牌交换属于扩展，Spring Security 默认不启用，要显式配置。

**资源服务器怎么验。** 标准做法是用 JWK 集验签名，验 exp、nbf、iss，把 scope 映射成 `SCOPE_` 前缀的权限，principal 是 Jwt、name 取 sub。scope 是「客户端被授予的访问范围」，角色是「用户是什么身份」，两者别混：scope 给客户端用，角色和 authority 给用户用，需要用户级鉴权时通常查库或把角色写进自定义 claim。

**客户端与资源服务器的差异。** 同一个应用可以同时扮演两种角色，但职责必须分开：客户端负责「拿令牌」，依赖授权服务器、可能涉及浏览器跳转；资源服务器只负责「验令牌」，靠公钥或自省端点，不需要授权服务器实时在线。常见错误是把 `oauth2Login()` 和 `oauth2ResourceServer()` 混在一条链里，浏览器登录和 API 鉴权互相干扰；正确做法是按路径拆成两条 `SecurityFilterChain`。

下面的纯 Java 代码演示 PKCE 的 challenge 生成：

```java
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

public class PkceDemo {
    static String randomVerifier() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String challengeOf(String verifier) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] hash = digest.digest(verifier.getBytes(StandardCharsets.US_ASCII));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(hash);
    }

    public static void main(String[] args) throws Exception {
        String verifier = randomVerifier();
        String challenge = challengeOf(verifier);
        System.out.println("code_verifier  = " + verifier);
        System.out.println("code_challenge = " + challenge);
        System.out.println("method = S256");
        String tampered = randomVerifier();
        System.out.println("错误 verifier 的 challenge 是否一致: " + challenge.equals(challengeOf(tampered)));
    }
}
```

授权服务器只保存 challenge，换令牌时对客户端提交的 verifier 做同样的 SHA-256 再比对；verifier 只存在于客户端内存里，攻击者拿到 code 没有 verifier 也换不到令牌。

**Spring Security 里怎么接入。** 作为客户端：`oauth2Login()` 走授权码流程，或者用 `OAuth2AuthorizedClientManager` 在发起 HTTP 调用前注入令牌。作为资源服务器：`oauth2ResourceServer().jwt()`，配置 `jwk-set-uri` 或 `issuer-uri`。作为授权服务器：Spring Authorization Server 是独立项目 `spring-security-oauth2-authorization-server`，不在 Spring Security 核心模块里，需要单独引入。

## 追问与加分点

- **code 为什么要一次性**：被截获后重放会直接换到令牌，短寿命加一次性使用是基本要求。
- **PKCE 的 S256 和 plain**：S256 用哈希，plain 明文传输不推荐，公共客户端应该用 S256。
- **state 参数防什么**：防 CSRF，回调时校验 state 与发起时一致，它和 PKCE 解决的不是同一个问题。
- **client_secret 能不能放前端**：不能，能放前端的叫公共客户端，应该用 PKCE 而不是 secret。
- **scope 和角色的边界**：scope 授权给客户端，角色描述用户，混用会让权限模型失控。
- **自省和 JWT 校验怎么选**：JWT 本地验签快、不依赖授权服务器；令牌自省适合不透明令牌、撤销要求高的场景。

## 别踩的坑

- **现象**：翻前端代码能看到 client_secret。**原因**：把公共客户端（SPA、原生 App）当机密客户端配置。**修法**：公共客户端只保留 client_id，用授权码加 PKCE，不存任何 secret。
- **现象**：令牌能通过校验，但别的系统签发的也能用。**原因**：只配了 `jwk-set-uri`，没开 iss、aud 校验。**修法**：同时配 issuer 或注册 `JwtClaimValidator` 校验 iss 与 aud。
- **现象**：权限判断越来越乱，用户能看到的资源和 scope 对不上。**原因**：把 scope 当用户角色用。**修法**：scope 只表达客户端授权范围，用户角色放自定义 claim 或服务端查库。
- **现象**：授权码被截获后仍能换到令牌。**原因**：授权码没绑定客户端、没用 PKCE，也没做一次性校验。**修法**：公共客户端强制 S256 PKCE，授权码一次性使用且短寿命。
- **现象**：移动端或 SPA 用隐式模式，令牌出现在 URL fragment。**原因**：历史方案遗留，令牌容易被浏览器历史与脚本拿到。**修法**：统一改成授权码加 PKCE。
- **现象**：授权服务器换域名后所有资源服务 401。**原因**：资源服务器把 iss 写死了，且没有配置多签发者。**修法**：iss 跟配置走，多签发者时注册多个 `JwtIssuerAuthenticationManagerResolver`。