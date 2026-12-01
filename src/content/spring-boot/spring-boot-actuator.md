---
id: spring-boot-actuator
topic: spring-boot
title: 'Actuator：健康检查、指标与端点安全'
level: 进阶
readingMinutes: 9
summary: 讲清 Actuator 的默认暴露范围、exposure 与 access 两个维度、常用端点，以及 liveness/readiness 探针的分工和默认安全策略。
tags: [Actuator, 健康检查, 可观测性]
sources:
  - https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html
  - https://docs.spring.io/spring-boot/3.5/reference/actuator/metrics.html
  - https://docs.spring.io/spring-boot/3.5/reference/actuator/monitoring.html
related:
  - project/project-deploy
  - interview/interview-graceful-shutdown
  - spring-boot/spring-boot-auto-config
---

## 一句话答案

Actuator 把应用内部状态做成端点暴露出来：`/actuator/health` 看健康、`/actuator/metrics` 看指标、`/actuator/loggers` 动态调日志级别。默认只通过 HTTP 和 JMX 暴露 health 一个端点，其余端点需要显式配置暴露范围，并且要考虑访问控制和探针语义，不能直接全开。

## 展开讲

### 1. 依赖与默认暴露范围

引入 `spring-boot-starter-actuator` 后，端点默认挂在 `/actuator` 路径下。官方文档写得很直接：默认只有 health 端点通过 HTTP 和 JMX 暴露。要打开其他端点，用 `management.endpoints.web.exposure.include` 列出 id，比如 `health,metrics,info`。

这里有两个容易误解的细节：include 是覆盖默认值的，写了列表却没写 `health`，health 也会一起被关掉；exclude 优先级高于 include，两个都写时以 exclude 为准。所以最小心的写法是显式列出全部想暴露的端点，并在启动后实际请求一遍确认。

### 2. 常用端点按用途归类

| 端点 | 用途 | 注意 |
| --- | --- | --- |
| `health` | 聚合健康指示器 | 配合探针使用 |
| `metrics` | Micrometer 指标 | `/metrics/{name}` 看单个指标 |
| `prometheus` | Prometheus 文本格式 | 需要 `micrometer-registry-prometheus` |
| `info`/`env`/`configprops` | 构建信息、环境、配置对象 | 排查配置是否生效 |
| `loggers` | 运行时改日志级别 | 生产排查常用 |
| `threaddump`/`heapdump` | 线程栈、堆转储 | 信息量大，注意权限 |
| `mappings` | 请求映射列表 | 确认 URL 被谁接住 |
| `shutdown` | 优雅停机 | 默认不可用，需显式放开 |

### 3. exposure 与 access 是两个维度

Spring Boot 3.5 用访问级别控制端点，而不是简单的开或关。`management.endpoint.<id>.access` 可以取 `none`、`read-only`、`unrestricted` 三档；全局默认用 `management.endpoints.access.default` 设置。默认情况下除 `shutdown` 和 `heapdump` 外，所有端点都是 unrestricted 的，所以「端点存在」不等于「一定安全」，暴露之前先想清楚谁能访问。想走白名单模式，把全局默认设为 `none`，再逐个端点放开。

exposure 决定端点是否通过 HTTP 或 JMX 暴露出去；access 决定访问级别。两个维度都要配：只配 exposure 相当于把端点挂到了端口上，是否可写、是否可读由 access 决定。

### 4. health 与探针

health 会聚合多个 `HealthIndicator` 的结果，最终状态取最严重的那个。默认映射是：`UP` 返回 200，`DOWN` 和 `OUT_OF_SERVICE` 返回 503，`UNKNOWN` 不做映射。容器编排关心的两个探针以 health group 形式提供：`/actuator/health/liveness` 和 `/actuator/health/readiness`。非 Kubernetes 环境用 `management.endpoint.health.probes.enabled=true` 打开，Kubernetes 环境会自动启用。

两个探针的职责必须分开：liveness 只回答「进程是不是活着、要不要重启」，不应该依赖数据库、缓存这类外部系统；外部依赖的健康放到 readiness，让流量暂时不进而不是把容器重启掉。health group 的 include 里写了不存在的 indicator，启动会直接失败，可以用 `management.endpoint.health.validate-group-membership=false` 关掉校验。

下面用纯 JDK 模拟健康状态的聚合规则：

```java
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 演示 health 聚合：整体状态取最严重的那一个，再映射到 HTTP 状态码。
 * 真实实现里由 Status 排序和 HttpCodeStatusMapper 完成同样的事。
 */
public class HealthAggregationDemo {

    enum Health {
        DOWN(503, 3),
        OUT_OF_SERVICE(503, 2),
        UP(200, 1),
        UNKNOWN(200, 0);

        final int httpCode;
        final int severity;

        Health(int httpCode, int severity) {
            this.httpCode = httpCode;
            this.severity = severity;
        }
    }

    static Health aggregate(Map<String, Health> indicators) {
        Health result = Health.UP;
        for (Health health : indicators.values()) {
            if (health.severity > result.severity) {
                result = health;
            }
        }
        return result;
    }

    public static void main(String[] args) {
        Map<String, Health> indicators = new LinkedHashMap<>();
        indicators.put("db", Health.UP);
        indicators.put("diskSpace", Health.UP);
        indicators.put("redis", Health.DOWN);
        Health overall = aggregate(indicators);
        System.out.println("overall=" + overall + ", http=" + overall.httpCode);
    }
}
```

### 5. 指标与外部监控

`metrics` 端点背后是 Micrometer：JVM 内存、GC、HTTP 请求耗时、连接池、线程池都有对应指标。要让 Prometheus 抓取，引入 `micrometer-registry-prometheus` 并暴露 `prometheus` 端点，再把 `/actuator/prometheus` 配到抓取目标。指标名在 Boot 3 用点号风格（如 `http.server.requests`），输出到 Prometheus 时会被转成下划线，做看板时注意名称映射。

自定义业务指标用 `MeterRegistry` 注入后 `counter`、`timer`、`gauge` 注册；指标设计要避免把用户 ID、请求 ID 这类高基数标签塞进 tag，否则时间序列数量会爆炸。

### 6. 安全

classpath 上有 Spring Security 且没有自定义 `SecurityFilterChain` 时，Boot 会自动保护除 `/health` 之外的端点；一旦自己定义了 `SecurityFilterChain`，这层默认保护就退让，需要你用 `EndpointRequest` 之类的规则显式授权。

生产环境至少要做三件事：只暴露真正需要的端点；给管理端口加认证或限制来源（`management.server.port` 单独端口 + 网络策略）；关闭 `env`、`heapdump` 这类信息量过大的端点，或把它们限定到内网。不要在公网直接把 `/actuator` 整个路径放出去。

### 7. 优雅停机与就绪的配合

`server.shutdown=graceful` 配合 `spring.lifecycle.timeout-per-shutdown-phase` 等待在途请求结束；同时 readiness 探针应在停机开始时先转为 `OUT_OF_SERVICE`，让负载均衡把流量摘走，再走优雅停机流程。顺序错了会出现「还在接新请求就开始关连接」的报错（落点见 `project/project-deploy`）。

### 8. 和相邻模块的关系

端点背后的 bean 由自动配置装配，见 `spring-boot-auto-config`；条件不满足导致某个 indicator 不注册时，用条件评估报告排查，见 `spring-boot-conditional`；整个应用启动阶段的事件顺序见 `spring-boot-startup`。

## 追问与加分点

- **exposure 和 access 是一回事吗**：不是。exposure 决定端点是否通过 HTTP 或 JMX 暴露出去；access 决定访问级别（只读、可写、关闭）。两个维度都要配。
- **liveness 失败为什么不能查数据库**：数据库抖动时 liveness 失败会触发容器重启，而重启并不能修复数据库，反而可能放大故障；readiness 失败只是把实例摘出流量，影响面小得多。
- **health 详情什么时候展示**：默认只返回聚合状态，`management.endpoint.health.show-details` 可以设为 `always` 或 `when-authorized`，后者配合角色控制，避免把内部依赖信息暴露给匿名用户。
- **JMX 和 HTTP 怎么选**：HTTP 适合容器和外部监控系统抓取；JMX 更适合本机运维工具接入，两者暴露范围可以分别配置。
- **自定义 HealthIndicator 要注意什么**：实现里要设超时，不能无限等待外部依赖；异常要转成 `DOWN` 而不是抛出去，否则聚合逻辑会被打断。
- **为什么指标要避免高基数标签**：每个 tag 组合都会产生独立时间序列，用户 ID 这类标签会让序列数量失控，拖垮监控系统。

## 别踩的坑

- **把 include 设成 `*` 又没做访问控制**：现象是 `env`、`heapdump`、`configprops` 泄露敏感信息；原因是端点默认 unrestrict 且无认证；修法是白名单暴露端点，管理端口加认证或限制来源。
- **用 health 直接做 liveness 探针且包含数据库检查**：现象是数据库一抖容器被反复重启；原因是外部依赖混进了存活判断；修法是把外部依赖移到 readiness，liveness 只检查进程。
- **只配了 `management.endpoints.web.exposure.include=metrics`**：现象是 health 也不见了、探针失效；原因是 include 覆盖默认值；修法是列表里显式带上 health。
- **以为 shutdown 端点加了 include 就能用**：现象是请求 404 或 403；原因是它的 access 默认不是 unrestricted，还要显式放开访问级别。
- **自定义 `SecurityFilterChain` 后以为 Actuator 仍受保护**：现象是端点对匿名用户开放；原因是自定义链会取代默认保护；修法是用 `EndpointRequest.to(...)` 显式授权。