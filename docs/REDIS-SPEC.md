# Redis 知识模块内容规范（作者唯一契约）

> 发布前同时遵守[全站内容发布门槛（§1.1）](./CONTENT-SPEC.md#publication-gate)；本文规定本模块的数据格式、示例结构和专项校验。

> 状态：生效。本文件是 Redis 知识模块每一位作者的唯一写作依据。
> 目标：在现有「Spring Boot 注解、SQL、常用类与方法、命令与实战专题速查」站里，新增一组**偏原理与实战**的 Redis 知识文章，让刚上手后端的同学能搞懂「它怎么工作、什么时候用、坑在哪」。
> 语言：简体中文，先人话后术语，不堆黑话。

---

## 1. 文件与分工（不要写别人的文件）

| 文件 | 作者 | 篇数 | 文章 id |
| --- | --- | --- | --- |
| `src/data/knowledge-c.json` | knowledge-a | 5 | `redis-basics`、`redis-data-types`、`redis-persistence`、`redis-expiration-eviction`、`redis-cache-problems` |
| `src/data/knowledge-d.json` | knowledge-b | 5 | `redis-distributed-lock`、`redis-replication-cluster`、`redis-spring-data`、`redis-pubsub-streams`、`redis-ops` |

- 顶层结构：`{ "generatedBy": "redis-writer-a" | "redis-writer-b", "items": [ ... ] }`。
- 只写自己负责的 JSON 文件；不要改前端、不要改别人的文章、不要动 `docs/REDIS-SPEC.md`。
- 写完必须自跑：
  - `node scripts/validate-redis.mjs`（结构/字数/小节/来源白名单）
  - 对每篇 sources 用浏览器或 `curl -I` 确认 HTTP 200。

---

## 2. 条目字段（与现有 knowledge 文章同构）

```json
{
  "id": "redis-cache-problems",
  "title": "缓存穿透、击穿、雪崩：三个词到底差在哪",
  "category": "redis",
  "level": "入门",
  "readingMinutes": 4,
  "summary": "用一次请求没命中的路径，讲清三种缓存事故的差别与各自解法。",
  "tags": ["缓存", "穿透", "雪崩"],
  "content": "## 一句话结论\n\n...",
  "sources": [{ "label": "Redis docs · Client-side caching", "url": "https://redis.io/docs/latest/develop/reference/client-side-caching/" }]
}
```

硬性要求：

- `id`：固定用上表 10 个之一，不许改名、不许新增。
- `category`：一律 `"redis"`。
- `level`：`入门` 或 `进阶`，两块都要有进阶篇。
- `readingMinutes`：2–10 的整数。
- `summary`：8–60 个汉字（校验器按汉字数算）。
- `tags`：2–5 个。
- `sources`：1–3 条，只允许官方域名（见 §5），必须是你**真正打开过**的页面。
- `content`：Markdown，**汉字 600–1200**（校验阈值 580–1250），**固定 4 个 `##` 小节，顺序固定**：
  1. `## 一句话结论`
  2. `## 它怎么工作`
  3. `## 怎么用`
  4. `## 常见坑与边界`

  另外：全文至少 1 个代码/命令围栏（``` 包裹），至少 1 个列表或表格；不要用一级标题 `#`。

---

## 3. 各篇必须讲到的点（不能少，也不能跑偏）

### knowledge-a

1. **redis-basics**：Redis 是什么（内存键值库，不只是缓存）；「命令处理的主线程是单线程」这个说法怎么理解（别写成 Redis 完全只有一个线程）；为什么单线程还快（内存、避免锁竞争、I/O 多路复用）；一个 key 的常见使用场景（缓存/计数/排行榜/会话/简单队列）；和「把 Redis 当数据库」的边界。
2. **redis-data-types**：五种基本类型 String / List / Hash / Set / ZSet，每种给「典型场景 + 2–3 条真实命令」；String 的 `SET`/`GET`/`INCR`/`SETEX`；List 的 `LPUSH`/`LRANGE`/`BRPOP`；Hash 的 `HSET`/`HGETALL`；Set 的 `SADD`/`SINTER`/`SMEMBERS`；ZSet 的 `ZADD`/`ZRANGE`/`ZRANGEBYSCORE`/`ZINCRBY`。Bitmap、HyperLogLog、GEO、Stream 只各用一两句话说明用途，不展开命令。
3. **redis-persistence**：RDB（快照、`save` 配置、fork 的影响）、AOF（`appendfsync` 三个取值、Redis 7 起 multi-part AOF、AOF 重写）、RDB+AOF 混合；怎么选（能丢多少数据 vs 恢复速度）；`INFO persistence` 能看什么。
4. **redis-expiration-eviction**：`EXPIRE`/`TTL`/`PERSIST` 语义；过期键的「惰性删除 + 定期抽样」；`maxmemory` 与 `maxmemory-policy` 常见取值（`noeviction`、`allkeys-lru`、`volatile-lru`、`allkeys-lfu`、`volatile-ttl` 等，以官方 eviction 页为准）；近似 LRU/LFU 的取舍；过期不等于立刻释放内存。
5. **redis-cache-problems**：穿透 / 击穿 / 雪崩三者的区别（画一条请求路径讲清楚）；穿透的解法（缓存空值、布隆过滤器、参数校验）；击穿的解法（热点 key 重建互斥、逻辑过期）；雪崩的解法（过期时间打散、多级缓存、限流降级）；一致性边界（先删缓存还是先更新库，只讲官方/业界通用结论，不编「某公司方案」）。

### knowledge-b

6. **redis-distributed-lock**：`SET key value NX PX 30000` 加锁；value 用唯一 token；释放时用 Lua 比对再 `DEL`；超时与续期（看门狗）的边界；Redlock 官方页面讲的算法与争议（只写官方文档能支撑的部分）；锁的 fencing token 思路；「锁过期但业务没跑完」的后果。
7. **redis-replication-cluster**：主从复制（异步、`replicaof`、全量/增量）；哨兵（监控、主观/客观下线、故障转移、客户端如何发现新主）；Cluster（16384 个槽、`MOVED`/`ASK`、多 key 操作要求同槽、`CLUSTER KEYSLOT`）；三种部署形态怎么选。
8. **redis-spring-data**：Spring Data Redis 依赖与自动配置；`RedisTemplate` vs `StringRedisTemplate`；序列化器（JDK 序列化的问题、JSON 序列化）；连接工厂 Lettuce；`@Cacheable` + `RedisCacheManager` 的基本配置；管道 `executePipelined` 与事务 `SessionCallback` 的差别（只写官方文档可证内容）。
9. **redis-pubsub-streams**：Pub/Sub（`PUBLISH`/`SUBSCRIBE`，不持久化、断线丢消息、没有 ACK）；Stream（`XADD`/`XREAD`/`XGROUP CREATE`/`XREADGROUP`/`XACK`/`XAUTOCLAIM`）；消费者组与 pending 列表；两者怎么选（实时广播 vs 可回溯队列）。
10. **redis-ops**：`SLOWLOG GET` 慢查询；`SCAN` 渐进遍历替代 `KEYS`；`MEMORY USAGE`、`INFO memory`、`INFO stats`（`evicted_keys`、`keyspace_hits/misses`）；大 key / 热 key 的发现与拆分；安全基线（`protected-mode`、`requirepass`/ACL、不要暴露公网、禁用危险命令的思路）。

---

## 4. 反瞎写铁律（违反即返工）

1. **只写官方文档能支撑的内容。** 不确定的机制、参数、默认值，要么去 redis.io 官方文档核实，要么不写。
2. **配置项、命令、参数名必须真实存在。** 例如 `maxmemory-policy` 的取值、`appendfsync` 的三个值、`CLUSTER KEYSLOT` 的参数个数，写之前对照官方文档。
3. **版本敏感的说法必须标来源。** 例如「Redis 7 起 multi-part AOF」「6.0 起支持 ACL」——没核实就不写版本号。
4. **不要编数字。** 16384 个槽、默认 16 个数据库、`slowlog-log-slower-than` 默认 10000 微秒这类数字，必须来自官方文档。
5. **不要编「面试标准答案」口吻。** 不写「大厂必考」「某公司内部方案」「背下来就行」。
6. **不要写无法验证的绝对化结论。** 比如「Redis 一定比 MySQL 快」「用了 Redis 就不会有并发问题」。
7. **禁止跨模块串味**：这里只写 Redis；Spring Boot 注解、SQL 语句、Linux/Git 命令不要混进来（Spring Data Redis 的配置代码除外）。
8. **示例要能照着做**：命令示例用 `redis-cli` 可直接粘贴的写法；Java 示例只用 Spring Data Redis / Lettuce 真实存在的 API。
9. 不写营销词（「最强」「碾压」「神器」），不写「据说」「听说」。

---

## 5. 来源白名单（只允许这些域名，且必须是具体页面）

- `https://redis.io/docs/latest/...`（官方文档）
- `https://redis.io/commands/...` 或 `https://redis.io/docs/latest/commands/...`（命令参考）
- `https://docs.spring.io/spring-data/redis/reference/...`
- `https://docs.spring.io/spring-boot/...`
- `https://github.com/redis/redis`（只在需要引用源码/配置默认值时）

禁止：CSDN、掘金、知乎、博客园、个人博客、AI 生成站、论坛帖子、视频课笔记。

每篇 1–3 条，同一篇内不要重复同一 URL；不要只写首页（如 `https://redis.io/docs/latest/` 这种不算具体页面）。

---

## 6. 写作风格

- 每篇开头「一句话结论」先给结论，再展开。
- 「它怎么工作」讲机制，用生活化类比可以，但类比之后要落回真实机制。
- 「怎么用」给命令或最小代码，不要长篇大论。
- 「常见坑与边界」至少 3 条，写成「现象 → 原因 → 怎么办」。
- 面向刚上手的后端同学：术语第一次出现时用一句大白话解释。

---

## 7. 完成标准（作者自检清单）

- [ ] 文件路径、文件名、`generatedBy`、篇数、id 与 §1 完全一致。
- [ ] 每篇 4 个固定 `##` 小节、顺序正确；汉字数在 600–1200。
- [ ] 命令/配置/参数名逐个对照官方文档，没有编造。
- [ ] 每篇 1–3 条 sources，全部 HTTP 200，域名在白名单内。
- [ ] 示例可直接照着敲；Java 代码只用真实 API。
- [ ] `node scripts/validate-redis.mjs` 0 错误。
- [ ] 完成后汇报：篇数、每篇汉字数、每篇 sources 链接与 HTTP 状态、自检结果。