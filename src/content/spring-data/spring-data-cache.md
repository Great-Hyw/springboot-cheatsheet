---
id: spring-data-cache
topic: spring-data
title: 缓存抽象：注解、key 与失效
level: 进阶
readingMinutes: 10
summary: @Cacheable 命中就短路方法体；key 默认取参数，别让它撞车；失效要避开事务未提交的窗口。
tags: [缓存, Cacheable, key 生成, 失效策略]
sources:
  - https://docs.spring.io/spring-framework/reference/integration/cache/annotations.html
  - https://docs.spring.io/spring-boot/3.5/reference/io/caching.html
related:
  - project/project-service
  - spring-data/spring-data-redis
  - interview/interview-transaction-failure
---

## 一句话答案

Spring 的缓存抽象只有一层接口：`CacheManager` 管缓存区域，`Cache` 管读写，注解负责把方法调用翻译成 get、put、evict。`@Cacheable` 命中就直接返回缓存值、方法体不执行；`@CachePut` 永远执行方法再回写；`@CacheEvict` 清条目。key 默认用 `SimpleKeyGenerator` 拼参数，多个参数的缓存很容易撞 key，所以要显式写 key 或自定义生成器。TTL、容量、过期策略全看底层 provider，抽象层不提供。

## 配置清单

注解属性决定「怎么用」，`spring.cache.*` 决定「用谁当 provider、默认参数是多少」。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `@EnableCaching` | 无 | 开启注解驱动缓存 | 漏了它注解完全不生效，启动日志里也不会报错 |
| `@Cacheable` | 无 | 命中返回缓存值，未命中原方法并回写 | `sync = true` 时只加进程内锁，不能和 `unless` 同用 |
| `@CachePut` | 无 | 总是执行方法，再把返回值写缓存 | 不要和 `@Cacheable` 标在同一个方法上 |
| `@CacheEvict` | 无 | 删除缓存条目 | `beforeInvocation = false` 时在方法成功后执行 |
| `@CacheEvict(allEntries)` | `false` | 清空整个 cache 区域 | 区域共用时慎用，会把别的业务一起清掉 |
| `@Caching` | 无 | 组合多个缓存注解 | 一次操作要同时更新多个 cache 时用 |
| `@CacheConfig` | 无 | 类级公共 cacheNames、keyGenerator | 方法级注解优先级更高 |
| `spring.cache.type` | 无（自动探测） | 选择 `CacheManager` 实现 | 显式写 `caffeine` 或 `redis`，避免依赖变化导致行为漂移 |
| `spring.cache.cache-names` | 无 | 启动时预建缓存区域 | 名字写错不会启动失败，要到调用时才发现没生效 |
| `spring.cache.redis.time-to-live` | 无（永不过期） | Redis 缓存默认 TTL | 只在 `spring.cache.type=redis` 时生效 |
| `spring.cache.caffeine.spec` | 无 | Caffeine 缓存规格字符串 | 如 `maximumSize=10000,expireAfterWrite=10m` |
| `spring.cache.redis.key-prefix` | 无 | 缓存 key 前缀 | 多个应用共用一个 Redis 时用来隔离命名空间 |

## 用法与示例

### 三个注解的分工：读、写、删

`@Cacheable` 的语义是「有就返回、没有才执行」，方法体只在未命中时跑；`@CachePut` 反过来，每次都执行并把结果写进去；`@CacheEvict` 负责删除。三者混在一个类里时，先想清楚这次调用是读、写还是删。

```java
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.CachePut;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

@Service
public class UserService {

    private final UserRepository userRepository;

    // 读：命中缓存直接返回，方法体不执行，回源逻辑写在这里
    @Cacheable(cacheNames = "user", key = "#id")
    public User findById(Long id) {
        return userRepository.findById(id).orElseThrow();
    }

    // 写：每次都执行，并把最新结果写回缓存，避免脏数据留在缓存里
    @CachePut(cacheNames = "user", key = "#user.id")
    public User update(User user) {
        return userRepository.save(user);
    }

    // 删：方法成功返回后清掉这一条，下次读会重新回源
    @CacheEvict(cacheNames = "user", key = "#id")
    public void delete(Long id) {
        userRepository.deleteById(id);
    }
}
```

### key 的生成规则与 SpEL

不写 `key` 就走 `SimpleKeyGenerator`：无参是 `SimpleKey.EMPTY`，单参就用参数本身，多参拼成 `SimpleKey`。多参缓存要注意参数顺序和类型，否则两个不同查询可能算出同一个 key；需要哪个字段进 key，就用 SpEL 点名。

```java
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

@Service
public class ProductQueryService {

    private final ProductRepository productRepository;

    // 两个参数默认会拼成 SimpleKey，换参数顺序就是另一个 key，所以显式指定
    @Cacheable(cacheNames = "product", key = "#category + ':' + #page + ':' + #size")
    public Page<Product> list(String category, int page, int size) {
        // #root.methodName、#p0 这类 SpEL 变量也能用，注意参数改名后要同步改这里
        return productRepository.findByCategory(category, page, size);
    }
}
```

### 自定义 KeyGenerator：统一前缀与租户隔离

项目里 key 规则一多，逐个方法写 SpEL 会失控，这时注册一个 `KeyGenerator`，让同一类缓存统一带上租户或业务前缀。`key` 和 `keyGenerator` 互斥，方法级只写其中一个。

```java
import org.springframework.cache.interceptor.KeyGenerator;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.Arrays;

@Configuration
public class CacheKeyConfig {

    // 覆盖默认的 simpleKeyGenerator，所有不显式写 key 的缓存都走这里
    @Bean("tenantKeyGenerator")
    public KeyGenerator tenantKeyGenerator() {
        // 前缀 + 方法名 + 有序参数，保证不同方法、不同租户的 key 不会撞
        return (target, method, params) -> method.getName() + Arrays.toString(params);
    }
}
```

### 事务与失效顺序：删早了会读到旧值

`@CacheEvict` 默认在方法成功返回后执行，但那时事务可能还没提交。并发下别的请求会先删缓存、再被另一线程读回旧数据库值，脏数据就永久留在缓存里。写操作要么把删除放到提交后，要么用事务感知的缓存管理器。

```java
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
public class OrderService {

    private final OrderRepository orderRepository;

    @Transactional
    public void cancel(Long orderId) {
        orderRepository.markCanceled(orderId);
        // 必须在活跃事务里注册，方法外面没事务的话这一步会直接抛异常
        // 事务提交后再删缓存，避免提交前的并发请求把旧值读回去
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                orderRepository.evictCache(orderId);
            }
        });
    }
}
```

### YAML：选 provider 与默认参数

缓存抽象自己不提供 TTL 和容量，这些参数由 provider 决定：Caffeine 配 `spec`，Redis 配 `time-to-live`。不显式指定 `type` 时按 classpath 自动探测，环境一变实现可能就跟着变。

```yaml
spring:
  cache:
    # 显式点名 provider，避免多套环境 classpath 不同导致实现漂移
    type: caffeine
    # 提前建好缓存区域，名字拼错时启动就能发现
    cache-names: user, product, order
    caffeine:
      # 容量上限加上写入后过期，进程内缓存必须防内存无限增长
      spec: maximumSize=10000,expireAfterWrite=10m
    redis:
      # 切到 redis 时改用这条，不配 TTL 就是永久 key
      time-to-live: 30m
      # 多个应用共用实例时，用前缀区分各自的 key 空间
      key-prefix: "shop:"
```

## 底层它是干嘛的

`@EnableCaching` 通过 `CachingConfigurationSelector` 注册 `ProxyCachingConfiguration`，它产出 `BeanFactoryCacheOperationSourceAdvisor` 和 `CacheInterceptor`，给带缓存注解的 bean 套一层代理。调用进来先由 `CacheAspectSupport` 解析注解，按 `CacheResolver` 找到对应的 `Cache` 实例，再生成 key 去 `get`；命中就返回，未命中执行原方法，然后看 `condition`、`unless` 决定写不写回。`CacheManager` 负责按名字创建并维护 `Cache`，具体存储和淘汰交给 provider：`ConcurrentMapCacheManager` 就是内存 Map，Caffeine 带容量与过期，Redis 把条目写到远端并支持 TTL。

## 追问与加分点

- **自调用为什么缓存不生效？** 和事务一样，注解靠代理拦截，类内部 `this` 调用绕过代理，缓存逻辑不会执行；拆到别的 bean 或注入自身代理即可。
- **`condition` 和 `unless` 有什么区别？** `condition` 在方法执行前判断，不满足就完全不进缓存；`unless` 在方法执行后判断，能拿到 `#result`，比如结果为 null 就不缓存。
- **`sync = true` 能防击穿吗？** 只在单进程内有效，多实例部署时各锁各的，热点 key 照样会把库压垮；分布式场景要用 Redis 互斥或逻辑过期。
- **缓存里的对象能改吗？** 进程内缓存返回的是同一个对象引用，调用方改了字段会污染缓存；要么返回副本，要么用不可变对象。
- **缓存和数据库怎么保持一致？** 常用「先更新库、再删缓存」，删除失败要重试并打日志；对一致性要求高的读路径，接受短暂旧值比上分布式锁更划算。

## 别踩的坑

- **现象**：改了用户昵称，详情页一会儿新一会儿旧。**原因**：写操作先删了缓存、事务还没提交，并发读把旧库值又写回缓存。**修法**：把 `@CacheEvict` 放到事务提交后执行，或用事务感知的缓存管理器，并在并发压测里验证。
- **现象**：不同业务的缓存互相覆盖，A 接口拿到了 B 的结果。**原因**：共用同一个 cache 名，key 只用了 id，不同实体撞在一起。**修法**：cache 名按业务拆开，key 里带上实体类型或业务前缀，必要时自定义 `KeyGenerator`。
- **现象**：内存占用随运行时间一路上涨，最后频繁 Full GC。**原因**：用了 `ConcurrentMapCacheManager` 又没设容量和过期，进程内 Map 只增不减。**修法**：换 Caffeine 并配置 `maximumSize`、`expireAfterWrite`，或改用 Redis 集中缓存。
- **现象**：多实例部署后热点接口还是把数据库打满，`sync = true` 看起来没起作用。**原因**：`sync` 只是 JVM 内的锁，实例之间不互斥。**修法**：改用 Redis 实现的分布式互斥重建，或逻辑过期加异步刷新。
- **现象**：上线后部分读接口报 500，堆栈里有 `org.springframework.data.redis.serializer.SerializationException: Cannot deserialize`。**原因**：序列化器换了（如 JDK 改 JSON），但 Redis 里还留旧格式的 key。**修法**：发版前清理或迁移旧 key，过渡期双读兼容；序列化格式要在团队内约定后固定下来。