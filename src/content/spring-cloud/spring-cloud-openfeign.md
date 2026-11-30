---
id: spring-cloud-openfeign
topic: spring-cloud
title: OpenFeign：声明式调用、超时与重试
level: 进阶
readingMinutes: 7
summary: 接口变代理、方法变请求；超时要显式配，重试默认关闭，别对写操作乱重试。
tags: [OpenFeign, 超时, 重试]
sources:
  - https://docs.spring.io/spring-cloud-openfeign/reference/4.3/spring-cloud-openfeign.html
  - https://docs.spring.io/spring-cloud-commons/reference/4.3/spring-cloud-commons/loadbalancer.html
---

## 一句话答案

OpenFeign 让你只写一个接口加 `@FeignClient`，容器启动时扫描它，为每个具名客户端建一套组件（解码器、编码器、Contract 等），再用动态代理把接口方法翻译成 HTTP 请求。服务名既是客户端名字，也是负载均衡要解析的 serviceId。它默认**不重试**（容器里默认的 `Retryer` 是 `Retryer.NEVER_RETRY`），超时和日志级别不配就用底层默认；重试只应该给幂等调用加，否则一次超时可能变成两笔订单。

## 展开讲

**代理是核心，接口只是壳。** `@EnableFeignClients` 扫描标注了 `@FeignClient` 的接口；每个具名客户端由 `FeignClientsConfiguration` 提供一套协作组件——`feign.Decoder`、`feign.Encoder`、`feign.Contract`，再拼上你在 `configuration` 属性里给的覆盖项。所以同一个接口可以配不同实现，同名不同用途时用 `contextId` 区分，否则容器里按名字建的子上下文会互相覆盖。Spring Cloud OpenFeign 4.x 起，注解属性默认是饿解析的，想延后解析要显式设 `spring.cloud.openfeign.lazy-attributes-resolution=true`。

**负载均衡是可选拼图，不是自带。** 文档明确写了：`spring-cloud-starter-openfeign` 支持 `spring-cloud-starter-loadbalancer`，但后者是可选依赖，想按服务名走注册发现加负载均衡，必须自己再引这个 starter。少了它，Feign 只能拿 `url` 直连，服务名解析直接失败。这一点在排「明明注册了却调不通」时经常是根因。

**超时和重试要分开看。** OpenFeign 只有两个超时参数：`connectTimeout` 管建连，`readTimeout` 从连接建立后开始算，等响应太久就中断。可以在默认客户端上配，也可以用 `spring.cloud.openfeign.client.config.<feignName>.connectTimeout` 这种具名配置覆盖；文档还提到 `feign.Request.Options` 是 refresh scope 的 bean，连接和读超时可以随配置刷新。重试这边，Spring Cloud 默认创建一个 `Retryer.NEVER_RETRY`，也就是默认不重试；要重试得自己提供 `Retryer` bean 或配置实现类。这跟「HTTP 客户端自身重试」「网关重试」「负载均衡重试」是不同层，叠在一起会放大流量。

**日志和底层客户端。** Feign 为每个客户端建一个 logger，名字默认是接口全限定名，且只响应 DEBUG 级别，所以要同时把 `logging.level.<接口全限定名>` 调成 DEBUG。`Logger.Level` 四档：`NONE`（默认）、`BASIC`（方法、URL、状态码、耗时）、`HEADERS`（再加头）、`FULL`（头、体、元数据都打）。底层默认用 Feign 自带客户端；换 OkHttp 光加依赖不够，还要显式设 `spring.cloud.openfeign.okhttp.enabled=true`；Apache HttpClient 5 只要在 classpath 上就会启用，想关掉用 `spring.cloud.openfeign.httpclient.hc5.enabled=false`；HttpClient 4 从 OpenFeign 4 起不再支持。**鉴权、超时这类能力别写进业务方法**，用 `RequestInterceptor` 和配置统一做。

```java
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;

public class FeignLikeProxy {

    // 真实实现是 HTTP 调用；这里用函数式接口代表“发送一次请求”
    interface Transport {
        String execute(String path, String body) throws Exception;
    }

    interface OrderClient {
        String find(long id);

        String create(String body);
    }

    static OrderClient create(Transport transport) {
        InvocationHandler handler = (proxy, method, args) -> {
            String path = "find".equals(method.getName())
                    ? "/orders/" + args[0]
                    : "/orders";
            String body = "create".equals(method.getName()) ? String.valueOf(args[0]) : "";
            // 只给查询重试：写操作重试可能产生重复数据，这不是框架能替你判断的
            int maxAttempts = method.getName().startsWith("find") ? 3 : 1;
            Exception last = null;
            for (int attempt = 0; attempt < maxAttempts; attempt++) {
                try {
                    return transport.execute(path, body);
                } catch (Exception e) {
                    last = e;
                }
            }
            throw new IllegalStateException("调用失败：" + method.getName(), last);
        };
        return (OrderClient) Proxy.newProxyInstance(
                OrderClient.class.getClassLoader(),
                new Class<?>[]{OrderClient.class},
                handler);
    }
}
```

## 追问与加分点

- **Feign 的重试和 LoadBalancer 的重试有什么区别？** Feign 的 `Retryer` 重试的是同一个实例的同一个请求；LoadBalancer 侧重试会重新选实例。两者都开时，失败一次可能被放大成多次调用，配置时要算总次数而不是只看一层。
- **为什么线上经常看到读超时，但服务端日志显示处理很快？** 可能是连接池耗尽或排队，`readTimeout` 从连接建立后才开始算，排队时间算在别处。要区分建连慢、排队久、服务端真慢，得看客户端指标。
- **`@FeignClient` 的 `name` 改了会怎样？** 它是负载均衡的 serviceId、也是子上下文和配置前缀的名字，改了要同步改配置里的 `client.config.<name>` 和日志级别。
- **Fallback 要不要用？** 它依赖 Spring Cloud CircuitBreaker 的集成；没有熔断器时 fallback 不会生效。用了也要记录原始异常，否则降级会把故障吞掉。

## 别踩的坑

- 只引了 openfeign 没引 loadbalancer，服务名调用直接报找不到实例。
- 超时用默认值不显式配置，下游一抖动，调用方线程池先被占满，故障扩散到上游。
- 给 POST 创建接口也开重试，网络超时但服务端其实成功，最终产生重复数据。
- 在 `@FeignClient` 的配置类上又加 `@Configuration` 且被组件扫描到，配置从「只对该客户端生效」变成全局生效。