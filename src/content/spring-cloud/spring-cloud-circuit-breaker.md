---
id: spring-cloud-circuit-breaker
topic: spring-cloud
title: 熔断限流：Sentinel 与 Resilience4j
level: 进阶
readingMinutes: 9
summary: 熔断是状态机，限流是令牌桶；Spring 抽象统一接口，选型看规则要不要动态下发。
tags: [熔断, 限流, Resilience4j]
sources:
  - https://docs.spring.io/spring-cloud-circuitbreaker/reference/3.3/spring-cloud-circuitbreaker-resilience4j.html
  - https://docs.spring.io/spring-cloud-circuitbreaker/reference/3.3/spring-cloud-circuitbreaker-resilience4j/circuit-breaker-properties-configuration.html
  - https://docs.spring.io/spring-cloud-circuitbreaker/reference/3.3/spring-cloud-circuitbreaker-resilience4j/bulkhead-pattern-supporting.html
related:
  - spring-cloud/spring-cloud-openfeign
  - project/project-service
  - interview/interview-async-threadpool
---

## 一句话答案

Spring Cloud Circuit Breaker 只提供抽象：你注入 `CircuitBreakerFactory`，用它按名字创建 `CircuitBreaker`，再把一次远程调用包进 `run(要执行的逻辑, 失败后的降级逻辑)`。具体实现由 starter 决定，`spring-cloud-starter-circuitbreaker-resilience4j` 用 Resilience4j 扛状态机和线程池隔离；Sentinel 走 Spring Cloud Alibaba 的 starter。选型关键不在功能多少，而在规则怎么下发：Resilience4j 的规则跟着配置文件与配置中心走；Sentinel 在规则动态下发上更强调控制台与配置中心，具体能力以 Sentinel 官方文档为准。

## 展开讲

以下机制以 Spring Cloud CircuitBreaker 3.3（Resilience4j 实现）为基线核对；官方参考文档当前展示 latest 版本，语义与 3.3 一致。

### 抽象层只做三件事：建熔断器、执行、降级

核心接口就 `CircuitBreakerFactory`、`CircuitBreaker`、`ReactiveCircuitBreaker` 这几个，`create(String id)` 按名字取一个实例，名字既是隔离边界也是配置索引；阻塞式用 `run(Supplier, Function<Throwable, T>)`，响应式用 `ReactiveCircuitBreaker.run(Mono, Function)`。好处是业务代码只依赖抽象，换实现不改调用点；代价是抽象只覆盖「熔断 + 降级」，线程池隔离、限流要靠底层实现的能力。

`run` 的第二个参数是降级函数，参数是抛出来的异常；只写一个参数的 `run` 不带降级，失败直接把异常抛出去。降级函数里不该再调用同一个下游，否则熔断器打开时降级本身又失败，异常会变得更难读。

### 一次被熔断保护的调用时序

1. 业务代码调用 `circuitBreaker.run(supplier, fallback)`，id 通常是下游服务名或接口名。
2. 熔断器先判断当前状态：CLOSED 放行，OPEN 直接走降级，HALF_OPEN 只放有限的试探请求。
3. 放行后交给 TimeLimiter 包一层限时执行（默认启用）。
4. 调用远程服务，结果交给滑动窗口统计：成功记成功，异常与超时记失败。
5. 失败率超过阈值或慢调用比例超限，熔断器切到 OPEN，并记录打开时间。
6. OPEN 持续 `waitDurationInOpenState` 后自动转 HALF_OPEN，试探成功回 CLOSED，失败回到 OPEN。

第 3 步是常被忽略的：没有 TimeLimiter 或下层没有超时，慢调用会一直占着线程，熔断器根本统计不到「失败」，只会看到调用一直不返回。

### Resilience4j 的核心是状态机加计数器

熔断器在 CLOSED、OPEN、HALF_OPEN 之间流转：CLOSED 阶段按滑动窗口统计失败率，超过阈值进 OPEN 直接拒绝；等待一段时间后进 HALF_OPEN，只放少量试探请求，成功就回 CLOSED，失败继续 OPEN。配置里常调的是 `slidingWindowSize` 窗口大小、`failureRateThreshold` 失败率阈值、`waitDurationInOpenState` 打开后等多久、`permittedNumberOfCallsInHalfOpenState` 半开时允许几个试探请求，窗口还能设成基于次数或基于时间。Spring Cloud 这边把配置分成三层，优先级从高到低是方法（实例 id）配置、服务（group）配置、全局默认配置，并且**配置文件优先于 Java 里的 `Customizer`**。另外 TimeLimiter 默认是启用的，每次执行都有时间上限，不想要可以设 `spring.cloud.circuitbreaker.resilience4j.disable-time-limiter=true`。

配置有两条路：一是 `application.yml` 里的 `resilience4j.circuitbreaker.instances.<id>.*`，二是 Spring Cloud 的 `spring.cloud.circuitbreaker.resilience4j.*` 默认值加 `CircuitBreakerFactory` 的 `configureDefault`。两条路都能用，但同一个参数在两处都配时，牢记「谁覆盖谁」：Spring Cloud 的属性只给默认值，实例级 yaml 更具体。排查阈值不生效时，先确认熔断器 id 与配置 key 完全一致。

| 状态 | 是否放行 | 何时切换 |
| --- | --- | --- |
| CLOSED | 全部放行 | 失败率/慢调用率超阈值 → OPEN |
| OPEN | 全部拒绝，走降级 | 等待期结束 → HALF_OPEN |
| HALF_OPEN | 放 `permittedNumberOfCalls` 个试探 | 成功回 CLOSED，失败回 OPEN |

慢调用比例是另一个阈值维度（`slowCallRateThreshold` + `slowCallDurationThreshold`），它解决「调用没报错但很慢」的场景——这类问题在失败率上完全看不出来，却足以拖垮线程池。

### 限流和隔离是另一套东西

熔断解决「下游已经坏了，别再打」；限流解决「自己别被打爆」；隔离解决「一个慢依赖别占满所有线程」。Resilience4j 用 Bulkhead 做隔离，Signal 型的信号量隔离成本低但不控排队，ThreadPool 型给每个依赖独立线程池，代价是线程上下文切换和池大小难调。Sentinel 的定位更偏「流控与熔断的平台化」：规则可以通过独立控制台或配置中心下发，支持哪些规则类型、规则如何持久化以 Sentinel 官方文档为准，本文不展开它的能力清单；这是它在国内团队里流行的主要原因。反过来，Resilience4j 是纯库、无额外进程，规则随应用配置走，和 Spring 官方抽象结合更紧。

```java
public class BreakerDemo {

    enum State { CLOSED, OPEN, HALF_OPEN }

    // 熔断器本质是状态机：失败率超阈值就打开，等一段时间放少量请求试探
    static final class Breaker {
        private final int failureThreshold;
        private final long openMillis;
        private int failures;
        private State state = State.CLOSED;
        private long openedAt;

        Breaker(int failureThreshold, long openMillis) {
            this.failureThreshold = failureThreshold;
            this.openMillis = openMillis;
        }

        synchronized boolean allow() {
            if (state == State.OPEN && System.currentTimeMillis() - openedAt >= openMillis) {
                state = State.HALF_OPEN;
            }
            return state != State.OPEN;
        }

        synchronized void record(boolean success) {
            if (success) {
                failures = 0;
                state = State.CLOSED;
                return;
            }
            failures++;
            if (state == State.HALF_OPEN || failures >= failureThreshold) {
                state = State.OPEN;
                openedAt = System.currentTimeMillis();
            }
        }

        synchronized State state() {
            return state;
        }
    }
}
```

### 项目里的落点

`project/project-service` 里的跨服务调用都要有降级路径：查询类降级返回空列表或缓存值，写操作降级返回明确的「稍后重试」，不能静默成功。`spring-cloud/spring-cloud-openfeign` 负责发出请求并配超时，熔断器负责统计与切断，`interview/interview-async-threadpool` 里的线程池隔离原则同样适用于 Bulkhead——一个慢依赖不该占用整条线程池。项目约定：熔断器 id 用服务名，降级逻辑写日志和指标，阈值先按经验值上线再用真实数据调。

## 追问与加分点

- **熔断、降级、限流、隔离的区别**：熔断看失败率自动切断；降级是切断后返回兜底结果；限流控制进入速率；隔离限制单个依赖能占多少资源。四件事常一起用，但不能互相替代。
- **半开状态为什么要限制请求数**：下游刚恢复时如果一次放全量流量，很可能再次把它打挂。`permittedNumberOfCallsInHalfOpenState` 就是试探预算，设太大等于没有保护。
- **Sentinel 的规则重启就丢怎么办**：默认规则在内存，要接 Nacos 这类配置中心做持久化，并在应用启动时拉取；不持久化就只能算临时演练。
- **和 Feign、Gateway 怎么配合**：Feign 侧可以配 fallback 走熔断器，Gateway 有 CircuitBreaker 过滤器；注意别在两层都包超时和重试，请求会被放大。
- **熔断阈值设多少合适**：没有通用数字。先看历史失败率与 P99，把阈值设得比正常波动高一点；阈值太低会频繁误断，太高等于没开。开完要观察 OPEN 的持续时间与恢复次数。
- **熔断器打开后流量去哪了**：全部走降级函数，不再发出请求。降级里如果还调用同一个下游，等于绕过了熔断，必须避免。

## 别踩的坑

- 只配了熔断阈值，没配 TimeLimiter 或 Feign 超时：现象是慢调用一直占着线程、熔断器统计不到「超时失败」，原因是没有时间上限，修法是配超时与 TimeLimiter 并确认慢调用能记进窗口。
- 降级逻辑里把异常吞掉、不打日志：现象是线上只看得到兜底值，根因永远查不到，原因是降级没有记录原始异常，修法是在降级里打日志、记指标并保留异常信息。
- 各处 `create("order")` 名字不一致：现象是每个调用点一个熔断器、统计全是碎的，原因是 id 未统一，修法是按服务名统一定义并抽成常量。
- Sentinel 规则只在控制台改、不落配置中心：现象是重启后限流形同虚设，原因是规则没有持久化，修法是接配置中心并在启动时加载。
- 熔断器与重试同时开：现象是一次失败被放大成多次调用、下游雪崩更快，原因是重试发生在熔断判定之外，修法是明确只在一层重试或设置总次数预算。
- 熔断器包住本地方法而非远程调用：现象是熔断器几乎不触发或误触发，原因是统计的失败来源不对，修法是把熔断包在真正可能失败的远程调用边界上。