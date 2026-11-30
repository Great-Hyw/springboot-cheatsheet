# Redis 知识模块独立核查报告（task-27）

- 核查对象：`src/data/knowledge-c.json`（redis-writer-a，5 篇）、`src/data/knowledge-d.json`（redis-writer-b，5 篇），共 10 篇
- 契约：`docs/REDIS-SPEC.md`；结构校验器：`scripts/validate-redis.mjs`（Lead 提供）
- 核查工具：`tools/redis-audit/audit.mjs`（独立实现，不复用校验器逻辑）、`tools/redis-audit/selftest.mjs`
- 核查日期：2026-11-29
- **总体结论：pass（可发布）** —— 未发现编造命令、编造 Spring Data API、编造默认值或机制性错误；0 错误、1 条环境性存疑、4 条建议级改进，均已列明证据与处理建议。

## 一、自动审计结果

`node tools/redis-audit/audit.mjs --check-links`：

| 项目 | 结果 |
| --- | --- |
| 文件 / 条目 | 2 / 2 文件，10 / 10 篇 |
| 错误 | **0** |
| 存疑（warning） | 1（`LINK_HTTP_OTHER` 503，环境不可达，详见「存疑清单」） |
| 建议（info） | 10（命令围栏混入 `OK` 输出 1 条；Java 围栏里的示例类/链式方法提示 9 条，人工确认均非编造 API） |
| 链接实测 | 24 条：200 × 23，503 × 1（github.com 在本环境被阻断），404/403 = 0 |
| 抽样 | 4 / 10（40%） |
| 工具自测 | `node tools/redis-audit/selftest.mjs` → 18 / 18 通过 |

工具覆盖：schema、category=redis、4 个固定小节及顺序、汉字上下限（580–1250 硬阈值 / 600–1200 软提示）、summary/tags/id 唯一与跨文件冲突、sources 域名白名单与「必须是具体页」、禁止话术、代码围栏与列表/表格、常见坑数量、跨文件重复、近重复（3-gram）、链接 HTTP 实测。与 `validate-redis.mjs` 互补：后者校验结构与白名单，本工具额外做链接实测、语义敏感词与近重复。

## 二、人工抽查覆盖（10 / 10 篇全读，超过 40% 要求）

| 文件 | id | 结论 | 核对方式 |
| --- | --- | --- | --- |
| knowledge-c | redis-basics | 通过 | 逐条对照 FAQ / Quick start / persistence |
| knowledge-c | redis-data-types | 通过 | 对照 data-types 与 lists/strings 命令页 |
| knowledge-c | redis-persistence | 通过（默认值核对受限，见局限） | 对照 persistence 页 + redis.conf（链接不可达） |
| knowledge-c | redis-expiration-eviction | 通过 | 对照 eviction / expire / FAQ 页 |
| knowledge-c | redis-cache-problems | 通过（1 条建议） | 对照 Bloom filter / SET / eviction 页 |
| knowledge-d | redis-distributed-lock | 通过 | 逐字对照 distributed locks 页 |
| knowledge-d | redis-replication-cluster | 通过 | 对照 replication / sentinel / cluster-spec |
| knowledge-d | redis-spring-data | 通过（1 条建议） | 对照 Spring Data Redis pipelining/transactions/template 与 Boot NoSQL |
| knowledge-d | redis-pubsub-streams | 通过（1 条建议） | 对照 pubsub / streams / XAUTOCLAIM 页 |
| knowledge-d | redis-ops | 通过 | 对照 SLOWLOG / SCAN / INFO / security 页 |

人工重点核对项（Lead 指定）逐条结果：

- **单线程表述**：文章写「执行客户端命令的主流程是一个线程；Redis 进程并非只有单线程；FAQ 说 4.0 起部分动作开始线程化」→ 官方 FAQ 原文 "As of version 4.0, Redis has started implementing threaded actions"，Quick start 原文 "Redis can be used as a database, cache, streaming engine, message broker, and more"。准确，未夸大。
- **五种类型与常用命令**：String（`SET`/`SETEX`/`INCR`、512MB 上限）、List（`LPUSH`/`RPOP`/`BRPOP`、队列范式官方原文 "producers call LPUSH ... consumers call RPOP"）、Hash、Set、ZSet（`ZADD`/`ZRANGE`/`ZRANGEBYSCORE`）、Bitmap、HyperLogLog、GEO、Stream 与 Pub/Sub 的边界均与官方 data-types 页一致。
- **RDB / AOF**：默认保存点、`appendfsync` 三值（always / everysec / no）、Redis 7 multi-part AOF（base + incr + manifest、manifest 原子替换）、`auto-aof-rewrite-percentage 100` / `min-size 64mb`、`aof-use-rdb-preamble yes`、重启优先加载 AOF 均与 persistence 页及 redis.conf 语义一致（默认值来源为 redis.conf，该链接在本环境 503，未能直接抓取核对，见「局限」）。
- **maxmemory 与淘汰**：64 位默认 0（不限制）、32 位隐式 3GB、默认 `noeviction`、`allkeys-*` / `volatile-*` / `volatile-ttl` 策略、`volatile-*` 无 TTL 时等同 noeviction、LRU 近似采样（`maxmemory-samples` 默认 5）、LFU 自 4.0（`lfu-log-factor 10`、`lfu-decay-time 1`）、复制/AOF 缓冲区不计入 maxmemory 比较（官方原文 "The memory used by this buffer is not included in the total that is compared to maxmemory"）→ 全部有据。
- **缓存穿透 / 击穿 / 雪崩**：三者的触发条件、现象、防护（空值缓存、布隆过滤器、互斥重建 `SET ... NX PX`、逻辑过期、TTL 抖动、多级缓存、限流降级、高可用）区分准确，未混淆。Bloom filter 页确认是 probabilistic data structure（`errorRate`/`err_rate` 误判率参数）；「说不存在就一定不存在」是由误判率语义推出的标准结论，页面未逐字写该句，证据强度记为「语义可推」。
- **SET NX PX 与 Lua 释放**：SET 官方页确认 `NX`/`PX`/`KEEPTTL` 语法；distributed locks 页确认「compare-and-delete 用 Lua 保证原子」「锁 value 用随机 token」。
- **Redlock 措辞**：官方页逐字原文 "You should implement fencing tokens"、"Redis is not using monotonic clock for TTL expiration mechanism"、"a wall-clock shift may result in a lock being acquired by more than one process"；文章对 N/2+1 独立 master、失败释放全部实例、Kleppmann 争议的表述均未超出官方页与业界共识，无夸大。
- **16384 槽 / MOVED / ASK / 同槽**：cluster-spec 页确认 16384 hash slots、`CRC16(key) mod 16384`、MOVED/ASK/ASKING、hash tag 同槽语义，文章一致。
- **Spring Data Redis**：`RedisTemplate`、`StringRedisTemplate`、`StringRedisSerializer`、`GenericJackson2JsonRedisSerializer`、`RedisCacheManager`/`RedisCacheConfiguration`、`executePipelined`、`SessionCallback` 均真实存在；官方原文确认「RedisTemplate 默认 JdkSerializationRedisSerializer」「pipelining 回调返回值必须为 null，会被丢弃」「事务中 RedisTemplate 不保证同一连接，SessionCallback 才保证」「Boot 自动配置 RedisConnectionFactory/StringRedisTemplate/RedisTemplate」。
- **Stream 与 Pub/Sub**：Pub/Sub at-most-once、订阅模式限制；Stream `XADD`/`XGROUP`/`XREADGROUP >`/PEL/`XACK`/`XPENDING`/`XAUTOCLAIM`（"claiming a message resets its idle time"、"increments the attempted deliveries count ... unless JUSTID"）均与官方页一致；「Stream 也不是 exactly-once」表述正确。
- **SLOWLOG / SCAN / INFO**：SLOWLOG GET 默认最近 10 条、`-1` 返回全部、执行时间为微秒；SCAN 只保证完整遍历、可能重复、COUNT 是提示、禁止用 KEYS 阻塞主线程；INFO 中引用的 15 个指标名（evicted_keys、expired_keys、keyspace_hits、keyspace_misses、used_memory、maxmemory、rdb_changes_since_last_save、aof_enabled、aof_rewrite_in_progress、aof_last_bgrewrite_status、aof_last_write_status、rdb_last_bgsave_status、mem_not_counted_for_evict、lazyfree_pending_objects）逐一在官方 INFO 页存在；protected mode 自 3.2.0；rename-command 官方标注 deprecated。

## 三、错误清单

**无。** 未发现编造的命令、参数、Spring Data API、默认值或机制性错误。

（核查过程中唯一一次 error 为 `redis-spring-data` 正文汉字 533 < 580，已在 23:28 由作者补段修正为 603，当前复跑已通过，不再计入。）

## 四、存疑清单

1. **knowledge-c / redis-persistence：source `https://github.com/redis/redis/blob/7.4/redis.conf` 在本环境 HTTP 503**
   - 现象：直连 github.com:443 超时、走代理返回 503；同文其余 23 条链接均 200。
   - 判定：环境不可达，**非内容错误**；但文中「官方默认」类数值（`save 3600 1 300 100 60 10000`、`auto-aof-rewrite-min-size 64mb`、`aof-use-rdb-preamble yes`、`appendfsync everysec`）依赖 redis.conf 原文，本次未能直接打开核对。
   - 建议：保留该来源（官方仓库，符合同意白名单），在报告中记为局限；若需完全可核，可改引 redis.io persistence 页（该页确认 appendfsync 三值语义与 multi-part AOF，但未写默认值）。

## 五、建议清单（不阻断发布）

1. **knowledge-d / redis-pubsub-streams**：「订阅连接进入订阅模式后不能在这条连接上发普通命令」应加限定「RESP2 下」——官方 Pub/Sub 页原文 "if RESP3 is used, a client can issue any commands while in the subscribed state"（https://redis.io/docs/latest/develop/pubsub/）。
2. **knowledge-d / redis-spring-data**：「需要自定义序列化时，自己声明一个 RedisTemplate Bean 即可」建议补一句：Boot 自动配置的排除是按 Bean 名 `redisTemplate` 判断的（官方 Boot 文档 "exclusion is based on the bean name, redisTemplate, not its type"），名字不同的自定义 Bean 不会替换自动配置（https://docs.spring.io/spring-boot/3.5/reference/data/nosql.html）。
3. **knowledge-c / redis-cache-problems**：「一致性边界」段（cache-aside、先更新数据库再删缓存、延迟双删、最终一致）为业界通用实践，但该篇 sources 只有 Bloom filter / SET / eviction 三页，redis.io 也没有 cache-aside 专页（`/develop/clients/patterns/cache-aside/` 实测 404）。建议注明「业界实践」或弱化「官方」口吻，避免读者误以为有官方出处。
4. **knowledge-c / redis-basics**：bash 围栏把命令输出 `OK` 与命令混在一起（工具 info）。建议拆开或注释说明，便于读者复制执行（不影响内容正确性）。
5. **knowledge-c / redis-persistence**：「`no` 交给操作系统，通常约 30 秒才刷」中的「约 30 秒」来自 redis.conf 注释而非 persistence 页正文；若严格可溯源，建议改为「由操作系统决定，可能明显滞后」或补注来源（与存疑 1 同源，链接不可达）。

## 六、局限

- 本机**没有 Redis 服务**，未执行任何 `redis-cli` 命令；所有结论均基于官方文档逐条核对，未做运行时验证（工具也只做静态+链接，不执行 Redis 命令）。
- github.com / raw.githubusercontent.com 在本环境不可达（503/超时），`redis.conf` 默认值未能直接核对（见存疑 1）；redis.io 部分页面需带浏览器 UA 才返回 200。
- 未做浏览器渲染走查（站内 Markdown 渲染、代码高亮、锚点），仅核对数据文件与官方语义。
- 自动审计能发现结构、白名单、链接和「无出处」类问题，**不能发现语义错误**；语义结论来自人工 10/10 通读 + 关键 6 篇逐条证据比对。

## 七、复跑命令

```bash
# 完整自动审计（含链接实测，缓存 7 天）
node tools/redis-audit/audit.mjs --check-links

# 强制重抓链接
node tools/redis-audit/audit.mjs --check-links --refresh-links

# 工具自测
node tools/redis-audit/selftest.mjs

# Lead 的结构校验器（对照用）
node scripts/validate-redis.mjs
```

产物：`tools/redis-audit/report.json`、`tools/redis-audit/report.md`、`tools/redis-audit/.cache/links.json`、`tools/redis-audit/.cache/docs/*.txt`（人工核对用官方页快照）。

## 八、证据链接汇总（人工核对用）

- Redis 单线程/线程化、CPU/网络瓶颈、pipeline 百万级：https://redis.io/docs/latest/develop/get-started/faq/
- 数据类型与命令：https://redis.io/docs/latest/develop/data-types/ 、https://redis.io/docs/latest/develop/data-types/lists/
- RDB/AOF 与 multi-part AOF：https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/
- maxmemory/淘汰策略/LRU/LFU/缓冲区不计入：https://redis.io/docs/latest/develop/reference/eviction/
- SET NX/PX/KEEPTTL：https://redis.io/docs/latest/commands/set/
- 分布式锁与 Redlock、fencing token、单调时钟：https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/
- Sentinel/quorum：https://redis.io/docs/latest/operate/oss_and_stack/management/sentinel/
- Cluster 16384 槽/MOVED/ASK：https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/
- Pub/Sub at-most-once 与 RESP3：https://redis.io/docs/latest/develop/pubsub/
- Streams/XAUTOCLAIM：https://redis.io/docs/latest/develop/data-types/streams/ 、https://redis.io/docs/latest/commands/xautoclaim/
- SLOWLOG/SCAN/INFO：https://redis.io/docs/latest/commands/slowlog-get/ 、https://redis.io/docs/latest/commands/scan/ 、https://redis.io/docs/latest/commands/info/
- Spring Data Redis 序列化/pipelining/事务：https://docs.spring.io/spring-data/redis/reference/redis/template.html 、https://docs.spring.io/spring-data/redis/reference/redis/pipelining.html 、https://docs.spring.io/spring-data/redis/reference/redis/transactions.html
- Spring Boot 自动配置 Redis：https://docs.spring.io/spring-boot/3.5/reference/data/nosql.html
- Bloom filter：https://redis.io/docs/latest/develop/data-types/probabilistic/bloom-filter/
## 九、发布前修订（Lead 按本报告建议执行，2026-11-29）

在报告给出 pass 结论后，Lead 直接对 `src/data` 做了 4 处**最小文字修订**（不改变篇目结构），修订后 `node scripts/validate-redis.mjs` 与 `node scripts/validate-data.mjs` 均为 0 错误 0 警告：

- S1 `redis-pubsub-streams`：把「订阅连接进入订阅模式后，不能发普通命令」限定为 **RESP2**，并补充 RESP3 订阅期间仍可发其他命令（依据：https://redis.io/docs/latest/develop/pubsub/）。
- S2 `redis-spring-data`：补一句「自定义 `RedisTemplate` 的 Bean 名建议叫 `redisTemplate`，Boot 的自动配置按该名字做 `@ConditionalOnMissingBean(name = "redisTemplate")`，名字不同时默认模板不会被替换」（依据：https://docs.spring.io/spring-boot/3.5/reference/data/nosql.html）。
- S3 `redis-cache-problems`：在一致性边界处明确标注 cache-aside / 延迟双删是**业界通用实践**，redis.io 无对应专页，不冒充官方规范。
- S4 `redis-basics`：把混入 `OK` 输出的围栏语言由 `bash` 改为 `text`，避免被当成「可直接执行的脚本」。

以上修订只改 `knowledge-c.json` / `knowledge-d.json`，未动前端与其它模块。
