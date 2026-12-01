---
id: spring-data-cache
topic: spring-data
title: "Spring Cache：@Cacheable 与缓存失效"
level: 进阶
readingMinutes: 9
summary: 注解靠代理拦截，key 决定命中；自调用不生效，删缓存还要看事务有没有提交。
tags: [Spring Cache, Cacheable, 缓存失效, 代理]
sources:
  - https://docs.spring.io/spring-framework/reference/integration/cache/annotations.html
  - https://docs.spring.io/spring-framework/reference/integration/cache.html
  - https://docs.spring.io/spring-boot/3.5/reference/io/caching.html
related:
  - project/project-service
  - spring-data/spring-data-redis
  - interview/interview-transaction-failure
---

## 一句话答案

Spring Cache 是「声明式缓存」：加 `@EnableCaching`，在方法上写 `@Cacheable`，框架通过 AOP 代理在调用前后拦截，命中就直接返回缓存值、不执行方法。五个注解各管一件事：`@Cacheable` 读缓存，`@CachePut` 总是执行并更新缓存，`@CacheEvict` 删缓存，`@Caching` 组合多个操作，`@CacheConfig` 在类级别共享配置。最容易出错的三点：key 生成规则没搞清导致串缓存、同类自调用不经过代理导致注解失效、删缓存发生在事务提交之前导致读到旧数据。

它只定义抽象（`Cache`、`CacheManager`），不负责存储：TTL、容量、淘汰、持久化都由具体 provider 决定，`ConcurrentMapCache` 没有 TTL，Caffeine 有容量和过期，Redis 要自己配 `RedisCacheConfiguration`。所以「加了注解就自动有缓存」是错觉，选型与参数仍然是你的责任。

## 展开讲

### 默认 key 是参数签名的组合

不写 `key` 时用 `SimpleKeyGenerator`：没有参数用 `SimpleKey.EMPTY`，一个参数直接用参数对象，多个参数组合成一个 `SimpleKey`。所以 `findById(Long id)` 和 `findByCode(String code)` 如果共用同一个 cache 名，key 可能撞上——cache 名要按业务区分，或者显式写 `key = "#id"`。`key` 和 `keyGenerator` 互斥，同时写会报错；`cacheManager` 和 `cacheResolver` 也互斥，文档明确说同时指定会抛异常，因为自定义 `CacheManager` 会被 `CacheResolver` 忽略。SpEL 里可以写 `#root.methodName`、`#root.target`、`#p0`、`#a0`、`#result`，复杂 key 建议抽成 `KeyGenerator` 而不是堆一长串表达式。

### 一次命中或未命中经过了什么

1. 启动时 `@EnableCaching` 导入 `CachingConfigurationSelector`，注册 `ProxyCachingConfiguration`。
2. 后者创建 `BeanFactoryCacheOperationSourceAdvisor`，把 `CacheInterceptor` 织入带缓存注解的 bean 的代理。
3. 调用进入代理，`CacheAspectSupport.execute()` 解析方法上的 `CacheOperation`，生成 `CacheOperationContext`。
4. 用 `KeyGenerator` 算出 key，`CacheResolver` 找到对应的 `Cache`，先查 `cache.get(key, Callable)`。
5. 命中就直接返回；未命中才反射调用目标方法，拿到结果后按 `@CachePut`/`@Cacheable` 的语义写回。
6. `@CacheEvict` 在方法返回后（或 `beforeInvocation = true` 时在方法前）执行 `cache.evict(key)`；有 `sync = true` 时走 `cache.get(key, loader)` 的加锁路径。

### condition 和 unless 的时机不一样

`condition` 在方法执行**前**评估，为 false 时这个方法完全不走缓存，每次调用都直接执行；`unless` 在方法执行**后**评估，用来否决「把结果放进缓存」这个动作，比如 `unless = "#result == null"` 避免缓存空值，或按结果里的标志位决定不缓存。两者都是 SpEL，返回 `Optional` 时 `#result` 指向里面的业务对象而不是 `Optional` 本身，判空要用安全导航运算符。注意 `unless` 只能阻止写入，不能阻止读取——想「不读也不写」得用 `condition`。

### sync 只解决单实例的击穿

并发场景下同一个 key 大量未命中，默认每个线程都会执行一遍方法，缓存等于白做。`@Cacheable(sync = true)` 让底层缓存对同一个 key 加锁，只放一个线程去计算，其余线程阻塞等结果。但这是**进程内**的锁，多实例部署时每个实例仍会各自算一次；要跨实例互斥还得靠 Redis 分布式锁或逻辑过期。另外 sync 是可选能力，具体要看 Cache provider 是否支持，且 `sync = true` 时不能同时用 `unless`。

### 失效和事务的顺序是隐藏炸弹

`@CacheEvict` 默认在方法**成功返回后**执行，`beforeInvocation = true` 可以改成方法执行前删（适合「删了再写、失败也无所谓」的场景），`allEntries = true` 清空整个 cache。问题在于：如果方法处在事务里，方法返回时事务可能还没提交，此时缓存已经删了，另一个请求立刻回源可能读到未提交前的旧数据，又把旧值写回缓存。要用 `TransactionAwareCacheManagerProxy`，或者把删缓存放到 `TransactionSynchronization.afterCommit()` 里做。反过来，写缓存也一样：提交前写进缓存，回滚后缓存里就留下了一个不存在的数据。

### 缓存抽象不管 TTL 和淘汰

框架只定义 `Cache`、`CacheManager` 这层接口，TTL、TTI、最大容量、淘汰策略都由具体实现负责：`ConcurrentMapCacheManager` 是进程内 Map，没有 TTL；Caffeine 支持容量和过期；Redis 通过 `RedisCacheConfiguration` 配 TTL。Spring Boot 会根据 classpath 自动选 provider，也可以用 `spring.cache.type` 指定。Caffeine 和 Redis 可以组合成多级缓存：本地挡热点，Redis 做共享层，本地失效靠消息广播或短 TTL 兜底，一致性窗口要写进设计文档。

```java
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

public class CacheKeyDemo {

    static final int CAPACITY = 2;
    static final Map<List<Object>, Object> CACHE = new LinkedHashMap<>();

    // 对应 SimpleKeyGenerator：多参数组合成 key；TTL 和容量由具体 Cache provider 负责
    static Object cacheable(List<Object> key, Supplier<Object> loader) {
        if (CACHE.containsKey(key)) {
            System.out.println("命中 " + key);
            return CACHE.get(key);
        }
        Object value = loader.get();
        if (CACHE.size() >= CAPACITY) {
            var iterator = CACHE.keySet().iterator();
            if (iterator.hasNext()) {
                iterator.next();
                iterator.remove();
            }
        }
        CACHE.put(key, value);
        return value;
    }

    public static void main(String[] args) {
        System.out.println(cacheable(List.of(1L), () -> "order-1"));
        System.out.println(cacheable(List.of(1L), () -> "should-not-run"));
        System.out.println(cacheable(List.of("A"), () -> "code-A"));
        System.out.println(cacheable(List.of(2L), () -> "order-2"));
        System.out.println(CACHE.keySet());
    }
}
```

## 追问与加分点

- **为什么同类方法调用 `@Cacheable` 不生效？** 缓存和事务一样靠代理，自调用绕过了代理，注解不会被解析。把方法拆到另一个 bean，或注入自身代理（注意循环依赖），或者干脆手动操作 `CacheManager`。
- **`@CachePut` 和 `@Cacheable` 能标在同一个方法上吗？** 技术上可以同时标注，但官方原话是 generally strongly discouraged：`@Cacheable` 先查缓存、命中就跳过方法，`@CachePut` 总是执行方法并更新缓存，组合后行为容易出人意料。一个方法只标一个。
- **缓存 key 里要不要带租户、语言这些维度？** 要。影响结果的参数都必须进 key，否则不同租户会读到彼此的数据；这也是缓存最隐蔽的越权来源。
- **多级缓存怎么分工？** 本地 Caffeine 挡热点、Redis 做共享层，本地缓存失效靠消息广播或短 TTL 兜底；注意本地缓存的一致性窗口。
- **缓存击穿和缓存穿透在 Spring Cache 里怎么防？** 穿透用 `unless` 排除空值并加布隆过滤器；击穿用 `sync = true` 挡单实例，多实例再叠加分布式锁或逻辑过期。
- **为什么缓存里不能放可变对象？** 进程内缓存直接返回同一个引用，调用方修改后会污染缓存；返回前做防御性拷贝，或只缓存不可变对象。

## 别踩的坑

- **现象**：不同业务共用同一个 cache 名又不写 key，参数类型相近时互相覆盖。**原因**：`SimpleKeyGenerator` 只看参数，不看方法。**修法**：按业务拆 cache 名，或显式 `key = "#id"`，并在 key 里带上必要的维度。
- **现象**：事务方法里 `@CacheEvict` 后，并发请求又读到旧值。**原因**：删缓存发生在事务提交之前。**修法**：改用 `TransactionAwareCacheManagerProxy`，或在 `afterCommit` 里删。
- **现象**：缓存里对象被业务代码改脏，后续读到错误数据。**原因**：进程内缓存返回同一引用。**修法**：缓存不可变 DTO，返回前拷贝，`@Cacheable` 方法不要返回实体的可变引用。
- **现象**：以为 `sync = true` 能防住所有击穿，多实例下仍打库。**原因**：sync 只是进程内锁。**修法**：加 Redis 分布式锁或逻辑过期，多实例场景做压测验证。
- **现象**：缓存永远不失效，内存越用越多。**原因**：用的 `ConcurrentMapCacheManager`，没有 TTL 也没有容量上限。**修法**：换 Caffeine 配 `maximumSize`/`expireAfterWrite`，或换 Redis 配 TTL。