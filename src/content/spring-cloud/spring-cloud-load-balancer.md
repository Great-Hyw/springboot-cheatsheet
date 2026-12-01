---
id: spring-cloud-load-balancer
topic: spring-cloud
title: '客户端负载均衡：实例怎么选'
level: 进阶
readingMinutes: 9
summary: 讲清 ServiceInstanceListSupplier 供实例、ReactorLoadBalancer 选实例与轮询/随机策略切换，以及和 OpenFeign、Gateway 的对接关系。
tags: [负载均衡, LoadBalancer, OpenFeign]
sources:
  - https://docs.spring.io/spring-cloud-commons/reference/4.3/spring-cloud-commons/loadbalancer.html
  - https://docs.spring.io/spring-cloud-commons/reference/4.3/spring-cloud-commons/common-abstractions.html
related:
  - spring-cloud/spring-cloud-openfeign
  - spring-cloud/spring-cloud-gateway
  - spring-cloud/spring-cloud-service-discovery
---

## 一句话答案

Spring Cloud LoadBalancer 把「选哪个实例」放在调用方本地完成：`ServiceInstanceListSupplier` 负责提供可用实例列表（可叠加缓存、健康过滤），`ReactorLoadBalancer` 按策略（默认轮询）从列表里挑一个，`LoadBalancerClient` 再把服务名替换成实例的 `host:port`。`@LoadBalanced` 的 `RestTemplate`/`WebClient`、OpenFeign 和 Gateway 的 `lb://` 路由，最终都走这一条链，区别只在谁触发、返回的是同步还是响应式结果。

## 展开讲

以下机制以 Spring Cloud Commons 4.3、Spring Cloud OpenFeign 4.3 为基线核对；官方参考文档当前展示 latest 版本，语义与 4.3 一致。

### 为什么要客户端做负载均衡

传统的 Nginx/LVS 在流量入口做转发，调用方只需要知道一个 VIP；客户端负载均衡让调用方直接拿到实例清单并自己选，省掉一次转发和一层入口带宽，代价是把实例清单、健康判断和策略下放到 SDK 里。微服务间调用之所以能「多实例自动分流」，靠的就是这两件事的配合：注册中心负责「有哪些实例」，负载均衡负责「这一次选哪个」。

### 一条调用链上的角色

- `LoadBalancerClientFactory`：按服务名维护 `LoadBalancer` 和 `ServiceInstanceListSupplier` 的上下文，是懒加载的。
- `BlockingLoadBalancerClient` / `ReactiveLoadBalancerClient`：同步与响应式两种门面，`choose(serviceId)` 返回 `ServiceInstance`。
- `ReactorLoadBalancer<ServiceInstance>`：策略实现，默认 `RoundRobinLoadBalancer`，官方另提供 `RandomLoadBalancer`。
- `ServiceInstanceListSupplier`：实例来源，默认 `DiscoveryClientServiceInstanceListSupplier` 从 `DiscoveryClient` 拉，外面可以再套 `CachingServiceInstanceListSupplier`（缓存）、`HealthCheckServiceInstanceListSupplier`（主动探测）、`ZonePreferenceServiceInstanceListSupplier`（同 zone 优先）。

### 一次选实例的时序

1. 调用方保留服务名发起请求，例如 `http://user-service/api/users/1`；这个 `user-service` 就是 serviceId。
2. 拦截器取出 URI 里的 host 当 serviceId，向 `LoadBalancerClientFactory` 要该服务的 `LoadBalancer`。
3. `ServiceInstanceListSupplier#get()` 返回实例列表流。默认走缓存，缓存过期才回源注册中心，避免每次调用都打注册中心。
4. `loadBalancer.choose(request)` 按策略选出一个 `ServiceInstance`，同步链路里会阻塞等待结果。
5. 把 URI 的 `host:port` 替换成选中实例，发出真实 HTTP 请求；响应回来后再回到调用方。

失败处理不在这一步：负载均衡只负责选一次，重试是上层（Feign 的 `Retryer`、`RestTemplate` 的 `RetryLoadBalancerInterceptor`）的事，熔断又是另一层。把「选实例」和「重试」混在一个组件里，才会出现「重试风暴把下游打挂」。

### 策略怎么换

默认策略是轮询。换全局默认实现一个 `ReactorLoadBalancer<ServiceInstance>` 的 `@Bean`，或用配置类配合 `@LoadBalancerClient(name = "user-service", configuration = RandomConfig.class)` 只对某个服务生效。自定义配置类有两个硬要求：不要放在 `@ComponentScan` 能扫到的包下（否则会变成全局默认，污染其他服务）；在配置类里显式定义 `ReactorLoadBalancer` 或 `ServiceInstanceListSupplier`。

权重需要自己实现：Spring Cloud LoadBalancer 本身不带权重策略，Nacos 的权重放在实例元数据里，要写一个自定义 `ServiceInstanceListSupplier` 或 `ReactorLoadBalancer` 读元数据按权重挑选。这一点和 Nacos 自带的 `NacosLoadBalancer`（较新版本提供）要对齐，别同时开两套。

### 和 OpenFeign、Gateway 的关系

- OpenFeign：`FeignBlockingLoadBalancerClient` 把 `@FeignClient(name = "user-service")` 的服务名解析成实例；不写 `url` 就走负载均衡，写了 `url` 就直连、绕过负载均衡。
- Gateway：`ReactiveLoadBalancerClientFilter` 处理 `lb://user-service` 路由，在过滤器链里属于路由级过滤器，负责把 `lb://` 转成真实实例地址；Gateway 侧的限流、断言是另一组过滤器，别和负载均衡混在一起讲。
- WebClient：`@LoadBalanced` 的 `WebClient.Builder` 在响应式链路里同样走 `ReactorLoadBalancer`，不要在响应式调用里用阻塞版客户端。

### 实例「下线了还被打到」怎么解释

实例列表来自缓存，注册中心推送或缓存 TTL 决定新鲜度；健康检查（`spring.cloud.loadbalancer.health-check.*`）和优雅停机（先 `deregister` 再停流量）共同决定「打完最后一批请求再摘掉」。只开缓存不开健康检查，实例已经不可用了列表里还在；只开健康检查把间隔设得很短，又会把注册中心打爆。

```java
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * 用纯 JDK 模拟负载均衡选实例：轮询、随机、按权重三种策略，
 * 并演示「不健康实例先过滤」这一前置步骤。
 * Spring Cloud 里对应的是 ReactorLoadBalancer 与 ServiceInstanceListSupplier。
 */
public class LoadBalancerDemo {

    record Instance(String id, int weight, boolean healthy) {
    }

    static Instance roundRobin(List<Instance> instances, AtomicInteger counter) {
        List<Instance> healthy = instances.stream().filter(Instance::healthy).toList();
        if (healthy.isEmpty()) {
            throw new IllegalStateException("没有可用实例");
        }
        int index = Math.floorMod(counter.getAndIncrement(), healthy.size());
        return healthy.get(index);
    }

    static Instance random(List<Instance> instances) {
        List<Instance> healthy = instances.stream().filter(Instance::healthy).toList();
        if (healthy.isEmpty()) {
            throw new IllegalStateException("没有可用实例");
        }
        return healthy.get(ThreadLocalRandom.current().nextInt(healthy.size()));
    }

    static Instance weighted(List<Instance> instances) {
        List<Instance> healthy = instances.stream().filter(Instance::healthy).toList();
        int total = healthy.stream().mapToInt(Instance::weight).sum();
        int point = ThreadLocalRandom.current().nextInt(total);
        for (Instance instance : healthy) {
            point -= instance.weight;
            if (point < 0) {
                return instance;
            }
        }
        return healthy.get(healthy.size() - 1);
    }

    public static void main(String[] args) {
        List<Instance> instances = List.of(
                new Instance("user-1", 1, true),
                new Instance("user-2", 3, true),
                new Instance("user-3", 1, false));

        AtomicInteger counter = new AtomicInteger();
        for (int i = 0; i < 4; i++) {
            System.out.println("轮询选中 " + roundRobin(instances, counter).id());
        }
        System.out.println("随机选中 " + random(instances).id());
        System.out.println("加权选中 " + weighted(instances).id());
    }
}
```

项目里的落点是 `project/project-service` 之间的 Feign 调用：注册多个实例后，客户端自动分流；要验证效果就看两个实例的访问日志是不是交替出现。部署时 `project/project-deploy` 的多副本配置决定实例数量，注册中心的注销时机决定摘流是否干净。

## 追问与加分点

- **默认策略是什么，怎么换**：默认 `RoundRobinLoadBalancer`；换某个服务用 `@LoadBalancerClient(configuration = ...)`，换全局默认注册一个 `ReactorLoadBalancer<ServiceInstance>` 的 Bean。
- **第一次调用为什么明显慢**：`LoadBalancerClientFactory` 懒加载，首次要拉实例列表并初始化缓存，这就是常见的「冷启动第一跳慢」；可以做预热或让健康检查先跑一轮。
- **重试和负载均衡的边界**：负载均衡只选一次，重试在 Feign/`RestTemplate` 外层；重试次数和实例数要一起考虑，否则一次失败会被放大成 N 次请求。
- **多 zone / 同机房优先怎么配**：给实例打 zone 元数据，用 `ZonePreferenceServiceInstanceListSupplier` 优先同 zone，跨 zone 作为兜底。
- **Nacos 权重为什么不生效**：Spring Cloud LoadBalancer 无内置权重策略，Nacos 权重在元数据里，需要自定义 supplier/balancer；或者直接启用 Nacos 提供的 `NacosLoadBalancer`，但不要和自定义策略同时启用。

## 别踩的坑

- 给固定 IP 的 `RestTemplate` 加了 `@LoadBalanced`：现象是把 IP 当 serviceId 去解析、报 `No instances available`，原因是拦截器对所有请求都做服务名替换，修法是只给「按服务名调用」的那个 `RestTemplate` 加注解。
- 自定义负载均衡配置类被组件扫描成全局默认：现象是其他服务的策略也被改了，原因是没有隔离 `@LoadBalancerClient` 的配置类包路径，修法是把配置类放到主应用扫描范围之外，或用 `@LoadBalancerClients` 显式声明。
- 只换策略不加缓存：现象是每个请求都查一次注册中心、RT 抖动明显，原因是 `ServiceInstanceListSupplier` 没有套缓存，修法是保留默认的 `CachingServiceInstanceListSupplier` 再叠加自定义逻辑。
- 实例刚停就报大量连接拒绝：现象是摘流不干净，原因是注册中心注销与缓存 TTL 有延迟、也没做优雅停机，修法是先 `deregister`、等缓存过期窗口再停进程，同时打开健康检查。
- 响应式链路里调阻塞客户端：现象是线程池被打满、吞吐骤降，原因是在 `WebClient` 的响应式流里用了阻塞版 `RestTemplate`，修法是统一用响应式客户端并保持整条链非阻塞。