---
id: spring-cloud-load-balancer
topic: spring-cloud
title: '客户端负载均衡：实例怎么选'
level: 进阶
readingMinutes: 9
summary: 讲清 ServiceInstanceListSupplier 供实例、ReactorLoadBalancer 选实例与策略替换，以及和 OpenFeign、Gateway 的对接关系。
tags: [负载均衡, LoadBalancer, 实例缓存]
sources:
  - https://docs.spring.io/spring-cloud-commons/reference/4.3/spring-cloud-commons/loadbalancer.html
  - https://docs.spring.io/spring-cloud-commons/reference/4.3/spring-cloud-commons/common-abstractions.html
related:
  - spring-cloud/spring-cloud-openfeign
  - spring-cloud/spring-cloud-service-discovery
  - spring-cloud/spring-cloud-gateway
---

## 一句话答案

Spring Cloud LoadBalancer 把「选哪个实例」放在调用方本地完成：`ServiceInstanceListSupplier` 负责提供可用实例列表（外面可以再套缓存、健康过滤、同机房优先），`ReactorLoadBalancer` 按策略默认轮询地从列表里挑一个，最终把服务名替换成实例的 `host:port`。`@LoadBalanced` 的 `RestTemplate`、OpenFeign 的服务名调用、Gateway 的 `lb://` 路由都走这一条链，区别只在谁触发、返回同步还是响应式结果。它只负责选一次，重试和熔断是上层组件的事。

## 配置清单

默认实现已经能跑，改配置主要为了两件事：控制实例列表的新鲜度，以及决定失败后要不要换实例重试。缓存和重试是相乘关系，两个都调大会把故障放大成流量。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `spring.cloud.loadbalancer.cache.ttl` | 35s | 实例列表缓存时间 | 太短会频繁回源注册中心 |
| `spring.cloud.loadbalancer.cache.enabled` | true | 是否启用实例列表缓存 | 关掉后每次选实例都回源 |
| `spring.cloud.loadbalancer.health-check.interval` | 25s | 主动健康检查间隔 | 只对支持健康检查的 supplier 生效 |
| `spring.cloud.loadbalancer.health-check.path` | 无 | 健康检查探测的路径 | 需要 supplier 支持才会被使用 |
| `spring.cloud.loadbalancer.retry.enabled` | true | 负载均衡侧重试开关 | 与 Feign 重试叠加会放大流量 |
| `spring.cloud.loadbalancer.retry.max-retries-on-next-service-instance` | 1 | 换实例重试的最大次数 | 只适合幂等请求 |
| `spring.cloud.loadbalancer.retry.max-retries-on-same-service-instance` | 0 | 同一实例重试的最大次数 | 同实例重试收益低，默认关闭 |
| `spring.cloud.loadbalancer.configurations` | default | 选择一套预设策略组合 | 内置 default 与 zone-preference |
| `spring.cloud.loadbalancer.zone` | 无 | 当前调用方所属的 zone | 配合 zone-preference 预设使用 |
| `spring.cloud.loadbalancer.nacos.enabled` | false | 启用 Nacos 自带的负载均衡实现 | 需要按权重选实例时打开，与自定义策略二选一，别同时开 |
| `@LoadBalancerClient` | 无 | 为某个服务指定负载均衡配置类 | `name` 是 serviceId，配置类不能被扫描到 |
| `@LoadBalancerClients` | 无 | 批量声明多个服务的配置 | `defaultConfiguration` 可设全局默认 |
| `@LoadBalanced` | 无 | 标记客户端按服务名解析地址 | 加了之后所有 URL 都会被当服务名解析 |

## 用法与示例

### 手动选实例：LoadBalancerClient

`LoadBalancerClient` 是命令式门面，`choose` 返回一个 `ServiceInstance`，适合需要自己拼 URL 的场景。它和 `@LoadBalanced` 的自动替换是同一套底层，只是把选择权交回给调用方。

```java
import org.springframework.cloud.client.ServiceInstance;
import org.springframework.cloud.client.loadbalancer.LoadBalancerClient;
import org.springframework.stereotype.Service;

@Service
public class ManualPickService {

    private final LoadBalancerClient loadBalancerClient;

    public ManualPickService(LoadBalancerClient loadBalancerClient) {
        this.loadBalancerClient = loadBalancerClient;
    }

    public String instanceOf(String serviceId) {
        // 按当前策略选一个实例，默认轮询，不会去重也不会检查健康
        ServiceInstance instance = loadBalancerClient.choose(serviceId);
        // 实例为 null 说明列表为空，常见原因是服务名写错或实例全被摘除
        if (instance == null) {
            throw new IllegalStateException("没有可用实例：" + serviceId);
        }
        return instance.getHost() + ":" + instance.getPort();
    }
}
```

### 换策略：自定义 ReactorLoadBalancer

默认是轮询，要随机或者按权重挑，就注册一个 `ReactorLoadBalancer<ServiceInstance>` 的 bean。实例列表不要自己拉，从 `LoadBalancerClientFactory` 里取现成的 supplier，缓存和健康过滤才不会丢。

```java
import org.springframework.cloud.client.ServiceInstance;
import org.springframework.cloud.loadbalancer.core.RandomLoadBalancer;
import org.springframework.cloud.loadbalancer.core.ReactorLoadBalancer;
import org.springframework.cloud.loadbalancer.core.ServiceInstanceListSupplier;
import org.springframework.cloud.loadbalancer.support.LoadBalancerClientFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.core.env.Environment;

// 这个类不能放进主应用扫描路径，否则会顶掉全局默认策略
public class RandomLoadBalancerConfig {

    @Bean
    public ReactorLoadBalancer<ServiceInstance> randomLoadBalancer(Environment environment,
            LoadBalancerClientFactory loadBalancerClientFactory) {
        // 服务名从环境里取，工厂按名字给出这个服务专属的子上下文
        String name = environment.getProperty(LoadBalancerClientFactory.PROPERTY_NAME);
        // 用工厂的 supplier 而不是自己 new 一个，缓存与健康检查才会继续生效
        return new RandomLoadBalancer(
                loadBalancerClientFactory.getLazyProvider(name, ServiceInstanceListSupplier.class), name);
    }
}
```

### 只给某个服务换策略：@LoadBalancerClient

全局换策略影响面太大，通常只给一两个服务定制。`@LoadBalancerClient` 把配置类绑定到指定 serviceId，名字对不上就不会生效，`name` 写错的现象是策略看起来没换。

```java
import org.springframework.cloud.loadbalancer.annotation.LoadBalancerClient;
import org.springframework.context.annotation.Configuration;

// name 是 serviceId，configuration 指向不在扫描路径上的自定义配置类
// 只影响 user-service 一个服务，其余服务继续用全局默认的轮询策略
@Configuration
@LoadBalancerClient(name = "user-service", configuration = RandomLoadBalancerConfig.class)
public class UserServiceLoadBalancerConfig {
}
```

### 缓存与健康检查：控制实例列表的新鲜度

实例列表不是每次请求都去注册中心拉，而是按 TTL 缓存。缓存越短越新鲜，但注册中心压力越大；健康检查则能在一个 TTL 周期内更早发现坏实例，代价是额外的探测流量。

```yaml
spring:
  cloud:
    loadbalancer:
      cache:
        # 缓存时间决定实例下线的最大延迟窗口，别和注册中心的剔除时间长得离谱
        ttl: 10s
        enabled: true
      health-check:
        # 主动探活间隔，只对装配了健康检查 supplier 的服务生效
        interval: 10s
        # 探活路径要和被调服务的健康检查端点一致
        path: /actuator/health
```

### 排查「没有可用实例」

`No instances available` 是最常见的报错，原因分三类：服务名不对、注册表里确实没有实例、本地缓存还没刷新。先确认前两类，再动缓存配置。

```properties
# 先关掉缓存直接回源一次，能把「缓存没刷新」和「注册表里真没有」区分开
spring.cloud.loadbalancer.cache.enabled=false
# 换实例重试只对幂等请求有意义，写操作要谨慎打开
spring.cloud.loadbalancer.retry.max-retries-on-next-service-instance=1
# 同实例重试默认 0，保持默认即可，同一个实例重试收益很低
spring.cloud.loadbalancer.retry.max-retries-on-same-service-instance=0
```

## 底层它是干嘛的

负载均衡组件在链路里的职责是「把服务名翻译成一次具体的目标地址」。它按服务名维护一个延迟初始化的子上下文：`ServiceInstanceListSupplier` 提供实例流，外层缓存按 TTL 决定多久回源一次，健康检查 supplier 负责过滤掉探测不通过的实例；`ReactorLoadBalancer` 拿到这份列表后按策略选一个 `ServiceInstance`。选择本身不重试也不熔断，失败处理交给调用方的重试拦截器或熔断器。响应式链路走的是同一条路，只是把结果包装成 `Mono`，同步客户端则在内部阻塞等待这个结果。

## 追问与加分点

- **默认策略是什么，怎么换？** 默认 `RoundRobinLoadBalancer`。换某个服务用 `@LoadBalancerClient(configuration = ...)`，换全局默认注册一个 `ReactorLoadBalancer<ServiceInstance>` 的 bean。
- **第一次调用为什么明显慢？** `LoadBalancerClientFactory` 是懒加载的，首次要拉实例列表并初始化缓存，这就是「冷启动第一跳慢」。可以做预热，或让健康检查先跑一轮。
- **重试和负载均衡的边界在哪？** 负载均衡只选一次，重试在 Feign 或重试拦截器外层。重试次数要和实例数一起算，否则一次失败会被放大成 N 次请求打到不同实例。
- **多个 zone / 同机房优先怎么配？** 用 `spring.cloud.loadbalancer.configurations=zone-preference` 加上 `spring.cloud.loadbalancer.zone`，同 zone 实例优先，跨 zone 作为兜底。
- **Nacos 的权重为什么不生效？** 标准实现只做轮询和随机，不读权重。要按权重分流得自己写 supplier 或 balancer，或者启用 Nacos 提供的实现，但两套策略只能留一套。

## 别踩的坑

- **现象**：给固定 IP 的 `RestTemplate` 加了 `@LoadBalanced`，调用报 `No instances available`。**原因**：拦截器把所有 URL 的 host 都当 serviceId 去解析。**修法**：只给按服务名调用的那个 `RestTemplate` 加注解，直连的另建一个 bean。
- **现象**：给一个服务换了策略，其他服务的策略也跟着变了。**原因**：自定义配置类被 `@ComponentScan` 扫进主容器，变成全局默认。**修法**：把配置类放到启动类扫描范围之外，只用 `configuration` 属性引用。
- **现象**：实例刚停就出现大量连接拒绝。**原因**：注册中心注销和缓存 TTL 都有延迟，加上没做优雅停机。**修法**：先注销并等一个大于缓存 TTL 的窗口，再停进程，同时打开健康检查。
- **现象**：每次请求都查一次注册中心，响应时间抖动明显。**原因**：`ServiceInstanceListSupplier` 没套缓存，被换成了每次直接回源的实现。**修法**：保留默认的缓存 supplier 再叠加自定义逻辑，别把缓存层整个替换掉。
- **现象**：调用直接抛 `IllegalStateException: No instances available for order-service`。**原因**：负载均衡器拿到的实例列表为空——注册中心没这个服务、健康检查把实例全摘了，或服务名拼错。**修法**：先查注册中心实例列表与健康状态，再核对调用的 serviceId 大小写；只有确认实例存在后再看缓存 TTL。