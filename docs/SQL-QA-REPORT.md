# SQL / MySQL 语句速查 — 独立核查报告（task-20）

- 核查对象：`src/data/sql-query.json`（23 条，作者 content-data）、`src/data/sql-ddl.json`（25 条，content-core）、`src/data/sql-mysql.json`（22 条，content-linux-a），共 **70 条 / 7 个模块**。
- 核查时间：2026-11-27（Asia/Shanghai）。
- 核查人：verifier（独立核查，只写 `tools/sql-audit/**` 与本文档，未修改 `src/data` 任何内容）。
- 结论：**pass（可发布）**。自动审计 **0 错误 / 0 存疑**；人工通读 **70/70（100%）**，其中抽样深度核对 28 条（40%，每模块 ≥3 条）。发现 **1 条版本敏感表述需修正（存疑级）** + **6 条措辞/示例建议**，均不阻断发布，已按文件分别发给作者（content-core / content-data / content-linux-a）并在本报告第六节留档；作者修复后复跑 `audit.mjs` 即可核销。

## 一、核查方法与工具

| 手段 | 说明 |
| --- | --- |
| 结构审计 | `tools/sql-audit/audit.mjs`：按 `docs/SQL-SPEC.md` 独立校验 3 文件 schema、70 个 id 清单与模块归属、字段长度、related 引用、docs 白名单、破坏性语句后果提示、GRANT 最小权限、营销词、跨模块污染、抽样 40%。与 Lead 的 `scripts/validate-sql.mjs` 互补（后者做基础 schema，本审计侧重事实与执行）。 |
| 官方链接 | 逐条请求 docs（缓存 `.cache/links.json`，TTL 7 天）。**dev.mysql.com 在本环境对脚本一律 403（反爬，连不存在页面也 403）**，故自动改用 Oracle 官方镜像 `https://docs.oracle.com/cd/E17952_01/mysql-8.0-en/<page>.html` 复核页面存在性；64/64 镜像 200（报告记 `LINK_MIRROR_OK` info）。 |
| 真实执行 | 本机 MySQL **8.0.46**（`127.0.0.1:3307`，root 空密码）。每条 item 前重建干净测试库并灌入演示 schema（users/orders/order_items/products/categories/employees/departments/students/scores/logs/demo_tx），逐条执行全部 `examples[].sql`，10s 超时，记录失败 SQL 与错误码；按语法 / ONLY_FULL_GROUP_BY / 夹具缺表 / 约束 / 权限分类，避免把演示数据缺口误判为内容错误。 |
| DDL 真实性 | fixture 预建了 users/orders/order_items，会让作者的 `CREATE TABLE IF NOT EXISTS users...` 空转；审计器对这类条目执行前先 `DROP TABLE users, orders, order_items`（`FOREIGN_KEY_CHECKS=0`）再跑作者 DDL（本次 1 条命中），确保建表语句本身被真实验证。 |
| 人工核对 | 70 条全部通读（plain/keyPoints/examples/pitfalls/docs/versionNote）；版本敏感说法逐条对照官方手册原文（Online DDL、CREATE TABLE 外键、UNION、INSERT ... ON DUPLICATE、CTE、锁定读、字符集等页）。 |
| 自测 | `tools/sql-audit/selftest.mjs` 20/20 通过：合法夹具 0 错误且示例全部执行成功，故意写错夹具命中 `EXAMPLE_PLACEHOLDER / DESTRUCTIVE_NO_WHERE / GRANT_TOO_BROAD / GRANT_ROOT / DOC_URL_INVALID / EXEC_SYNTAX / EXEC_ONLY_FULL_GROUP_BY` 等预期缺陷。 |

## 二、自动审计结果

复跑命令与最终输出（2026-11-27 13:19）：

```bash
node tools/sql-audit/audit.mjs     # 结构 + 链接 + 真实执行
# 输出：3 文件，70 条；错误 0 / 存疑 0 / 建议 64；抽样 28；结论 pass
#       链接 64 个，200 64；执行 207 条 SQL，通过 207，失败 0
```

| 文件 | 条数 | 模块 | 示例执行 | 结果 |
| --- | --- | --- | --- | --- |
| `src/data/sql-query.json` | 23 | sql-query 14 / sql-dml 9 | 61/61 通过 | 0 错误 |
| `src/data/sql-ddl.json` | 25 | sql-ddl 10 / sql-index 7 / sql-transaction 8 | 77/77 通过 | 0 错误 |
| `src/data/sql-mysql.json` | 22 | sql-function 11 / sql-mysql 11 | 69/69 通过 | 0 错误 |
| **合计** | **70** | 7 模块 | **207/207** | **0 错误 / 0 存疑 / 64 info** |

- 64 条 info 全部是 `LINK_MIRROR_OK`：dev.mysql.com 反爬 403 → Oracle 官方镜像 200，属环境说明，不是内容问题。
- 链接去重后 64 个（70 条共 1–2 个 docs/条），全部经镜像验证为真实页面；无 404。
- 执行覆盖：每条示例均单独执行，失败即记错误码；`--skip-links` / `--skip-exec` 仅用于离线快速回归。

## 三、人工抽查覆盖

- **通读 70/70（100%）**；按 `--sample-ratio 0.4`（每模块至少 3 条）确定性抽样 **28 条（40%）** 做逐字段深度核对，并在抽样之外对 12 条版本敏感/高风险条目做专项核对（见第五节）。
- 抽样分布：sql-query 6、sql-dml 4、sql-ddl 4、sql-index 3、sql-transaction 3、sql-function 4、sql-mysql 4。

| 模块 | 条数 | 深度核对 id（抽样 ∪ 专项） |
| --- | --- | --- |
| sql-query | 14 | select、where、order-by、inner-join、union、subquery、cte、recursive-cte、left-join、group-by、having、limit、distinct、exists |
| sql-dml | 9 | insert、replace、truncate、insert-select、delete、update、delete-join、upsert、insert-ignore |
| sql-ddl | 10 | create-view、primary-key、foreign-key、drop-table、alter-table、create-table、constraints、data-types、charset-collation、create-database |
| sql-index | 7 | prefix-index、explain、index-not-used、create-index、composite-index、covering-index、index-hint |
| sql-transaction | 8 | commit-rollback、deadlock、select-for-update、start-transaction、savepoint、isolation-level、select-for-share、lock-wait-timeout |
| sql-function | 11 | rank、round、null、date、count、aggregate、string、case、json、row-number、sum-over |
| sql-mysql | 11 | describe、grant、show-engine-innodb、show-create-table、show-databases、show-index、show-variables、show-processlist、show-engines、slow-query、optimize-table |

## 四、错误清单

**无（0 条）**。207/207 示例在 MySQL 8.0.46 真实执行通过；未发现编造语法/函数/系统表/列名，未发现 docs 404、id 缺失、模块错位、跨模块搬运。

## 五、版本敏感说法专项核对（lead 指定）

| 说法（data 中的原文） | 官方依据 | 结论 |
| --- | --- | --- |
| ON DUPLICATE KEY UPDATE 的 `VALUES()` 自 8.0.20 起弃用，建议行别名 `VALUES (...) AS new` | `insert-on-duplicate.html`：“The use of VALUES() ... is deprecated beginning with MySQL 8.0.20” | ✅ 正确 |
| CTE 8.0.14 之前不能引用外层查询列，8.0.14 解除 | `with.html`：“Like derived tables, a CTE cannot contain outer references prior to MySQL 8.0.14 ... lifted in MySQL 8.0.14” | ✅ 正确 |
| CHECK 约束 8.0.16 起才真正执行 | `create-table-constraints` / 8.0.16 手册 | ✅ 正确 |
| FOREIGN KEY 后的 index_name 自 8.0.16 起忽略、约束名自动生成 | `create-table-foreign-keys.html`：“In MySQL 8.0.16 and higher, the FOREIGN KEY index_name is ignored” | ✅ 正确（“约束名自动生成”指未写 CONSTRAINT symbol 时由 InnoDB 生成，语义成立） |
| SELECT … FOR SHARE 自 8.0.22 起只需 SELECT 权限 | `innodb-locking-reads.html`：“Prior to MySQL 8.0.22 … SELECT and at least one of DELETE, LOCK TABLES, or UPDATE … From MySQL 8.0.22, only the SELECT privilege is required” | ✅ 正确 |
| INT(11) 显示宽度自 8.0.17 起废弃 | 8.0.17 手册 `numeric-type-syntax` | ✅ 正确 |
| utf8 是 utf8mb3 别名，只能存 3 字节 | `charset.html`：“utf8 is an alias for utf8mb3” | ✅ 正确 |
| 8.0 默认字符集 utf8mb4、默认排序规则 utf8mb4_0900_ai_ci | `charset.html`：“The default MySQL server character set and collation are utf8mb4 and utf8mb4_0900_ai_ci” | ✅ 正确 |
| 8.0.20 引入 INDEX / NO_INDEX / JOIN_INDEX 优化器 hint | `optimizer-hints.html`：INDEX/NO_INDEX 为 JOIN_INDEX+GROUP_INDEX+ORDER_INDEX 组合（Added in 8.0.20），JOIN_INDEX “Added in MySQL 8.0.20” | ✅ 正确 |
| 窗口函数 MySQL 8.0 起支持（手册 14.20 节），5.7 无 OVER | `window-functions.html`（8.0 手册 14.20） | ✅ 正确（表述措辞见第六节建议 6） |
| ALTER TABLE 删列“通常要重建表” | `innodb-online-ddl-operations.html`：Dropping a column 的 Instant=Yes*，8.0.29 起 INSTANT 为删列默认算法 | ❌ **不准确**，见第六节存疑第 1 条 |
| caching_sha2_password | data 中未出现相关说法 | — 未涉及，无风险 |

## 六、存疑 / 建议清单（不影响发布）

### 存疑（1 条，建议修）

1. **`src/data/sql-ddl.json` / `sql-alter-table`（content-core）**
   - 问题：keyPoint「INSTANT 只改元数据，例如在表尾加列；改列类型、删列通常要重建表」，plain「删列、改类型这类操作仍可能拷整张表」——对目标版本 8.0.46 不准确。
   - 证据：MySQL 8.0 手册 Online DDL Operations（https://dev.mysql.com/doc/refman/8.0/en/innodb-online-ddl-operations.html ，本环境镜像 https://docs.oracle.com/cd/E17952_01/mysql-8.0-en/innodb-online-ddl-operations.html ）：Column Operations 表中 **Dropping a column 的 Instant = Yes\***；正文「Dropping a column ... ALGORITHM=INSTANT; **INSTANT is the default algorithm as of MySQL 8.0.29**」；限制：删列不能与其它不支持 INSTANT 的 ALTER 动作合并、函数索引列不能 INSTANT 删。
   - 建议改法：keyPoint 改为「8.0.29 起删列默认走 INSTANT；改列类型仍会重建/INPLACE」；plain 去掉“删列…仍可能拷整张表”的绝对说法；加 versionNote 说明 8.0.29 前后差异。

### 建议（6 条，措辞/示例优化）

| # | 文件 / id | 问题 | 建议改法 |
| --- | --- | --- | --- |
| 1 | `sql-query.json` / `sql-union` | keyPoint「类型按第一列结果做兼容转换」不准确：列名取第一个 SELECT，结果类型由各分支同位置列共同决定、需兼容 | 改为「列名取第一个 SELECT；对应位置列类型需兼容，由各分支共同决定」 |
| 2 | `sql-query.json` / `sql-group-by`、`sql-having` | 把 ONLY_FULL_GROUP_BY 称为「严格模式」不准确（它是 sql_mode 独立标志，8.0 默认开启；严格模式指 STRICT_TRANS_TABLES） | 「默认 sql_mode 含 ONLY_FULL_GROUP_BY，分组列/聚合检查不通过会报错」 |
| 3 | `sql-query.json` / `sql-insert-ignore` | keyPoints 第 1、2 条重复（都在列举可降级为警告的错误） | 合并为一条，保留“重复键/转换失败/NULL 插非空降级为警告；语法与权限错误仍报错” |
| 4 | `sql-mysql.json` / `sql-grant` | 示例 `GRANT SELECT ON users`、`REVOKE SELECT ON users` 省略库名，独立执行会 1046 No database selected（只有已 USE 某库时才成立） | 写成 `ON demo.users`，或 desc 注明「先 USE 目标库」 |
| 5 | `sql-mysql.json` / `sql-show-create-table` | 示例[2] `SHOW CREATE DATABASE mysql` 与该条 docs（show-create-table.html）不对应（SHOW CREATE DATABASE 有独立官方页），与“看建表语句”主题略偏 | 换成 `SHOW CREATE TABLE orders;`，或为该示例补 `show-create-database.html` 链接 |
| 6 | `sql-mysql.json` / `sql-row-number` | versionNote「窗口函数由 MySQL 8.0 手册第 14.20 节提供」表述别扭 | 「MySQL 8.0 起支持窗口函数（官方手册 14.20 节 Window Functions），5.7 及更早无 OVER 语法」 |

> 以上 1 条存疑 + 6 条建议已分别发给 content-core / content-data / content-linux-a（并汇总 lead）。均在 release 前可修、不阻断发布。

## 七、局限

- **dev.mysql.com 反爬**：本环境对该域名的脚本请求一律 403（不存在页面同样 403），链接与原文核对改用 Oracle 官方文档镜像（内容同源）；镜像可能滞后于 dev 站点，个别“是否 404”判断以镜像为准。
- 执行验证基于本机 **MySQL 8.0.46** 单元实例；8.4 差异（如部分默认值/弃用行为）未实测，data 的 8.4 说法仅以官方文档为准。
- 演示数据为审计器自建 schema（users/orders/order_items 等），作者示例依赖的列/索引已按示例补齐（qty、profile JSON、idx_orders_user_status、demo_tx 等）；若作者示例依赖未在 fixture 中出现的业务对象，会以 `EXEC_FIXTURE_DEPENDENCY` 警告提示人工确认（本次 0 条）。
- 语义类判断（“是否容易误导”“措辞是否准确”）为主观评估，报告已给出官方依据；未覆盖浏览器端页面渲染与交互（属 UI 走查范围）。
- SQL 的“性能/执行计划”类结论以官方文档与本地 EXPLAIN 输出为据，未在生产数据规模上压测。

## 八、复跑命令

```bash
# 1) 工具自测（无需 MySQL/网络）
node tools/sql-audit/selftest.mjs

# 2) 全量审计（结构 + 链接 + 真实执行；需要 127.0.0.1:3307 的 MySQL 8.0.46）
node tools/sql-audit/audit.mjs

# 3) 离线快速回归（不联网、不执行 SQL）
node tools/sql-audit/audit.mjs --skip-links --skip-exec

# 4) 链接强制重抓（默认缓存 7 天）
node tools/sql-audit/audit.mjs --refresh-links
```

- 报告产物：`tools/sql-audit/report.json`（机器可读，含 207 条执行明细、64 条链接、抽样清单）。
- 依赖：Node ≥ 18（本机 v20.19.0）、MySQL 客户端 `mysql` 在 PATH（本机 `/c/Program Files/MySQL/MySQL Server 8.0/bin/mysql`）。环境变量可覆盖连接：`SQL_AUDIT_HOST/SQL_AUDIT_PORT/SQL_AUDIT_USER`。

## 九、结论

- 结构、id 清单、模块归属、docs 白名单全部合规；破坏性语句均有后果提示；GRANT 示例为最小权限；未发现营销话术与跨模块串味。
- 207/207 示例可在 MySQL 8.0.46 直接执行；64/64 官方文档链接真实存在（经 Oracle 镜像）；版本敏感说法除 `sql-alter-table` 一条外全部与官方原文一致。
- **总体：pass（可发布）**。建议作者修掉 1 条存疑与 6 条建议后，由 verifier 复跑 `node tools/sql-audit/audit.mjs` 做最终核销。

## 十、复跑核销（2026-11-27 13:20）

三位作者修复完成后，用 `node tools/sql-audit/audit.mjs --skip-links` 复跑（数据为 13:15 后的定稿版本），结果：

```
SQL 审计：3 文件，70 条；错误 0 / 存疑 0 / 建议 0；抽样 28；结论 pass
执行：207 条 SQL，通过 207，失败 0（DDL 影子 1 条已真实执行）
```

**核销明细（1 条存疑 + 6 条建议全部关闭）**：

| 原编号 | 文件 / id | 作者处理 | 复核结论 |
| --- | --- | --- | --- |
| 存疑 1 | `sql-ddl.json` / `sql-alter-table` | keyPoint 改为「加列自 8.0.12、删列自 8.0.29 起默认走 INSTANT；改列类型仍会重建整张表」，plain 同步去绝对化，新增 versionNote（INSTANT 限制：非 ROW_FORMAT=COMPRESSED、无 FULLTEXT 索引、不能与非 INSTANT 动作合并） | ✅ 与官方 Online DDL 页一致（“INSTANT is the default algorithm as of MySQL 8.0.29”；“Columns cannot be added/dropped from tables that use ROW_FORMAT=COMPRESSED, tables with a FULLTEXT index”） |
| 建议 1 | `sql-query.json` / `sql-union` | keyPoint 改为「列名取第一个 SELECT；对应位置列类型需兼容，由各分支共同决定」 | ✅ 表述准确 |
| 建议 2 | `sql-query.json` / `sql-group-by`、`sql-having` | 不再称「严格模式」，改为「默认 sql_mode 含 ONLY_FULL_GROUP_BY，未聚合列会报错」 | ✅ 表述准确 |
| 建议 3 | `sql-query.json` / `sql-insert-ignore` | 原 1、2 条合并为「只忽略部分错误：重复键、超长/非法值、外键失败降级为警告；语法与权限错误仍报错」 | ✅ keyPoints 3 条，符合 3–5 规范 |
| 建议 4 | `sql-mysql.json` / `sql-grant` | 示例 desc 注明「在已 USE 的库下」，keyPoints 补「写 ON 库.表 可跨库授权，不写库名依赖当前 USE」 | ✅ 歧义已消除（保留简写示例，语义已说明） |
| 建议 5 | `sql-mysql.json` / `sql-show-create-table` | 示例[2] 改为 `SHOW CREATE TABLE orders` | ✅ 与 docs 页、主题一致 |
| 建议 6 | `sql-mysql.json` / `sql-row-number`、`sql-rank`、`sql-sum-over` | versionNote 统一为「MySQL 8.0 起支持窗口函数（官方手册第 14.20 节 Window Functions），5.7 及更早没有 OVER 语法」 | ✅ 表述准确 |

复跑未发现新增问题；报告二至九节与本节结论一致，task-20 可标记 completed。