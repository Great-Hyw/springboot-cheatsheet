---
id: spring-cloud-service-discovery
topic: spring-cloud
title: 服务注册与发现：Nacos 与 Eureka 怎么选
level: 进阶
readingMinutes: 9
summary: 注册、续约、剔除三件事决定服务能否被找到，选型先看一致性取舍与运维形态。
tags: [服务发现, 注册中心, LoadBalancer]
sources:
  - https://docs.spring.io/spring-cloud-commons/reference/4.3/spring-cloud-commons/common-abstractions.html
  - https://docs.spring.io/spring-cloud-commons/reference/4.3/spring-cloud-commons/loadbalancer.html
related:
  - spring-cloud/spring-cloud-load-balancer
  - spring-cloud/spring-cloud-openfeign
  - project/project-deploy
---

## 一句话答案

注册发现要解决的是「实例地址会变，调用方不能把 IP 写死」：实例启动后登记自己，定期续约证明还活着，中心把失联实例剔掉；调用方按服务名取一份实例列表，再交给负载均衡挑一个。Spring Cloud 把这套动作抽象成 `DiscoveryClient` 与 `LoadBalancer`，换注册中心主要换依赖和配置，业务代码基本不动。Nacos 与 Eureka 的差异不在抽象层，而在运维形态与一致性取舍：是不是一个组件同时管注册和配置、网络分区时宁可留过期实例还是宁可拒绝读。

## 展开讲

以下机制以 Spring Cloud Commons 4.3 为基线核对；官方参考文档当前展示 latest 版本，语义与 4.3 一致。

### 三件事，一个都省不掉

注册是实例启动后把 host、port、元数据写进注册中心；续约是每隔一段时间重复一次「我还活着」，也叫心跳；剔除是注册中心发现某个实例超过阈值没续约就把它从列表里去掉。调用方这边通常还有一层本地缓存：不是每次调用都问注册中心，而是定时拉取或订阅变更，选实例在本地完成。缓存带来延迟，也带来可用性——注册中心短暂不可用时，旧列表还能顶一阵。

以 Eureka 为例，客户端默认每 30 秒续约一次，服务端 90 秒没收到续约就剔除；服务端还有一个自我保护阈值，当一定比例实例同时失联时不再剔除，防止网络分区把整批健康实例误删。Nacos 的临时实例（ephemeral）走心跳，默认节奏更快（约 5 秒一次心跳、15 秒标记不健康、30 秒剔除，具体以版本与配置为准），持久化实例则靠服务端主动探测。两条路线对「多久能发现下线」的答案不同，优雅停机等待窗口必须按这个值来定。

### 框架侧的统一抽象

Spring Cloud Commons 定义了 `DiscoveryClient` 接口（`getInstances(serviceId)`、`getServices()`、`description()`），实现类在自动配置里注册。本地服务默认会自动注册到远端注册中心，只有显式把 `spring.cloud.service-registry.auto-registration.enabled` 设为 `false` 才会关闭。当前参考文档明确写了：`@EnableDiscoveryClient` 已经不再必需，classpath 上出现实现就会生效；升级到 Spring Cloud 2025.x（对应 Spring Boot 3.5）后，老项目里那个注解删掉也不影响功能。

`DiscoveryClient` 还继承了 `Ordered`，多个实现共存时可以调顺序；如果没有基于注册中心的实现，Commons 会退化到 `SimpleDiscoveryClient` 读静态配置（`spring.cloud.discovery.client.simple.instances.<serviceId>[0].uri=...`）。除了 `DiscoveryClient`，还有 `ReactiveDiscoveryClient` 供响应式链路使用，两者通常由同一个自动配置同时提供。

### 一次「调用方找到实例」的时序

1. 被调用服务启动，自动注册组件把 `host:port`、服务名、元数据（zone、权重、版本）写入注册中心。
2. 注册中心接受注册，开始等待下一次续约；同时把变更推给订阅者或等客户端定时拉取。
3. 调用方第一次请求该服务，`ServiceInstanceListSupplier` 触发第一次拉取，得到实例列表并写入缓存。
4. 缓存有效期内，后续请求直接用缓存列表，不再打注册中心。
5. 负载均衡从列表里选一个实例，把服务名替换成 `host:port` 发请求。
6. 实例下线时先发注销，注册中心删除；各调用方缓存到期后刷新，或收到推送后刷新。

延迟就藏在这条链的第 3、6 步：注册中心的剔除阈值、客户端的缓存刷新周期、推送通道是否可靠，三者共同决定「下线多久后不再被打到」。

### 选实例发生在 LoadBalancer

Spring Cloud LoadBalancer 面向响应式，`ReactiveLoadBalancer` 有轮询和随机两种实现，默认是 `RoundRobinLoadBalancer`，要从 `ServiceInstanceListSupplier` 拿候选列表。WebClient 用 `ReactorLoadBalancerExchangeFilterFunction` 接入，`RestTemplate` 和 `RestClient` 用 `BlockingLoadBalancerClient`。生产上建议开缓存：非缓存实现每次选实例都向 `DiscoveryClient` 要一次列表，文档明说它只适合原型和测试；但如果注册中心实现自己已经缓存（例如 Eureka 客户端），再叠加负载均衡缓存就是双重缓存，应当关掉其中一层。

### Nacos 与 Eureka 怎么选

先看能力边界：Eureka 只覆盖注册发现，配置中心要另配 Spring Cloud Config；Nacos 一个组件同时提供注册与配置，少一套部署和一套运维。再看一致性：注册中心绕不开 CAP 取舍，强一致能保证不会读到刚下线的实例，但网络抖动时可用性下降；AP 型允许短时间读到过期实例，代价要靠客户端缓存、重试和优雅停机兜底。最后看团队现状——已经有一套 Nacos 运维体系就别为「纯 Spring 官方」再引 Eureka；反过来，只要注册发现、不想维护额外组件，Eureka 依然能工作。抽象层不变，所以这个决定可以晚做，也可以换。

| 维度 | Eureka | Nacos |
| --- | --- | --- |
| 核心能力 | 注册发现 | 注册发现 + 配置中心 |
| 一致性取向 | AP，自我保护 | AP（临时实例）/ CP（持久化实例）可切 |
| 健康检查 | 客户端心跳续约 | 临时实例心跳 + 持久化实例服务端探测 |
| 配置刷新 | 需另配 Config | 内置配置中心，支持监听刷新 |
| Spring Cloud 集成 | spring-cloud-starter-netflix-eureka-client | spring-cloud-starter-alibaba-nacos-discovery |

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

### 项目里的落点

`project/project-deploy` 的多副本部署依赖服务名寻址：部署几个副本，注册中心就有几个实例，调用方无需改配置。测试环境常见问题是「注册上去了但查到的是容器内网 IP」——多网卡机器要显式指定注册 IP（Eureka 的 `eureka.instance.ip-address`/`prefer-ip-address`，Nacos 的 `spring.cloud.nacos.discovery.ip`），否则调用方从别的网段访问不到。

## 追问与加分点

- **为什么实例下线了还有流量打进来**：注销请求发出、注册中心删除、各调用方缓存刷新，三段都有延迟。所以优雅停机要先摘流量再停进程：先从注册中心注销，等一个大于客户端缓存刷新周期的窗口，再关闭 Tomcat 和连接池。
- **心跳间隔和剔除时间怎么定**：剔除阈值至少覆盖两三次心跳丢失，否则一次 GC 停顿或网络抖动就会误剔除，引发整批实例被摘除。这两个值和调用方缓存刷新周期要一起看，不是越灵敏越好。
- **本地缓存会不会读到已下线实例**：会，这就是 AP 型注册中心的代价。兜底是调用失败后重试并刷新实例列表，而不是假设列表永远准确。
- **多注册中心或双注册有必要吗**：迁移期常见：新老中心同时注册，消费方按灰度切。代价是两边数据可能不一致，属于过渡手段，不应长期保留。
- **`@EnableDiscoveryClient` 还要不要写**：Spring Cloud Commons 新版不再要求，classpath 有实现就自动注册；写了不报错，但容易让人误以为「不写就不生效」，排查时反而被误导。

## 别踩的坑

- 只在启动日志里看到「注册成功」就以为没事：现象是真下线时流量还在打，原因是没有验证注册中心的剔除与客户端缓存刷新这条链路，修法是做一次主动下线演练。
- 服务名、命名空间、分组在注册端和发现端写得不一样：现象是注册成功但永远查不到实例，原因是命名空间/分组/GROUP 配置不一致，修法是统一配置并写进部署清单。
- 用 IP 直连或在前端写死地址绕过注册发现：现象是负载均衡、灰度、熔断全部失效，原因是调用方不走 `DiscoveryClient`，修法是统一用服务名调用。
- 把注册中心当配置中心用，把易变配置塞进实例元数据：现象是每次改配置都要重启实例，原因是元数据不参与运行时刷新，修法是把易变配置放配置中心、元数据只放路由与灰度标记。
- 多网卡机器注册了容器内网 IP：现象是跨网段调用超时、注册中心里能看到实例但请求不通，原因是没有指定注册 IP，修法是显式配置 `ip-address` 或 `spring.cloud.nacos.discovery.ip`。
- 同时开注册中心客户端缓存和负载均衡缓存：现象是实例变更后长时间不生效，原因是两层缓存各自有 TTL，修法是只保留一层并明确刷新策略。