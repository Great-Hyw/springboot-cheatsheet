---
id: spring-data-redis
topic: spring-data
title: Redis 模板、序列化与缓存边界
level: 进阶
readingMinutes: 10
summary: RedisTemplate 只是命令门面，默认 JDK 序列化要换掉；缓存 TTL、原子脚本与锁边界都得自己兜。
tags: [Redis, RedisTemplate, 缓存, 分布式锁]
sources:
  - https://docs.spring.io/spring-data/redis/reference/3.5/redis/template.html
  - https://docs.spring.io/spring-data/redis/reference/3.5/redis/redis-cache.html
related:
  - project/project-board
  - spring-data/spring-data-cache
  - interview/interview-async-threadpool
---

## 一句话答案

Spring Data Redis 把 Redis 命令收敛进 `RedisTemplate` 这层门面，`opsForValue`、`opsForHash` 这些入口按数据结构分组，模板本身线程安全、可以单例复用。默认序列化器是 JDK 序列化，写进去的值在 `redis-cli` 里是二进制乱码，生产上要把 key 换成字符串、value 换成 JSON。缓存的 TTL、击穿与穿透、分布式锁的续期和误删，框架都不替你兜，得按业务自己定。

## 配置清单

连接参数来自 `spring.data.redis.*`，缓存参数来自 `spring.cache.*`，另外两个模板和序列化器是代码里配的。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `spring.data.redis.host` | `localhost` | Redis 服务地址 | 集群用 `spring.data.redis.cluster.nodes`，哨兵用 `sentinel.master` 替代 |
| `spring.data.redis.port` | `6379` | 服务端口 | 非标准端口才需要显式配 |
| `spring.data.redis.password` | 无 | 访问密码 | 生产别写明文，走配置中心或环境变量注入 |
| `spring.data.redis.database` | `0` | 逻辑库下标 | 集群模式只有 0 号库可用，配了别的也没效果 |
| `spring.data.redis.timeout` | 无 | 命令读写超时 | 不配可能长时间阻塞，线上建议给到百毫秒级 |
| `spring.data.redis.client-type` | 无（自动探测，优先 Lettuce） | 指定客户端 | 同时存在两种客户端时用它锁定，避免行为不一致 |
| `spring.data.redis.lettuce.pool.max-active` | `8` | 连接池最大连接数 | 必须引入 commons-pool2 连接池才生效 |
| `spring.data.redis.lettuce.pool.max-wait` | `-1ms` | 借连接最长等待时间 | 负值表示无限等待，高并发下建议给个上限 |
| `spring.cache.type` | 无（自动探测） | 选择缓存实现 | 显式写 `redis` 才会用 `RedisCacheManager` |
| `spring.cache.redis.time-to-live` | 无（永不过期） | 缓存条目默认 TTL | 不配就是永久 key，内存会一直涨 |
| `RedisTemplate` | 无 | 通用模板 | 默认 JDK 序列化，生产要换序列化器 |
| `StringRedisTemplate` | 无 | 字符串模板 | key 和 value 都是 String，跨语言共享时优先用它 |
| `@Cacheable` | 无 | 声明方法级缓存读取 | 与 RedisTemplate 共用同一个连接工厂，事务边界要单独评估 |

## 用法与示例

### 自动配置给了什么，还差什么

引入 starter 后，Boot 会自动建好 `RedisConnectionFactory`、`RedisTemplate<Object,Object>` 和 `StringRedisTemplate`，连接参数来自 `spring.data.redis.*`。默认模板用 JDK 序列化，所以在 `redis-cli` 里看到的是二进制，通常要自己声明一个换了序列化器的模板。

```java
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.serializer.GenericJackson2JsonRedisSerializer;
import org.springframework.data.redis.serializer.StringRedisSerializer;

@Configuration
public class RedisConfig {

    // 自定义模板覆盖自动配置的同名 bean：key 用字符串，value 用 JSON
    @Bean
    public RedisTemplate<String, Object> redisTemplate(RedisConnectionFactory factory) {
        RedisTemplate<String, Object> template = new RedisTemplate<>();
        template.setConnectionFactory(factory);
        template.setKeySerializer(new StringRedisSerializer());
        // JSON 序列化后 redis-cli 能直接读，别的语言也能消费
        template.setValueSerializer(new GenericJackson2JsonRedisSerializer());
        return template;
    }
}
```

### 序列化器决定你在 redis-cli 里看到什么

JDK 序列化把对象写成带类型头的字节流，只有 Java 客户端能读，类改了字段还可能反序列化失败。想在命令行、别的服务里直接看数据，就用字符串或 JSON。`StringRedisTemplate` 是现成的纯字符串模板，计数、限流这类简单值直接用它。

```java
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

@Service
public class CounterService {

    private final StringRedisTemplate stringRedisTemplate;

    // 构造器注入现成的字符串模板，key 和 value 都是 UTF-8，排查时肉眼可读
    public CounterService(StringRedisTemplate stringRedisTemplate) {
        this.stringRedisTemplate = stringRedisTemplate;
    }

    // Redis 单线程执行命令，自增天然原子，高并发下不会丢计数
    public long increment(String key) {
        return stringRedisTemplate.opsForValue().increment(key);
    }
}
```

### 缓存：`@Cacheable` 与 RedisCacheManager

缓存走 Spring 的缓存抽象，`spring.cache.type=redis` 时自动装配 `RedisCacheManager`，每个 cache 名对应 Redis 里的一组 key。命中缓存时方法体不执行，回源逻辑写在方法里即可，但更新和失效必须自己设计。

```java
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

@Service
public class OrderQueryService {

    private final OrderRepository orderRepository;

    // 命中就直接返回缓存值，方法体不执行；未命中才查库并回写
    @Cacheable(cacheNames = "order", key = "#id")
    public Order findById(Long id) {
        // 这条路径就是回源，缓存没命中时才会走到
        return orderRepository.findById(id).orElseThrow();
    }
}
```

### 原子操作：Lua 比 MULTI/EXEC 靠谱

需要「先比较再修改」的复合操作，`MULTI/EXEC` 只能保证命令按顺序执行、中间不插入别的客户端命令；运行期出错（比如对字符串执行 `INCR`）后面的命令会继续执行，已经执行的也不会回滚。Lua 脚本在服务端整体原子执行，出错即中断，是分布式锁、限流、去重的正解。

```java
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class LockService {

    // 比对持有者 token 再删：避免锁过期后误删别人刚拿到的锁
    private static final DefaultRedisScript<Long> UNLOCK_SCRIPT = new DefaultRedisScript<>(
            "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
            Long.class);

    private final StringRedisTemplate stringRedisTemplate;

    public LockService(StringRedisTemplate stringRedisTemplate) {
        this.stringRedisTemplate = stringRedisTemplate;
    }

    // 整段脚本在 Redis 里原子执行，中间不会插入别的命令
    public boolean unlock(String lockKey, String token) {
        Long result = stringRedisTemplate.execute(UNLOCK_SCRIPT, List.of(lockKey), token);
        return result != null && result == 1L;
    }
}
```

### YAML：连接、超时与连接池

连接层最容易出问题的是超时和连接池：超时不配，Redis 抖动时业务线程跟着卡死；连接池不加 commons-pool2 依赖，池参数写了也不生效。缓存 TTL 则决定内存增长速度。

```yaml
spring:
  data:
    redis:
      # 连不上默认的 localhost:6379 时先改这里，不要去写一堆配置类
      host: 10.0.0.12
      port: 6379
      password: ${REDIS_PASSWORD}
      # 命令超时给上限，否则网络抖动会把调用方线程一起拖住
      timeout: 300ms
      lettuce:
        pool:
          # 池参数只在引入 commons-pool2 后生效，否则会自动退回直连
          max-active: 16
          max-wait: 500ms
  cache:
    type: redis
    redis:
      # 不配 TTL 就是永久 key，长期运行内存只涨不降
      time-to-live: 30m
```

## 底层它是干嘛的

starter 自动配置出 `RedisConnectionFactory`（默认 Lettuce）、两个模板和 `RedisCacheManager`，并把 `spring.data.redis.*` 映射成连接参数。`RedisTemplate` 是命令门面：`opsForValue()` 返回 `ValueOperations`，最终走 `execute` 取连接、发命令、再用序列化器把返回值还原成对象，所以模板线程安全、可以单例复用。缓存场景下 `CacheInterceptor` 拦截 `@Cacheable` 方法，`RedisCache` 负责 `get`、`put`、`evict`，命中就短路掉方法体。Lua 脚本通过 `DefaultRedisScript` 交给 `EVAL`，在服务端一次执行完；`MULTI/EXEC` 只是把命令打包，执行期错误不会整体回滚。分布式锁要靠 `SET NX PX` 加持有者 token 自己实现原子性。

## 追问与加分点

- **RedisTemplate 和 StringRedisTemplate 怎么选？** 需要存对象、并且团队愿意统一 JSON 协议时用自定义 `RedisTemplate`；跨语言共享、只存字符串和数字时用 `StringRedisTemplate`，省掉序列化兼容问题。
- **默认 JDK 序列化还能用吗？** 能，但只适合在 Java 服务内部自产自销、不关心可读性的场景；一旦有别的语言读、或者类结构要演进，就该换 JSON 或字符串。
- **缓存穿透、击穿、雪崩分别怎么防？** 穿透缓存空值加短 TTL 或布隆过滤器；击穿用互斥重建或逻辑过期；雪崩给 TTL 加随机抖动并做预热。
- **为什么分布式锁要用 Lua？** 检查和删除必须是原子的，否则锁过期后旧持有者可能删掉新持有者的锁；`MULTI` 做不到条件删除。
- **锁没执行完就过期了怎么办？** 用看门狗定时续期，或把锁 TTL 设得远大于业务耗时并监控告警；集群下多 key 操作要落在同一个 slot。

## 别踩的坑

- **现象**：`redis-cli` 里 key 和 value 都是 `\xac\xed` 开头的乱码，别的服务读不出来。**原因**：用了默认的 JDK 序列化器。**修法**：换成 `StringRedisSerializer` 加 JSON 序列化器，清掉旧 key 后重新写入。
- **现象**：上线几个月 Redis 内存持续上涨，`INFO memory` 里大 key 越来越多。**原因**：缓存没配 TTL，写进去就是永久 key。**修法**：配 `spring.cache.redis.time-to-live`，或对热点数据单独设置过期时间，并加内存与大 key 监控。
- **现象**：加锁后偶发同一资源被两个线程同时处理。**原因**：锁到期时间短于业务耗时，或者解锁没校验持有者，误删了别人的锁。**修法**：`SET key token NX PX` 加锁、Lua 比对 token 解锁、必要时续期，并用压测验证。
- **现象**：用 `MULTI/EXEC` 做库存扣减，偶尔出现超卖或命令报错但数据已改。**原因**：Redis 事务只保证命令连续发送，不保证一起成功或一起失败。**修法**：复合操作改写成 Lua 脚本，依赖服务端原子执行。
- **现象**：接口报 500，堆栈里是 `RedisConnectionFailureException: Unable to connect to Redis` 或 `RedisCommandTimeoutException`。**原因**：网络/密码/库号错误、连接池耗尽，或命令执行超过超时时间。**修法**：先 `redis-cli -h host -p port ping` 验证连通与认证，再检查 `spring.data.redis.timeout` 与连接池上限；缓存故障要能降级到数据库，别让 Redis 拖垮主链路。