---
id: spring-cloud-service-discovery
topic: spring-cloud
title: '服务注册与发现：Nacos 与 Eureka 怎么选'
level: 进阶
readingMinutes: 9
summary: 注册、续约、剔除三件事决定服务能否被找到，选型先看一致性取舍与运维形态。
tags: [服务发现, 注册中心, DiscoveryClient]
sources:
  - https://docs.spring.io/spring-cloud-commons/reference/4.3/spring-cloud-commons/common-abstractions.html
  - https://docs.spring.io/spring-cloud-commons/reference/4.3/spring-cloud-commons/loadbalancer.html
related:
  - spring-cloud/spring-cloud-load-balancer
  - spring-cloud/spring-cloud-openfeign
  - project/project-deploy
---

## 一句话答案

注册发现解决的是「实例地址会变，调用方不能把 IP 写死」：实例启动后登记自己，定期续约证明还活着，注册中心把失联实例剔掉；调用方按服务名取一份实例列表，再交给负载均衡挑一个。Spring Cloud 把这套动作抽象成 `DiscoveryClient`，换注册中心主要换 starter 和配置，业务代码基本不动。Nacos 与 Eureka 的差异不在抽象层，而在运维形态与一致性取舍：要不要一个组件同时管注册和配置，网络分区时宁可留过期实例还是宁可拒绝读。

## 配置清单

前几行是 Nacos 发现端的配置，中间是 Eureka 客户端的等价配置，最后两行是抽象层自带的兜底能力。两套注册中心不要同时接，混在一起会让「到底注册到哪儿」变成排查噩梦。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `spring.cloud.nacos.discovery.server-addr` | 无（必填） | Nacos 注册中心地址 | 多个用逗号分隔，形如 `host:8848` |
| `spring.cloud.nacos.discovery.namespace` | public | 注册到哪个命名空间 | 填充的是命名空间 ID 不是名字，写错就是注册了查不到 |
| `spring.cloud.nacos.discovery.group` | DEFAULT_GROUP | 服务分组 | 注册端与发现端必须一致 |
| `spring.cloud.nacos.discovery.ip` | 自动探测网卡 | 显式指定注册的 IP | 多网卡与容器场景必配 |
| `spring.cloud.nacos.discovery.weight` | 1.0 | 实例权重 | Spring Cloud LoadBalancer 默认不读权重 |
| `spring.cloud.nacos.discovery.ephemeral` | true | 是否临时实例（心跳保活） | 改成 false 后靠服务端主动探测 |
| `spring.cloud.nacos.discovery.register-enabled` | true | 只发现不注册 | 纯调用方与网关类服务常设 false |
| `eureka.client.service-url.defaultZone` | `http://localhost:8761/eureka/` | Eureka 注册中心地址 | 多节点用逗号分隔 |
| `eureka.client.register-with-eureka` | true | 是否把自己注册上去 | 只消费不提供服务的应用设为 false |
| `eureka.client.fetch-registry` | true | 是否把注册表拉到本地缓存 | 设为 false 基本等于放弃服务发现 |
| `eureka.instance.prefer-ip-address` | false | 用 IP 而不是主机名注册 | 容器环境通常设为 true |
| `spring.cloud.discovery.client.simple.instances` | 无 | 用静态实例清单替代注册中心 | 形状是 `.<serviceId>[0].uri`，适合本地联调 |
| `@EnableDiscoveryClient` | 无 | 早期用来手动开启发现客户端 | Commons 新版已不要求，classpath 有实现即生效 |

## 用法与示例

### Nacos 注册与发现的最小配置

接入 Nacos 只需要 starter 加一组地址配置。生产上更常见的需求是「网关只发现、不注册自己」，用一个开关就能解决，不用为它单独维护一份依赖。

```yaml
spring:
  application:
    # 服务名是注册与发现的主键，同一个服务必须全集群一致
    name: order-service
  cloud:
    nacos:
      discovery:
        # 注册中心地址，多个节点用逗号分隔，避免单点
        server-addr: 127.0.0.1:8848
        # 命名空间隔离环境，这里填的是 ID；填名字会导致实例注册到 public
        namespace: 7c3f9a1e-2b4d-4f6a-9c11-prod
        # 分组参与「查实例」的匹配，注册端和发现端不一致就查不到
        group: ORDER_GROUP
        # 只做调用方的服务不需要被别人发现，关掉自注册减少无效心跳
        register-enabled: false
```

### 用 DiscoveryClient 按服务名查实例

`DiscoveryClient` 是 Spring Cloud Commons 定义的抽象接口，注入后就能拿到某个服务当前的全部实例。业务代码依赖这个接口而不是某个注册中心的客户端，换实现时不用改代码。

```java
import java.util.List;
import org.springframework.cloud.client.ServiceInstance;
import org.springframework.cloud.client.discovery.DiscoveryClient;
import org.springframework.stereotype.Service;

@Service
public class InstanceQueryService {

    private final DiscoveryClient discoveryClient;

    // 构造器注入的是接口，具体实现由注册中心的 starter 提供
    public InstanceQueryService(DiscoveryClient discoveryClient) {
        this.discoveryClient = discoveryClient;
    }

    public List<ServiceInstance> instancesOf(String serviceId) {
        // 拿到的实例列表可能来自本地缓存，刚下线的实例还会短暂存在
        return discoveryClient.getInstances(serviceId);
    }

    public int healthyCount(String serviceId) {
        // 实例元数据里常放 zone、version、weight，灰度与同机房优先都靠它
        return (int) instancesOf(serviceId).stream()
                .filter(instance -> instance.getMetadata().containsKey("zone"))
                .count();
    }
}
```

### Eureka 客户端的等价配置

自建 Eureka 的写法与 Nacos 不同但语义一致，都是「地址 + 是否注册 + 是否拉取」。迁移时按这三点逐项对照，就能确认能力没有遗漏。

```yaml
server:
  # Eureka 服务端默认端口，客户端配置里不要写死到这个值
  port: 8761
eureka:
  client:
    service-url:
      # 注册中心地址，集群模式下把多个节点都列出来
      defaultZone: http://eureka-1:8761/eureka/,http://eureka-2:8762/eureka/
    # 只做调用方的服务不用把自己挂上去
    register-with-eureka: false
    # 必须拉取注册表，否则本地没有任何实例可用
    fetch-registry: true
  instance:
    # 容器里主机名不可解析，用 IP 注册才能被其他网段访问
    prefer-ip-address: true
```

### 让负载均衡按服务名选实例

注册发现只负责「有哪些实例」，真正把服务名换成地址的是 Spring Cloud LoadBalancer。给 `RestTemplate` 加 `@LoadBalanced` 后，URL 里的 host 会被当成 serviceId 去查实例。

```java
import org.springframework.cloud.client.loadbalancer.LoadBalanced;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestTemplate;

@Configuration
public class ClientConfig {

    // 加了 @LoadBalanced，URL 的 host 才会被当作服务名解析
    // 需要调固定 IP 的第三方接口时另建一个不加注解的 bean，避免被误解析
    @Bean
    @LoadBalanced
    public RestTemplate restTemplate() {
        return new RestTemplate();
    }
}
```

```java
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

@Service
public class OrderClient {

    private final RestTemplate restTemplate;

    public OrderClient(RestTemplate restTemplate) {
        this.restTemplate = restTemplate;
    }

    public String queryOrders(long userId) {
        // 这里的 order-service 是服务名，不是真实主机名，由 LoadBalancer 换成实例地址
        // 返回类型保持字符串，生产上通常换成约定的响应对象交给解码器处理
        return restTemplate.getForObject("http://order-service/api/orders?userId={id}", String.class, userId);
    }
}
```

### 多网卡与容器环境的注册 IP

默认按主机名或第一块网卡注册，容器里经常拿到一个别人访问不到的地址。显式指定 IP 并补上元数据，既是连通性修复，也是灰度与同机房路由的入口。

```properties
# 显式指定注册地址，避免容器内网 IP 被注册出去导致跨网段不通
spring.cloud.nacos.discovery.ip=10.20.30.41
# 元数据会随实例一起被调用方读到，用来做灰度、机房与版本路由
spring.cloud.nacos.discovery.metadata.version=v2
# 指定集群名，同集群优先由负载均衡侧的 zone 策略消费
spring.cloud.nacos.discovery.cluster-name=SH-A
```

## 底层它是干嘛的

注册发现由三个角色配合：注册中心负责存储实例表，客户端 starter 负责把本机地址登记上去并按固定节奏续约，调用方的 `DiscoveryClient` 实现负责把实例表拉到本地缓存。Spring Cloud 在这一层只做抽象和自动配置，`DiscoveryClient` 的每次调用都落在缓存上，真正的网络拉取由后台线程按间隔执行，所以「实例下线后还能被打到」本质是缓存新鲜度问题。当调用方需要选一个实例时，负载均衡组件从同一份缓存里取列表，选完再把服务名替换成真实地址，注册中心与业务请求之间始终隔着一层本地缓存。

## 追问与加分点

- **为什么实例下线了还有流量打进来？** 注销请求、注册中心删除、各调用方缓存刷新是三段独立延迟。优雅停机要先从注册中心注销，再等一个大于客户端缓存刷新周期的窗口，最后才关 Tomcat 和连接池。
- **心跳间隔和剔除时间怎么定？** 剔除阈值至少覆盖两三次心跳丢失，否则一次长 GC 或网络抖动就会误剔除，引发整批实例被摘。这个值和调用方缓存周期要一起看，不是越灵敏越好。
- **`@EnableDiscoveryClient` 还要不要写？** 新版 Commons 不再要求，classpath 上有实现就自动生效。写了不报错，但容易让人误以为「不写就不生效」，排查时反而被误导。
- **本地缓存会读到已下线实例吗？** 会，这是 AP 型注册中心的固有代价。兜底是调用失败后重试并刷新实例列表，而不是假设列表永远准确。
- **双注册中心有必要吗？** 迁移期常见：新老中心同时注册，消费方按灰度切。代价是两边数据不一致，属于过渡手段，不应长期保留。

## 别踩的坑

- **现象**：注册中心里能看到实例，调用方却始终查不到。**原因**：命名空间或分组在注册端与发现端写得不一样，匹配不上。**修法**：把命名空间 ID、group 写进同一份部署配置，注册与发现共用同一组值。
- **现象**：跨网段调用超时，注册中心里显示的 IP 根本 ping 不通。**原因**：多网卡机器或容器注册了内网 IP，默认探测网卡选错了。**修法**：显式配置 `spring.cloud.nacos.discovery.ip` 或 `eureka.instance.prefer-ip-address=true` 加固定 IP。
- **现象**：改完配置重启，调用方长时间还在往旧实例发请求。**原因**：客户端缓存和负载均衡缓存各有一份 TTL，刷新不同步。**修法**：只保留一层缓存并明确 TTL，配合主动健康检查缩短失效窗口。
- **现象**：某些服务启动日志里没有注册记录，服务却能正常调用别人。**原因**：`register-enabled` 或 `register-with-eureka` 被关了，只发现不注册。**修法**：先确认这个开关是设计如此还是误配，纯调用方可以保留，被调用方必须打开。
- **现象**：启动或心跳阶段刷 `Cannot execute request on any known server`。**原因**：Eureka 客户端连不上任意一台 Eureka Server（地址、端口、context-path 或安全认证不对），注册与续约都失败。**修法**：核对 `eureka.client.service-url.defaultZone` 完整地址与网络可达性；生产环境至少配两个地址避免单点。