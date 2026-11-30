

===== redis-distributed-lock | 分布式锁：SET NX PX 与 Redlock 的边界 | 进阶 | 8min | tags=分布式锁,SET NX,Redlock
SUMMARY: 从 SET NX PX 加锁、Lua 安全释放讲到 Redlock 与 fencing token，说清锁过期后的真实风险。
SOURCES: Redis docs · Distributed Locks with Redis <https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/> | Redis docs · SET <https://redis.io/docs/latest/commands/set/>
---
## 一句话结论

分布式锁要解决的是：多个进程（或多台机器）同时改同一份资源，必须有人排队。最常见的落地方式是 Redis 的 `SET key value NX PX 30000` 抢一把带过期时间的锁，释放时用 Lua 先比对 value 再删。但要先接受一个前提：单实例主从切换会丢锁，Redlock 也不是绝对安全，业务侧还得有幂等和 fencing token 兜底。

## 它怎么工作

锁的本质很朴素：Redis 里存在某个 key，就表示"有人持有"。`NX` 表示 key 不存在才设置，`PX` 给这个 key 一个毫秒级过期时间；两件事必须在同一条命令里完成，否则先 `SETNX` 再 `EXPIRE`，中间进程崩了就会留下永不过期的锁，谁都拿不到。

锁的 value 要放一个全局唯一的 token（通常用 UUID）。原因是释放锁时不能直接 `DEL`：假设 A 的业务执行超过了 TTL，锁已经自动过期并被 B 拿到，这时 A 再 `DEL` 就把 B 的锁删了。正确做法是把"当前值等于我的 token 才删除"写成一个 Lua 脚本，让 Redis 原子执行。

为什么单实例锁要靠过期时间？因为进程可能崩溃、网络可能断开，没人能保证持有者一定会来释放；TTL 是最后的兜底。代价是：业务真的可能跑得比 TTL 久，于是同一时刻出现两个持有者，互斥被破坏。这就是"锁过期但业务没跑完"的后果，也是所有讨论的起点。

那主从能不能救？不能直接救。Redis 复制默认是异步的：客户端 A 在 master 上拿到锁，master 还没把这次写入同步给 replica 就宕机，replica 被提升为新 master，客户端 B 立刻能拿到同一把锁。官方文档专门分析了这个竞态，并给出 Redlock 算法：准备 N 个互相独立的 master，客户端在多数派（至少 N/2+1）实例上抢到锁，并且总耗时小于锁的有效期，才算加锁成功；失败则把所有实例上的锁都释放掉。

Redlock 也有争议。官方页面引用了 Martin Kleppmann 的分析和作者的反驳，并提醒：Redis 的 TTL 过期不基于单调时钟，墙钟发生跳变时，锁可能被两个进程同时持有；页面建议实现 fencing token，也就是每次加锁拿一个单调递增的编号，下游存储拒绝比已见过编号更旧的写入。换句话说，锁只能减少冲突概率，真正的一致性要靠下游校验。

## 怎么用

最常用的加锁与释放命令如下（value 换成你自己的随机 token）：

```bash
redis-cli SET lock:order:1001 5b8e0c7a NX PX 30000

redis-cli EVAL "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end" 1 lock:order:1001 5b8e0c7a
```

使用时有几条经验：

- 拿不到锁要退避重试（比如随机等几十毫秒），不要原地死循环。
- 临界区尽量短；确实可能超过 TTL 时，用看门狗定期续期，但要清楚续期依赖持有者进程还活着。
- 对一致性要求高的场景（扣库存、改余额），下游用版本号或 fencing token 拒绝旧持有者的写。
- Java 项目常用 Redisson 的 `RLock`，它自带续期；自己实现就调用上面的 Lua。

## 常见坑与边界

- 现象：同一时刻两个任务都在跑。原因：锁过期了业务还没结束，第二个进程拿到锁。怎么办：缩短临界区或续期，并让下游能识别旧持有者（版本号或 fencing token）。
- 现象：自己加的锁被别人删掉。原因：解锁时直接 `DEL`，没比较 value。怎么办：用 compare-and-delete 的 Lua。
- 现象：主从切换后互斥失效。原因：异步复制，锁的写入还没到从库，主库就挂了。怎么办：单实例锁只用于偶尔重复也能接受的场景，要求高的场景用多实例方案并做幂等。
- 现象：进程崩溃后锁永远不释放。原因：`SETNX` 和 `EXPIRE` 分成两条命令。怎么办：用一条 `SET ... NX PX`。
- 边界：Redlock 依赖各实例时钟大致同步，它降低风险但不等于绝对安全；锁是协调手段，不是正确性的唯一保证。



===== redis-replication-cluster | 主从、哨兵与 Cluster：三种高可用形态怎么选 | 进阶 | 9min | tags=主从复制,哨兵,Cluster
SUMMARY: 讲清主从复制的异步代价、哨兵的 sdown/odown 与投票，以及 Cluster 的 16384 槽和 MOVED/ASK。
SOURCES: Redis docs · Replication <https://redis.io/docs/latest/operate/oss_and_stack/management/replication/> | Redis docs · High availability with Sentinel <https://redis.io/docs/latest/operate/oss_and_stack/management/sentinel/> | Redis docs · Cluster specification <https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/>
---
## 一句话结论

主从复制解决读扩展和数据备份，但复制是异步的，主库故障时最后一点写入可能丢；哨兵在复制之上负责监控和自动故障转移；Cluster 把数据分到 16384 个槽、分散到多个主节点，解决单机容量和写扩展。三者是层层叠加的关系，不是三选一。

## 它怎么工作

主从复制：从库执行 `replicaof 主库IP 端口` 后，会向主库发起同步。第一次通常是全量：主库生成 RDB 快照发给从库，然后把后续写命令流持续发给从库。链路断开重连时，如果条件允许会做部分重同步，只补断线期间漏掉的命令（依赖复制偏移量和 backlog）；条件不满足则退回全量。默认是异步复制，主库不会等从库确认就回复客户端，所以故障切换时可能丢最后几条写。`WAIT` 可以让客户端等待指定数量的从库确认，但官方文档也说明它只能降低概率。

哨兵：一组 Sentinel 进程定期 ping 主从库。单个 Sentinel 认为主库失联是主观下线（sdown），当同意这一判断的 Sentinel 达到 quorum 数量，才标记客观下线（odown）。真正执行切换时，Sentinel 之间要选出 leader（需要多数派投票），由 leader 挑一个从库提升为主库，通知其余从库改跟新主，并让客户端通过哨兵查询新地址。注意 quorum 只负责"判定下线"，不负责"授权切换"。

Cluster：把整个 key 空间切成 16384 个槽，每个主节点负责一部分槽。key 用 `CRC16(key) mod 16384` 计算槽位；客户端请求到不负责该槽的节点会收到 `MOVED` 重定向；在槽迁移过程中可能收到 `ASK`，表示这次临时去目标节点查，且要先发 `ASKING`。多 key 命令要求所有 key 在同一槽，可以用 hash tag（如 `{user1000}`）把相关 key 绑到一起。

## 怎么用

```bash
redis-cli REPLICAOF 192.168.1.10 6379
redis-cli INFO replication

sentinel monitor mymaster 192.168.1.10 6379 2
sentinel down-after-milliseconds mymaster 60000

redis-cli -p 26379 SENTINEL get-master-addr-by-name mymaster

redis-cli -c CLUSTER KEYSLOT order:1001
```

三种形态怎么选，可以看这张表：

| 形态 | 解决什么 | 主要代价 |
| --- | --- | --- |
| 单机 | 简单、延迟低 | 容量和可用性都压在一个点上 |
| 主从 | 读扩展、数据备份 | 异步复制，切换可能丢写 |
| 主从 + 哨兵 | 自动故障转移 | 要部署奇数个 Sentinel，运维复杂 |
| Cluster | 水平分片、写扩展 | 多 key 同槽限制，客户端要处理重定向 |

## 常见坑与边界

- 现象：主库宕机后丢了几条刚写入的数据。原因：异步复制，写还没同步到从库。怎么办：关键写用 `WAIT` 降低概率，业务做补偿与幂等，别把 Redis 当唯一账本。
- 现象：只有两个哨兵，主库挂了却不切换。原因：故障转移要多数派投票，挂一个就没有多数派。怎么办：至少部署 3 个（奇数个）Sentinel。
- 现象：Cluster 上 `MSET` 多个 key 报 CROSSSLOT。原因：这些 key 落在不同槽。怎么办：用 hash tag 让它们同槽，或者拆成单 key 命令。
- 现象：客户端一直收到 MOVED。原因：客户端不支持重定向，或者缓存了旧的槽表。怎么办：换支持 Cluster 的客户端，收到 MOVED 后刷新槽表（`redis-cli -c` 只是演示用）。
- 边界：Cluster 的主从切换同样基于复制，极端情况下也可能丢最后写入。



===== redis-spring-data | Spring Data Redis：模板、序列化与缓存 | 入门 | 8min | tags=RedisTemplate,序列化,缓存
SUMMARY: 从自动配置的 RedisTemplate 讲到序列化选择、@Cacheable 缓存与管道、事务的差别。
SOURCES: Spring Data Redis · Working with Objects through RedisTemplate <https://docs.spring.io/spring-data/redis/reference/redis/template.html> | Spring Boot · NoSQL (Redis) <https://docs.spring.io/spring-boot/3.5/reference/data/nosql.html> | Spring Data Redis · Redis Cache <https://docs.spring.io/spring-data/redis/reference/redis/redis-cache.html>
---
## 一句话结论

Spring Boot 引入 `spring-boot-starter-data-redis` 后，会自动配好 Lettuce 连接工厂、`RedisTemplate` 和 `StringRedisTemplate`。默认的 `RedisTemplate` 用 JDK 序列化，key 和 value 在 Redis 里是二进制；线上一般换成字符串或 JSON 序列化。缓存用 `@Cacheable` 加 `RedisCacheManager`，记得配 TTL。

## 它怎么工作

自动配置：Boot 检测到 Spring Data Redis 与 Lettuce 后，创建 `RedisConnectionFactory`（默认用 Lettuce），再提供 `RedisTemplate<Object, Object>` 和 `StringRedisTemplate` 两个 Bean；连接信息用 `spring.data.redis.*` 配置。需要自定义序列化时，自己声明一个 `RedisTemplate` Bean 即可。

序列化是新手最容易踩的地方。`RedisTemplate` 对 key、hashKey、value、hashValue 分别设置序列化器，默认是 JDK 序列化（`JdkSerializationRedisSerializer`），所以用 `redis-cli` 看 key 会是一串转义字符。`StringRedisTemplate` 的 key 和 value 都用 `StringRedisSerializer`，存字符串、JSON 文本都很直观。要存对象又想在 redis-cli 里读得懂，可以用 `GenericJackson2JsonRedisSerializer`。

缓存：Spring 的缓存抽象通过 `RedisCacheManager` 把 `@Cacheable` 的结果写进 Redis；`RedisCacheConfiguration.entryTtl(Duration)` 设置过期时间，也可以在 builder 里用 `cacheDefaults` 给所有缓存一个默认 TTL，再对个别缓存单独配置。

管道与事务：`executePipelined` 把多条命令攒一批发出去，减少网络往返，回调必须返回 `null`，真正的结果由方法统一返回。事务则在 `SessionCallback` 里调用 `multi()` 和 `exec()`，官方文档特别说明：`RedisTemplate` 不保证事务内所有操作使用同一连接，所以要用 `SessionCallback` 把它们绑到同一连接上。

## 怎么用

```yaml
spring:
  data:
    redis:
      host: 127.0.0.1
      port: 6379
```

```java
@Configuration
@EnableCaching
public class RedisConfig {

  @Bean
  public RedisTemplate<String, Object> redisTemplate(RedisConnectionFactory cf) {
    RedisTemplate<String, Object> template = new RedisTemplate<>();
    template.setConnectionFactory(cf);
    template.setKeySerializer(new StringRedisSerializer());
    template.setValueSerializer(new GenericJackson2JsonRedisSerializer());
    return template;
  }

  @Bean
  public RedisCacheManager cacheManager(RedisConnectionFactory cf) {
    return RedisCacheManager.builder(cf)
        .cacheDefaults(RedisCacheConfiguration.defaultCacheConfig()
            .entryTtl(Duration.ofMinutes(10)))
        .build();
  }
}
```

```java
@Cacheable(cacheNames = "task", key = "#id")
public Task findById(long id) {
  return repository.findById(id).orElseThrow();
}
```

注意 `@Cacheable` 靠代理生效，同类内部直接调用不会走缓存。

日常手动读写不需要自己创建模板，注入 `StringRedisTemplate` 就能用：`opsForValue().set(key, value, Duration.ofMinutes(5))` 写入字符串并带上过期时间，`opsForValue().get(key)` 读回来；要存对象就先自己转成 JSON 字符串。连接配置现在的前缀是 `spring.data.redis`，换库地址时不要写成旧前缀。

## 常见坑与边界

- 现象：redis-cli 里 key 是乱码，按业务 key 查不到。原因：默认 JDK 序列化。怎么办：统一换成 `StringRedisSerializer` 或 JSON 序列化；中途切换会导致旧数据读不出来，需要迁移或换 key 前缀。
- 现象：写入成功，读回来是 null 或反序列化报错。原因：读写用了不同的序列化器，或者对象结构变了。怎么办：同一套模板读写，DTO 变更时考虑版本化 key。
- 现象：`@Cacheable` 不生效。原因：同类方法内部调用没经过代理，或者忘了 `@EnableCaching`。怎么办：拆到另一个 Bean 调用并检查注解。
- 现象：Redis 内存持续上涨。原因：缓存没有设置 TTL。怎么办：用 `cacheDefaults` 统一设置 `entryTtl`，热点数据再单独调。
- 边界：`executePipelined` 不是事务，中途失败不会回滚；需要原子性请用 Lua 或 `SessionCallback` 事务。



===== redis-pubsub-streams | Pub/Sub 与 Stream：广播和可回溯队列的差别 | 进阶 | 9min | tags=Pub/Sub,Stream,消费组
SUMMARY: 对比 Pub/Sub 的最多一次投递与 Stream 的消费组、PEL、XACK、XAUTOCLAIM 重投机制。
SOURCES: Redis docs · Pub/Sub <https://redis.io/docs/latest/develop/pubsub/> | Redis docs · Streams <https://redis.io/docs/latest/develop/data-types/streams/> | Redis docs · XAUTOCLAIM <https://redis.io/docs/latest/commands/xautoclaim/>
---
## 一句话结论

Pub/Sub 是发出去就不管的广播：在线的订阅者立刻收到，断线期间的消息永久丢失，最多投递一次。Stream 是可回溯的追加日志加消费组：消息会保留，消费者确认（ACK）后才算处理完，超时没确认的消息可以被重新认领，适合做可靠队列。

## 它怎么工作

Pub/Sub：订阅者用 `SUBSCRIBE` 订阅频道，发布者用 `PUBLISH` 发消息，服务端把消息推给当前所有订阅者，`PSUBSCRIBE` 支持通配符。官方文档写得很直接：这是 at-most-once（最多一次）语义，订阅者处理失败或网络断开，消息就永远没了，既没有 ACK 也没有重投。订阅连接进入订阅模式后，不能在这条连接上发普通命令。

Stream：`XADD` 追加一条消息，ID 默认是"毫秒时间戳-序号"，如 `1730000000000-0`。`XREAD` 按 ID 读消息，可以做简单队列。真正的可靠队列用消费组：`XGROUP CREATE` 建组，`XREADGROUP` 用 `>` 读取尚未投递给该组的新消息；消息被读出后会进入该组的 pending 列表（PEL），业务处理完调用 `XACK` 才算确认。`XPENDING` 查看积压情况。如果某个消费者挂了，`XAUTOCLAIM` 可以按"空闲超过多少毫秒"把消息认领给另一个消费者，认领会重置空闲时间并增加投递次数。

怎么选：配置变更通知、简单的实时广播用 Pub/Sub 就够了；订单、任务这类不能丢、要重试、要能回放的消息用 Stream。

## 怎么用

```bash
SUBSCRIBE news
PSUBSCRIBE news.*
PUBLISH news "hello"

XADD orders * orderId 1001 status CREATED
XGROUP CREATE orders order-processors $ MKSTREAM
XREADGROUP GROUP order-processors consumer-1 COUNT 10 STREAMS orders >
XACK orders order-processors 1730000000000-0

XAUTOCLAIM orders order-processors consumer-2 60000 0-0 COUNT 10
```

使用时注意：

- `>` 表示只读新消息；想看自己还没确认的历史 pending，把 ID 换成 `0`。
- 消费者名要稳定（例如用实例名），不要每次随机，否则 pending 里会堆满一次性消费者。
- Stream 会一直增长，配合 `MAXLEN` 或 `MINID` 做裁剪。

## 常见坑与边界

- 现象：服务重启后丢了一批通知。原因：Pub/Sub 不持久化、没有 ACK。怎么办：重要消息改用 Stream，或者业务侧在启动后做一次全量刷新。
- 现象：同一条消息被处理两次。原因：`XAUTOCLAIM` 重新投递，或者处理完还没来得及 `XACK` 进程就挂了。怎么办：消费逻辑按业务唯一键做幂等。
- 现象：pending 越来越多、内存上涨。原因：只读不确认，消息一直留在 PEL。怎么办：处理成功后及时 `XACK`，并定期用 `XPENDING`、`XAUTOCLAIM` 清理。
- 现象：单个消费者越来越慢。原因：所有分区都压在一个消费者上，重试消息也混在一起。怎么办：多消费者分担，设置重试上限，超限消息转入死信或人工处理。
- 边界：Stream 也不是"恰好一次"，ACK 之前崩溃仍会重投，幂等是必须的。



===== redis-ops | 线上运维：慢查询、SCAN 与内存指标 | 进阶 | 9min | tags=慢查询,SCAN,内存
SUMMARY: 用 SLOWLOG、SCAN、INFO 三件套排查慢命令、遍历 key、看内存与命中率，并给出安全基线。
SOURCES: Redis docs · SLOWLOG GET <https://redis.io/docs/latest/commands/slowlog-get/> | Redis docs · SCAN <https://redis.io/docs/latest/commands/scan/> | Redis docs · INFO <https://redis.io/docs/latest/commands/info/>
---
## 一句话结论

线上排查 Redis 先看三件事：`SLOWLOG` 找慢命令，`SCAN` 安全遍历 key，`INFO` 看内存和命中率。生产环境不要用 `KEYS` 全量扫；大 key、热 key 要提前发现并拆开；默认配置面向本机，暴露到公网前必须先做安全基线。

## 它怎么工作

慢日志：命令执行时间超过 `slowlog-log-slower-than`（单位微秒）就会进慢日志。`SLOWLOG GET` 读取最近记录，默认返回 10 条，参数写 `-1` 返回全部；`SLOWLOG LEN` 看当前条数。每条记录里能看到命令、耗时和参数，适合定位偶发卡顿。

SCAN：用游标分批遍历。`SCAN cursor MATCH pattern COUNT n` 返回一个新游标和一批 key，游标回到 `0` 才算遍历完成。它只保证"完整遍历"能拿到遍历期间一直存在的元素，可能返回重复元素，`COUNT` 也只是提示，不保证每次返回多少。`KEYS` 则是一次性 `O(N)` 扫描并阻塞主线程，所以线上不能用。

INFO：`INFO memory` 看 `used_memory`、`used_memory_human`、`maxmemory`；`INFO stats` 看 `evicted_keys`（因 maxmemory 被淘汰的 key 数量）、`keyspace_hits` 和 `keyspace_misses`（命中与未命中次数），命中率约等于 hits 除以 hits 加 misses。`MEMORY USAGE key` 可以估算单个 key 占用的内存。

大 key 与热 key：大 key 可以用 `MEMORY USAGE` 配合抽样扫描发现，拆分思路是按字段拆 hash、把大 list 分段、大 set 拆多个；热 key 看访问分布，常用的做法是加本地缓存或复制出多个副本打散。删除大 key 用 `UNLINK`，它把释放内存的工作放到别的线程异步做，不会像 `DEL` 那样卡住主线程。

安全基线：`protected-mode`（3.2.0 起，默认配置且没密码时启用）只允许回环地址访问；生产要设置密码或 ACL（官方推荐 Redis 6 引入的 ACL），用 `bind 127.0.0.1` 或防火墙只放行应用机器；危险命令用 ACL 限制，老式的 `rename-command` 已被官方标记为弃用。

## 怎么用

```bash
SLOWLOG GET 10
SLOWLOG LEN

SCAN 0 MATCH user:* COUNT 100

INFO memory
INFO stats
MEMORY USAGE user:1001

UNLINK big:hash
```

日常巡检可以固定成清单：

- 慢日志有没有新增条目，集中在哪条命令。
- `evicted_keys` 是否在涨，`maxmemory` 是否太小。
- 命中率是否突然下降，是否出现大量没有 TTL 的 key。
- 大 key 是否超过业务预期，是否需要拆分。

## 常见坑与边界

- 现象：执行 `KEYS *` 后整个 Redis 卡几秒。原因：`KEYS` 是 `O(N)` 且阻塞主线程。怎么办：改成 `SCAN` 渐进遍历。
- 现象：`SCAN` 遍历时同一个 key 出现两次。原因：它只保证完整遍历，不保证不重复，集合在遍历期间还可能变化。怎么办：业务侧去重，以游标归零作为结束条件。
- 现象：内存打满后开始淘汰 key，命中率暴跌。原因：达到 `maxmemory` 且淘汰策略在删数据。怎么办：先用 `INFO stats` 看 `evicted_keys` 和命中率，再扩内存、调策略、清理大 key 和无 TTL 的 key。
- 现象：慢日志里反复出现同一条命令。原因：操作了大 key 或做了全量遍历。怎么办：看 `SLOWLOG GET` 的参数定位 key，拆小批量或改数据结构。
- 现象：Redis 被公网扫描后数据被清空。原因：没有密码、绑定了所有网卡、`protected-mode` 被关闭。怎么办：绑定内网地址、启用 ACL 或密码、防火墙限制来源。

