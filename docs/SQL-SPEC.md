# SQL / MySQL 语句速查 —— 内容规范（唯一契约）

> 发布前同时遵守[全站内容发布门槛（§1.1）](./CONTENT-SPEC.md#publication-gate)；本文规定本模块的数据格式、示例结构和专项校验。

> 本文件是 `src/data/sql-*.json` 的唯一写作契约。写数据前先读完；有冲突以本文件为准。
> 版本口径：**MySQL 8.0（以本机 MySQL 8.0.46 实测）**，官方文档一律用
> `https://dev.mysql.com/doc/refman/8.0/en/<page>.html`。8.4 差异只在有官方原文可证时写进 versionNote。

## 1. 三个数据文件、七个模块、70 条

严格按文件分工，只写自己负责的文件，不改别人的文件和前端代码。

| 文件 | 负责人 | 模块（module） | 条数 |
| --- | --- | --- | --- |
| `src/data/sql-query.json` | content-data | `sql-query` 查询基础（14）、`sql-dml` 增删改（9） | 23 |
| `src/data/sql-ddl.json` | content-core | `sql-ddl` 建表改表（10）、`sql-index` 索引与执行计划（7）、`sql-transaction` 事务与锁（8） | 25 |
| `src/data/sql-mysql.json` | content-linux-a | `sql-function` 函数与窗口（11）、`sql-mysql` MySQL 运维语句（11） | 22 |

文件顶层结构：

```json
{ "generatedBy": "content-data", "items": [ { ...条目... } ] }
```

`generatedBy` 必须与上表一致；`items` 顺序按模块顺序排列（同一模块内按常用度）。

## 2. 条目字段

| 字段 | 类型 | 要求 |
| --- | --- | --- |
| `id` | string | 全站唯一，`sql-` 前缀 + kebab-case，必须与第 3 节清单完全一致 |
| `module` | string | 七个模块 id 之一，且必须属于本文件的模块 |
| `name` | string | 语句/关键字名，如 `SELECT`、`CREATE TABLE`、`EXPLAIN`，全大写 |
| `level` | string | `入门` 或 `进阶`，每个模块至少 1 条入门、1 条进阶 |
| `tagline` | string | ≤22 个汉字，一句话说清「这条是干嘛的」 |
| `plain` | string | 60–180 个可见字符（含标点），大白话：解决什么问题、什么时候用 |
| `syntax` | string | 真实语法骨架，用 `<表名>`、`<列名>` 占位；复杂语句可多行（`\n`） |
| `keyPoints` | string[] | 3–5 条，每条一句；讲语义/行为，不讲空话 |
| `examples` | object[] | 2–4 条，`{ "desc": "中文说明", "sql": "可执行 SQL" }` |
| `pitfalls` | string[] | 1–3 条真实的坑（NULL、隐式转换、索引失效、锁、权限、误删……） |
| `related` | string[] | 2–4 个同模块/相关语句的 `id`（必须真实存在） |
| `docs` | object[] | 1–2 条 `{ "label": "...", "url": "..." }`，必须第 5 节白名单 |
| `tags` | string[] | 2–5 个检索词 |
| `versionNote` | string \| null | 仅当 8.0 与其他版本行为不同、且有官方原文时填写；否则 `null` |

示例格式（一条完整条目，可照此写）：

```json
{
  "id": "sql-select",
  "module": "sql-query",
  "name": "SELECT",
  "level": "入门",
  "tagline": "从表里查出需要的列和行",
  "plain": "SELECT 是查询的入口：先写要哪些列，再写从哪张表查，最后用 WHERE、ORDER BY、LIMIT 收窄结果。日常九成查询都是它加几个子句。",
  "syntax": "SELECT <列名>, ...\nFROM <表名>\n[WHERE <条件>]\n[ORDER BY <列名> [ASC|DESC]]\n[LIMIT <行数>];",
  "keyPoints": [
    "SELECT * 会取全部列，线上查询建议只取需要的列，减少 IO 和网络传输",
    "WHERE 在分组前过滤行，HAVING 在分组后过滤分组，别混用",
    "列别名用 AS，排序和 WHERE 里不能引用 SELECT 中定义的别名（ORDER BY 可以）"
  ],
  "examples": [
    { "desc": "查指定列", "sql": "SELECT id, name, email FROM users;" },
    { "desc": "查前 10 条并按注册时间倒序", "sql": "SELECT id, name FROM users ORDER BY created_at DESC LIMIT 10;" }
  ],
  "pitfalls": [
    "SELECT * 遇到表结构变更时可能把大字段带出来，接口里最好显式列名",
    "LIMIT 不带 ORDER BY 时返回顺序不保证，分页必须显式排序"
  ],
  "related": ["sql-where", "sql-order-by", "sql-limit"],
  "docs": [
    { "label": "MySQL 8.0 SELECT 语法", "url": "https://dev.mysql.com/doc/refman/8.0/en/select.html" }
  ],
  "tags": ["查询", "select", "基础"],
  "versionNote": null
}
```

## 3. 条目 id 清单（必须一条不多、一条不少）

**sql-query（14）**
`sql-select`、`sql-where`、`sql-order-by`、`sql-limit`、`sql-distinct`、`sql-group-by`、
`sql-having`、`sql-inner-join`、`sql-left-join`、`sql-union`、`sql-subquery`、`sql-exists`、
`sql-cte`、`sql-recursive-cte`

**sql-dml（9）**
`sql-insert`、`sql-insert-select`、`sql-update`、`sql-delete`、`sql-replace`、`sql-upsert`、
`sql-truncate`、`sql-insert-ignore`、`sql-delete-join`

**sql-ddl（10）**
`sql-create-database`、`sql-create-table`、`sql-data-types`、`sql-primary-key`、
`sql-constraints`、`sql-foreign-key`、`sql-alter-table`、`sql-drop-table`、`sql-create-view`、
`sql-charset-collation`

**sql-index（7）**
`sql-create-index`、`sql-composite-index`、`sql-explain`、`sql-covering-index`、
`sql-index-not-used`、`sql-index-hint`、`sql-prefix-index`

**sql-transaction（8）**
`sql-start-transaction`、`sql-commit-rollback`、`sql-savepoint`、`sql-isolation-level`、
`sql-select-for-update`、`sql-select-for-share`、`sql-deadlock`、`sql-lock-wait-timeout`

**sql-function（11）**
`sql-count`、`sql-aggregate`、`sql-round`、`sql-string`、`sql-date`、`sql-null`、`sql-case`、
`sql-json`、`sql-row-number`、`sql-rank`、`sql-sum-over`

**sql-mysql（11）**
`sql-show-databases`、`sql-show-create-table`、`sql-show-index`、`sql-describe`、
`sql-show-variables`、`sql-show-processlist`、`sql-show-engine-innodb`、`sql-grant`、
`sql-show-engines`、`sql-slow-query`、`sql-optimize-table`

## 4. 内容红线（和注解模块同一标准：不瞎写）

1. **只写真实语法**：字段名、关键字、子句顺序以 MySQL 8.0 官方手册为准；不确定就不写。
2. **示例必须可执行**：在 MySQL 8.0.46 上跑得通。示例里的表名统一用 `users`、`orders`、
   `order_items` 这类通用名；DDL 用 `CREATE TABLE IF NOT EXISTS`，方便重复执行。
3. **版本敏感内容必须核实**：窗口函数、CTE、`FOR SHARE`、`utf8mb4_0900_ai_ci`、
   `mysql_native_password` 等，只写官方文档能直接确认的行为；没原文就写 `null`。
4. **破坏性语句必须写后果**：`DELETE` / `UPDATE` / `TRUNCATE` / `DROP` / `ALTER` 的
   pitfalls 必须说清怎么避免误操作；凡是全表 `UPDATE`/`DELETE` 的示例，必须在 desc 或
   pitfalls 里显式说明这是全表操作、生产先备份/先 SELECT 验证。
5. **安全**：`GRANT` 只演示最小权限；不要写 `GRANT ALL ... TO 'root'@'%'` 这类危险默认值。
6. **语言**：简体中文、大白话、先结论后原理；不要「史上最全」「必考」「吊打」这类营销词。
7. **不跨模块串味**：查询语法不放到运维模块，运维语句不放到查询模块；索引原理不写进事务模块。
8. **每条 2 个以上示例、3 条关键点、至少 1 个真实的坑**；宁少勿假。
9. **docs 必须是具体语句页**（如 `.../en/select.html`），不能是手册首页；一条 404 都算错误。
10. 写完自己跑 `node scripts/validate-sql.mjs`（0 错误）并汇报：文件、条数、模块分布、
    1–2 条你最不确定的点（供核查员重点看）。

## 5. 官方来源白名单（只允许这些域名）

- `dev.mysql.com`（MySQL 8.0 Reference Manual，唯一主来源）
- `dev.mysql.com/doc/refman/8.4/en/...`（仅用于 8.4 差异的 versionNote 佐证）
- `dev.mysql.com/doc/refman/8.0/en/...`（正文 docs 统一用这个）

禁止：CSDN、掘金、知乎、博客园、个人博客、W3School 等二手来源。

## 6. 写作顺序建议（每模块先写 1 条样板，跑校验，再批量写）

1. 读本文件第 3 节，确认自己模块的全部 id。
2. 先写一条最基础的（如 `sql-select` 或 `sql-create-table`），跑校验确认格式。
3. 再按清单补齐；每条都查官方对应页面，示例复制到临时 MySQL（127.0.0.1:3307，root 空密码）执行一遍。
4. 最后跑 `node scripts/validate-sql.mjs`，把 0 错误的输出贴进汇报。