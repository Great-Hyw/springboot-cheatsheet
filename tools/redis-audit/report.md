# Redis 知识模块审计报告

- 生成时间：2026-11-29T15:39:55.854Z
- 文件：2/2，条目：10
- 结论：**review-warnings**（错误 0 / 存疑 1 / 建议 10）
- 链接：24 条，200 23，404 0，不可达 0，403 0

## 每文件统计

| 文件 | 篇数 | 期望 | 缺失/问题 |
| --- | --- | --- | --- |
| knowledge-c.json | 5 | 5 | 0 |
| knowledge-d.json | 5 | 5 | 0 |

## 抽样（40%）

- knowledge-d.json › redis-ops（线上运维：慢查询、SCAN 与内存指标）
- knowledge-d.json › redis-replication-cluster（主从、哨兵与 Cluster：三种高可用形态怎么选）
- knowledge-c.json › redis-cache-problems（缓存穿透、击穿、雪崩：一次未命中之后发生了什么）
- knowledge-c.json › redis-persistence（RDB 与 AOF：重启之后数据还在吗）

## 问题清单

### 存疑（1）

- `LINK_HTTP_OTHER` knowledge-c.json#redis-persistence ›  — 链接 HTTP 503：https://github.com/redis/redis/blob/7.4/redis.conf

### 建议（10）

- `CMD_UNKNOWN` knowledge-c.json › redis-basics — 命令示例首词不在已知 Redis 命令表（人工确认）：OK
- `JAVA_TYPE_UNVERIFIED` knowledge-d.json › redis-spring-data — Java 围栏中出现未登记类型（人工确认）：RedisConfig
- `JAVA_METHOD_UNVERIFIED` knowledge-d.json › redis-spring-data — Java 围栏中出现链式方法（人工确认）：setConnectionFactory()
- `JAVA_METHOD_UNVERIFIED` knowledge-d.json › redis-spring-data — Java 围栏中出现链式方法（人工确认）：setKeySerializer()
- `JAVA_METHOD_UNVERIFIED` knowledge-d.json › redis-spring-data — Java 围栏中出现链式方法（人工确认）：setValueSerializer()
- `JAVA_METHOD_UNVERIFIED` knowledge-d.json › redis-spring-data — Java 围栏中出现链式方法（人工确认）：defaultCacheConfig()
- `JAVA_TYPE_UNVERIFIED` knowledge-d.json › redis-spring-data — Java 围栏中出现未登记类型（人工确认）：Task
- `JAVA_METHOD_UNVERIFIED` knowledge-d.json › redis-spring-data — Java 围栏中出现链式方法（人工确认）：findById()
- `JAVA_METHOD_UNVERIFIED` knowledge-d.json › redis-spring-data — Java 围栏中出现链式方法（人工确认）：findById()
- `JAVA_METHOD_UNVERIFIED` knowledge-d.json › redis-spring-data — Java 围栏中出现链式方法（人工确认）：orElseThrow()
