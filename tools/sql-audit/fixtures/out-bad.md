# SQL 模块独立审计报告（自动生成）

- 生成时间：2026-11-27T05:13:00.423Z
- 工具：`tools/sql-audit/audit.mjs`
- 数据：3 个文件、13 条
- 结论：**needs-fix**（错误 18 / 存疑 10 / 建议 0）
- 抽样：10 条

## 链接与执行

- 链接：未检查（--skip-links）
- 执行：MySQL 8.0.46，26 条 SQL，通过 23，失败 3
- 失败分类：EXEC_SYNTAX 2、EXEC_ONLY_FULL_GROUP_BY 1

## 每文件

| 文件 | 条数 | 期望 | 模块分布 |
| --- | --- | --- | --- |
| sql-query.json | 5 | 23 | sql-query 5/14；sql-dml 0/9 |
| sql-ddl.json | 4 | 25 | sql-ddl 0/10；sql-index 1/7；sql-transaction 1/8 |
| sql-mysql.json | 4 | 22 | sql-function 0/11；sql-mysql 4/11 |

## 人工抽查清单（40%，每模块 ≥3）

- [sql-query] sql-order-by（sql-query.json）
- [sql-query] sql-where（sql-query.json）
- [sql-query] sql-limit（sql-query.json）
- [sql-dml] sql-delete（sql-ddl.json）
- [sql-dml] sql-update（sql-ddl.json）
- [sql-index] sql-create-index（sql-ddl.json）
- [sql-transaction] sql-start-transaction（sql-ddl.json）
- [sql-mysql] sql-describe（sql-mysql.json）
- [sql-mysql] sql-grant（sql-mysql.json）
- [sql-mysql] sql-show-index（sql-mysql.json）

## 问题清单

### 错误（18）

| code | 文件 | id | 说明 |
| --- | --- | --- | --- |
| TAGLINE_TOO_LONG | sql-query.json | sql-select | tagline 必须非空且 ≤22 汉字（当前 24） |
| EXAMPLE_PLACEHOLDER | sql-query.json | sql-select | examples[0] 含 <占位符>，示例必须可直接执行：SELECT <列名> FROM users; |
| MARKETING_WORD | sql-query.json | sql-select | 出现营销/夸张词「史上最全」 |
| PLAIN_LENGTH | sql-query.json | sql-where | plain 必须是 60–180 可见字符（当前 4） |
| SYNTAX_START | sql-query.json | sql-where | syntax 应以 WHERE 开头（当前：SELECT <列名>, ...
FROM <表名>
[WHERE <条件>];） |
| SYNTAX_START | sql-query.json | sql-order-by | syntax 应以 ORDER 开头（当前：SELECT <列名>, ...
FROM <表名>
[WHERE <条件>];） |
| RELATED_SELF | sql-query.json | sql-limit | related 不能引用自己 |
| MODULE_NOT_ALLOWED | sql-ddl.json | sql-update | module sql-dml 不属于 sql-ddl.json（本文件允许：sql-ddl、sql-index、sql-transaction） |
| DESTRUCTIVE_NO_WHERE | sql-ddl.json | sql-update | examples[0] 的 UPDATE/DELETE 没有 WHERE，示例会全表修改/删除：UPDATE users SET status = 'x'; |
| MODULE_NOT_ALLOWED | sql-ddl.json | sql-delete | module sql-dml 不属于 sql-ddl.json（本文件允许：sql-ddl、sql-index、sql-transaction） |
| DESTRUCTIVE_NO_WHERE | sql-ddl.json | sql-delete | examples[0] 的 UPDATE/DELETE 没有 WHERE，示例会全表修改/删除：DELETE FROM users; |
| GRANT_TOO_BROAD | sql-mysql.json | sql-grant | examples[0] 使用了 GRANT ALL / ALL PRIVILEGES，违反最小权限红线 |
| GRANT_ROOT | sql-mysql.json | sql-grant | examples[1] 直接给 root 授权，违反安全红线 |
| GRANT_TOO_BROAD | sql-mysql.json | sql-grant | GRANT 示例使用 ALL/ALL PRIVILEGES，应只演示最小权限 |
| DOC_URL_INVALID | sql-mysql.json | sql-show-index | docs[0] 不是 MySQL 8.0/8.4 手册具体页面：https://www.w3schools.com/sql/sql_create_index.asp |
| EXEC_SYNTAX | sql-query.json | sql-select | examples[0] 执行失败（MySQL 1064）：You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near '<列名> FROM users' at line 1 \| SQL: SELECT <列名> FROM users; |
| EXEC_SYNTAX | sql-query.json | sql-order-by | examples[0] 执行失败（MySQL 1064）：You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near 'SELEC id FROM users ORDER BY id' at line 1 \| SQL: SELEC id FROM users ORDER BY id; |
| EXEC_ONLY_FULL_GROUP_BY | sql-query.json | sql-group-by | examples[0] 执行失败（MySQL 1055）：Expression #2 of SELECT list is not in GROUP BY clause and contains nonaggregated column 'sqlqa_audit.users.age' which is not functionally dependent on columns in GROUP BY clause; this is incompatible with sql_mode=only_full_group_by \| SQL: SELECT name, age FROM users GROUP BY name; |

### 存疑（10）

| code | 文件 | id | 说明 |
| --- | --- | --- | --- |
| ITEM_COUNT_MISMATCH | sql-query.json |  | 应有 23 条，实际 5 |
| MODULE_COUNT_MISMATCH | sql-query.json | sql-query | 模块 sql-query 应有 14 条，实际 5 |
| MODULE_COUNT_MISMATCH | sql-query.json | sql-dml | 模块 sql-dml 应有 9 条，实际 0 |
| ITEM_COUNT_MISMATCH | sql-ddl.json |  | 应有 25 条，实际 4 |
| MODULE_COUNT_MISMATCH | sql-ddl.json | sql-ddl | 模块 sql-ddl 应有 10 条，实际 0 |
| MODULE_COUNT_MISMATCH | sql-ddl.json | sql-index | 模块 sql-index 应有 7 条，实际 1 |
| MODULE_COUNT_MISMATCH | sql-ddl.json | sql-transaction | 模块 sql-transaction 应有 8 条，实际 1 |
| ITEM_COUNT_MISMATCH | sql-mysql.json |  | 应有 22 条，实际 4 |
| MODULE_COUNT_MISMATCH | sql-mysql.json | sql-function | 模块 sql-function 应有 11 条，实际 0 |
| MODULE_COUNT_MISMATCH | sql-mysql.json | sql-mysql | 模块 sql-mysql 应有 11 条，实际 4 |

## 执行失败明细

| 文件 | id | # | 错误码 | 消息 | SQL |
| --- | --- | --- | --- | --- | --- |
| sql-query.json | sql-select | 0 | 1064 | You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near '<列名> FROM users' at line 1 | `SELECT <列名> FROM users;` |
| sql-query.json | sql-order-by | 0 | 1064 | You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near 'SELEC id FROM users ORDER BY id' at line 1 | `SELEC id FROM users ORDER BY id;` |
| sql-query.json | sql-group-by | 0 | 1055 | Expression #2 of SELECT list is not in GROUP BY clause and contains nonaggregated column 'sqlqa_audit.users.age' which is not functionally dependent on columns in GROUP BY clause; this is incompatible | `SELECT name, age FROM users GROUP BY name;` |

## 复跑

```bash
node tools/sql-audit/audit.mjs                 # 结构 + 链接 + MySQL 执行
node tools/sql-audit/audit.mjs --skip-links    # 离线：结构 + 执行
node tools/sql-audit/audit.mjs --skip-exec     # 只做静态检查
```