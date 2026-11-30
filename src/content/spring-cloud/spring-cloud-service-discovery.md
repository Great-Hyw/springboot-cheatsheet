---
id: spring-cloud-service-discovery
topic: spring-cloud
title: 服务注册与发现：Nacos 与 Eureka 怎么选
level: 进阶
readingMinutes: 6
summary: 注册、续约、剔除三件事决定服务能否被找到，选型先看一致性取舍与运维形态。
tags: [服务发现, 注册中心, LoadBalancer]
sources:
  - https://docs.spring.io/spring-cloud-commons/reference/4.3/spring-cloud-commons/common-abstractions.html
  - https://docs.spring.io/spring-cloud-commons/reference/4.3/spring-cloud-commons/loadbalancer.html
---

## 一句话答案

注册发现要解决的是「实例地址会变，调用方不能把 IP 写死」：实例启动后登记自己，定期续约证明还活着，中心把失联实例剔掉；调用方按服务名取一份实例列表，再交给负载均衡挑一个。Spring Cloud 把这套动作抽象成 `DiscoveryClient` 与 `LoadBalancer`，换注册中心主要换依赖和配置，业务代码基本不动。Nacos 与 Eureka 的差异不在抽象层，而在运维形态与一致性取舍：是不是一个组件同时管注册和配置、网络分区时宁可留过期实例还是宁可拒绝读。

## 展开讲

**三件事，一个都省不掉。** 注册是实例启动后把 host、port、元数据写进注册中心；续约是每隔一段时间重复一次「我还活着」，也叫心跳；剔除是注册中心发现某个实例超过阈值没续约就把它从列表里去掉。调用方这边通常还有一层本地缓存：不是每次调用都问注册中心，而是定时拉取或订阅变更，选实例在本地完成。缓存带来延迟，也带来可用性——注册中心短暂不可用时，旧列表还能顶一阵。

**框架侧的统一抽象。** Spring Cloud Commons 定义了 `DiscoveryClient` 接口，实现类在自动配置里注册，本地服务默认会自动注册到远端注册中心，只有显式把 `autoRegister` 设为 `false` 才会关闭。当前参考文档明确写了：`@EnableDiscoveryClient` 已经不再必需，classpath 上出现实现就会生效；也就是说升级到 Spring Cloud 2025.x（对应 Spring Boot 3.5）后，老项目里那个注解删掉也不影响功能。`DiscoveryClient` 还继承了 `Ordered`，多个实现共存时可以调顺序；如果没有基于注册中心的实现，Commons 会退化到 `SimpleDiscoveryClient` 读静态配置。

**选实例发生在 LoadBalancer。** Spring Cloud LoadBalancer 面向响应式，`ReactiveLoadBalancer` 有轮询和随机两种实现，默认是 `RoundRobinLoadBalancer`，要从 `ServiceInstanceListSupplier` 拿候选列表。WebClient 用 `ReactorLoadBalancerExchangeFilterFunction` 接入，`RestTemplate` 和 `RestClient` 用 `BlockingLoadBalancerClient`。生产上建议开缓存：非缓存实现每次选实例都向 `DiscoveryClient` 要一次列表，文档明说它只适合原型和测试；但如果注册中心实现自己已经缓存（例如 Eureka 客户端），再叠加负载均衡缓存就是双重缓存，应当关掉其中一层。

**Nacos 与 Eureka 怎么选。** 先看能力边界：Eureka 只覆盖注册发现，配置中心要另配 Spring Cloud Config；Nacos 一个组件同时提供注册与配置，少一套部署和一套运维。再看一致性：注册中心绕不开 CAP 取舍，强一致能保证不会读到刚下线的实例，但网络抖动时可用性下降；AP 型允许短时间读到过期实例，代价要靠客户端缓存、重试和优雅停机兜底。最后看团队现状——已经有一套 Nacos 运维体系就别为「纯 Spring 官方」再引 Eureka；反过来，只要注册发现、不想维护额外组件，Eureka 依然能工作。抽象层不变，所以这个决定可以晚做，也可以换。

```java
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public class ServiceRegistry {

    // 真实注册中心还会存元数据、权重、zone；这里只留判断存活所需的字段
    record Instance(String host, int port, long lastHeartbeat) {
        boolean expired(long now, long ttlMillis) {
            return now - lastHeartbeat > ttlMillis;
        }
    }

    private final Map<String, Instance> instances = new ConcurrentHashMap<>();
    private final long ttlMillis;

    public ServiceRegistry(long ttlMillis) {
        this.ttlMillis = ttlMillis;
    }

    // 注册与续约是同一个动作：覆盖写入并刷新心跳时间
    public void register(String serviceId, String host, int port) {
        instances.put(serviceId + "@" + host + ":" + port,
                new Instance(host, port, System.currentTimeMillis()));
    }

    // 查询时过滤过期实例，相当于把“剔除”放在读取侧完成
    public Instance lookup(String serviceId) {
        long now = System.currentTimeMillis();
        return instances.entrySet().stream()
                .filter(e -> e.getKey().startsWith(serviceId + "@"))
                .map(Map.Entry::getValue)
                .filter(i -> !i.expired(now, ttlMillis))
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("没有可用实例：" + serviceId));
    }
}
```

## 追问与加分点

- **为什么实例下线了还有流量打进来？** 注销请求发出、注册中心删除、各调用方缓存刷新，三段都有延迟。所以优雅停机要先摘流量再停进程：先从注册中心注销，等一个大于客户端缓存刷新周期的窗口，再关闭 Tomcat 和连接池。
- **心跳间隔和剔除时间怎么定？** 剔除阈值至少覆盖两三次心跳丢失，否则一次 GC 停顿或网络抖动就会误剔除，引发整批实例被摘除。这两个值和调用方缓存刷新周期要一起看，不是越灵敏越好。
- **本地缓存会不会读到已下线实例？** 会，这就是 AP 型注册中心的代价。兜底是调用失败后重试并刷新实例列表，而不是假设列表永远准确。
- **多注册中心或双注册有必要吗？** 迁移期常见：新老中心同时注册，消费方按灰度切。代价是两边数据可能不一致，属于过渡手段，不应长期保留。

## 别踩的坑

- 只在启动日志里看到「注册成功」就以为没事，从不验证摘除链路；真下线时才发现流量还在打。
- 服务名、命名空间、分组在注册端和发现端写得不一样，注册成功但永远查不到。
- 用 IP 直连或在前端写死地址绕过注册发现，负载均衡、灰度、熔断全都失效。
- 把注册中心当配置中心用，把易变配置塞进实例元数据，结果每次改配置都要重启实例。