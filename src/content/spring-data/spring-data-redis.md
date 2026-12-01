---
id: spring-data-redis
topic: spring-data
title: Redis 集成：RedisTemplate、缓存与序列化
level: 进阶
readingMinutes: 9
summary: 模板线程安全、默认 JDK 序列化；缓存三坑（穿透、雪崩、击穿）都能用 TTL 与空值兜住。
tags: [Redis, RedisTemplate, 序列化, 缓存]
sources:
  - https://docs.spring.io/spring-data/redis/reference/3.5/redis/template.html
  - https://docs.spring.io/spring-data/redis/reference/3.5/redis/redis-cache.html
related:
  - project/project-board
  - spring-data/spring-data-cache
  - interview/interview-async-threadpool
---

## 一句话答案

`RedisTemplate` 是对 Redis 命令的统一封装，实现了 `RedisOperations`，用 `opsForValue()`、`opsForHash()`、`opsForList()`、`opsForSet()`、`opsForZSet()` 这些入口操作不同数据结构；配置好之后它是线程安全的，可以单例复用。用起来最大的坑不是命令，是序列化：默认模板用 JDK 序列化，写进去的值在 `redis-cli` 里是一串二进制、跨语言读不了，改类结构还可能反序列化失败。做缓存时 Spring 用 `RedisCacheManager` 对接 Spring Cache，默认 key 是字符串、value 是 JDK 序列化，TTL、前缀、序列化都能按 cache 名单独配。

## 展开讲

### 模板、连接工厂和操作入口

`RedisTemplate` 依赖 `RedisConnectionFactory`，Boot starter 默认用 Lettuce 实现（也支持 Jedis），自动配好连接工厂、`RedisTemplate<Object, Object>` 和一个基于字符串的 `StringRedisTemplate`。模板本身无状态、线程安全，别在每次请求里 new 一个；需要多个序列化策略时，声明几个不同配置的模板 bean，用 `@Resource(name = …)` 按名注入。响应式场景用 `ReactiveRedisTemplate`，命令语义一致，返回 `Mono`/`Flux`；集群模式用 `LettuceConnectionFactory` 配 `RedisClusterConfiguration`，哨兵模式配 `RedisSentinelConfiguration`。

### 一次 `opsForValue().get()` 走了哪几步

1. `RedisTemplate` 拿到 `ValueOperations` 门面，把命令参数交给 `RedisConnectionFactory`。
2. 连接工厂从 Lettuce/Jedis 客户端借一条连接，`RedisConnection` 把 key、value 按配置的序列化器转成字节数组。
3. 通过 RESP 协议把 `GET key` 发给 Redis，等待响应。
4. `RedisConnection` 把返回的字节数组交给 value 序列化器反序列化成对象。
5. 连接归还给客户端（Lettuce 共享连接，Jedis 走连接池），异常路径由模板统一转换成 `DataAccessException` 体系。
6. 如果外面套了 `@Transactional` 或 `SessionCallback`，命令会先在连接上排队，等 `exec()` 才一起发送。

### 序列化决定了数据长什么样

文档写得很直接：`RedisTemplate` 对大多数操作使用基于 Java 的序列化器，你可以换成 `org.springframework.data.redis.serializer` 包里的其他实现，也可以关掉默认序列化器直接用字节数组。生产上常见组合是 key 用 `StringRedisSerializer`（可读、便于排查和按前缀扫描），value 用 JSON 序列化器（如 Jackson），这样跨语言、跨服务都能解析，`redis-cli` 里也看得懂。代价是 JSON 里可能带类型信息，反序列化对字段增删更敏感，类的包名改了也可能读不回来；用 JDK 序列化则要求写入方和读取方的类完全一致，升级类结构时旧值直接反序列化失败。

### 缓存这块的关键是配置对象

`RedisCacheManager` 把 Spring Cache 的 `Cache` 抽象落到 Redis 上，行为由 `RedisCacheConfiguration` 定义：`entryTtl(Duration)` 设过期时间，`prefixKeysWith` 或 `computePrefixWith` 设 key 前缀，`serializeKeysWith`/`serializeValuesWith` 设序列化器，还能给不同 cache 名配不同 TTL。文档给了一张默认值表：key 序列化器是 `StringRedisSerializer`，value 序列化器是 `JdkSerializationRedisSerializer`，所以默认配置下 `redis-cli` 看到的 value 是二进制。TTL 和 TTI 要分清：Redis 本身只有 TTL，没有真正的 TTI（time-to-idle）；Spring Data Redis 的缓存实现也配不出 TTI，`RedisCacheConfiguration` 只暴露 `entryTtl`。如果业务需要「活跃就不过期」，得在每次读取后重新设置 TTL（`GETEX`）或自己实现，别被某些博客里的「TTI 配置」误导。

### 缓存三大问题的标准解法

穿透是查了数据库也没有的数据被反复查，解法是缓存空值并给短 TTL，或者用布隆过滤器挡在前面；雪崩是大量 key 同时过期，解法是 TTL 加随机抖动、热点数据预热、多级缓存兜底；击穿是单个热点 key 过期瞬间大量请求打库，解法是重建时加互斥锁或做逻辑过期。另外还有双写一致性：常见做法是先更新数据库再删除缓存，删除失败要重试或走消息补偿，别指望「先删缓存再写库」能一直对。强一致要求高的数据，读多写少也可以上 `Cache-Aside` 加延迟双删，但延迟时间要结合主从复制延迟评估。

### Redis 事务和分布式锁

`MULTI`/`EXEC` 只是把命令排队后一起执行，遇到运行期错误不会回滚前面的命令，跟数据库事务不是一回事；需要原子逻辑用 Lua 脚本，Spring Data Redis 通过 `DefaultRedisScript` 执行。分布式锁用 `SET key value NX PX` 加锁，value 放持有者标识，释放时用 Lua 比对持有者再删，避免误删别人的锁，同时要处理锁续期（看门狗）和超时。集群模式下多 key 操作要求 key 在同一 slot，可以用 hash tag（`{user}:1`）把相关 key 绑到一起。

```java
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadLocalRandom;

public class CacheAsideDemo {

    record Entry(Object value, long expireAt) {
        boolean expired(long now) {
            return now >= expireAt;
        }
    }

    // 真实实现是 Redis；这里用 Map 模拟存储层
    static final Map<String, Entry> STORE = new ConcurrentHashMap<>();

    static Object loadFromDb(String key) {
        return key.endsWith(":missing") ? null : "db-value-of-" + key;
    }

    static Object get(String key, long ttlMillis) {
        long now = System.currentTimeMillis();
        Entry cached = STORE.get(key);
        if (cached != null && !cached.expired(now)) {
            return cached.value();
        }
        Object value = loadFromDb(key);
        // TTL 加随机抖动，避免同一批 key 同时过期造成雪崩
        long jitter = ThreadLocalRandom.current().nextLong(0, 60_000);
        // 查不到也缓存空值（短 TTL），防止穿透；生产上可以换成布隆过滤器
        long ttl = value == null ? 30_000 : ttlMillis;
        STORE.put(key, new Entry(value, now + ttl + jitter));
        return value;
    }

    public static void main(String[] args) {
        System.out.println(get("order:1", 300_000));
        System.out.println(get("order:missing", 300_000));
        System.out.println(STORE.keySet());
    }
}
```

## 追问与加分点

- **`RedisTemplate` 和 `StringRedisTemplate` 怎么选？** 值就是字符串、要可读可调试时用后者；存对象或需要自定义序列化时用前者并显式配置序列化器。两者不要混用同一个 key，否则读出来的是乱码或反序列化失败。
- **为什么缓存要设空值？** 挡住「数据库也没有」的重复查询；但空值 TTL 要短、数据新增时要主动删掉空值，否则会一直读到空。
- **大 key 有什么危害？** 单次读写耗时长、阻塞其它命令、删除时可能卡住主线程、集群迁移变慢。哈希分片、按业务拆 key，别把整张表塞进一个 key。
- **集群模式下 `RedisTemplate` 要注意什么？** 多 key 操作（mget、事务、Lua）要求 key 在同一 slot，可以用 hash tag 把相关 key 绑到一起；跨 slot 的 mget 会直接报错。
- **缓存和数据库怎么保证最终一致？** 先写库再删缓存，删除失败进重试队列或订阅 binlog 补偿；强一致场景考虑加锁串行化或不用缓存。
- **Lettuce 和 Jedis 怎么选？** Lettuce 基于 Netty、连接共享、支持响应式，Boot 默认；Jedis 更简单、连接池模型直观。高并发下 Lettuce 通常更省连接，但要注意它的连接共享与超时配置。

## 别踩的坑

- **现象**：`redis-cli` 里看到的 value 是二进制乱码。**原因**：默认 JDK 序列化直接上线。**修法**：key 用 `StringRedisSerializer`、value 用 JSON，或统一用 `StringRedisTemplate` 存 JSON。
- **现象**：凌晨零点多数据库被打满。**原因**：缓存雪崩，大量 key 在同一时刻过期。**修法**：TTL 加随机抖动、热点数据预热、加互斥重建和降级。
- **现象**：用了 `MULTI`/`EXEC` 以为出错会回滚，结果前面命令已经生效。**原因**：Redis 事务不支持运行期回滚。**修法**：需要原子性改用 Lua 脚本，或把校验逻辑放进 WATCH/事务前。
- **现象**：锁超时后误删了别人刚拿到的锁。**原因**：只用 `SET NX` 加锁，释放时不做持有者校验。**修法**：value 写唯一标识，释放用 Lua 比对；给锁加续期，业务执行时间可控。
- **现象**：缓存 value 类字段调整后，线上大面积反序列化异常。**原因**：JDK 序列化对类结构敏感，`serialVersionUID` 或字段变更导致不兼容。**修法**：换 JSON 并做版本兼容，或给旧 key 设置迁移/双读策略。