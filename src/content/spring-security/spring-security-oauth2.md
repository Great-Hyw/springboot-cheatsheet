---
id: spring-security-oauth2
topic: spring-security
title: OAuth2 / OIDC：授权码流程与资源服务器
level: 进阶
readingMinutes: 9
summary: 对比四种授权模式的取舍，讲清授权码加 PKCE 的流程、客户端与资源服务器两条链怎么配，以及 scope 与角色的区别。
tags: [OAuth2, 授权码, PKCE, 资源服务器]
sources:
  - https://docs.spring.io/spring-security/reference/6.5/servlet/oauth2/index.html
  - https://docs.spring.io/spring-authorization-server/reference/guides/how-to-pkce.html
  - https://docs.spring.io/spring-security/reference/6.5/servlet/oauth2/resource-server/jwt.html
related: [spring-security/spring-security-jwt, spring-security/spring-security-filter-chain, project/project-auth]
---

## 一句话答案

OAuth2 解决的是「第三方应用怎么在拿不到你密码的前提下，获得访问你资源的授权」。四种经典模式里，授权码配 PKCE 用于有用户参与的 Web 和移动端，客户端凭证用于服务间没有用户的调用，密码模式因为要交出密码已被规范弃用，隐式模式因为令牌出现在 URL 里也已淘汰。Spring Security 里客户端用 `oauth2Login` 或 `OAuth2AuthorizedClientManager`，资源服务器用 `JwtDecoder` 验令牌，scope 和角色是两套概念。

## 配置清单

客户端相关配置都在 `spring.security.oauth2.client` 下，注册名由你自己起并作为 `<id>` 占位；资源服务器只关心 `resourceserver` 下的校验参数：

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `spring.security.oauth2.client.registration.<id>.client-id` | 无 | 客户端在授权服务器里的 ID | 公共客户端只保留这个，不配密钥 |
| `spring.security.oauth2.client.registration.<id>.client-secret` | 无 | 客户端密钥 | 能放在前端的不叫机密客户端，要改用 PKCE |
| `spring.security.oauth2.client.registration.<id>.scope` | 空 | 申请的授权范围 | 空格分隔，登录后映射成 SCOPE_ 权限 |
| `spring.security.oauth2.client.registration.<id>.redirect-uri` | {baseUrl}/login/oauth2/code/{registrationId} | 回调地址 | 必须与授权服务器登记的一致 |
| `spring.security.oauth2.client.registration.<id>.authorization-grant-type` | authorization_code | 授权类型 | 服务间调用改成 client_credentials |
| `spring.security.oauth2.client.registration.<id>.client-authentication-method` | client_secret_basic | 令牌端点的客户端认证方式 | 设成 none 时框架会自动启用 PKCE |
| `spring.security.oauth2.client.provider.<id>.issuer-uri` | 无 | 授权服务器地址 | 自动发现授权、令牌、JWK 等端点 |
| `spring.security.oauth2.client.provider.<id>.authorization-uri` | 无 | 授权端点 | 不提供 issuer 时手工指定 |
| `spring.security.oauth2.client.provider.<id>.token-uri` | 无 | 令牌端点 | 同上，换令牌时使用 |
| `spring.security.oauth2.resourceserver.jwt.issuer-uri` | 无 | 资源服务器校验签发者 | 与 jwk-set-uri 二选一 |
| `spring.security.oauth2.resourceserver.jwt.jwk-set-uri` | 无 | 资源服务器验签用的 JWK 集 | 访问不到 issuer 元数据时用 |
| `@EnableMethodSecurity` | 无 | 开启方法级授权 | scope 判断写在 @PreAuthorize 里 |
| `@PreAuthorize` | 无 | 方法执行前校验 | 常用 hasAuthority('SCOPE_read') |

## 用法与示例

### 客户端注册：授权码加 PKCE

有用户参与的登录统一用授权码模式：浏览器跳到授权服务器登录，回调带 code，后端用 code 换令牌。公共客户端（SPA、原生 App）不能保存 client_secret，把 `client-authentication-method` 设成 none，框架会自动带上 PKCE 的 code_challenge，没有 verifier 换不到令牌。

```yaml
spring:
  security:
    oauth2:
      client:
        registration:
          github:
            # 客户端 ID 由授权服务器分配，公共客户端只保留它
            client-id: ${GITHUB_CLIENT_ID}
            # 公共客户端不配 client-secret，配合 none 认证方式自动启用 PKCE
            client-authentication-method: none
            # 申请的 scope 会映射成 SCOPE_ 前缀的权限，不要拿来表达用户角色
            scope: read:user, user:email
            # 回调地址必须和授权服务器登记的完全一致，差一个斜杠都会失败
            redirect-uri: "{baseUrl}/login/oauth2/code/{registrationId}"
        provider:
          github:
            # 手工指定端点，因为 GitHub 没有 OIDC 的 issuer 元数据
            authorization-uri: https://github.com/login/oauth/authorize
            token-uri: https://github.com/login/oauth/access_token
            user-info-uri: https://api.github.com/user
            # GitHub 返回的用户名字段叫 login，不指定会按默认的 sub 去取而导致登录失败
            user-name-attribute: login
```

### 客户端应用：一条链只做登录

当应用只是 OAuth2 客户端时，安全链开 `oauth2Login` 即可，框架会注册重定向、回调、令牌存储这一整条链路。别把 `oauth2Login` 和 `oauth2ResourceServer` 塞进同一条链，两者的登录入口和异常处理会互相干扰。

```java
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class OAuth2ClientConfig {

    @Bean
    public SecurityFilterChain clientChain(HttpSecurity http) throws Exception {
        http.authorizeHttpRequests(auth -> auth
                        // 首页与登录回调入口要放行，否则用户点不进授权流程
                        .requestMatchers("/", "/login/**", "/error").permitAll()
                        .anyRequest().authenticated())
                // oauth2Login 负责授权码重定向、回调换令牌和会话写入
                .oauth2Login(login -> login
                        // 登录成功后回到业务首页，第二个参数 true 表示总是跳转
                        .defaultSuccessUrl("/home", true));
        return http.build();
    }
}
```

### 资源服务器：验令牌而不是查会话

同一个应用如果提供 API 给别人调用，就要扮演资源服务器：`oauth2ResourceServer().jwt()` 注册 Bearer 令牌解析，校验交给 `JwtDecoder`，权限来自令牌里的 scope，配置成无状态后每个请求独立校验。

```java
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableMethodSecurity
public class ResourceServerConfig {

    @Bean
    public SecurityFilterChain resourceChain(HttpSecurity http) throws Exception {
        http.securityMatcher("/api/**")
                .authorizeHttpRequests(auth -> auth
                        // 公开接口显式放行，其余一律要求令牌
                        .requestMatchers("/api/public/**").permitAll()
                        .anyRequest().authenticated())
                // 开启 Bearer 令牌解析，scope 会映射成 SCOPE_ 前缀的权限
                .oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> {
                }))
                // API 不建会话，登录态完全由令牌决定
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS));
        return http.build();
    }
}
```

### 服务间调用：用客户端凭证拿令牌

没有用户参与的后台任务、服务间调用应该用客户端凭证模式：客户端用自己的身份换令牌，token 代表程序本身而不是某个人。用 `OAuth2AuthorizedClientManager` 在发起请求前注入 `Authorization` 头，别每次手工拼。

```java
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.client.AuthorizedClientServiceOAuth2AuthorizedClientManager;
import org.springframework.security.oauth2.client.InMemoryOAuth2AuthorizedClientService;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClientProvider;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClientProviderBuilder;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClientService;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;

@Configuration
public class ClientCredentialsConfig {

    @Bean
    public OAuth2AuthorizedClientProvider authorizedClientProvider() {
        // 只启用客户端凭证授权类型，避免误触发需要用户参与的流程
        return OAuth2AuthorizedClientProviderBuilder.builder()
                .clientCredentials()
                .build();
    }

    @Bean
    public OAuth2AuthorizedClientService authorizedClientService(
            ClientRegistrationRepository registrations) {
        // 无 Web 上下文的后台服务要自己声明仓库，用内存实现缓存令牌即可
        return new InMemoryOAuth2AuthorizedClientService(registrations);
    }

    @Bean
    public AuthorizedClientServiceOAuth2AuthorizedClientManager authorizedClientManager(
            ClientRegistrationRepository registrations,
            OAuth2AuthorizedClientService authorizedClientService) {
        // 用 Service 版本的管理器，后台任务没有 HttpServletRequest 上下文
        AuthorizedClientServiceOAuth2AuthorizedClientManager manager =
                new AuthorizedClientServiceOAuth2AuthorizedClientManager(
                        registrations, authorizedClientService);
        // 把授权类型装配进去，调用时才能自动换令牌并缓存
        manager.setAuthorizedClientProvider(authorizedClientProvider());
        return manager;
    }
}
```

### 资源服务器与 OIDC 的配置文件

OIDC 登录时优先配 `issuer-uri`，框架会自动拉取 `/.well-known/openid-configuration` 并得到全部端点；资源服务器要额外配 aud 校验，避免别的系统签发的令牌被拿去用。

```properties
# 客户端：只给 issuer，其余端点由发现文档提供
spring.security.oauth2.client.provider.keycloak.issuer-uri=https://sso.example.com/realms/prod
spring.security.oauth2.client.registration.keycloak.client-id=order-web
# 客户端密钥从环境变量注入，绝不写死在仓库里
spring.security.oauth2.client.registration.keycloak.client-secret=${KEYCLOAK_SECRET}
spring.security.oauth2.client.registration.keycloak.scope=openid, profile, order:read

# 资源服务器：验签与受众都要配，只验签名等于谁签发的都认
spring.security.oauth2.resourceserver.jwt.issuer-uri=https://sso.example.com/realms/prod
spring.security.oauth2.resourceserver.jwt.audiences=order-service
```

## 底层它是干嘛的

OAuth2 把「授权」从「认证」里拆了出来：资源所有者（用户）在授权服务器上同意后，客户端拿到的是有时效的访问令牌，而不是用户密码。授权码模式多了一步 code 交换：授权码经浏览器回调、短寿命且一次性，令牌由后端用 code 加 verifier 直接换回，不经过地址栏；PKCE 用 code_verifier 和它的 SHA-256 challenge 绑定这次交换，公共客户端即使 code 被截获也换不到令牌。资源服务器则只做令牌校验：验签、验 issuer 与过期时间、把 scope 映射成权限，不依赖授权服务器实时在线。客户端负责「拿令牌」，资源服务器负责「验令牌」，这两件事在 Spring Security 里由两套完全不同的过滤器承担。

## 追问与加分点

- **为什么要 PKCE**：公共客户端没有能力保守 client_secret，PKCE 让 code 被截获也无法兑换，S256 是唯一推荐方式。
- **state 参数防什么**：防 CSRF，回调时要校验 state 与发起请求时一致，它和 PKCE 解决的不是同一类问题。
- **scope 和角色怎么区分**：scope 表达「客户端被授权访问的范围」，角色描述「用户是什么身份」，混用会让权限模型越来越乱。
- **客户端能不能同时是资源服务器**：能，但要按路径拆成两条链，一条 `oauth2Login` 一条 `oauth2ResourceServer`，否则登录跳转和 401 响应会互相污染。
- **自省和本地验签怎么选**：JWT 本地验签快、不依赖授权服务器；不透明令牌或撤销要求高的场景用自省端点，代价是每次多一次网络调用。

## 别踩的坑

- **现象**：前端打包产物里能看到 client_secret。**原因**：把 SPA 或原生 App 当成了机密客户端。**修法**：公共客户端只保留 client_id，认证方式设 none，用授权码加 PKCE。
- **现象**：令牌能通过校验，但别的系统签发的也能用。**原因**：只配了 `jwk-set-uri`，没有校验 issuer 和受众。**修法**：配 issuer，必要时追加 aud 校验器。
- **现象**：页面登录正常，API 调用却一直 401。**原因**：把 `oauth2Login` 和 `oauth2ResourceServer` 混在同一条链里，两条入口互相覆盖。**修法**：按路径拆成两条 SecurityFilterChain，各自完整配置。
- **现象**：权限判断和用户角色对不上，用户能看到不该看的资源。**原因**：把 scope 当成了用户角色使用。**修法**：scope 只表达客户端授权范围，用户角色放自定义 claim 或服务端查库。
- **现象**：授权服务器换域名后所有资源服务一起 401。**原因**：issuer 写死在代码里，换了地址校验就失败。**修法**：issuer 走配置中心，多签发者场景用 `JwtIssuerAuthenticationManagerResolver` 分流。