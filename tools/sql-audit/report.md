# SQL 模块独立审计报告（自动生成）

- 生成时间：2026-11-27T05:20:39.483Z
- 工具：`tools/sql-audit/audit.mjs`
- 数据：3 个文件、70 条
- 结论：**pass**（错误 0 / 存疑 0 / 建议 0）
- 抽样：28 条

## 链接与执行

- 链接：未检查（--skip-links）
- 执行：MySQL 8.0.46，207 条 SQL，通过 207，失败 0
- 失败分类：无

## 每文件

| 文件 | 条数 | 期望 | 模块分布 |
| --- | --- | --- | --- |
| sql-query.json | 23 | 23 | sql-query 14/14；sql-dml 9/9 |
| sql-ddl.json | 25 | 25 | sql-ddl 10/10；sql-index 7/7；sql-transaction 8/8 |
| sql-mysql.json | 22 | 22 | sql-function 11/11；sql-mysql 11/11 |

## 人工抽查清单（40%，每模块 ≥3）

- [sql-query] sql-union（sql-query.json）
- [sql-query] sql-subquery（sql-query.json）
- [sql-query] sql-cte（sql-query.json）
- [sql-query] sql-order-by（sql-query.json）
- [sql-query] sql-where（sql-query.json）
- [sql-query] sql-inner-join（sql-query.json）
- [sql-dml] sql-replace（sql-query.json）
- [sql-dml] sql-truncate（sql-query.json）
- [sql-dml] sql-insert-select（sql-query.json）
- [sql-dml] sql-delete（sql-query.json）
- [sql-ddl] sql-create-view（sql-ddl.json）
- [sql-ddl] sql-primary-key（sql-ddl.json）
- [sql-ddl] sql-foreign-key（sql-ddl.json）
- [sql-ddl] sql-drop-table（sql-ddl.json）
- [sql-index] sql-prefix-index（sql-ddl.json）
- [sql-index] sql-explain（sql-ddl.json）
- [sql-index] sql-index-not-used（sql-ddl.json）
- [sql-transaction] sql-commit-rollback（sql-ddl.json）
- [sql-transaction] sql-deadlock（sql-ddl.json）
- [sql-transaction] sql-select-for-update（sql-ddl.json）
- [sql-function] sql-rank（sql-mysql.json）
- [sql-function] sql-round（sql-mysql.json）
- [sql-function] sql-null（sql-mysql.json）
- [sql-function] sql-date（sql-mysql.json）
- [sql-mysql] sql-describe（sql-mysql.json）
- [sql-mysql] sql-grant（sql-mysql.json）
- [sql-mysql] sql-show-engine-innodb（sql-mysql.json）
- [sql-mysql] sql-show-create-table（sql-mysql.json）

## 问题清单

## 复跑

```bash
node tools/sql-audit/audit.mjs                 # 结构 + 链接 + MySQL 执行
node tools/sql-audit/audit.mjs --skip-links    # 离线：结构 + 执行
node tools/sql-audit/audit.mjs --skip-exec     # 只做静态检查
```