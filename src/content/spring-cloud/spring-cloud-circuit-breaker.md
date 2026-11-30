---
id: spring-cloud-circuit-breaker
topic: spring-cloud
title: 熔断限流：Sentinel 与 Resilience4j
level: 进阶
readingMinutes: 7
summary: 熔断是状态机，限流是令牌桶；Spring 抽象统一接口，选型看规则要不要动态下发。
tags: [熔断, 限流, Resilience4j]
sources:
  - https://docs.spring.io/spring-cloud-circuitbreaker/reference/3.3/spring-cloud-circuitbreaker-resilience4j.html
  - https://docs.spring.io/spring-cloud-circuitbreaker/reference/3.3/spring-cloud-circuitbreaker-resilience4j/circuit-breaker-properties-configuration.html
  - https://docs.spring.io/spring-cloud-circuitbreaker/reference/3.3/spring-cloud-circuitbreaker-resilience4j/bulkhead-pattern-supporting.html
---

## 一句话答案

Spring Cloud Circuit Breaker 只提供抽象：你注入 `CircuitBreakerFactory`，用它按名字创建 `CircuitBreaker`，再把一次远程调用包进 `run(要执行的逻辑, 失败后的降级逻辑)`。具体实现由 starter 决定，`spring-cloud-starter-circuitbreaker-resilience4j` 用 Resilience4j 扛状态机和线程池隔离；Sentinel 走 Spring Cloud Alibaba 的 starter。选型关键不在功能多少，而在规则怎么下发：Resilience4j 的规则跟着配置文件与配置中心走；Sentinel 在规则动态下发上更强调控制台与配置中心，具体能力以 Sentinel 官方文档为准。

## 展开讲

**抽象层只做三件事：建熔断器、执行、降级。** 核心接口就 `CircuitBreakerFactory`、`CircuitBreaker`、`ReactiveCircuitBreaker` 这几个，`create(String id)` 按名字取一个实例，名字既是隔离边界也是配置索引；阻塞式用 `run(Supplier, Function<Throwable, T>)`，响应式用 `ReactiveCircuitBreaker.run(Mono, Function)`。好处是业务代码只依赖抽象，换实现不改调用点；代价是抽象只覆盖「熔断 + 降级」，线程池隔离、限流要靠底层实现的能力。

**Resilience4j 的核心是状态机加计数器。** 熔断器在 CLOSED、OPEN、HALF_OPEN 之间流转：CLOSED 阶段按滑动窗口统计失败率，超过阈值进 OPEN 直接拒绝；等待一段时间后进 HALF_OPEN，只放少量试探请求，成功就回 CLOSED，失败继续 OPEN。配置里常调的是 `slidingWindowSize` 窗口大小、`failureRateThreshold` 失败率阈值、`waitDurationInOpenState` 打开后等多久、`permittedNumberOfCallsInHalfOpenState` 半开时允许几个试探请求，窗口还能设成基于次数或基于时间。Spring Cloud 这边把配置分成三层，优先级从高到低是方法（实例 id）配置、服务（group）配置、全局默认配置，并且**配置文件优先于 Java 里的 `Customizer`**。另外 TimeLimiter 默认是启用的，每次执行都有时间上限，不想要可以设 `spring.cloud.circuitbreaker.resilience4j.disable-time-limiter=true`。

**限流和隔离是另一套东西。** 熔断解决「下游已经坏了，别再打」；限流解决「自己别被打爆」；隔离解决「一个慢依赖别占满所有线程」。Resilience4j 用 Bulkhead 做隔离，Signal 型的信号量隔离成本低但不控排队，ThreadPool 型给每个依赖独立线程池，代价是线程上下文切换和池大小难调。Sentinel 的定位更偏「流控与熔断的平台化」：规则可以通过独立控制台或配置中心下发，支持哪些规则类型、规则如何持久化以 Sentinel 官方文档为准，本文不展开它的能力清单；这是它在国内团队里流行的主要原因。反过来，Resilience4j 是纯库、无额外进程，规则随应用配置走，和 Spring 官方抽象结合更紧。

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

## 追问与加分点

- **熔断、降级、限流、隔离的区别？** 熔断看失败率自动切断；降级是切断后返回兜底结果；限流控制进入速率；隔离限制单个依赖能占多少资源。四件事常一起用，但不能互相替代。
- **半开状态为什么要限制请求数？** 下游刚恢复时如果一次放全量流量，很可能再次把它打挂。`permittedNumberOfCallsInHalfOpenState` 就是试探预算，设太大等于没有保护。
- **Sentinel 的规则重启就丢怎么办？** 默认规则在内存，要接 Nacos 这类配置中心做持久化，并在应用启动时拉取；不持久化就只能算临时演练。
- **和 Feign、Gateway 怎么配合？** Feign 侧可以配 fallback 走熔断器，Gateway 有 CircuitBreaker 过滤器；注意别在两层都包超时和重试，请求会被放大。

## 别踩的坑

- 只配了熔断阈值，没配 TimeLimiter 或 Feign 超时，慢调用一直占着线程，熔断器统计不到「超时失败」。
- 降级逻辑里把异常吞掉、不打日志，线上只看得到兜底值，根因永远查不到。
- 各处 `create("order")` 名字不一致，实际上每个调用点一个熔断器，统计全是碎的。
- Sentinel 规则只在控制台改、不落配置中心，重启后限流形同虚设。