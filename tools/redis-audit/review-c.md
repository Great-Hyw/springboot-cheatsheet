

===== redis-basics | Redis 到底是什么：内存数据库、缓存，还是两者都是 | 入门 | 4min | tags=Redis,内存数据库,缓存
SUMMARY: 先讲清 Redis 是内存数据库而不只是缓存，再拆开单线程、性能来源和使用边界。
SOURCES: Redis docs · Getting started <https://redis.io/docs/latest/develop/get-started/> | Redis docs · FAQ <https://redis.io/docs/latest/develop/get-started/faq/>
---
## 一句话结论

Redis 是一个把数据放在内存里的键值数据库，缓存只是它最常见的用法之一。官方文档的说法是，它可以用作数据库、缓存、流处理引擎和消息中间件。

## 它怎么工作

先记住两个关键词：内存、键值。

- 数据常驻内存：读写在内存里完成，所以快；代价是数据集不能大于内存，官方 FAQ 直接把它列为这种取舍的限制。
- 磁盘负责持久化：内存里的数据会另外写到磁盘（RDB 快照或 AOF 日志），重启后再读回来。持久化不等于「不丢数据」，后面持久化篇细讲。
- 一个 key 对应一个 value，value 可以是字符串、列表、哈希、集合、有序集合等结构（数据类型篇细讲），不是只能存字符串。

再说「单线程」。常听到的说法是「Redis 是单线程的」，更准确的理解是：执行客户端命令的主流程是一个线程，命令一条条排队执行，所以单条命令天然是原子的。但 Redis 进程并不是只有一个线程：持久化时会 fork 子进程写盘，fsync、异步删除等动作由后台线程处理；官方 FAQ 也提到 4.0 起有部分动作（例如在后台删除对象）开始线程化。

为什么单线程还快？几个原因叠在一起：

- 数据在内存，命令本身多是大 O(1) 或 O(log N) 的操作；
- 命令串行执行，不需要为共享的数据结构加锁，省掉锁竞争和线程切换；
- 用事件循环和非阻塞 I/O 处理大量连接，不是一个连接配一个线程；
- 客户端可以用管道（pipeline）一次发多条命令，减少网络往返。

官方 FAQ 的判断是：Redis 通常不是 CPU 瓶颈，而是内存或网络瓶颈；用上 pipeline 后，一个普通 Linux 实例可以达到每秒百万级请求。

## 怎么用

最常见的五类用法：

- 缓存：读多写少、丢了能重建的数据，例如商品详情、用户资料。
- 计数：文章阅读数、点赞数，用 INCR 做原子自增。
- 排行榜：按分数排序，用有序集合（ZSet）。
- 会话：登录态先写 Redis，设置过期时间。
- 简单队列：生产者 LPUSH，消费者 BRPOP 阻塞取任务。

```bash
redis-cli -h 127.0.0.1 -p 6379
> SET user:1:name "张三" EX 60
OK
> GET user:1:name
"张三"
> INCR article:1:views
(integer) 1
> TTL user:1:name
(integer) 59
```

（上面 > 开头的是在 redis-cli 里输入的命令。）

关于「能不能当数据库」：

- 能：数据可以持久化，访问方式以 key 为主、结构简单、数据量放得进内存时，完全可以承担存储职责。
- 不适合：多表关联、复杂条件查询、跨多个 key 的强事务、数据量远大于内存的场景。
- 当数据库要接受的代价：持久化有丢失窗口（尤其只用 RDB 时）、内存比磁盘贵、容量要提前规划。

## 常见坑与边界

- 只当缓存用却把 Redis 当唯一存储：现象是重启或宕机后数据没了；原因是没开持久化，或者只开了 RDB 且没到快照点；办法是关键数据开 AOF（appendfsync everysec），或 RDB 与 AOF 同时开。
- 以为「单线程」就没有并发问题：现象是两个客户端同时「先 GET 再改再 SET」，后写的覆盖先写的；原因是单条命令原子，多条命令组合不原子；办法是用 INCR、SET NX 这类原子命令，或用 MULTI/事务、Lua 脚本把多步合成一步。
- 不给内存设上限：现象是写到机器内存耗尽被系统杀掉；原因是 64 位系统 maxmemory 默认 0（不限制）；办法是设置 maxmemory 和淘汰策略（见过期与淘汰篇）。
- 大 key 或热 key：现象是某个操作明显变慢、拖累所有请求；原因是一个 key 存了几 MB，或全站流量集中在一个 key，而命令执行是串行的；办法是拆 key、控制 value 大小、热点数据加本地缓存。


===== redis-data-types | 五种基础数据类型：什么场景该用哪一种 | 入门 | 4min | tags=数据类型,String,ZSet
SUMMARY: 五种基础类型按场景对照，配真实命令，帮你先选对结构再谈优化。
SOURCES: Redis docs · Data types <https://redis.io/docs/latest/develop/data-types/> | Redis docs · Strings <https://redis.io/docs/latest/develop/data-types/strings/> | Redis docs · Sorted sets <https://redis.io/docs/latest/develop/data-types/sorted-sets/>
---
## 一句话结论

Redis 的 value 不止字符串：String、List、Hash、Set、ZSet 五种基础类型各有分工，选对类型往往比调参数更能决定性能。

## 它怎么工作

Redis 常被叫作「数据结构服务器」：key 是名字，value 是带类型的数据结构，命令直接在服务端对这个结构做增删改查，不会把整个 value 取回客户端再算。

这带来两个直接好处：

- 省流量：排行榜用 ZSet，服务端按分数排好，取前 10 只返回 10 条；如果用 String 存一个 JSON 数组，就得全量取回、在应用里排序。
- 命令是原子的：SADD 判断并加入、INCR 自增，都在一条命令里完成，多客户端并发也不会互相覆盖。

五种基础类型可以这样记：

| 类型 | 结构 | 典型场景 |
| --- | --- | --- |
| String | 字节序列，最大 512MB | 缓存对象、计数器、锁标记 |
| List | 字符串链表，头尾操作快 | 队列、栈、最新列表 |
| Hash | field-value 集合，像 Java 的 HashMap | 存一个对象的多个字段 |
| Set | 无序、元素唯一 | 去重、标签、交并集 |
| ZSet | 唯一成员加分数，按分数排序 | 排行榜、按时间排序 |

## 怎么用

**String**：SET 写值，GET 读值，INCR 自增（key 不存在时按 0 开始），SETEX 写值并带过期时间。

```bash
SET page:1:title "Redis 入门"
GET page:1:title
INCR article:1:views
SETEX session:abc 1800 "user:1"
```

**List**：LPUSH 从头部插入，LRANGE 按下标取一段，BRPOP 从尾部阻塞弹出。官方示例里的队列写法是 LPUSH 进、RPOP 出（先进先出）；LPUSH 进、LPOP 出就是栈。

```bash
LPUSH jobs job:1
RPUSH jobs job:2
LRANGE jobs 0 -1
BRPOP jobs 5
```

**Hash**：HSET 设置字段，HGET 取一个字段，HGETALL 取全部，适合把一个对象的多个字段放在同一个 key 里。

```bash
HSET user:1 name 张三 age 20
HGET user:1 name
HGETALL user:1
```

**Set**：SADD 添加，SISMEMBER 判断是否存在，SMEMBERS 取全部，SINTER 求交集（例如两个人的共同关注）。

```bash
SADD article:1:tags redis cache
SISMEMBER article:1:tags redis
SINTER user:1:follows user:2:follows
```

**ZSet**：ZADD 添加成员和分数，ZRANGE 按下标取（默认分数从低到高），ZRANGEBYSCORE 按分数范围取，ZINCRBY 给成员加分。

```bash
ZADD rank 100 alice
ZADD rank 120 bob
ZINCRBY rank 10 alice
ZRANGE rank 0 -1 WITHSCORES
ZRANGEBYSCORE rank 100 120
```

另外几种结构知道用途即可：Bitmap 按位操作字符串，适合签到打卡；HyperLogLog 用极小内存估算集合基数（比如 UV），结果是近似值；GEO 做地理位置和半径查询；Stream 是只追加的日志，适合记录事件流。

## 常见坑与边界

- 用 String 存整个对象、改一个字段也要全量读写：现象是流量大、并发下互相覆盖；原因是 GET 改 SET 不是原子操作；办法是改用 Hash，或者接受整体替换并配合版本号或锁。
- 用 List 当排行榜：现象是每次都要把全部元素取回应用里排序；原因是 List 只能按位置访问，没有分数排序；办法是换 ZSet。
- 对非整数的 String 用 INCR：现象是报错；原因是 INCR 要求值能解析成整数；办法是计数器单独用 key，别和 JSON 混存。
- 一次取出大集合：现象是 SMEMBERS、HGETALL、LRANGE 0 -1 把几万条一次返回，阻塞其他命令；原因是单线程逐条处理；办法是用 SSCAN、HSCAN 分批，或者只取需要的范围。
- 依赖 Set 的顺序：现象是每次 SMEMBERS 顺序看起来不一样；原因是 Set 本身无序；办法是需要顺序就用 List 或 ZSet。


===== redis-persistence | RDB 与 AOF：重启之后数据还在吗 | 进阶 | 5min | tags=RDB,AOF,持久化
SUMMARY: 对比 RDB 与 AOF 的快照、日志、刷盘与重写，说明该怎么组合才不丢数据。
SOURCES: Redis docs · Persistence <https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/> | redis.conf · Redis 7.4 默认配置 <https://github.com/redis/redis/blob/7.4/redis.conf> | Redis docs · INFO command <https://redis.io/docs/latest/commands/info/>
---
## 一句话结论

RDB 是定时给内存拍快照，AOF 是把每条写命令记进日志；能接受丢多少数据、能等多长恢复时间，决定你选哪个，官方建议两者结合使用。

## 它怎么工作

**RDB（快照）**

- 按配置的时间点把整个数据集写成一个紧凑的二进制文件，默认文件名 dump.rdb。
- 落盘过程是 fork 一个子进程写临时文件，写完替换旧文件；父子进程共享内存页，靠写时复制（copy-on-write）省内存，父进程基本不做磁盘 I/O。
- 默认触发点是 redis.conf 里的三个 save 条件：3600 秒内至少 1 次修改、300 秒内至少 100 次修改、60 秒内至少 10000 次修改。
- 代价：两次快照之间宕机，这中间的写入会丢；数据量大时 fork 本身可能造成毫秒级甚至更长的卡顿。

**AOF（只追加日志）**

- 每条修改数据的命令追加到日志，重启时重放日志恢复数据。
- appendfsync 控制刷盘频率，三个取值：always（每条都 fsync，最安全也最慢）、everysec（每秒 fsync，最多丢约 1 秒，官方默认）、no（交给操作系统，通常约 30 秒才刷，最快也最不安全）。
- 日志会越来越大，Redis 会在后台重写（BGREWRITEAOF），用最少的命令重建当前数据集；自动重写默认条件是文件比上次大一倍且不小于 64MB（auto-aof-rewrite-percentage 100、auto-aof-rewrite-min-size 64mb）。
- 从 7.0 起 AOF 是多文件结构：一个 base 文件加若干增量文件，由一个 manifest 管理；重写时子进程写新 base，父进程同时写新的增量文件，最后原子替换 manifest。

**两者一起用**

- 开启 AOF 后，如果同时有 RDB，重启时优先用 AOF，因为它更完整。
- aof-use-rdb-preamble 默认 yes，AOF 的 base 文件可以用 RDB 格式，恢复更快、体积更小，这就是常说的混合持久化。

## 怎么用

```conf
appendonly yes
appendfsync everysec
save 3600 1 300 100 60 10000
auto-aof-rewrite-percentage 100
auto-aof-rewrite-min-size 64mb
```

查看持久化状态：

```bash
redis-cli INFO persistence
```

重点看这些字段：

- rdb_changes_since_last_save：距上次快照改了多少次；
- rdb_last_bgsave_status：上次快照是否成功；
- aof_enabled、aof_rewrite_in_progress：AOF 是否开启、是否在重写；
- aof_last_bgrewrite_status、aof_last_write_status：上次重写和上次写入是否成功。

怎么选：

- 只做缓存、丢了能重建：可以不开持久化。
- 能接受丢几分钟：RDB 单独就够，文件紧凑、恢复快，适合备份。
- 尽量少丢：AOF everysec，最多丢约 1 秒；always 更安全但性能差很多。
- 既要安全又要备份和快速恢复：RDB 加 AOF 一起开。官方明确说，希望数据安全接近 PostgreSQL 就用两者；只开 AOF 不推荐，因为缺少 RDB 备份、重启也慢。

## 常见坑与边界

- 只开 RDB，以为数据不会丢：现象是断电后少了几分钟数据；原因是两次快照之间的写入没有落盘；办法是接受这个窗口，或者开 AOF。
- 运行中 CONFIG SET appendonly yes 却没写回配置：现象是下次重启又变回不开 AOF，数据丢失；原因是配置只在内存里；办法是 CONFIG REWRITE 或直接改 redis.conf，官方文档对此有明确警告。
- 数据量大时突然做 BGSAVE：现象是请求抖动、延迟升高；原因是 fork 和写时复制会占用 CPU 和内存；办法是控制实例数据量、错峰备份，并观察 rdb_last_cow_size。
- 备份 AOF 时只拷一个文件：现象是 7.0 以后备份不完整；原因是 AOF 已经是多文件结构；办法是备份整个 appenddirname 目录，并避开重写期间。
- 长期用 appendfsync always：现象是写入吞吐明显下降；原因是每条命令都要等 fsync；办法是默认用 everysec，只有确实不能丢数据时才考虑 always。


===== redis-expiration-eviction | 过期与淘汰：TTL 到期，内存就释放了吗 | 进阶 | 5min | tags=过期,淘汰,maxmemory
SUMMARY: 讲清 TTL 过期回收、maxmemory 淘汰策略和常见配置坑。
SOURCES: Redis docs · Key eviction <https://redis.io/docs/latest/develop/reference/eviction/> | Redis docs · EXPIRE command <https://redis.io/docs/latest/commands/expire/> | redis.conf · Redis 7.4 默认配置 <https://github.com/redis/redis/blob/7.4/redis.conf>
---
## 一句话结论

过期是「到点就查不到」，淘汰是「内存满了按策略删」；两件事都不等于立刻释放内存，配错任何一件都可能让 Redis 变慢或写不进去。

## 它怎么工作

**过期**

- EXPIRE key seconds 给 key 设一个存活时间，到期后这个 key 会被自动删除；带过期时间的 key 在 Redis 里叫 volatile key。
- TTL 查剩余秒数：返回 -1 表示 key 存在但没有过期时间，返回 -2 表示 key 不存在；PTTL 返回毫秒。
- PERSIST 去掉过期时间；DEL、SET 以及各种会覆盖 key 的命令会清掉 TTL；而 INCR、LPUSH、HSET 这类只改内容不替换 key 的命令会保留 TTL。
- EXPIRE 传 0 或负数，相当于立刻删除这个 key。
- 到期回收不是瞬时的：官方 FAQ 说，逻辑上已过期的 key 不会再被读到，但内存会稍后回收，可能是增量回收，也可能在下次访问时回收。所以内存里可能暂时躺着一批「已经过期但还没释放」的 key，DBSIZE 也可能把它们算进去。

**淘汰（eviction）**

- maxmemory 设内存上限；64 位系统默认是 0，表示不限制；32 位系统有约 3GB 的隐含上限。
- 达到上限后按 maxmemory-policy 删 key，默认是 noeviction：不删 key，写命令直接报错，读命令照常。
- 常见策略：
  - noeviction：不淘汰，写满报错；
  - allkeys-lru：在所有 key 里淘汰最久没被访问的；
  - allkeys-lfu：淘汰访问频率最低的；
  - allkeys-random：随机淘汰；
  - volatile-lru、volatile-lfu、volatile-random：只在带过期时间的 key 里按对应规则淘汰；
  - volatile-ttl：优先淘汰剩余存活时间最短的。
- 如果选的是 volatile 开头的策略，但一个带 TTL 的 key 都没有，行为等同于 noeviction。
- LRU 是近似实现：随机抽样若干个 key，淘汰其中最久未使用的；maxmemory-samples 控制抽样数量，默认 5。3.0 起还维护一个淘汰候选池，效果更接近真正的 LRU。LFU 从 4.0 起支持，用概率计数器记录访问频率并按时间衰减（lfu-log-factor 默认 10，lfu-decay-time 默认 1 分钟）。

## 怎么用

```bash
SET session:user:1 "token-abc" EX 1800
TTL session:user:1
EXPIRE session:user:1 600
PERSIST session:user:1
```

```conf
maxmemory 2gb
maxmemory-policy allkeys-lru
maxmemory-samples 5
```

观察指标：

- INFO memory：used_memory、maxmemory，看用了多少、上限多少；
- INFO stats：evicted_keys（因淘汰删了多少）、expired_keys（过期删了多少）、keyspace_hits 和 keyspace_misses（命中情况）。

组合建议：

- 纯缓存：allkeys-lru 或 allkeys-lfu，让所有 key 都可能被淘汰；
- 同一实例既放缓存又放不能丢的数据：volatile-lru，只淘汰带 TTL 的缓存 key；
- 不想丢任何数据：noeviction，但必须监控内存，写满会报错。

## 常见坑与边界

- 配了 maxmemory-policy 却没配 maxmemory：现象是内存还是涨到撑爆机器；原因是上限为 0 时根本没有淘汰动作；办法是先设 maxmemory。
- 大量 key 在同一秒过期：现象是 CPU 和数据库压力同时尖峰；原因是过期回收和缓存回源撞在一起；办法是给 TTL 加随机抖动，热点 key 单独处理。
- 看到内存高就扩容：现象是扩了还是高；原因可能是已经过期但尚未回收的 key 占着内存；办法是看 expired_keys、抽样确认后再决定。
- 用 volatile 策略但缓存 key 都没设 TTL：现象是内存满了写入报错；原因是策略找不到可淘汰的 key；办法是给缓存 key 统一加 TTL，或改用 allkeys 开头的策略。
- 忽略复制和 AOF 缓冲区：官方说明这部分内存不计入 maxmemory 的比较，设上限时要预留余量，否则可能先被系统 OOM 杀掉。
- 给 key 续期时先用 SET 覆盖：现象是 TTL 没了；原因是 SET 会丢弃原来的过期时间；办法是用 EXPIRE 续期，或者用 SET 的 KEEPTTL 选项。


===== redis-cache-problems | 缓存穿透、击穿、雪崩：一次未命中之后发生了什么 | 进阶 | 4min | tags=缓存穿透,缓存击穿,缓存雪崩
SUMMARY: 用一条读请求路径区分穿透、击穿、雪崩，并给出各自防护做法。
SOURCES: Redis docs · Bloom filter <https://redis.io/docs/latest/develop/data-types/probabilistic/bloom-filter/> | Redis docs · SET command <https://redis.io/docs/latest/commands/set/> | Redis docs · Key eviction <https://redis.io/docs/latest/develop/reference/eviction/>
---
## 一句话结论

穿透、击穿、雪崩说的都是「缓存没挡住请求、流量打到数据库」，区别在没命中的原因：查不存在的数据、单个热点 key 过期、大量 key 同时失效。

## 它怎么工作

先看一条读请求的正常路径：

1. 先查 Redis，命中就直接返回；
2. 没命中，查数据库；
3. 把结果写回 Redis，并设置过期时间。

三种事故都发生在第 2 步被大量触发的时候：

| 名称 | 触发条件 | 典型现象 |
| --- | --- | --- |
| 穿透 | 查的数据根本不存在，缓存永远不命中 | 大量随机 id 请求直达数据库 |
| 击穿 | 某一个热点 key 过期 | 同一时刻大量请求查同一个 key |
| 雪崩 | 大量 key 同时过期，或缓存整体不可用 | 数据库瞬间被全站流量打满 |

- 穿透：请求的参数在数据库里也查不到（比如伪造的 id），每次都会走到第 2 步，缓存等于没起作用。
- 击穿：热点 key 过期的那一瞬间，并发请求同时没命中，一起涌向数据库把数据库压垮；它针对的是「一个 key」。
- 雪崩：大批 key 设置了相同的过期时间，或 Redis 故障、网络中断，导致大面积同时失效；它针对的是「一大片 key 或整个缓存」。

## 怎么用

**防穿透**

- 缓存空值：数据库查不到也写一个空值进缓存，TTL 设短一些，比如 30 到 60 秒。
- 布隆过滤器：先问过滤器「这个 key 可能存在吗」。官方文档的结论是：过滤器说「不存在」就一定不存在，说「存在」可能是误判，所以它能挡住绝大多数不存在的请求。
- 入口校验：id 格式、范围先校验，明显非法的请求不进缓存也不进数据库。

```bash
SET cache:user:999999 "" EX 60
```

**防击穿**

- 互斥重建：只让一个请求去查库并回填，其他请求等它或先返回旧值。用 SET 的 NX 和 PX 选项抢锁：

```bash
SET lock:user:1 1 NX PX 3000
```

- 逻辑过期：value 里额外存一个「逻辑过期时间」，读到逻辑过期时先返回旧值，再异步刷新，避免所有请求都卡在等锁。

**防雪崩**

- 过期时间加随机：比如基础 300 秒再加 0 到 120 秒随机，别让一批 key 同时到期。
- 多级缓存：本地缓存挡一层，Redis 挡第二层。
- 限流降级：数据库前面有总量控制，缓存挂了也不至于被打穿。
- 缓存本身做高可用：主从、集群、故障转移。

**一致性边界**

- 常用做法是 cache-aside：读时回填；写时先更新数据库，再删除缓存，而不是直接更新缓存。
- 不建议先删缓存再更新数据库：删除后、更新完成前，其他请求可能把旧值又回填进去。
- 删除失败要补偿（重试、消息队列、延迟双删），并接受「短暂不一致、最终一致」，不要假设强一致。
- 命中率用 INFO stats 里的 keyspace_hits 和 keyspace_misses 计算，突降往往说明有异常流量或大批 key 失效。

## 常见坑与边界

- 空值缓存 TTL 太长：现象是数据后来创建了，接口还一直返回空；原因是空值把新数据挡住了；办法是空值 TTL 设短，创建数据时主动删掉对应的空值缓存。
- 锁没设过期时间或业务比锁活得久：现象是死锁，或者锁过期后多个请求同时重建；办法是 SET NX PX 必须带过期时间，value 用唯一值，释放时先比对再删。
- 所有 key 用同一个过期时间：现象是每到整点数据库压力飙升；原因是批量写入时 TTL 相同；办法是写缓存时加随机偏移。
- 以为删了缓存就一定一致：现象是偶发读到旧数据；原因是删缓存失败、主从延迟、并发读写；办法是重试加监控，并接受最终一致。
- 只防一种：只做布隆过滤器防穿透，却没管热点 key 过期；三类问题要分别设防。
- 缓存故障没有兜底：Redis 挂掉后请求直接打到数据库；办法是限流、降级、本地缓存兜底。
