# SQL 模块独立审计报告（自动生成）

- 生成时间：2026-11-27T05:13:00.616Z
- 工具：`tools/sql-audit/audit.mjs`
- 数据：3 个文件、7 条
- 结论：**review-warnings**（错误 0 / 存疑 10 / 建议 0）
- 抽样：7 条

## 链接与执行

- 链接：未检查（--skip-links）
- 执行：未执行（--skip-exec 或 MySQL 不可用）

## 每文件

| 文件 | 条数 | 期望 | 模块分布 |
| --- | --- | --- | --- |
| sql-query.json | 3 | 23 | sql-query 3/14；sql-dml 0/9 |
| sql-ddl.json | 2 | 25 | sql-ddl 0/10；sql-index 1/7；sql-transaction 1/8 |
| sql-mysql.json | 2 | 22 | sql-function 0/11；sql-mysql 2/11 |

## 人工抽查清单（40%，每模块 ≥3）

- [sql-query] sql-order-by（sql-query.json）
- [sql-query] sql-where（sql-query.json）
- [sql-query] sql-select（sql-query.json）
- [sql-index] sql-create-index（sql-ddl.json）
- [sql-transaction] sql-start-transaction（sql-ddl.json）
- [sql-mysql] sql-describe（sql-mysql.json）
- [sql-mysql] sql-show-databases（sql-mysql.json）

## 问题清单

### 存疑（10）

| code | 文件 | id | 说明 |
| --- | --- | --- | --- |
| ITEM_COUNT_MISMATCH | sql-query.json |  | 应有 23 条，实际 3 |
| MODULE_COUNT_MISMATCH | sql-query.json | sql-query | 模块 sql-query 应有 14 条，实际 3 |
| MODULE_COUNT_MISMATCH | sql-query.json | sql-dml | 模块 sql-dml 应有 9 条，实际 0 |
| ITEM_COUNT_MISMATCH | sql-ddl.json |  | 应有 25 条，实际 2 |
| MODULE_COUNT_MISMATCH | sql-ddl.json | sql-ddl | 模块 sql-ddl 应有 10 条，实际 0 |
| MODULE_COUNT_MISMATCH | sql-ddl.json | sql-index | 模块 sql-index 应有 7 条，实际 1 |
| MODULE_COUNT_MISMATCH | sql-ddl.json | sql-transaction | 模块 sql-transaction 应有 8 条，实际 1 |
| ITEM_COUNT_MISMATCH | sql-mysql.json |  | 应有 22 条，实际 2 |
| MODULE_COUNT_MISMATCH | sql-mysql.json | sql-function | 模块 sql-function 应有 11 条，实际 0 |
| MODULE_COUNT_MISMATCH | sql-mysql.json | sql-mysql | 模块 sql-mysql 应有 11 条，实际 2 |

## 复跑

```bash
node tools/sql-audit/audit.mjs                 # 结构 + 链接 + MySQL 执行
node tools/sql-audit/audit.mjs --skip-links    # 离线：结构 + 执行
node tools/sql-audit/audit.mjs --skip-exec     # 只做静态检查
```