---
id: spring-cloud-openfeign
topic: spring-cloud
title: 'OpenFeign：声明式调用、超时与重试'
level: 进阶
readingMinutes: 9
summary: 接口变代理、方法变请求；超时要显式配，重试默认关闭，别对写操作乱重试。
tags: [OpenFeign, 超时, 重试]
sources:
  - https://docs.spring.io/spring-cloud-openfeign/reference/4.3/spring-cloud-openfeign.html
  - https://docs.spring.io/spring-cloud-commons/reference/4.3/spring-cloud-commons/loadbalancer.html
related:
  - spring-cloud/spring-cloud-load-balancer
  - spring-cloud/spring-cloud-circuit-breaker
  - project/project-service
---

## 一句话答案

OpenFeign 让你只写一个接口加 `@FeignClient`，容器启动时扫描它，为每个具名客户端建一套协作组件（编码器、解码器、Contract 等），再用动态代理把接口方法翻译成 HTTP 请求。服务名既是客户端名字，也是负载均衡要解析的 serviceId。它默认**不重试**，容器里的 `Retryer` 是 `Retryer.NEVER_RETRY`；超时和日志级别不配就用底层默认值。重试只应该给幂等调用加，否则一次超时可能变成两笔订单。

## 配置清单

超时、日志、底层客户端都能按客户端名字覆盖，`default` 是兜底那一份。排查调用超时前，先确认生效的是不是具名配置而不是全局默认。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `@EnableFeignClients` | 无 | 扫描接口并生成客户端代理 | 放在启动类上，可限定 `basePackages` |
| `@FeignClient` | 无 | 声明一个声明式 HTTP 接口 | `name` 既是服务名也是配置前缀 |
| `spring.cloud.openfeign.client.config.default.connectTimeout` | 10000 | 默认建连超时（毫秒） | 具名配置优先于 default |
| `spring.cloud.openfeign.client.config.default.readTimeout` | 60000 | 默认读超时（毫秒） | 读超时要大于下游 P99 |
| `spring.cloud.openfeign.client.config.default.loggerLevel` | NONE | 默认 Feign 日志级别 | 还要把 logging.level 调到 DEBUG |
| `spring.cloud.openfeign.client.config.order-service.connectTimeout` | 继承 default | 按客户端名覆盖建连超时 | 前缀名就是 `@FeignClient` 的 name |
| `spring.cloud.openfeign.client.config.order-service.readTimeout` | 继承 default | 按客户端名覆盖读超时 | 只给慢接口放宽，别全局放大 |
| `spring.cloud.openfeign.lazy-attributes-resolution` | false | 延迟解析注解属性 | 4.x 默认饿解析，配置错会在启动期暴露 |
| `spring.cloud.openfeign.okhttp.enabled` | false | 换 OkHttp 作为底层客户端 | 只加依赖不会生效 |
| `spring.cloud.openfeign.httpclient.hc5.enabled` | true | 用 HttpClient 5 作为底层客户端 | 4.x 起不再支持 HttpClient 4 |
| `spring.cloud.openfeign.client.refresh-enabled` | false | 允许客户端配置随刷新更新 | 与配置中心一起用时打开 |
| `spring.cloud.openfeign.circuitbreaker.enabled` | false | 启用熔断器集成 | 打开后 fallback 才会生效 |

## 用法与示例

### 声明接口：方法签名就是 HTTP 契约

`@FeignClient` 标在接口上，方法上的 Spring MVC 注解由 `SpringMvcContract` 解析成请求。启动类加 `@EnableFeignClients` 后，容器启动时为每个客户端建一个子上下文和一份动态代理。

```java
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;

// name 是服务名也是负载均衡的 serviceId，写错就报找不到实例
@FeignClient(name = "order-service", path = "/api/orders", configuration = AuthFeignConfig.class)
public interface OrderClient {

    // 方法与 MVC Controller 一一对应，参数绑定由 Contract 翻译
    @GetMapping("/{id}")
    OrderVO findById(@PathVariable("id") Long id);

    // 查询类接口可以考虑用重试兜底，写操作要单独评估幂等
    @GetMapping
    OrderVO query(@RequestParam("status") String status);
}
```

### 超时与日志：按客户端名分别配

超时只有建连和读两个参数，能配的地方有两层：`default` 是全局默认，具名条目只作用于对应客户端。日志级别只影响 Feign 自己的 logger，必须同时把该接口所在包的日志级别调到 DEBUG 才看得到输出。

```yaml
spring:
  cloud:
    openfeign:
      client:
        config:
          # default 是兜底配置，具名客户端没单独配时用它
          default:
            # 建连超时给短一些，网络不通时快速失败，别把线程占住
            connectTimeout: 2000
            # 读超时按下游 P99 留余量，超时太长会把调用方线程池拖死
            readTimeout: 5000
            # 日志级别默认 NONE，排查问题时再临时调成 BASIC
            loggerLevel: basic
          order-service:
            # 订单导出接口本来就慢，只给这个客户端放宽读超时
            readTimeout: 15000
            connectTimeout: 1000
```

### 统一加鉴权头：RequestInterceptor

鉴权、灰度标记、链路追踪头这类横切逻辑不要写在业务方法里。注册一个 `RequestInterceptor`，Feign 每次构造请求前都会执行它，所有客户端共享同一套规则。

```java
import feign.RequestInterceptor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

// 这个配置类只通过 @FeignClient(configuration = ...) 引用，不要放主扫描路径
@Configuration
public class AuthFeignConfig {

    // 令牌从配置中心或环境变量来，不写死在代码里
    @Value("${app.auth.token}")
    private String token;

    @Bean
    public RequestInterceptor authInterceptor() {
        // Feign 每次发请求前执行，统一补鉴权头，业务接口不用每处再写
        return template -> template.header("Authorization", "Bearer " + token);
    }
}
```

### 打开重试：提供 Retryer 才生效

Spring Cloud 默认注入的是 `Retryer.NEVER_RETRY`，不显式提供 `Retryer` 就不会重试。重试参数别拍脑袋：次数和间隔相加的时间要落在上游总超时之内，否则上游先超时，重试只是白跑。

```java
import feign.Retryer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class RetryConfig {

    @Bean
    public Retryer feignRetryer() {
        // 最多 3 次、初始间隔 100ms、每次乘 2，只对幂等接口有意义
        // 它重试的是同一个实例，换实例重试在负载均衡那一层，别混为一谈
        return new Retryer.Default(100, 1000, 3);
    }
}
```

### 排查调用问题：日志级别要两边一起开

只把 Feign 的 `loggerLevel` 调高不够，因为它打印日志用的是接口全限定名对应的 logger，该 logger 的级别默认不是 DEBUG。两边都打开才能看到请求行、响应码和耗时。

```properties
# Feign 的 loggerLevel 决定打印多少内容，这条打开才会输出请求明细
spring.cloud.openfeign.client.config.order-service.loggerLevel=headers
# 只把目标客户端的包调成 DEBUG，不要整个应用开 DEBUG 刷屏
logging.level.com.example.order.client.OrderClient=DEBUG
# 换底层客户端时确认开关，光加依赖不会自动切过去
spring.cloud.openfeign.okhttp.enabled=true
```

## 底层它是干嘛的

OpenFeign 的工作发生在启动期和调用期两段。启动期，`@EnableFeignClients` 扫描接口，为每个 `@FeignClient` 建一个独立子上下文，把 `Contract`、编码器、解码器、`Retryer`、`Client` 组装好，再用 JDK 动态代理生成接口实现塞进容器。调用期，代理根据方法元数据拼出请求模板，依次执行拦截器补头，把服务名交给负载均衡解析成实例地址，再由底层 `Client` 发出请求，响应交给解码器转成返回类型。失败时由 `Retryer` 决定是否重试，最终以 `FeignException` 抛回业务代码。

## 追问与加分点

- **Feign 的重试和负载均衡的重试有什么区别？** Feign 的 `Retryer` 重试的是同一个实例上的同一请求；负载均衡侧重试会重新选实例。两层都开时失败一次会被放大成多次调用，要按总次数算。
- **为什么服务名调用直接报找不到实例？** `spring-cloud-starter-loadbalancer` 是可选依赖，只引 openfeign 不会带进来。没有它，Feign 只能用 `url` 直连。
- **`@FeignClient` 的 `name` 改了会怎样？** 它是负载均衡的 serviceId，也是子上下文名和 `client.config.<name>` 的配置前缀，改了要同步改配置和日志级别。
- **`fallback` 为什么配了却不生效？** 它依赖 Spring Cloud CircuitBreaker 的集成，需要 `spring.cloud.openfeign.circuitbreaker.enabled=true` 并在 classpath 上有熔断器实现。
- **接口能不能直接复用服务端的 Controller 接口？** 技术上可以，因为都是 MVC 注解，但会把两个服务的编译期绑定在一起。共享独立的契约模块更常见。

## 别踩的坑

- **现象**：服务名调用报 `No instances available`。**原因**：只引了 openfeign，没引 loadbalancer，服务名没人解析。**修法**：补 `spring-cloud-starter-loadbalancer`，或者给客户端写死 `url` 走直连。
- **现象**：下游一抖动，调用方线程池先被占满，故障往上游扩散。**原因**：超时用了底层默认值，慢调用长期持有线程。**修法**：为每个客户端显式配 connect/read 超时，读超时对齐下游 P99。
- **现象**：网络超时重发后，服务端出现两条重复订单。**原因**：给非幂等的写操作打开了重试。**修法**：只对查询开重试，写操作改用幂等键或业务去重。
- **现象**：Feign 配置类一加 `@Configuration` 又被组件扫描到，所有客户端都带上了鉴权头。**原因**：配置类进了主容器，变成全局生效。**修法**：把它移出 `@SpringBootApplication` 的扫描路径，只通过 `configuration` 属性引用。
- **现象**：调了 `loggerLevel: headers`，日志里却什么都没有。**原因**：Feign 的 logger 对应接口全限定名，其日志级别没调成 DEBUG。**修法**：同时设置 `logging.level.<接口全限定名>=DEBUG`，且只在排查时临时打开。
- **现象**：下游返回 4xx/5xx 时调用方直接抛 `feign.FeignException$NotFound: [404] during [GET] to [http://...]` 这类异常，业务层拿到的是框架异常。**原因**：Feign 默认把非 2xx 包装成 `FeignException`，没有配置解码。**修法**：实现 `ErrorDecoder` 把状态码映射成业务异常，或对特定接口声明 `Response` 返回值自行判状态。