---
id: spring-cloud-config
topic: spring-cloud
title: 配置中心：Nacos 与 Spring Cloud Config
level: 进阶
readingMinutes: 7
summary: 配置中心管的是启动时拉取与运行时刷新两件事，刷新边界比拉取更容易出错。
tags: [配置中心, RefreshScope, 配置加密]
sources:
  - https://docs.spring.io/spring-cloud-config/reference/4.3/client.html
  - https://docs.spring.io/spring-cloud-commons/reference/4.3/spring-cloud-commons/application-context-services.html
  - https://docs.spring.io/spring-cloud-config/reference/4.3/server/encryption-and-decryption.html
---

## 一句话答案

配置中心把配置从镜像和代码仓库里拿出来，解决两件事：应用启动时按「应用名 + profile + label」拉取对应环境的配置；运行中改配置后，让指定 bean 重新绑定。Spring Cloud Config 是 server 加 client 的拉取模型，Spring Boot 2.4 起客户端默认用 `spring.config.import` 接入，不再需要 `bootstrap.yml`；Nacos 把注册与配置放在同一个组件里，省一次部署。刷新不是热更新整个容器：`@RefreshScope` 只重建被标注的 bean，没标的地方改了也不会生效。

## 展开讲

**拉取：按坐标取一份 Environment。** Config Server 对外暴露的是 `/{application}/{profile}/{label}` 三个维度，底层 Environment Repository 可以是 Git、文件系统、JDBC、Redis 等后端。客户端默认用 `spring.application.name` 当 application、当前激活的 profile 当 profile，这三个值都能用 `spring.cloud.config.*` 覆盖。所以「多环境」在 Config Server 里就是不同 profile 或不同 label（分支），不需要为每个环境部署一套 server。

**接入方式在 Boot 2.4 之后变了。** 当前文档写得很明确：Boot 2.4 引入 `spring.config.import`，它现在是绑定 Config Server 的默认方式。写 `spring.config.import=optional:configserver:` 会连默认地址 `http://localhost:8888`，`optional:` 前缀表示连不上也继续启动；去掉前缀就连不上直接失败。import 里带的 URL 优先级高于 `spring.cloud.config.uri`。老的 bootstrap 方式仍然可用，但要通过 `spring.cloud.bootstrap.enabled=true`（必须是系统属性或环境变量）或引入 `spring-cloud-starter-bootstrap` 显式打开——升级到 Spring Cloud 2025.x 后如果配置拉不到，先检查是不是还在依赖一个没生效的 `bootstrap.yml`。

**刷新：代理加缓存，只影响被标注的 bean。** 配置变更会发布 `EnvironmentChangeEvent`，监听方据此重新绑定 `@ConfigurationProperties`、刷新日志级别等。但 `@Value` 注入的值在 bean 初始化时就固定了，要跟着变，bean 必须落在 refresh scope 里。`@RefreshScope` 的 bean 是延迟初始化的代理，scope 本身充当已初始化值的缓存；`RefreshScope` 作为容器里的 bean 提供 `refreshAll()`，清掉目标缓存后下次调用才重建。触发方式可以是 `/actuator/refresh`，多实例部署时更好的做法是用 Spring Cloud Bus 广播事件，而不是让每个实例各自轮询。文档还特别提醒：`@RefreshScope` 标在 `@Configuration` 类上技术上可行，但类里定义的 `@Bean` 并不会因此都进 refresh scope，依赖它们的 bean 也不会自动更新。

**加密与多环境。** 远端配置里以 `{cipher}` 开头的值由 server 端解密后再通过 HTTP 下发，客户端拿到的是明文；解不开的值会被移除并换成 `invalid` 前缀，避免密文被当密码误用。加解密端点 `/encrypt`、`/decrypt` 的前提是被保护起来、只允许受信调用。服务端支持对称密钥或密钥对，生产更推荐密钥对并做轮换。多环境与灰度的常见组合是：profile 定环境、label 定分支，实例级差异用启动参数覆盖；配置中心不可用时靠多 URL 或注册发现做高可用。

```java
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

public class ConfigSnapshot {

    // 用不可变快照整体替换：读线程要么看到旧配置，要么看到新配置，不会读到改了一半的状态
    private final AtomicReference<Map<String, String>> current =
            new AtomicReference<>(Map.of());

    public String get(String key, String defaultValue) {
        return current.get().getOrDefault(key, defaultValue);
    }

    public void reload(Map<String, String> fresh) {
        // 复制一份再发布，防止调用方后续修改 map 影响正在读的线程
        current.set(Map.copyOf(fresh));
    }
}
```

## 追问与加分点

- **为什么改了配置，`@Value` 注入的字段没变？** 它只在 bean 初始化时解析一次。要么把 bean 放进 refresh scope，要么改用 `@ConfigurationProperties` 绑定，或自己监听变更事件重新赋值。
- **`optional:` 和 `fail-fast` 怎么选？** 配置缺失时是降级启动还是立刻失败，取决于业务：核心服务宁可启动失败也别带错配置跑；旁路服务去掉 `optional:` 反而会因为配置中心抖动拖垮发布。Config Client 的重试不是默认就有的：要先设 `spring.cloud.config.fail-fast=true`，并把 `spring-retry` 和 `spring-boot-starter-aop` 放进 classpath，否则不会重试。满足这两个前提后，默认行为是重试 6 次、初始退避 1000ms、后续乘数 1.1，可用 `spring.cloud.config.retry.*` 调整。
- **Nacos Config 和 Spring Cloud Config 的差别在哪？** 主要在部署形态和变更通知方式：Nacos 把注册与配置合成一个组件，客户端能收到变更通知；Config Server 是标准拉模型，刷新靠客户端主动触发或总线广播。抽象层都用 Environment 和 refresh scope，所以业务代码差别不大，具体推送细节以 Nacos 官方文档为准。
- **配置需要版本化和回滚怎么办？** 用 Git 做后端天然有提交历史和回滚；label 指向分支或 tag，就等于按版本取配置。

## 别踩的坑

- 把数据库密码明文提交进配置仓库。用 `{cipher}` 加密，并且确认 `/encrypt`、`/decrypt` 端点没有裸奔在公网。
- 以为在 `@Configuration` 上加 `@RefreshScope` 就全类生效，结果依赖这些 bean 的服务仍拿旧值。
- 刷新只换了配置值，已经建好的连接池、线程池不会自动重建；改数据源 URL 这类配置要接受「需要重启或重建 bean」。
- 配置中心单点加 `fail-fast` 等于把所有服务的启动绑在一个点上，多实例、多 URL 和超时重试要一起设计。