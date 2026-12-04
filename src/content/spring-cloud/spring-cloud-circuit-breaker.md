---
id: spring-cloud-circuit-breaker
topic: spring-cloud
title: 熔断限流：Sentinel 与 Resilience4j
level: 进阶
readingMinutes: 9
summary: 把熔断、限流、隔离三件事分开讲清，给出 Resilience4j 的配置与兜底写法，以及 Sentinel 的适用场景。
tags: [熔断, 限流, Resilience4j, Sentinel]
sources:
  - https://docs.spring.io/spring-cloud-circuitbreaker/reference/3.3/spring-cloud-circuitbreaker-resilience4j.html
  - https://docs.spring.io/spring-cloud-circuitbreaker/reference/3.3/spring-cloud-circuitbreaker-resilience4j/circuit-breaker-properties-configuration.html
  - https://docs.spring.io/spring-cloud-circuitbreaker/reference/3.3/spring-cloud-circuitbreaker-resilience4j/bulkhead-pattern-supporting.html
related:
  - project/project-service
  - interview/interview-async-threadpool
  - spring-cloud/spring-cloud-openfeign
---

## 一句话答案

熔断、限流、隔离解决的是三个不同问题：熔断看失败率，失败率超阈值就打开断路器，请求直接走兜底；限流看速率，超过 QPS 就拒绝；隔离限制并发资源，避免下游慢拖垮整个线程池。Spring Cloud CircuitBreaker 只定抽象接口，具体实现选 Resilience4j 或 Sentinel。Resilience4j 轻量、配置在本地或配置中心，适合大多数微服务；Sentinel 带控制台、规则可动态下发，适合需要热更新规则和流控观测的团队。熔断必须配兜底方法，否则请求失败只是换了个异常。

## 配置清单

Resilience4j 实例参数、超时、隔离开关和 Sentinel 接入都在表里，阈值类配置要先明确要保护的是失败率还是速率。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `resilience4j.circuitbreaker.instances.<name>.sliding-window-size` | 100 | 统计窗口大小 | 计数窗口按次数算，时间窗口另配 |
| `resilience4j.circuitbreaker.instances.<name>.failure-rate-threshold` | 50 | 失败率阈值（百分比） | 达到即从关闭态转打开态 |
| `resilience4j.circuitbreaker.instances.<name>.minimum-number-of-calls` | 100 | 最少调用次数 | 样本不足时不触发熔断 |
| `resilience4j.circuitbreaker.instances.<name>.wait-duration-in-open-state` | 60s | 打开态保持时长 | 到期后进入半开态放少量请求 |
| `resilience4j.circuitbreaker.instances.<name>.permitted-number-of-calls-in-half-open-state` | 10 | 半开态放行请求数 | 全部成功才关闭熔断 |
| `resilience4j.timelimiter.instances.<name>.timeout-duration` | 1s | 调用超时时间 | 超时按失败计入熔断统计 |
| `resilience4j.bulkhead.instances.<name>.max-concurrent-calls` | 25 | 信号量隔离的最大并发 | 超过直接拒绝，不排队 |
| `spring.cloud.openfeign.circuitbreaker.enabled` | false | 让 Feign 调用接入熔断 | 开启后 Feign 方法才会被断路器包裹 |
| `spring.cloud.sentinel.transport.dashboard` | 无 | Sentinel 控制台地址 | 规则与监控都靠它下发和查看 |
| `@CircuitBreaker` | 无 | 给方法声明断路器与兜底方法 | name 对应 instances 实例名 |
| `@SentinelResource` | 无 | 声明 Sentinel 资源与兜底 | value 是资源名，blockHandler 处理限流 |

## 用法与示例

### yaml 配置一个稳定的熔断实例

先用实例名把参数定下来：窗口够大、最少调用数合理，熔断才不会被一两次抖动误触发。

```yaml
resilience4j:
  circuitbreaker:
    instances:
      inventory:
        sliding-window-size: 20            # 统计最近 20 次调用，窗口越小对抖动越敏感
        failure-rate-threshold: 50         # 失败率超过 50% 就打开熔断，接口快速失败
        minimum-number-of-calls: 10        # 至少 10 次调用才开始统计，避免冷启动误熔断
        wait-duration-in-open-state: 30s   # 打开 30 秒后进入半开态，尝试放行探测请求
        permitted-number-of-calls-in-half-open-state: 5  # 半开态最多放 5 个请求探测
  timelimiter:
    instances:
      inventory:
        timeout-duration: 2s               # 超过 2 秒算失败，慢调用同样计入熔断统计
```

### @CircuitBreaker + fallback：注解式兜底

注解方式最省事，name 指向上面配置的实例，fallback 方法签名要与原方法一致、最后多一个异常参数。

```java
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class InventoryService {

    private static final Logger log = LoggerFactory.getLogger(InventoryService.class);

    // name 对应 resilience4j.circuitbreaker.instances 下的实例名
    @CircuitBreaker(name = "inventory", fallbackMethod = "fallback")
    public int queryStock(Long skuId) {
        // 真实调用远程库存服务；抛异常或超时都会计入熔断统计
        return remoteStock(skuId);
    }

    // 兜底方法参数列表要和原方法一致，最后多一个 Throwable 接收失败原因
    public int fallback(Long skuId, Throwable ex) {
        // 记录失败原因并返回安全默认值，调用方拿到的是降级结果而不是异常
        log.warn("查询库存失败，走兜底 sku={} 原因={}", skuId, ex.getMessage());
        return 0;
    }

    private int remoteStock(Long skuId) {
        // 真实项目里这里是 Feign 或 RestClient 调用
        return 1;
    }
}
```

### CircuitBreakerFactory：编程式熔断

不想依赖注解、或需要按租户动态选择实例时，用 Spring 的 CircuitBreakerFactory 手动包一层。

```java
import org.springframework.cloud.client.circuitbreaker.CircuitBreaker;
import org.springframework.cloud.client.circuitbreaker.CircuitBreakerFactory;
import org.springframework.stereotype.Service;

@Service
public class PriceService {

    private final CircuitBreakerFactory<?, ?> circuitBreakerFactory;

    public PriceService(CircuitBreakerFactory<?, ?> circuitBreakerFactory) {
        this.circuitBreakerFactory = circuitBreakerFactory;
    }

    public String queryPrice(Long skuId) {
        // create 的第一个参数是实例名，second 参数是失败时的兜底逻辑
        CircuitBreaker breaker = circuitBreakerFactory.create("price");
        return breaker.run(
                () -> remotePrice(skuId),
                // 兜底 lambda 收到异常，返回缓存价或默认值，避免调用方直接失败
                ex -> "0.00");
    }

    private String remotePrice(Long skuId) {
        // 真实项目里调用价格中心
        return "9.90";
    }
}
```

### TimeLimiter 与 Feign：给远程调用加超时熔断

Feign 默认不接熔断，打开开关后配合 TimeLimiter 才能让慢调用触发降级，不然线程会一直挂住。

```yaml
spring:
  cloud:
    openfeign:
      circuitbreaker:
        enabled: true    # 默认 false；开启后 Feign 方法才会被断路器与超时器包裹
      client:
        config:
          default:
            connectTimeout: 1000    # 建连超时，单位毫秒，连不上要立刻失败
            readTimeout: 2000       # 读超时，超过就抛异常并计入熔断失败率
resilience4j:
  timelimiter:
    instances:
      ProductClient:
        timeout-duration: 3s        # Feign 客户端名对应实例名，远程调用超过 3 秒即失败
```

### @SentinelResource：限流与熔断的 Sentinel 写法

Sentinel 的资源名独立于方法名，限流规则按资源配；blockHandler 处理被限流的请求，fallback 处理业务异常。

```java
import com.alibaba.csp.sentinel.annotation.SentinelResource;
import com.alibaba.csp.sentinel.slots.block.BlockException;
import org.springframework.stereotype.Service;

@Service
public class CouponService {

    // value 是资源名，限流规则按这个资源名配置；blockHandler 处理被限流的情况
    @SentinelResource(value = "couponQuery", blockHandler = "blocked")
    public String queryCoupon(Long userId) {
        // 真实业务调用；异常会走 fallback，被限流会走 blockHandler
        return remoteCoupon(userId);
    }

    // 限流兜底：参数与原方法一致，最后多一个 BlockException
    public String blocked(Long userId, BlockException ex) {
        // 这里返回提示或排队结果，不要抛异常，避免把压力继续传下去
        return "当前查询人数较多，请稍后重试";
    }

    private String remoteCoupon(Long userId) {
        // 真实项目里调用优惠券中心
        return "COUPON-1";
    }
}
```

## 底层它是干嘛的

熔断器维护一个滑动窗口，每次调用把成功、失败、超时记进统计；失败率超过阈值且样本足够时切换到打开态，之后一段时间内的请求直接走兜底，不再打到下游。打开态持续到等待时长结束，进入半开态放少量请求探测，探测成功就关闭，失败就再次打开。限流器用令牌桶或滑动窗口控制速率，超出的请求被拒绝而不是排队。隔离分两种：线程池隔离给每个依赖独立线程池，代价是线程切换与内存；信号量隔离只计并发数，轻量但挡不住慢调用占线程。Spring Cloud 的抽象层只定义 CircuitBreaker 与工厂接口，Resilience4j 和 Sentinel 各自提供实现和监控。

## 追问与加分点

- **熔断和限流的区别？** 熔断看失败率和慢调用，目的是止损并给下游恢复时间；限流看请求速率，目的是保护自身容量。两者常一起用，但阈值和触发条件完全不同。
- **线程池隔离和信号量隔离怎么选？** 下游慢且不可控时用线程池隔离，能真正隔离阻塞；追求低开销、调用本身很快时用信号量隔离，注意它挡不住线程被占满。
- **熔断打开后请求去哪了？** 直接走 fallback 或抛出 CallNotPermittedException；所以兜底方法必须存在且返回安全值，否则等于把异常换了个名字。
- **Resilience4j 和 Sentinel 怎么选？** 规则稳定、想少引入组件选 Resilience4j；需要控制台动态改规则、看实时 QPS 和链路选 Sentinel，代价是多一个控制台和客户端依赖。
- **半开态为什么重要？** 它决定恢复是否谨慎：只放少量请求探测，成功才关闭；没有半开态就容易在依赖刚恢复时被瞬时流量再次打挂。

## 别踩的坑

- **熔断不触发**：现象是下游持续报错但断路器一直是关闭态。原因是 `minimum-number-of-calls` 太大样本不够，或异常被 try-catch 吞掉没进统计；修法是调小最少调用数，并确认异常真的抛到被注解的方法外。
- **配了 fallback 却还是抛异常**：现象是走不到兜底方法。原因是 fallback 方法签名不匹配（参数或异常类型对不上），或方法不是 public；修法是让参数列表与原方法一致并追加 Throwable，同时保持可访问性。
- **Feign 开启熔断后全部超时**：现象是打开 `spring.cloud.openfeign.circuitbreaker.enabled` 后调用变慢。原因是 TimeLimiter 默认超时比 Feign 的 readTimeout 短，请求被提前中断；修法是让 TimeLimiter 略大于读超时，或给对应客户端单独配置。
- **限流把整条链路限死**：现象是配置限流后正常用户也大量被拒。原因是 KeyResolver 返回固定值或按 IP 维度切得太粗；修法是按用户、租户或接口维度设计 key，并在压测中验证桶容量。
- **fallback 找不到直接抛 `NoFallbackAvailableException`**：现象是下游失败后没有走到兜底，异常消息是 `No fallback available.`。原因是 fallback 方法不在同一个类、签名不匹配或返回类型不一致，框架按约定查找失败。修法是让 fallback 与原方法同返回类型、同参数并追加 `Throwable`，且放在同一个 bean 里。