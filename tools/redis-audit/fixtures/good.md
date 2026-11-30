# Redis 知识模块审计报告

- 生成时间：2026-11-29T15:24:02.304Z
- 文件：2/2，条目：10
- 结论：**review-warnings**（错误 0 / 存疑 54 / 建议 0）

## 每文件统计

| 文件 | 篇数 | 期望 | 缺失/问题 |
| --- | --- | --- | --- |
| knowledge-c.json | 5 | 5 | 39 |
| knowledge-d.json | 5 | 5 | 15 |

## 抽样（40%）

- knowledge-d.json › redis-ops（Redis B 主题文章第 5 篇说明）
- knowledge-d.json › redis-replication-cluster（Redis B 主题文章第 2 篇说明）
- knowledge-c.json › redis-cache-problems（Redis A 主题文章第 5 篇说明）
- knowledge-c.json › redis-persistence（Redis A 主题文章第 3 篇说明）

## 问题清单

### 存疑（54）

- `DUPLICATE_SUMMARY` knowledge-c.json › redis-data-types — summary 与其它篇重复
- `DUPLICATE_SUMMARY` knowledge-c.json › redis-persistence — summary 与其它篇重复
- `DUPLICATE_SUMMARY` knowledge-c.json › redis-expiration-eviction — summary 与其它篇重复
- `DUPLICATE_SUMMARY` knowledge-c.json › redis-cache-problems — summary 与其它篇重复
- `DUPLICATE_SUMMARY` knowledge-d.json › redis-distributed-lock — summary 与其它篇重复
- `DUPLICATE_SUMMARY` knowledge-d.json › redis-replication-cluster — summary 与其它篇重复
- `DUPLICATE_SUMMARY` knowledge-d.json › redis-spring-data — summary 与其它篇重复
- `DUPLICATE_SUMMARY` knowledge-d.json › redis-pubsub-streams — summary 与其它篇重复
- `DUPLICATE_SUMMARY` knowledge-d.json › redis-ops — summary 与其它篇重复
- `NEAR_DUPLICATE` knowledge-c.json › redis-basics — 与 knowledge-c.json › redis-data-types 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-basics — 与 knowledge-c.json › redis-persistence 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-basics — 与 knowledge-c.json › redis-expiration-eviction 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-basics — 与 knowledge-c.json › redis-cache-problems 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-basics — 与 knowledge-d.json › redis-distributed-lock 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-basics — 与 knowledge-d.json › redis-replication-cluster 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-basics — 与 knowledge-d.json › redis-spring-data 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-basics — 与 knowledge-d.json › redis-pubsub-streams 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-basics — 与 knowledge-d.json › redis-ops 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-data-types — 与 knowledge-c.json › redis-persistence 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-data-types — 与 knowledge-c.json › redis-expiration-eviction 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-data-types — 与 knowledge-c.json › redis-cache-problems 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-data-types — 与 knowledge-d.json › redis-distributed-lock 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-data-types — 与 knowledge-d.json › redis-replication-cluster 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-data-types — 与 knowledge-d.json › redis-spring-data 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-data-types — 与 knowledge-d.json › redis-pubsub-streams 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-data-types — 与 knowledge-d.json › redis-ops 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-persistence — 与 knowledge-c.json › redis-expiration-eviction 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-persistence — 与 knowledge-c.json › redis-cache-problems 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-persistence — 与 knowledge-d.json › redis-distributed-lock 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-persistence — 与 knowledge-d.json › redis-replication-cluster 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-persistence — 与 knowledge-d.json › redis-spring-data 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-persistence — 与 knowledge-d.json › redis-pubsub-streams 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-persistence — 与 knowledge-d.json › redis-ops 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-expiration-eviction — 与 knowledge-c.json › redis-cache-problems 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-expiration-eviction — 与 knowledge-d.json › redis-distributed-lock 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-expiration-eviction — 与 knowledge-d.json › redis-replication-cluster 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-expiration-eviction — 与 knowledge-d.json › redis-spring-data 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-expiration-eviction — 与 knowledge-d.json › redis-pubsub-streams 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-expiration-eviction — 与 knowledge-d.json › redis-ops 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-cache-problems — 与 knowledge-d.json › redis-distributed-lock 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-cache-problems — 与 knowledge-d.json › redis-replication-cluster 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-cache-problems — 与 knowledge-d.json › redis-spring-data 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-cache-problems — 与 knowledge-d.json › redis-pubsub-streams 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-c.json › redis-cache-problems — 与 knowledge-d.json › redis-ops 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-d.json › redis-distributed-lock — 与 knowledge-d.json › redis-replication-cluster 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-d.json › redis-distributed-lock — 与 knowledge-d.json › redis-spring-data 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-d.json › redis-distributed-lock — 与 knowledge-d.json › redis-pubsub-streams 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-d.json › redis-distributed-lock — 与 knowledge-d.json › redis-ops 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-d.json › redis-replication-cluster — 与 knowledge-d.json › redis-spring-data 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-d.json › redis-replication-cluster — 与 knowledge-d.json › redis-pubsub-streams 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-d.json › redis-replication-cluster — 与 knowledge-d.json › redis-ops 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-d.json › redis-spring-data — 与 knowledge-d.json › redis-pubsub-streams 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-d.json › redis-spring-data — 与 knowledge-d.json › redis-ops 高度相似（jaccard 1.00）
- `NEAR_DUPLICATE` knowledge-d.json › redis-pubsub-streams — 与 knowledge-d.json › redis-ops 高度相似（jaccard 1.00）
