---
id: spring-cloud-config
topic: spring-cloud
title: '配置中心：Nacos 与 Spring Cloud Config'
level: 进阶
readingMinutes: 9
summary: 配置中心管的是启动时拉取与运行时刷新两件事，刷新边界比拉取更容易出错。
tags: [配置中心, RefreshScope, 配置加密]
sources:
  - https://docs.spring.io/spring-cloud-config/reference/4.3/client.html
  - https://docs.spring.io/spring-cloud-config/reference/4.3/server/encryption-and-decryption.html
related:
  - interview/interview-config-priority
  - spring-boot/spring-boot-config-binding
  - project/project-deploy
---

## 一句话答案

配置中心把配置从镜像和代码仓库里拿出来，解决两件事：应用启动时按「应用名 + profile + label」拉取对应环境的配置；运行中改配置后，让指定 bean 重新绑定。Spring Cloud Config 是 server 加 client 的拉取模型，Boot 2.4 起客户端默认用 `spring.config.import` 接入，不再需要 `bootstrap.yml`；Nacos 把注册与配置放在同一个组件里，省一次部署。刷新不是热更新整个容器：`@RefreshScope` 只重建被标注的 bean，没标的地方改了也不会生效。

## 配置清单

前几行是 Nacos 配置端，中间是 Spring Cloud Config 客户端，最后一行是刷新入口。远端配置和本地配置的优先级由导入方式决定，排查「哪个值生效」时先看这里。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `spring.config.import` | 无 | 声明从配置中心导入配置 | `optional:` 前缀表示连不上也继续启动 |
| `spring.cloud.nacos.config.server-addr` | 无（必填） | Nacos 配置中心地址 | 可与注册中心共用同一个地址 |
| `spring.cloud.nacos.config.namespace` | public | 配置所在命名空间 | 填的是命名空间 ID，与发现端保持一致 |
| `spring.cloud.nacos.config.group` | DEFAULT_GROUP | 配置分组 | 环境隔离靠命名空间加分组两层 |
| `spring.cloud.nacos.config.file-extension` | properties | 配置的数据格式 | 用 yaml 时写 yaml，默认会按 properties 解析 |
| `spring.cloud.nacos.config.prefix` | `${spring.application.name}` | dataId 的前缀 | 改这里前先确认 Nacos 上真实存在的 dataId |
| `spring.cloud.nacos.config.refresh-enabled` | true | 监听配置变更并刷新 | 关掉后只能靠重启或手动刷新 |
| `spring.cloud.nacos.config.shared-configs[0].data-id` | 无 | 多服务共享的配置文件 | 适合放公共中间件连接参数 |
| `spring.cloud.config.uri` | `http://localhost:8888` | Config Server 地址 | 用 import 时 URL 内的地址优先级更高 |
| `spring.cloud.config.fail-fast` | false | 拉取失败时是否启动失败 | 需要配合 spring-retry 才有重试能力 |
| `spring.cloud.config.discovery.enabled` | false | 通过注册中心找到 Config Server | 省去把 server 地址写死在每个服务里 |
| `management.endpoints.web.exposure.include` | [health] | 暴露 refresh 端点 | refresh 是 spring-cloud-context 带来的扩展端点，不在 Boot 内置端点表里 |

## 用法与示例

### 用 spring.config.import 接入 Nacos 配置

Boot 2.4 之后的接入方式统一收敛到 `spring.config.import`，不再需要 bootstrap 上下文。import 里写 `optional:` 与否，直接决定配置中心不可用时应用是降级启动还是启动失败，这是接入时最该先想清楚的一件事。

```yaml
spring:
  application:
    # 服务名同时也是 Nacos 上 dataId 的默认前缀
    name: order-service
  config:
    # optional: 表示配置中心连不上也继续启动，核心服务建议去掉
    import: optional:nacos:order-service.yaml
  cloud:
    nacos:
      config:
        # 配置中心和注册中心可以共用一套 Nacos，运维只维护一个组件
        server-addr: 127.0.0.1:8848
        # 命名空间 ID 决定去哪个环境拉配置，填名字会静默落到 public
        namespace: 7c3f9a1e-2b4d-4f6a-9c11
        # 指定 yaml 后按 YAML 解析，否则默认按 properties 解析导致结构错乱
        file-extension: yaml
```

### 让 bean 跟着配置一起刷新

刷新只对落在 refresh scope 里的 bean 生效。`@Value` 注入的值在初始化时就已经固定，加了 `@RefreshScope` 之后 bean 被代理，配置变更后下一次访问才会重建实例。

```java
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.context.config.annotation.RefreshScope;
import org.springframework.stereotype.Component;

@Component
// 标了 @RefreshScope 的 bean 会被代理，刷新后清缓存、下次调用重建
@RefreshScope
public class PayChannelConfig {

    // 这个值只在 bean 初始化时解析一次，没有 @RefreshScope 改了也不生效
    @Value("${app.pay.channel}")
    private String channel;

    // 注意：每次重建出的新实例才带着新值，已注入到别处的旧引用不会自动更新
    public String currentChannel() {
        return channel;
    }
}
```

### 触发刷新：端点与刷新开关

Boot 3.5 的内置端点清单里并没有 refresh，它是 classpath 上出现 spring-cloud-context 时才注册的扩展端点，所以暴露方式仍然是列进 `exposure.include`。多实例部署时更好的做法是用总线广播，而不是每个实例各点一次。

```properties
# refresh 由 spring-cloud-context 提供，暴露方式仍然是加进 include 列表
management.endpoints.web.exposure.include=health,refresh
# 拉取失败直接让启动失败，避免带着空配置上线后被流量打穿
spring.cloud.config.fail-fast=true
# 开重试前要确认 classpath 上有 spring-retry 和 AOP，否则这个开关不会生效
spring.cloud.config.retry.initial-interval=1000
```

### 接入 Spring Cloud Config Server

Config Server 是标准的拉取模型，应用名、profile、label 三个维度决定取哪份配置。把 server 注册到注册中心之后，客户端就不用写死地址，扩容和迁移都不影响业务配置。

```yaml
spring:
  config:
    # 直写 server 地址是最简单的接入方式，多实例时换成 discovery 方式
    import: optional:configserver:http://config-server:8888
  cloud:
    config:
      # 通过注册中心里的 config-server 实例找到服务端
      discovery:
        enabled: true
        service-id: config-server
      # label 对应 Git 分支或 tag，多环境也可以用 profile 区分
      label: release-2026
```

### 敏感配置加密：{cipher} 与加解密端点

远端仓库里不应该出现明文密码。服务端用对称密钥或密钥对解密以 `{cipher}` 开头的值，客户端拿到的是已经解开的明文，仓库里始终只有密文。

```yaml
# 以 {cipher} 开头的值由服务端解密后下发，客户端拿到的就是明文
# 密钥只放在服务端，仓库和客户端都不出现，这才是加密的意义
spring:
  datasource:
    password: '{cipher}3f1c9a7b8e2d4f60a1b2c3d4e5f60718'
```

## 底层它是干嘛的

配置中心在框架里接的是配置数据加载链路，而不是业务代码。Boot 的 `ConfigDataLocationResolver` 和 `ConfigDataLoader` 是扩展点，任何实现这套机制的数据源都能用 `spring.config.import` 接入，Nacos、Consul、Vault 的 starter 都是这么做的。导入的配置最终合并进 `Environment`，和本地文件、命令行参数一起按来源排序，谁赢由来源优先级决定。刷新走的是另一条线：收到刷新请求后重新拉取远端配置、发布环境变更事件，`@ConfigurationProperties` 的 bean 被重新绑定，而 `@RefreshScope` 的 bean 则是清掉缓存等下次重建。

## 追问与加分点

- **为什么改了配置，`@Value` 注入的字段没变？** 它只在 bean 初始化时解析一次。要么把 bean 放进 refresh scope，要么改成 `@ConfigurationProperties` 绑定，要么自己监听变更事件重新赋值。
- **`optional:` 到底该不该加？** 配置缺失时是降级启动还是立刻失败，取决于业务：核心服务宁可启动失败也别带错配置跑；旁路服务加了 `optional:` 反而不会被配置中心抖动拖垮发布。
- **`fail-fast` 和重试是什么关系？** 重试要同时满足三个条件：`fail-fast=true`、classpath 上有 `spring-retry`、有 AOP 支持。默认重试 6 次、初始退避 1 秒、乘数 1.1，可用 `spring.cloud.config.retry.*` 调整。
- **Nacos Config 和 Spring Cloud Config 差别在哪？** 部署形态和变更通知方式：Nacos 一个组件同时管注册与配置、客户端能收到变更通知；Config Server 是标准拉模型，刷新靠客户端触发或总线广播。抽象层都是 Environment 加 refresh scope。
- **`@RefreshScope` 标在 `@Configuration` 类上有用吗？** 技术上能跑，但类里的 `@Bean` 并不会因此都进 refresh scope，依赖它们的 bean 也不会自动更新。要标就标到具体被注入的类上。

## 别踩的坑

- **现象**：升级后配置拉不到，启动却完全不报错。**原因**：还在依赖 `bootstrap.yml`，而新版本默认不启动 bootstrap 上下文。**修法**：改用 `spring.config.import` 重写接入配置，`spring-cloud-starter-bootstrap` 只作为过渡手段。
- **现象**：配置中心里改了值，重启后生效，不重启就一直用旧值。**原因**：bean 不在 refresh scope 里，或者 `refresh-enabled` 被关了。**修法**：给需要热更的 bean 加 `@RefreshScope` 或改成 `@ConfigurationProperties`，确认刷新开关打开。
- **现象**：配置中心抖动时全站启动失败。**原因**：所有服务都开了 `fail-fast`，启动期被绑在一个单点上。**修法**：给配置中心做多实例与多地址，合理设置超时重试，并评估哪些服务适合加 `optional:` 降级启动。
- **现象**：数据源 URL 改了，应用却还连旧库。**原因**：连接池是有状态资源，只在创建时读配置，刷新不会重建它。**修法**：接受这类配置需要重建 bean 或重启，不要强行热更。
- **现象**：启动报 `IllegalArgumentException: Could not resolve placeholder 'xxx' in value "${xxx}"`。**原因**：配置中心里没有这个键（profile/label 写错也算），又没给默认值。**修法**：先确认 `/{应用名}/{profile}/{label}` 路径下确有该键；需要容错时写 `${xxx:默认值}`，别把占位符裸着用。