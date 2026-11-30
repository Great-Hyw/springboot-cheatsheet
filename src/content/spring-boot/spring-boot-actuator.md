---
id: spring-boot-actuator
topic: spring-boot
title: 'Actuator：健康检查、指标与端点安全'
level: 进阶
readingMinutes: 6
summary: 讲清 Actuator 的默认暴露范围、access 模型、常用端点，以及 liveness/readiness 探针的分工。
tags: [Actuator, 健康检查, 可观测性]
sources:
  - https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html
  - https://docs.spring.io/spring-boot/3.5/reference/actuator/metrics.html
---

## 一句话答案

Actuator 把应用内部状态做成端点暴露出来：`/actuator/health` 看健康、`/actuator/metrics` 看指标、`/actuator/loggers` 动态调日志级别。默认只通过 HTTP 和 JMX 暴露 health 一个端点，其余端点需要显式配置暴露范围，并且要考虑访问控制和探针语义，不能直接全开。

## 展开讲

### 依赖与默认暴露范围

引入 `spring-boot-starter-actuator` 后，端点默认挂在 `/actuator` 路径下。官方文档写得很直接：默认只有 health 端点通过 HTTP 和 JMX 暴露。要打开其他端点，用 `management.endpoints.web.exposure.include` 列出 id，比如 `health,metrics,info`。注意 include 是覆盖默认值的，写了列表却没写 `health`，health 也会一起被关掉；exclude 优先级高于 include。

### 常用端点

不同端点解决不同问题，常用的可以按用途归类：

- `health`：聚合各健康指示器的状态，配合探针使用。
- `metrics`：Micrometer 采集的指标，`/actuator/metrics/{name}` 可以看单个指标的维度与数值。
- `prometheus`：引入 `micrometer-registry-prometheus` 后暴露 Prometheus 文本格式，供抓取。
- `info`、`env`、`configprops`：构建信息、环境属性、配置绑定对象，排查「配置到底生效没有」很有用。
- `loggers`：运行时查看和修改 logger 级别，不用重启。
- `threaddump`、`heapdump`：线程栈和堆转储，用于线上诊断。
- `mappings`：列出请求映射，确认某个 URL 到底被哪个 handler 接住。
- `shutdown`：优雅停机，默认不可用，需要显式放开。

### access 模型

Spring Boot 3.5 用访问级别控制端点，而不是简单的开或关。`management.endpoint.<id>.access` 可以取 `none`、`read-only`、`unrestricted` 三档；全局默认用 `management.endpoints.access.default` 设置。默认情况下除 `shutdown` 和 `heapdump` 外，所有端点都是 unrestricted 的，所以「端点存在」不等于「一定安全」，暴露之前先想清楚谁能访问。想走白名单模式，把全局默认设为 `none`，再逐个端点放开。

### health 与探针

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

### 安全

classpath 上有 Spring Security 且没有自定义 `SecurityFilterChain` 时，Boot 会自动保护除 `/health` 之外的端点；一旦自己定义了 `SecurityFilterChain`，这层默认保护就退让，需要你用 `EndpointRequest` 之类的规则显式授权。生产环境至少要做两件事：只暴露真正需要的端点，给管理端口加认证或限制来源。

## 追问与加分点

- **exposure 和 access 是一回事吗**：不是。exposure 决定端点是否通过 HTTP 或 JMX 暴露出去；access 决定访问级别（只读、可写、关闭）。两个维度都要配。
- **liveness 失败为什么不能查数据库**：数据库抖动时 liveness 失败会触发容器重启，而重启并不能修复数据库，反而可能放大故障；readiness 失败只是把实例摘出流量，影响面小得多。
- **health 详情什么时候展示**：默认只返回聚合状态，`management.endpoint.health.show-details` 可以设为 `always` 或 `when-authorized`，后者配合角色控制，避免把内部依赖信息暴露给匿名用户。
- **JMX 和 HTTP 怎么选**：HTTP 适合容器和外部监控系统抓取；JMX 更适合本机运维工具接入，两者暴露范围可以分别配置。

## 别踩的坑

- 把 include 设成 `*` 又没做访问控制：`env`、`heapdump`、`configprops` 这类端点泄露的信息远超预期，管理端口应按最小必要暴露。
- 用 health 直接做 liveness 探针且包含数据库检查：数据库一抖容器就被反复重启，应该把外部依赖移到 readiness。
- 只配了 `management.endpoints.web.exposure.include=metrics`：include 覆盖默认值，health 也被顺带关掉，探针直接失效。
- 以为 shutdown 端点加了 include 就能用：它的 access 默认不是 unrestricted，还要显式放开访问级别，否则请求照样被拒。