---
id: spring-boot-actuator
topic: spring-boot
title: Actuator：25 个端点的暴露、访问与安全配置
level: 进阶
readingMinutes: 11
summary: 逐个讲清 Boot 3.5 的 25 个内置端点默认状态、全局配置与端点安全写法。
tags: [Actuator, 端点, Micrometer, 健康检查]
sources:
  - https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html
  - https://docs.spring.io/spring-boot/3.5/reference/actuator/monitoring.html
  - https://docs.spring.io/spring-boot/3.5/appendix/application-properties/index.html
related:
  - spring-boot/spring-boot-startup
  - spring-boot/spring-boot-conditional
  - spring-security/spring-security-authn-authz
---

## 一句话答案

Actuator 把应用内部状态（健康、指标、配置、Bean、线程）变成一组端点，默认只把 `health` 通过 HTTP 暴露，其余端点即使存在也访问不到。管住它只要记两个维度：`exposure` 决定「走 HTTP 还是 JMX 暴露哪些端点」，`access` 决定「这个端点允许读还是允许写」。配置就从 `management.endpoints.web.exposure.include` 和 `management.endpoints.access.default` 入手，再用 `management.endpoint.<id>.access` 逐个收紧；生产环境务必配 Security，别裸奔。

## 配置清单

先看 25 个内置端点的默认状态。Boot 3.5 里「默认 HTTP 暴露」只有 `health` 一个为「是」，`shutdown` 与 `heapdump` 默认 `access=none`，其余端点默认 `access=unrestricted`——但没暴露就等于访问不到。

| 端点 | 作用 | 默认 HTTP 暴露 | 默认 access | 关键配置 |
| --- | --- | --- | --- | --- |
| `auditevents` | 审计事件 | 否 | unrestricted | 需 `AuditEventRepository` bean |
| `beans` | 全部 Bean 及依赖关系 | 否 | unrestricted | `management.endpoint.beans.cache.time-to-live` |
| `caches` | 可用缓存列表 | 否 | unrestricted | 由 `CacheManager` 提供 |
| `conditions` | 自动配置条件评估报告 | 否 | unrestricted | `management.endpoint.conditions.cache.time-to-live` |
| `configprops` | 全部 `@ConfigurationProperties` | 否 | unrestricted | `management.endpoint.configprops.show-values` |
| `env` | `ConfigurableEnvironment` 属性 | 否 | unrestricted | `management.endpoint.env.show-values`、`roles` |
| `flyway` | Flyway 迁移记录 | 否 | unrestricted | 需 Flyway bean |
| `health` | 健康状态与组件详情 | 是 | unrestricted | `management.endpoint.health.show-details` |
| `httpexchanges` | 最近 HTTP 请求响应（默认 100 条） | 否 | unrestricted | 需 `HttpExchangeRepository` bean |
| `info` | 自定义应用信息 | 否 | unrestricted | `management.info.git.mode`、`management.info.<id>.enabled` |
| `integrationgraph` | Spring Integration 图 | 否 | unrestricted | 需 `spring-integration-core` |
| `loggers` | 查看/修改日志级别 | 否 | unrestricted | POST 修改 `configuredLevel` |
| `liquibase` | Liquibase 迁移记录 | 否 | unrestricted | 需 Liquibase bean |
| `metrics` | Micrometer 指标列表与单项值 | 否 | unrestricted | `management.metrics.tags.*` |
| `mappings` | 全部 `@RequestMapping` 路径 | 否 | unrestricted | 无 |
| `quartz` | Quartz 任务信息 | 否 | unrestricted | `management.endpoint.quartz.show-values` |
| `sbom` | 软件物料清单（CycloneDX/SPDX） | 否 | unrestricted | `management.endpoint.sbom.application.location` |
| `scheduledtasks` | `@Scheduled` 任务列表 | 否 | unrestricted | 无 |
| `sessions` | Spring Session 会话查询/删除 | 否 | unrestricted | 需 Spring Session + Servlet |
| `shutdown` | 优雅停机 | 否 | none | 仅 jar 打包有效 |
| `startup` | 启动步骤耗时 | 否 | unrestricted | 需 `BufferingApplicationStartup` |
| `threaddump` | 线程栈快照 | 否 | unrestricted | 无 |
| `heapdump` | 堆转储文件（HPROF/PHD） | 否 | none | Web 应用才有 |
| `logfile` | 日志文件内容，支持 Range | 否 | unrestricted | 需 `logging.file.name` 或 `logging.file.path` |
| `prometheus` | Prometheus 抓取格式指标 | 否 | unrestricted | 需 `micrometer-registry-prometheus` |

再看全局配置。这一张表覆盖暴露、访问、路径、缓存、JSON 序列化和脱敏，查配置只看这里。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `management.endpoints.web.exposure.include` | health | 通过 HTTP 暴露哪些端点，`*` 表示全部 | 一旦显式 include 就覆盖默认值 |
| `management.endpoints.web.exposure.exclude` | 空 | 排除哪些端点 | 优先级高于 include |
| `management.endpoints.access.default` | 未设（按端点各自默认值） | 所有端点的默认访问级别 | 显式设 none 变成「按需开启」，其余端点一律 none |
| `management.endpoints.access.max-permitted` | unrestricted | 全局访问上限 | 优先级最高，压过 default 和端点级 access |
| `management.endpoints.jmx.exposure.include` | health | 通过 JMX 暴露哪些端点 | 与 web 暴露互相独立，JMX 默认也只给 health |
| `management.endpoint.<id>.access` | 未显式设置（多数端点 unrestricted，shutdown/heapdump 为 none） | 端点访问级别：none/read-only/unrestricted | 设 none 端点直接移出容器 |
| `management.endpoint.health.show-details` | never | 健康详情展示策略 | never/when-authorized/always |
| `management.endpoint.health.show-components` | 跟随 show-details | 组件级详情展示策略 | 只影响嵌套组件 |
| `management.endpoint.health.roles` | 空 | `when-authorized` 认可的角色 | 空表示所有已认证用户 |
| `management.endpoint.health.probes.enabled` | false（K8s 环境自动 true） | 开启 liveness/readiness 探针组 | 也可设 `management.endpoint.health.group.<name>` |
| `management.endpoint.health.status.http-mapping.*` | 空（内置映射 DOWN/OUT_OF_SERVICE→503） | 健康状态到 HTTP 码的映射 | 按状态键覆盖，未配置的状态保留内置映射 |
| `management.endpoint.<id>.cache.time-to-live` | 0ms（等价不缓存） | 无参只读操作的响应缓存时长 | 写 `10s` 这类时长 |
| `management.server.port` | 空（同主端口） | 独立管理端口 | 生产常用 8081 与业务端口隔离 |
| `management.endpoints.web.base-path` | /actuator | 端点 URL 前缀 | 与独立端口配合时相对管理端口 |
| `management.endpoints.web.path-mapping.<id>` | 空 | 单端点路径重映射 | 如把 health 映到 `/healthz` |
| `management.endpoints.web.cors.allowed-origins` | 空（不启用） | 允许跨域访问端点的来源 | 配置了才启用 CORS |
| `management.endpoints.web.discovery.enabled` | true | `/actuator` 发现页开关 | 管理上下文路径为 `/` 时自动禁用 |
| `management.endpoints.jackson.isolated-object-mapper` | true | 端点 JSON 用独立 ObjectMapper | false 时改用应用 ObjectMapper |
| `management.endpoint.env.show-values` | never | env 值脱敏策略 | configprops、quartz 同理 |
| `management.health.defaults.enabled` | true | 内置健康指标是否全部启用 | 设 false 后只保留自定义 HealthIndicator |
| `management.info.git.mode` | simple | git 信息展示粒度 | 可选 simple/full；`management.info.<id>.enabled` 控单个 |

> 注：从 Boot 3.5 起 `management.endpoint.<id>.enabled` 已废弃，官方附录标注「Replaced by `management.endpoint.<id>.access`」。新代码统一用 `access` 表达启停（`none` 即端点被移出容器），老项目里看到的 `enabled` 属于历史写法。

## 用法与示例

### 引入 starter，只暴露运维真正要用的端点

`spring-boot-starter-actuator` 触发自动配置，但端点是「有而不露」。生产上按角色拆分暴露面：监控系统只需要健康、指标和 Prometheus 抓取口。

```yaml
# 引入 spring-boot-starter-actuator 后，端点默认只暴露 health，其余要显式 include
management:
  endpoints:
    web:
      exposure:
        include: health,info,metrics,prometheus  # 只暴露运维要用的，别直接写 "*"
        exclude: env,configprops                  # 敏感端点即使被 * 包含也排除，exclude 优先
  endpoint:
    health:
      show-details: when-authorized               # 未认证用户只看 UP/DOWN，认证后才看组件详情
```

### 健康详情：show-details 与自定义 HealthIndicator

`health` 默认只返回总状态，把 `show-details` 打开才能看到 db、redis、磁盘这些组件的明细；业务自己的外部依赖通过实现 `HealthIndicator` 接进同一棵树。

```java
import org.springframework.boot.actuate.health.Health;
import org.springframework.boot.actuate.health.HealthIndicator;
import org.springframework.stereotype.Component;

@Component
public class PayGatewayHealthIndicator implements HealthIndicator {

    private final PayGatewayClient client;

    public PayGatewayHealthIndicator(PayGatewayClient client) {
        this.client = client;
    }

    @Override
    public Health health() {
        // 端点 id 取 bean 名去掉 HealthIndicator 后缀，所以这里显示为 payGateway
        try {
            int latency = client.ping();   // 真正探测下游支付网关，而不是只返回 UP
            if (latency > 1000) {
                // withDetail 的内容只在 show-details 非 never 时出现，避免泄露内部信息
                return Health.down().withDetail("latencyMs", latency).build();
            }
            return Health.up().withDetail("latencyMs", latency).build();
        } catch (Exception ex) {
            // down 会自动让 /actuator/health 返回 503，负载均衡和 K8s 才能据此摘流量
            return Health.down(ex).build();
        }
    }
}
```

### 用探针接入 Kubernetes 的 liveness 与 readiness

K8s 重启和摘流量依赖两个独立状态，Actuator 用健康组把它们拆成 `/actuator/health/liveness` 与 `/actuator/health/readiness`。非 K8s 环境必须显式打开探针。

```yaml
management:
  endpoint:
    health:
      probes:
        enabled: true                # 不在 Kubernetes 里运行时必须手动打开，否则两个探针路径不存在
      group:
        readiness:
          include: readinessState,db # readiness 可以加外部依赖，挂了就把实例摘出流量
        liveness:
          include: livenessState     # liveness 只放进程内部状态，绝不能加 db，否则下游抖动会导致全量重启
```

### 给端点加鉴权：EndpointRequest 只匹配 Actuator

暴露出去的端点要用 Spring Security 单独护住。`EndpointRequest` 是 Boot 提供的匹配器，只命中 Actuator 的 URL，不影响业务接口。

```java
import org.springframework.boot.actuate.autoconfigure.security.servlet.EndpointRequest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

import static org.springframework.security.config.Customizer.withDefaults;

@Configuration(proxyBeanMethods = false)
public class ActuatorSecurityConfig {

    @Bean
    public SecurityFilterChain actuatorChain(HttpSecurity http) throws Exception {
        // securityMatcher 限定这条链只处理 Actuator 请求，业务接口由另一条链负责
        http.securityMatcher(EndpointRequest.toAnyEndpoint());
        http.authorizeHttpRequests(requests -> requests
                // health 留给探针，不认证也能访问，否则 K8s 探针会被 401 拒掉
                .requestMatchers(EndpointRequest.to("health")).permitAll()
                // 写操作端点要求管理员角色：shutdown、loggers 的 POST 都属于写
                .anyRequest().hasRole("ENDPOINT_ADMIN"));
        http.httpBasic(withDefaults());
        return http.build();
    }
}
```

### 自定义端点：@Endpoint + @ReadOperation

内置端点不够用时，用 `@Endpoint` 暴露自己的运维能力。`@ReadOperation` 对应 GET，`@WriteOperation` 对应 POST，写好就自动同时挂到 JMX 和 HTTP。

```java
import org.springframework.boot.actuate.endpoint.annotation.Endpoint;
import org.springframework.boot.actuate.endpoint.annotation.ReadOperation;
import org.springframework.boot.actuate.endpoint.annotation.WriteOperation;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@Endpoint(id = "featureFlags")   // 端点 id 会成为 /actuator/featureFlags，注意别和内置端点重名
public class FeatureFlagEndpoint {

    private final FeatureFlagService service;

    public FeatureFlagEndpoint(FeatureFlagService service) {
        this.service = service;
    }

    @ReadOperation
    public Map<String, Boolean> flags() {
        // 无参只读操作会被 Actuator 缓存，缓存时长由 management.endpoint.featureFlags.cache.time-to-live 控制
        return service.snapshot();
    }

    @WriteOperation
    public void toggle(String flag, boolean enabled) {
        // 写操作默认只允许 POST，且受 access 级别与 Security 双重约束
        service.update(flag, enabled);
    }
}
```

### 运行时改日志级别、拉指标快照

排障时不用重启：`loggers` 端点支持 POST 改 `configuredLevel`，`metrics` 端点列出所有指标名和单项值。

```bash
# 看当前所有 logger 及其生效级别；只暴露 metrics 时可换成 /actuator/metrics
curl -s http://localhost:8080/actuator/loggers | jq '.loggers["com.example.pay"]'
# 把支付包临时调到 DEBUG，注意这是写操作，生产要挂管理员角色并走审计
curl -s -X POST http://localhost:8080/actuator/loggers/com.example.pay \
  -H 'Content-Type: application/json' \
  -d '{"configuredLevel":"DEBUG"}'
# 排查慢请求先看指标名，再取单项值；Prometheus 抓取用 /actuator/prometheus
curl -s http://localhost:8080/actuator/metrics/http.server.requests | jq '.measurements'
```

### 独立管理端口与敏感值脱敏

生产把管理端点挪到内网端口，同时把 env/configprops 的值彻底遮住，避免把数据库密码暴露成明文。

```properties
# 管理端点走独立端口，只在内网安全组开放，业务端口 8080 完全不暴露 /actuator
management.server.port=8081
management.endpoints.web.base-path=/actuator
# 值默认就是 never（显示 ******），这里显式写出来并授权 admin 查看，比 always 安全
management.endpoint.env.show-values=when-authorized
management.endpoint.env.roles=admin
management.endpoint.configprops.show-values=when-authorized
```

## 底层它是干嘛的

Actuator 的核心是一套「端点（Endpoint）+ 暴露技术（Exposure）+ 访问控制（Access）」的模型。每个端点是一个普通的 `@Endpoint` 组件，`@ReadOperation`、`@WriteOperation`、`@DeleteOperation` 是它唯一的操作入口；Spring Boot 在自动配置阶段把可用的端点收集起来，再按 `exposure` 把它们分别挂到 HTTP 适配器（WebMvcEndpointHandlerMapping）或 JMX 的 MBean 上。HTTP 适配器只负责把 URL 映射到端点方法并序列化结果，真正的状态数据来自运行时的 `ApplicationContext`、Micrometer 的 `MeterRegistry`、`HealthContributorRegistry` 这些现成 bean。`access` 是在暴露之前就生效的一层：访问级别为 none 的端点根本不会被注册，所以它和「暴露」不是一回事。理解这个分层，就能解释为什么端点明明存在却 404、为什么 shutdown 需要同时开 exposure 和 access。

## 追问与加分点

- **exposure 和 access 能不能互相替代？** 不能。exposure 只在「暴露到哪个技术通道」这一层做过滤，端点仍然在容器里；access 决定端点是否被注册、允许只读还是读写，`none` 会让端点彻底消失。所以「安全」要靠 access 与 Security 一起做，而不是只改 include。
- **为什么默认只暴露 health？** 端点里可能带配置值、Bean 依赖图、线程栈等敏感信息，Boot 选择默认关闭、逐个显式打开。反过来 `include=*` 会把 heapdump、env 这类高风险端点一起暴露，必须配 `exclude` 或 Security。
- **`show-details` 和 `show-components` 的区别？** `show-details` 控制最外层健康响应里的详细字段，`show-components` 控制嵌套组件（CompositeHealthContributor）的下一层；不配 `show-components` 就跟随 `show-details`。
- **探针为什么默认不生效？** 两个探针组只在检测到 Kubernetes 环境时自动启用，本地或 ECS 上要显式 `management.endpoint.health.probes.enabled=true`，否则访问 `/actuator/health/liveness` 是 404。
- **自定义端点的 id 能随便起吗？** 内置端点已占用这些 id，自定义端点别重名；同时 id 会变成 URL 路径，建议用小写驼峰或短横线，并顺手配好该端点的 `access` 级别。

## 别踩的坑

- **`/actuator/metrics` 一直 404**：现象是端点列表里能看到 metrics，但 HTTP 访问不到。原因是只加了 starter 没配 `management.endpoints.web.exposure.include`，默认只暴露 health。修法是把 metrics、prometheus 等需要的 id 写进 include，改完要重启（或重新发布）才生效——暴露关系在启动阶段就确定了。
- **`/actuator/health` 看不到 db、redis 明细**：现象是响应只有 `{"status":"UP"}`。原因是 `management.endpoint.health.show-details` 默认 never，且没认证时 `when-authorized` 也只给总状态。修法是认证后访问，或显式设 `always`（仅内网）。
- **加了 Security 后探针全 401**：现象是 K8s 反复重启实例，探针报 401。原因是自定义 `SecurityFilterChain` 覆盖了 Boot 的默认放行规则。修法是在链里对 `EndpointRequest.to("health")` 放行，并给其余端点配角色。
- **shutdown 端点调不通**：现象是暴露了 shutdown 仍返回 404。原因是它默认 `access=none`，又没在 exposure 里暴露，两层都要改：`management.endpoint.shutdown.access=unrestricted` 加 `management.endpoints.web.exposure.include=shutdown`（旧版的 `management.endpoint.shutdown.enabled=true` 在 3.5 已废弃）。修法是同时改 exposure 和 access 两层，且只允许内网或管理员调用。
- **POST 类端点返回 403**：现象是调 `/actuator/loggers` 改级别、调 `/actuator/shutdown` 停机都返回 403，GET 却正常。原因是加了 Spring Security 后 CSRF 默认开启，所有 POST 都要带 token。修法是对管理端点单独忽略 CSRF（`csrf(csrf -> csrf.ignoringRequestMatchers(EndpointRequest.toAnyEndpoint()))`），或改用 CSRF token，别为了省事把整条链的 CSRF 全关。
- **readiness 探针一直返回 503**：现象是 `/actuator/health` 总状态 DOWN、Pod 反复重启。原因是 health 组里包含未就绪的组件（数据库、Redis、磁盘阈值），或状态映射把 DOWN 映射成了 503。修法是用 `/actuator/health/readiness` 看分组明细，确认是哪个组件 DOWN；再用 `management.endpoint.health.group.readiness.include` 只保留真正代表「可接流量」的检查项。