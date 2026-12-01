---
id: spring-cloud-config
topic: spring-cloud
title: 配置中心：Nacos 与 Spring Cloud Config
level: 进阶
readingMinutes: 9
summary: 配置中心管的是启动时拉取与运行时刷新两件事，刷新边界比拉取更容易出错。
tags: [配置中心, RefreshScope, 配置加密]
sources:
  - https://docs.spring.io/spring-cloud-config/reference/4.3/client.html
  - https://docs.spring.io/spring-cloud-commons/reference/4.3/spring-cloud-commons/application-context-services.html
  - https://docs.spring.io/spring-cloud-config/reference/4.3/server/encryption-and-decryption.html
related:
  - interview/interview-config-priority
  - project/project-deploy
  - spring-boot/spring-boot-config-binding
---

## 一句话答案

配置中心把配置从镜像和代码仓库里拿出来，解决两件事：应用启动时按「应用名 + profile + label」拉取对应环境的配置；运行中改配置后，让指定 bean 重新绑定。Spring Cloud Config 是 server 加 client 的拉取模型，Spring Boot 2.4 起客户端默认用 `spring.config.import` 接入，不再需要 `bootstrap.yml`；Nacos 把注册与配置放在同一个组件里，省一次部署。刷新不是热更新整个容器：`@RefreshScope` 只重建被标注的 bean，没标的地方改了也不会生效。

## 展开讲

以下机制以 Spring Cloud Config 4.3 为基线核对；官方参考文档当前展示 latest 版本，语义与 4.3 一致。

### 拉取：按坐标取一份 Environment

Config Server 对外暴露的是 `/{application}/{profile}/{label}` 三个维度，底层 Environment Repository 可以是 Git、文件系统、JDBC、Redis 等后端。客户端默认用 `spring.application.name` 当 application、当前激活的 profile 当 profile，这三个值都能用 `spring.cloud.config.*` 覆盖。所以「多环境」在 Config Server 里就是不同 profile 或不同 label（分支），不需要为每个环境部署一套 server。

拉取到的结果最终合并进 `Environment`，优先级排在本地配置的特定位置——远端配置默认不会粗暴覆盖所有本地值，而是按 `spring.cloud.config.override-*` 开关决定是否「压过」本地。要排查「到底哪个值生效」，用 `/actuator/env` 看属性来源，比猜优先级顺序可靠。

### 接入方式在 Boot 2.4 之后变了

当前文档写得很明确：Boot 2.4 引入 `spring.config.import`，它现在是绑定 Config Server 的默认方式。写 `spring.config.import=optional:configserver:` 会连默认地址 `http://localhost:8888`，`optional:` 前缀表示连不上也继续启动；去掉前缀就连不上直接失败。import 里带的 URL 优先级高于 `spring.cloud.config.uri`。老的 bootstrap 方式仍然可用，但要通过 `spring.cloud.bootstrap.enabled=true`（必须是系统属性或环境变量）或引入 `spring-cloud-starter-bootstrap` 显式打开——升级到 Spring Cloud 2025.x 后如果配置拉不到，先检查是不是还在依赖一个没生效的 `bootstrap.yml`。

接入层由 `ConfigDataLocationResolver`/`ConfigDataLoader` 扩展点驱动，所以 `spring.config.import` 不只是 Config Server 专用：Nacos、Consul、Vault 的 starter 都通过同一机制扩展，写法风格一致。这也解释了为什么「加个依赖、写一行 import」就能接上新配置源。

### 刷新：代理加缓存，只影响被标注的 bean

配置变更会发布 `EnvironmentChangeEvent`，监听方据此重新绑定 `@ConfigurationProperties`、刷新日志级别等。但 `@Value` 注入的值在 bean 初始化时就固定了，要跟着变，bean 必须落在 refresh scope 里。`@RefreshScope` 的 bean 是延迟初始化的代理，scope 本身充当已初始化值的缓存；`RefreshScope` 作为容器里的 bean 提供 `refreshAll()`，清掉目标缓存后下次调用才重建。触发方式可以是 `/actuator/refresh`，多实例部署时更好的做法是用 Spring Cloud Bus 广播事件，而不是让每个实例各自轮询。文档还特别提醒：`@RefreshScope` 标在 `@Configuration` 类上技术上可行，但类里定义的 `@Bean` 并不会因此都进 refresh scope，依赖它们的 bean 也不会自动更新。

一次刷新的完整链路大概是这样：

1. 配置仓库提交变更，Config Server 读到新的 commit。
2. 某个实例收到 `/actuator/refresh`（或 Bus 广播事件）。
3. 实例重新拉取配置，`Environment` 被更新，发布 `EnvironmentChangeEvent`。
4. `ConfigurationPropertiesRebinder` 把带 `@ConfigurationProperties` 的 bean 重新绑定一遍。
5. `RefreshScope` 清空缓存，下一次访问被 `@RefreshScope` 标注的 bean 时重建实例。

注意第 4、5 步的差别：`@ConfigurationProperties` 不要求 refresh scope，重新绑定即可；而 `@Value`、`@Autowired` 注入到构造器的依赖只能靠 bean 重建，所以必须加 `@RefreshScope`。

### 加密与多环境

远端配置里以 `{cipher}` 开头的值由 server 端解密后再通过 HTTP 下发，客户端拿到的是明文；解不开的值会被移除并换成 `invalid` 前缀，避免密文被当密码误用。加解密端点 `/encrypt`、`/decrypt` 的前提是被保护起来、只允许受信调用。服务端支持对称密钥或密钥对，生产更推荐密钥对并做轮换。多环境与灰度的常见组合是：profile 定环境、label 定分支，实例级差异用启动参数覆盖；配置中心不可用时靠多 URL 或注册发现做高可用。

配置中心本身也要高可用：Config Server 是无状态拉取端，前面挂负载均衡即可；客户端侧 `spring.cloud.config.discovery.enabled=true` 可以通过注册中心找到 server 实例，避免把 server 地址写死在每个服务里。但高可用不等于零风险——所有服务启动都依赖它，超时、重试、降级必须一起设计。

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

### 项目里的落点

`project/project-deploy` 的部署参数（数据源地址、外部服务地址、开关）从配置中心按环境下发，同一份镜像在测试与生产之间只差 profile/label；`spring-boot/spring-boot-config-binding` 里的 `@ConfigurationProperties` 是刷新友好的写法，`interview/interview-config-priority` 讲的加载顺序决定了「远端值和启动参数谁赢」。项目里约定：易变开关用 `@ConfigurationProperties` 并允许刷新，连接池、线程池等有状态的资源改配置后重建 bean 或重启，不强行热更。

## 追问与加分点

- **为什么改了配置，`@Value` 注入的字段没变**：它只在 bean 初始化时解析一次。要么把 bean 放进 refresh scope，要么改用 `@ConfigurationProperties` 绑定，或自己监听变更事件重新赋值。
- **`optional:` 和 `fail-fast` 怎么选**：配置缺失时是降级启动还是立刻失败，取决于业务：核心服务宁可启动失败也别带错配置跑；旁路服务去掉 `optional:` 反而会因为配置中心抖动拖垮发布。Config Client 的重试不是默认就有的：要先设 `spring.cloud.config.fail-fast=true`，并把 `spring-retry` 和 `spring-boot-starter-aop` 放进 classpath，否则不会重试。满足这两个前提后，默认行为是重试 6 次、初始退避 1000ms、后续乘数 1.1，可用 `spring.cloud.config.retry.*` 调整。
- **Nacos Config 和 Spring Cloud Config 的差别在哪**：主要在部署形态和变更通知方式：Nacos 把注册与配置合成一个组件，客户端能收到变更通知；Config Server 是标准拉模型，刷新靠客户端主动触发或总线广播。抽象层都用 Environment 和 refresh scope，所以业务代码差别不大，具体推送细节以 Nacos 官方文档为准。
- **配置需要版本化和回滚怎么办**：用 Git 做后端天然有提交历史和回滚；label 指向分支或 tag，就等于按版本取配置。
- **所有服务都配 `fail-fast` 会不会一损俱损**：会。配置中心成为启动期的单点，必须配合多 URL、合理超时与重试、本地兜底配置；核心链路更不能把「配置中心不可用」直接翻译成「服务不可启动」。

## 别踩的坑

- 把数据库密码明文提交进配置仓库：现象是仓库权限一泄露全环境失守，原因是没有用 `{cipher}` 也没有收口仓库权限，修法是加密敏感值、限制 `/encrypt`、`/decrypt` 端点访问并把配置仓库权限降到最小。
- 以为在 `@Configuration` 上加 `@RefreshScope` 就全类生效：现象是依赖这些 bean 的服务仍拿旧值，原因是 `@Bean` 方法不继承类上的 refresh 语义，修法是把 `@RefreshScope` 标到具体 bean 或被注入的类上。
- 刷新只换了配置值，已经建好的连接池、线程池不会自动重建：现象是数据源 URL 改了但连接仍指向旧库，原因是有状态资源只在创建时读配置，修法是接受「改这类配置需重建 bean 或重启」。
- 配置中心单点加 `fail-fast`：现象是配置中心抖动导致全站启动失败，原因是把所有服务的启动绑在一个点上，修法是配多实例、多 URL 和超时重试，并评估哪些服务可以降级启动。
- 升级后还在用没生效的 `bootstrap.yml`：现象是配置拉不到但启动不报错，原因是没有开 bootstrap 上下文或没引 starter，修法是用 `spring.config.import` 重写接入配置。
- 把敏感配置放在 label 指向的公共分支上：现象是任何能读该分支的人都能拿到生产密钥，原因是分支权限没隔离，修法是敏感配置单独仓库并做密钥轮换。