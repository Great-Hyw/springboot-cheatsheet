
===== sql-select | sql-query | SELECT | 入门 =====
TAGLINE: 查询的入口，先写列再写表
PLAIN: SELECT 是所有查询的入口：先写要取的列，再用 FROM 指定表，最后用 WHERE、ORDER BY、LIMIT 收窄结果。日常九成读操作都是它加几个子句，写 SQL 先从这一条练熟。
SYNTAX: SELECT <列名>, ...
FROM <表名>
[WHERE <条件>]
[ORDER BY <列名> [ASC|DESC]]
[LIMIT <行数>];
KEYPOINTS:
  - SELECT * 会取全部列，线上查询只取需要的列，减少 IO 和网络传输。
  - WHERE 在分组前过滤行，HAVING 在分组后过滤分组，两者不要混用。
  - SELECT 后面可以用 AS 起别名，ORDER BY、GROUP BY、HAVING 能引用别名，WHERE 不能。
  - 没有 FROM 也能查，比如 SELECT NOW()、SELECT 1，用来测试表达式。
EXAMPLES:
  [1] 查指定列
      SELECT id, name, email FROM users;
  [2] 按注册时间倒序取最近 3 个
      SELECT id, name, created_at FROM users ORDER BY created_at DESC LIMIT 3;
  [3] 按城市过滤
      SELECT id, name, city FROM users WHERE city = '上海';
PITFALLS:
  - SELECT * 遇到表结构变更时容易把大字段带出来，接口里最好显式列名。
  - LIMIT 不配 ORDER BY 时返回顺序不保证，分页必须显式排序。
DOCS: MySQL 8.0 手册：SELECT 语句 <https://dev.mysql.com/doc/refman/8.0/en/select.html>
TAGS: 查询,select,基础

===== sql-where | sql-query | WHERE | 入门 =====
TAGLINE: 先过滤行，再做后续处理
PLAIN: WHERE 决定哪些行参与后面的分组和排序：写一个返回真假的表达式，只有为真的行留下。等值、范围、模糊匹配、IS NULL、IN 都可以组合，是写查询时最常用的过滤手段。
SYNTAX: WHERE <条件表达式>
[AND <条件表达式>]
[OR <条件表达式>]
KEYPOINTS:
  - 字符串和日期要加引号，数字不要加；类型不一致时 MySQL 会隐式转换，索引可能失效。
  - 判断空值只能用 IS NULL / IS NOT NULL，= NULL 永远不成立。
  - AND 优先级高于 OR，混用时用括号把逻辑分组写清楚。
  - 在列上套函数（如 DATE(created_at) = ...）通常用不上索引，尽量把函数放到值一侧。
EXAMPLES:
  [1] 按年龄过滤
      SELECT id, name, age FROM users WHERE age >= 18;
  [2] 多条件组合
      SELECT id, name FROM users WHERE city = '上海' AND status = 'active';
  [3] 时间范围过滤
      SELECT id, name, created_at FROM users WHERE created_at >= '2025-03-01 00:00:00';
  [4] 空值判断
      SELECT id, name FROM users WHERE age IS NULL;
PITFALLS:
  - WHERE age = NULL 不会返回任何行，空值必须用 IS NULL 判断。
  - 字符串列和数字比较会触发隐式转换，既可能查错也可能让索引失效。
  - OR 条件里只要有一侧没走索引，整体可能变成全表扫描。
DOCS: MySQL 8.0 手册：SELECT 语句（WHERE 子句） <https://dev.mysql.com/doc/refman/8.0/en/select.html>
TAGS: 过滤,条件,where

===== sql-order-by | sql-query | ORDER BY | 入门 =====
TAGLINE: 按指定列给结果排序
PLAIN: ORDER BY 决定结果集的顺序，可以按多列排、每列单独指定升序或降序。它不影响返回哪些行，只影响先后；分页、取最新几条、榜单类查询都靠它收尾。
SYNTAX: ORDER BY <列名或表达式> [ASC|DESC], ...
KEYPOINTS:
  - ASC 是默认值，DESC 才是倒序；多列排序时前一个值相同才看后一个。
  - 升序时 NULL 排在最前，降序时排在最后，需要时用 IS NULL 显式控制。
  - 可以按 SELECT 里的别名或列序号排序，但序号可读性差，改列顺序容易出错。
  - 排序字段有索引且顺序匹配时能省掉 filesort，否则会把结果放进临时表再排。
EXAMPLES:
  [1] 按创建时间倒序
      SELECT id, name, created_at FROM users ORDER BY created_at DESC;
  [2] 多列排序
      SELECT id, name, age FROM users ORDER BY age DESC, id ASC;
  [3] 按别名排序
      SELECT id, name, age + 1 AS next_age FROM users ORDER BY next_age DESC;
PITFALLS:
  - ORDER BY 的列没有索引、结果又大时会产生 filesort，内存不够会落到磁盘，明显变慢。
  - 用列序号排序（ORDER BY 2）在改 SELECT 列顺序后含义会变，线上不要用。
DOCS: MySQL 8.0 手册：SELECT 语句（ORDER BY 子句） <https://dev.mysql.com/doc/refman/8.0/en/select.html>
TAGS: 排序,order by

===== sql-limit | sql-query | LIMIT | 入门 =====
TAGLINE: 只取前几行，控制结果条数
PLAIN: LIMIT 把结果截断到指定行数，配上偏移量就能做分页：LIMIT 20, 10 表示跳过 20 行再取 10 行。它作用在排序和过滤之后，所以分页查询必须同时写 ORDER BY。
SYNTAX: LIMIT [<偏移量>,] <行数>
LIMIT <行数> OFFSET <偏移量>
KEYPOINTS:
  - LIMIT n 只取 n 行；LIMIT m, n 表示跳过 m 行取 n 行，等价于 LIMIT n OFFSET m。
  - 不带 ORDER BY 的 LIMIT 返回顺序不保证，分页结果会跳动。
  - 偏移量越大越慢，MySQL 要扫掉前面所有行；深分页改成记住上一页最后一条的 id 再往后查。
  - LIMIT 的参数必须是常量，预处理语句里用 ?、存储过程里用局部变量是例外。
EXAMPLES:
  [1] 取最早注册的 3 个用户
      SELECT id, name FROM users ORDER BY id LIMIT 3;
  [2] 跳 2 条再取 3 条（分页第 2 页）
      SELECT id, name FROM users ORDER BY id LIMIT 2, 3;
  [3] 取最新一条
      SELECT id, name, created_at FROM users ORDER BY created_at DESC LIMIT 1;
PITFALLS:
  - 大偏移量分页（LIMIT 100000, 20）会越翻越慢，应改用游标式的 WHERE id 条件。
  - LIMIT 少了 ORDER BY，两次执行顺序可能不同，分页会重复或漏行。
DOCS: MySQL 8.0 手册：SELECT 语句（LIMIT 子句） <https://dev.mysql.com/doc/refman/8.0/en/select.html>
TAGS: 分页,limit

===== sql-distinct | sql-query | SELECT DISTINCT | 入门 =====
TAGLINE: 结果去重，按整行比较
PLAIN: DISTINCT 紧跟在 SELECT 后面，把结果里重复的整行去掉。它作用在你选出的所有列上，不是只作用于第一列；只想要某一列的唯一值时，SELECT DISTINCT 那一列即可。
SYNTAX: SELECT DISTINCT <列名>, ...
FROM <表名>
[WHERE <条件>];
KEYPOINTS:
  - DISTINCT 比较的是 SELECT 选出的整行，选多列时只有组合完全重复才会去掉。
  - 统计不同值个数用 COUNT(DISTINCT 列)，和 COUNT(*) 含义不同。
  - DISTINCT 通常要建临时表或排序去重，结果集大时比 GROUP BY 更贵。
  - DISTINCT 和 ORDER BY 一起用时，排序的列必须出现在 SELECT 列表里，否则报错。
EXAMPLES:
  [1] 有哪些城市
      SELECT DISTINCT city FROM users;
  [2] 订单出现过哪些状态
      SELECT DISTINCT status FROM orders;
  [3] 城市与状态的组合去重
      SELECT DISTINCT city, status FROM users;
PITFALLS:
  - 以为 DISTINCT 只作用于第一列，选多列时结果和预期不一样。
  - DISTINCT + ORDER BY 非选择列会直接报错（ORDER BY 的列不在 SELECT 列表）。
DOCS: MySQL 8.0 手册：SELECT 语句（DISTINCT） <https://dev.mysql.com/doc/refman/8.0/en/select.html>
TAGS: 去重,distinct

===== sql-group-by | sql-query | GROUP BY | 入门 =====
TAGLINE: 按列分组再做聚合统计
PLAIN: GROUP BY 把相同值的行分成一组，每组算一个聚合结果，常和 COUNT、SUM、AVG 一起用。分组之后 SELECT 只能选分组列和聚合函数，否则默认的严格模式会直接报错。
SYNTAX: GROUP BY <列名>, ...
[HAVING <分组条件>]
KEYPOINTS:
  - 分组后 SELECT 列表里只能是分组列或聚合函数，MySQL 默认开启 ONLY_FULL_GROUP_BY 会强制检查。
  - WHERE 在分组前筛行，HAVING 在分组后筛分组，过滤行优先用 WHERE。
  - GROUP BY 的列如果有索引，可能直接利用索引顺序；没有就建临时表再分组。
  - NULL 值会被当成同一组统计，和普通值一样计数。
EXAMPLES:
  [1] 每个城市有多少用户
      SELECT city, COUNT(*) AS user_cnt FROM users GROUP BY city;
  [2] 每种订单状态多少单
      SELECT status, COUNT(*) AS order_cnt FROM orders GROUP BY status ORDER BY order_cnt DESC;
  [3] 每个用户的下单总额
      SELECT user_id, SUM(amount) AS total FROM orders GROUP BY user_id;
PITFALLS:
  - SELECT 里写了没分组的普通列（如 name），ONLY_FULL_GROUP_BY 下直接报错。
  - 把本该 WHERE 的行过滤写成 HAVING，会先分组再过滤，白白多算一遍。
  - GROUP BY 的列上套函数（如 DATE(created_at)）会让索引失效。
DOCS: MySQL 8.0 手册：MySQL 对 GROUP BY 的处理 <https://dev.mysql.com/doc/refman/8.0/en/group-by-handling.html>
TAGS: 分组,聚合,group by

===== sql-having | sql-query | HAVING | 入门 =====
TAGLINE: 分组之后再筛掉整组
PLAIN: HAVING 在 GROUP BY 之后过滤分组，条件里可以写 COUNT、SUM 这类聚合值。它和 WHERE 的分工是：WHERE 筛行、HAVING 筛组；能放进 WHERE 的条件就别放到 HAVING 里。
SYNTAX: HAVING <聚合或分组条件>
KEYPOINTS:
  - HAVING 只能用分组列、聚合函数或它们的别名，普通未聚合列在严格模式下会报错。
  - 没有 GROUP BY 时整张表被当成一个分组，HAVING 就等价于对聚合结果做一次判断。
  - HAVING 在 SELECT 之后执行，所以能用 SELECT 里的聚合别名。
  - HAVING 过滤发生在分组之后，被筛掉的分组仍然参与过聚合计算。
EXAMPLES:
  [1] 用户数达到 2 的城市
      SELECT city, COUNT(*) AS user_cnt FROM users GROUP BY city HAVING user_cnt >= 2;
  [2] 下单总额达到 300 的用户
      SELECT user_id, SUM(amount) AS total FROM orders GROUP BY user_id HAVING SUM(amount) >= 300;
  [3] 整体统计并过滤
      SELECT COUNT(*) AS user_cnt FROM users HAVING COUNT(*) >= 5;
PITFALLS:
  - 把行过滤写成 HAVING 会导致先分组再筛，比 WHERE 慢很多。
  - HAVING 里用未聚合又未分组的列，ONLY_FULL_GROUP_BY 下直接报错。
DOCS: MySQL 8.0 手册：SELECT 语句（HAVING 子句） <https://dev.mysql.com/doc/refman/8.0/en/select.html>
TAGS: 分组过滤,having

===== sql-inner-join | sql-query | INNER JOIN | 进阶 =====
TAGLINE: 只留两边都匹配上的行
PLAIN: INNER JOIN 按连接条件把两张表拼起来，只保留两张表都能匹配到的行。它是默认 JOIN 类型，写清楚 ON 条件、连接列类型一致，才能走索引；漏写 ON 会变成笛卡尔积。
SYNTAX: INNER JOIN <表2> ON <连接条件>
[INNER JOIN <表3> ON <连接条件>]
KEYPOINTS:
  - INNER JOIN 与 CROSS JOIN 在 MySQL 里可以互换写，但语义不同，别靠互换省 ON 条件。
  - 多表连接时先写的表不一定先查，执行顺序由优化器根据统计信息决定。
  - 连接列类型、字符集、排序规则一致才能用上索引，不一致会做隐式转换。
  - 需要保留左表全部行时用 LEFT JOIN，不能用 INNER JOIN 再加条件补救。
EXAMPLES:
  [1] 用户和订单内连接
      SELECT u.id, u.name, o.id AS order_id, o.amount FROM users u INNER JOIN orders o ON o.user_id = u.id;
  [2] 三表连接并过滤已支付订单
      SELECT o.id, u.name, oi.product_name, oi.qty FROM orders o INNER JOIN users u ON u.id = o.user_id INNER JOIN order_items oi ON oi.order_id = o.id WHERE o.status = 'paid';
PITFALLS:
  - 忘写 ON 条件会变成笛卡尔积，两张千行表直接变百万行。
  - 连接列一个是 INT 一个是 BIGINT 或字符集不同，索引可能用不上。
DOCS: MySQL 8.0 手册：JOIN 子句 <https://dev.mysql.com/doc/refman/8.0/en/join.html>
TAGS: 连接,join

===== sql-left-join | sql-query | LEFT JOIN | 进阶 =====
TAGLINE: 保留左表全部行，右表补空
PLAIN: LEFT JOIN 以左表为准，右表没有匹配的行也会保留，缺失的列补 NULL。查「没有下单的用户」「每个用户的订单数」这类问题时要用它；把右表的过滤条件放错位置会退化成内连接。
SYNTAX: LEFT [OUTER] JOIN <表2> ON <连接条件>
KEYPOINTS:
  - 左表每行至少出现一次，右表匹配不到时右表列全部为 NULL。
  - 统计右表行数要用 COUNT(右表列)，COUNT(*) 会把补空行也算成 1。
  - 右表的过滤条件放在 ON 里，left join 语义才保留；放到 WHERE 里会过滤掉补空行。
  - 判断右表没匹配用 WHERE 右表主键 IS NULL，这是标准的反连接写法。
EXAMPLES:
  [1] 用户及其订单，无订单也保留
      SELECT u.id, u.name, o.id AS order_id FROM users u LEFT JOIN orders o ON o.user_id = u.id;
  [2] 找出没下过单的用户
      SELECT u.id, u.name FROM users u LEFT JOIN orders o ON o.user_id = u.id WHERE o.id IS NULL;
  [3] 每个城市的用户数和订单数
      SELECT u.city, COUNT(DISTINCT u.id) AS user_cnt, COUNT(o.id) AS order_cnt FROM users u LEFT JOIN orders o ON o.user_id = u.id GROUP BY u.city;
PITFALLS:
  - 把右表条件写进 WHERE（如 o.status = 'paid'）会丢掉没有订单的用户，应挪到 ON。
  - 用 COUNT(*) 统计右表行数会把补 NULL 的行算进去，结果偏大。
DOCS: MySQL 8.0 手册：JOIN 子句（外连接） <https://dev.mysql.com/doc/refman/8.0/en/join.html>
TAGS: 连接,left join,反连接

===== sql-union | sql-query | UNION | 进阶 =====
TAGLINE: 把多个查询结果竖着拼起来
PLAIN: UNION 把两条或多条 SELECT 的结果上下拼成一个结果集，列数要一致，列名以第一个 SELECT 为准。默认会去掉重复行，UNION ALL 保留全部行、不排序，性能更好。
SYNTAX: UNION [ALL | DISTINCT]
SELECT ...
KEYPOINTS:
  - UNION 默认去重（相当于 UNION DISTINCT），UNION ALL 不去重、开销小。
  - 参与合并的每条 SELECT 列数必须相同，类型按第一列结果做兼容转换。
  - 整条 UNION 的 ORDER BY 和 LIMIT 写在最后，只作用于合并后的结果。
  - 单条 SELECT 想先排序再合并，必须用括号包起来，否则语法报错。
EXAMPLES:
  [1] 上海用户与活跃用户合并去重
      SELECT id, name FROM users WHERE city = '上海' UNION SELECT id, name FROM users WHERE status = 'active';
  [2] 两张表分别计数后合并
      SELECT 'users' AS tbl, COUNT(*) AS cnt FROM users UNION ALL SELECT 'orders', COUNT(*) FROM orders;
  [3] 合并后统一排序
      SELECT id, name FROM users WHERE city = '上海' UNION ALL SELECT id, name FROM users WHERE city = '深圳' ORDER BY name;
PITFALLS:
  - 以为 UNION ALL 会去重，结果重复行被带进统计。
  - 两条 SELECT 列数不一致会直接报错，加列时要同步改两边。
  - 大结果集用 UNION 去重要建临时表排序，内存不够会落盘。
DOCS: MySQL 8.0 手册：UNION 子句 <https://dev.mysql.com/doc/refman/8.0/en/union.html>
TAGS: 合并,union

===== sql-subquery | sql-query | SUBQUERY | 进阶 =====
TAGLINE: 在查询里再套一条查询
PLAIN: 子查询是写在括号里的另一条 SELECT，可以出现在 WHERE、FROM、SELECT 列表里。按返回形态分标量、列、行、表子查询，不同位置对返回行数要求不同；能改写成 JOIN 的，优先 JOIN。
SYNTAX: SUBQUERY（子查询）的常见位置：
WHERE <列> IN (SELECT <列> FROM <表> WHERE <条件>)
WHERE <列> = (SELECT <聚合> FROM <表>)
FROM (SELECT ...) AS <派生表别名>
KEYPOINTS:
  - 标量子查询必须返回一行一列，返回多行会报错；IN 子查询返回一列多行。
  - 相关子查询对外层每一行执行一次，外层结果大时会很慢。
  - FROM 里的子查询叫派生表，必须起别名，MySQL 会先物化或合并它。
  - 很多时候 IN 子查询会被优化器改写成半连接，执行计划不一定比 JOIN 差。
EXAMPLES:
  [1] 下单金额达到 300 的用户
      SELECT id, name FROM users WHERE id IN (SELECT user_id FROM orders WHERE amount >= 300);
  [2] 高于平均金额的订单
      SELECT id, amount FROM orders WHERE amount >= (SELECT AVG(amount) FROM orders);
  [3] 每个用户的订单数（标量子查询）
      SELECT u.id, u.name, (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS order_cnt FROM users u;
PITFALLS:
  - 标量子查询返回多行会报错，别拿可能多结果的查询当单值用。
  - NOT IN 的子查询只要有 NULL，条件就不成立，一行都查不到；改用 NOT EXISTS。
  - 相关子查询在外层结果大时相当于逐行执行，注意执行次数。
DOCS: MySQL 8.0 手册：子查询 <https://dev.mysql.com/doc/refman/8.0/en/subqueries.html>
TAGS: 子查询,subquery

===== sql-exists | sql-query | EXISTS | 进阶 =====
TAGLINE: 只判断子查询有没有结果
PLAIN: EXISTS 用来判断括号里的子查询是否返回至少一行：有就为真，没就为假，它不关心返回了什么。写成相关子查询时，外层每行只探测到第一行匹配就停，判断存在性通常比 IN 更省。
SYNTAX: EXISTS (SELECT 1 FROM <表> WHERE <关联条件>)
NOT EXISTS (SELECT 1 FROM <表> WHERE <关联条件>)
KEYPOINTS:
  - EXISTS 只看子查询有没有行，SELECT 后面写 1 或 * 都一样，MySQL 会忽略列表。
  - 相关 EXISTS 命中第一行就返回，适合判断存在、去重、筛选有/无关联数据。
  - NOT EXISTS 对 NULL 安全，不会触发 NOT IN 那种子查询含 NULL 全不成立的问题。
  - 8.0 优化器可能把 IN 子查询改写成半连接，EXISTS 和 IN 的性能要实际看执行计划。
EXAMPLES:
  [1] 有金额 300 以上订单的用户
      SELECT u.id, u.name FROM users u WHERE EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id AND o.amount >= 300);
  [2] 没有下过单的用户
      SELECT u.id, u.name FROM users u WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id);
PITFALLS:
  - 以为 EXISTS 会返回子查询的数据，实际只返回布尔判断结果。
  - NOT IN 遇到子查询里的 NULL 会一行都不返回，等价场景优先 NOT EXISTS。
DOCS: MySQL 8.0 手册：EXISTS 与 NOT EXISTS 子查询 <https://dev.mysql.com/doc/refman/8.0/en/exists-and-not-exists-subqueries.html>
TAGS: 存在判断,exists

===== sql-cte | sql-query | WITH | 进阶 =====
TAGLINE: 给子查询起名，先定义后使用
PLAIN: WITH 定义公共表表达式（CTE），相当于给一段子查询起个名字，再在主查询里多次引用。它只在当前这一条语句里有效，能把多层嵌套拆成可读的分段，但不会自动落成临时表。
SYNTAX: WITH <cte名> AS (
    SELECT ...
)
SELECT ... FROM <cte名>;
KEYPOINTS:
  - CTE 的生命周期只在当前语句内，语句结束就没了，不能跨语句复用。
  - 一条语句可以定义多个 CTE，用逗号分隔，后面的 CTE 能引用前面的。
  - CTE 不保证物化，优化器可能合并进主查询，执行次数与写法有关。
  - WITH 也可以出现在 UPDATE、DELETE 前面，MySQL 8.0 支持。
EXAMPLES:
  [1] 先用 CTE 取出已支付订单再汇总
      WITH paid_orders AS (SELECT id, user_id, amount FROM orders WHERE status = 'paid') SELECT user_id, SUM(amount) AS total FROM paid_orders GROUP BY user_id;
  [2] 多步聚合：用户数达 2 的城市
      WITH city_cnt AS (SELECT city, COUNT(*) AS cnt FROM users GROUP BY city) SELECT city, cnt FROM city_cnt WHERE cnt >= 2;
PITFALLS:
  - 以为 CTE 会被缓存成临时表，同一 CTE 被引用两次可能真的执行两次。
  - CTE 只在当前语句有效，下一条语句直接引用会报错。
DOCS: MySQL 8.0 手册：WITH（公共表表达式） <https://dev.mysql.com/doc/refman/8.0/en/with.html>
TAGS: CTE,with

===== sql-recursive-cte | sql-query | WITH RECURSIVE | 进阶 =====
TAGLINE: 自己引用自己，适合层级和序列
PLAIN: 递归 CTE 用 WITH RECURSIVE 定义：先写初始查询，再用 UNION ALL 接一段引用自身的查询，反复执行到没有新行为止。生成连续日期、数字序列、组织树、父子层级时特别顺手。
SYNTAX: WITH RECURSIVE <cte名> AS (
    <初始查询>
    UNION ALL
    <引用 cte名 的递归查询>
)
SELECT ... FROM <cte名>;
KEYPOINTS:
  - 必须写 RECURSIVE 关键字，递归部分通过 UNION ALL 引用 CTE 自己的名字。
  - 默认递归深度上限由 cte_max_recursion_depth 控制，值为 1000，超过会报错。
  - 递归查询必须有终止条件，否则靠深度上限兜底，最后报错结束。
  - CTE 的列类型由第一段初始查询决定，后面拼接的字符串太长会被截断。
EXAMPLES:
  [1] 生成 1 到 5 的数字序列
      WITH RECURSIVE seq AS (SELECT 1 AS n UNION ALL SELECT n + 1 FROM seq WHERE n <= 4) SELECT n FROM seq;
  [2] 1 到 5 递归求和
      WITH RECURSIVE seq AS (SELECT 1 AS n UNION ALL SELECT n + 1 FROM seq WHERE n <= 4) SELECT SUM(n) AS total FROM seq;
  [3] 递归拼接字符串
      WITH RECURSIVE seq AS (SELECT 1 AS n, CAST('a' AS CHAR(20)) AS s UNION ALL SELECT n + 1, CONCAT(s, 'a') FROM seq WHERE n <= 3) SELECT n, s FROM seq;
PITFALLS:
  - 漏写递归终止条件会一直递归，直到撞上 cte_max_recursion_depth 报错。
  - 列类型由第一个 SELECT 决定，拼接字符串没 CAST 到足够长度会被静默截断。
DOCS: MySQL 8.0 手册：WITH（递归公共表表达式） <https://dev.mysql.com/doc/refman/8.0/en/with.html>
TAGS: 递归,CTE,with recursive

===== sql-insert | sql-dml | INSERT | 入门 =====
TAGLINE: 往表里插入新行
PLAIN: INSERT 用来新增数据：写清表名、列名列表和对应的值，一次可以插多行。显式写列名最稳，表结构加列时不会因为顺序变化插错；自增主键列通常省略，让数据库自己生成。
SYNTAX: INSERT INTO <表名> (<列名>, ...)
VALUES (<值>, ...), (<值>, ...);
KEYPOINTS:
  - 始终显式写列名，表加减列后语句不会因为位置对应关系而插错值。
  - 一条 INSERT 写多组 VALUES 比循环单条插入快，减少网络往返和事务开销。
  - 严格模式下没给值且没有默认值的列会直接报错，不会静默填空字符串。
  - 省略自增列时数据库自动分配，插入后可以用 LAST_INSERT_ID() 取到刚生成的值。
EXAMPLES:
  [1] 插入一行
      INSERT INTO users (name, email, city, age, status) VALUES ('吴九', 'wujiu@example.com', '杭州', 28, 'active');
  [2] 一次插入多行
      INSERT INTO users (name, email) VALUES ('郑十', 'zhengshi@example.com'), ('钱十一', 'qianshiyi@example.com');
PITFALLS:
  - 不写列名、只靠 VALUES 顺序，表加列或调序后会把值插到错误的列。
  - 唯一键重复会直接报错；确实要容错时用 INSERT IGNORE 或 ON DUPLICATE KEY UPDATE。
  - 严格模式下少给非空无默认列会报错，别依赖宽松模式静默补默认值。
DOCS: MySQL 8.0 手册：INSERT 语句 <https://dev.mysql.com/doc/refman/8.0/en/insert.html>
TAGS: 插入,insert

===== sql-insert-select | sql-dml | INSERT SELECT | 入门 =====
TAGLINE: 把查询结果直接写进另一张表
PLAIN: INSERT ... SELECT 把一条 SELECT 的结果直接插入目标表，适合数据搬迁、备份、从汇总表回填。列数和类型要对应，目标表的唯一键冲突会按普通插入报错，批量导入前先想好冲突策略。
SYNTAX: INSERT INTO <目标表> (<列名>, ...)
SELECT <列名>, ... FROM <源表> WHERE <条件>;
KEYPOINTS:
  - INSERT 后面不写 VALUES，直接跟 SELECT，列数、顺序、类型要和目标列对应。
  - 可以边查边插同一张表，MySQL 会先物化查询结果再插入，不会读到一半新数据。
  - 唯一键冲突会报错；需要跳过或覆盖时配合 IGNORE 或 ON DUPLICATE KEY UPDATE。
  - 大批量插入会写大量 binlog，主从环境注意单语句体量和锁。
EXAMPLES:
  [1] 从用户表复制一份带后缀的数据
      INSERT INTO users (name, email, city) SELECT CONCAT(name, '_副本'), CONCAT('copy_', id, '@example.com'), city FROM users WHERE id <= 3;
  [2] 建归档表并批量写入
      CREATE TABLE IF NOT EXISTS users_archive (id INT UNSIGNED PRIMARY KEY, name VARCHAR(50), email VARCHAR(100)); INSERT INTO users_archive (id, name, email) SELECT id, name, email FROM users WHERE status = 'active';
  [3] 把聚合结果写入统计表
      CREATE TABLE IF NOT EXISTS city_stats (city VARCHAR(50), user_cnt INT); INSERT INTO city_stats (city, user_cnt) SELECT city, COUNT(*) FROM users GROUP BY city;
PITFALLS:
  - 目标列和 SELECT 列数量不一致会直接报错，类型不兼容也可能被截断或转换。
  - 忘写 WHERE 会把源表全部数据搬过去，先 SELECT 同样条件确认行数。
  - 显式插入自增 id 时，InnoDB 会把计数器抬到最大 id+1，后面新行从更大的值开始。
DOCS: MySQL 8.0 手册：INSERT ... SELECT 语句 <https://dev.mysql.com/doc/refman/8.0/en/insert-select.html>
TAGS: 批量插入,insert select

===== sql-update | sql-dml | UPDATE | 入门 =====
TAGLINE: 修改已有行的列值
PLAIN: UPDATE 改已有数据：SET 后面写列和新值，WHERE 决定改哪些行。没有 WHERE 就是全表更新，这是最常见的误操作；执行前先用同样的 WHERE 跑一遍 SELECT 确认行数，再在事务里更新。
SYNTAX: UPDATE <表名>
SET <列名> = <值>, ...
[WHERE <条件>]
[ORDER BY ...] [LIMIT <行数>];
KEYPOINTS:
  - 不写 WHERE 会更新全表，执行前先用 SELECT 验证条件命中的行。
  - 单表 UPDATE 支持 ORDER BY 和 LIMIT，可以限定只改前几行；多表 UPDATE 不支持。
  - SET 里可以用原列值做运算，如 age = age + 1；也能用 DEFAULT 恢复默认值。
  - 更新条件最好走索引，否则会锁住大量行，影响并发写入。
EXAMPLES:
  [1] 按主键改一个用户的城市
      UPDATE users SET city = '深圳' WHERE id = 3;
  [2] 只更新仍然待支付的订单
      UPDATE orders SET status = 'paid' WHERE id = 2 AND status = 'pending';
  [3] 条件批量更新多个列
      UPDATE users SET status = 'vip', age = age + 1 WHERE city = '上海';
PITFALLS:
  - UPDATE 漏写 WHERE 等于全表覆盖，线上必须先备份或在事务里先 SELECT 确认。
  - 更新 WHERE 用到的列会让后续行不满足条件，结果和预期不一致时注意执行顺序。
  - 大范围更新长时间持有行锁，可能堵住其他写入，必要时分批提交。
DOCS: MySQL 8.0 手册：UPDATE 语句 <https://dev.mysql.com/doc/refman/8.0/en/update.html>
TAGS: 更新,update

===== sql-delete | sql-dml | DELETE | 入门 =====
TAGLINE: 删除符合条件的行
PLAIN: DELETE 按 WHERE 条件删行，是真正把数据删掉、可以回滚的 DML。没有 WHERE 就是全表清空；单表 DELETE 支持 ORDER BY 和 LIMIT 控制删哪些行，删前先 SELECT 同样的条件核对。
SYNTAX: DELETE FROM <表名>
[WHERE <条件>]
[ORDER BY ...] [LIMIT <行数>];
KEYPOINTS:
  - DELETE 是 DML，放在事务里可以回滚（TRUNCATE 不行）。
  - 单表 DELETE 支持 ORDER BY + LIMIT，适合分批清理；多表 DELETE 不支持这两个子句。
  - DELETE 不重置 AUTO_INCREMENT，删掉的最大 id 不会回收给新行。
  - 大表一次删太多会生成大事务、锁大量行，按主键分批删更稳。
EXAMPLES:
  [1] 按主键删一个用户
      DELETE FROM users WHERE id = 4;
  [2] 删除已取消的订单
      DELETE FROM orders WHERE status = 'canceled';
  [3] 按时间排序只删最早一条待支付订单
      DELETE FROM orders WHERE status = 'pending' ORDER BY created_at LIMIT 1;
PITFALLS:
  - DELETE 漏写 WHERE 会清空整张表，生产环境先备份、先用 SELECT 核对行数。
  - 大事务删除会长时间持有锁并写大量 binlog，建议按 id 范围分批提交。
  - 有外键引用时删除父表行会报错或被级联删除，删前确认外键规则。
DOCS: MySQL 8.0 手册：DELETE 语句 <https://dev.mysql.com/doc/refman/8.0/en/delete.html>
TAGS: 删除,delete

===== sql-replace | sql-dml | REPLACE | 进阶 =====
TAGLINE: 冲突就删掉旧行再插入
PLAIN: REPLACE 是 MySQL 的扩展：先按主键或唯一索引试插入，遇到冲突就删掉旧行再插新行。它等价于「删了再插」，没写的列会被重置成默认值，和 ON DUPLICATE KEY UPDATE 的「原地更新」不一样。
SYNTAX: REPLACE INTO <表名> (<列名>, ...)
VALUES (<值>, ...);
KEYPOINTS:
  - REPLACE = 冲突时先 DELETE 再 INSERT，不是原地更新，未写列会丢失原值。
  - 冲突判断依据主键和所有唯一索引，一张表有多个唯一键时可能删不止一行。
  - 影响行数是删除行数加插入行数，返回 1 表示只插入、没有删旧行。
  - 有外键、触发器等依赖时，删除再插入的行为和 UPDATE 完全不同。
EXAMPLES:
  [1] 按主键替换整行
      REPLACE INTO users (id, name, email, city) VALUES (2, '李四', 'lisi@example.com', '广州');
  [2] 按唯一邮箱替换，未写的列被重置
      REPLACE INTO users (email, name, city) VALUES ('zhangsan@example.com', '张三', '北京');
PITFALLS:
  - REPLACE 会把没写的列恢复成默认值，像 age、status 这种列的数据会被悄悄清掉。
  - 一张表有多个唯一索引时，一次 REPLACE 可能删掉多行旧数据。
  - REPLACE 先删旧行再插新行，DELETE 触发器会被触发，外键级联和触发器副作用要确认。
DOCS: MySQL 8.0 手册：REPLACE 语句 <https://dev.mysql.com/doc/refman/8.0/en/replace.html>
TAGS: 替换,replace

===== sql-upsert | sql-dml | INSERT ON DUPLICATE KEY UPDATE | 进阶 =====
TAGLINE: 插入冲突时原地更新
PLAIN: INSERT ... ON DUPLICATE KEY UPDATE 是 MySQL 的 upsert：先尝试插入，主键或唯一索引冲突时改为执行 UPDATE。它比 REPLACE 安全，没参与更新的列保持原值，适合计数、状态同步这类幂等写入。
SYNTAX: INSERT INTO <表名> (<列名>, ...)
VALUES (...) [AS <行别名>]
ON DUPLICATE KEY UPDATE <列名> = <值>, ...;
KEYPOINTS:
  - 冲突依据主键和唯一索引，没有唯一键时永远走插入分支。
  - 影响行数：插入为 1，更新为 2，值没变化为 0，可用来判断走了哪个分支。
  - MySQL 8.0.20 起用 VALUES() 引用新值已弃用，改用 VALUES(...) AS 别名 再引用别名。
  - 同一张表有多个唯一索引时，冲突行不确定是哪一条，官方建议避免这种写法。
EXAMPLES:
  [1] 存在则更新姓名、城市和年龄
      INSERT INTO users (email, name, city, age) VALUES ('zhangsan@example.com', '张三', '北京', 30) AS new ON DUPLICATE KEY UPDATE name = new.name, city = new.city, age = new.age;
  [2] 邮箱不存在时正常插入
      INSERT INTO users (email, name, age) VALUES ('xinren@example.com', '新用户', 22) AS new ON DUPLICATE KEY UPDATE name = new.name, age = new.age;
PITFALLS:
  - 表上没有任何唯一键时，ON DUPLICATE KEY UPDATE 永远不会生效，只会不断插入。
  - VALUES() 写法在 8.0.20 之后会出弃用警告，新代码直接用行别名。
  - 多唯一索引的表上冲突目标不确定，可能更新到你没预期的行。
DOCS: MySQL 8.0 手册：INSERT ... ON DUPLICATE KEY UPDATE 语句 <https://dev.mysql.com/doc/refman/8.0/en/insert-on-duplicate.html>
TAGS: upsert,幂等写入

===== sql-truncate | sql-dml | TRUNCATE TABLE | 进阶 =====
TAGLINE: 快速清空整张表且不可回滚
PLAIN: TRUNCATE TABLE 直接重建表来清空数据，比逐行 DELETE 快得多，但它属于 DDL：会隐式提交、不能回滚、重置自增，还会丢掉触发器效果。生产环境执行前必须备份，确认表没有被外键引用。
SYNTAX: TRUNCATE [TABLE] <表名>;
KEYPOINTS:
  - TRUNCATE 属于 DDL，会隐式提交当前事务，执行后不能用 ROLLBACK 撤销。
  - 自增计数器会重置到起始值，和 DELETE 只删行不重置不同。
  - 不触发 ON DELETE 触发器，不能按条件删，只能整表清空。
  - 需要 DROP 权限；被其他表外键引用的 InnoDB 表无法 TRUNCATE。
EXAMPLES:
  [1] 建临时表、写入数据再清空
      CREATE TABLE IF NOT EXISTS trunc_demo (id INT PRIMARY KEY, name VARCHAR(50)); INSERT INTO trunc_demo VALUES (1, 'a'), (2, 'b'); TRUNCATE TABLE trunc_demo;
  [2] 清空示例库的订单明细表
      TRUNCATE TABLE order_items;
PITFALLS:
  - TRUNCATE 不可回滚，误执行等于整表数据丢失，执行前先备份。
  - 表被外键引用时 TRUNCATE 会报错，此时只能先处理外键或用 DELETE 分批删。
  - TRUNCATE 不触发删除触发器，依赖触发器清理关联数据会漏。
DOCS: MySQL 8.0 手册：TRUNCATE TABLE 语句 <https://dev.mysql.com/doc/refman/8.0/en/truncate-table.html>
TAGS: 清空,truncate

===== sql-insert-ignore | sql-dml | INSERT IGNORE | 进阶 =====
TAGLINE: 插入时把部分错误降级为警告
PLAIN: INSERT IGNORE 让插入过程中的可忽略错误变成警告：重复键跳过、类型转换失败按默认值处理，语句继续执行。批量导入容错时很省事，但它会静默吞掉数据问题，生产上要配合 SHOW WARNINGS 检查。
SYNTAX: INSERT IGNORE INTO <表名> (<列名>, ...)
VALUES (<值>, ...);
KEYPOINTS:
  - 只忽略可忽略错误：重复键、数据类型转换失败、NULL 插入非空列等会降级为警告。
  - 重复键、超长或非法值、外键约束失败会降级为警告，语法和权限错误仍然直接报错。
  - 重复键时跳过该行；被截断、被补默认值的数据不会报错，容易静默出错。
  - 批量导入后执行 SHOW WARNINGS 或看 warning 计数，确认到底丢了多少行。
EXAMPLES:
  [1] 重复邮箱时跳过不报错
      INSERT IGNORE INTO users (email, name, city) VALUES ('zhangsan@example.com', '张三', '上海');
  [2] NULL 插非空列被降级为警告
      INSERT IGNORE INTO users (email, name) VALUES ('ignored@example.com', NULL);
PITFALLS:
  - IGNORE 会把数据截断、非空列补默认值这类问题降级成警告，接口层容易误以为写入成功。
  - 外键约束失败也会被 IGNORE 静默跳过，订单、明细这类关联数据导入后要核对行数。
DOCS: MySQL 8.0 手册：INSERT 语句（IGNORE） <https://dev.mysql.com/doc/refman/8.0/en/insert.html>
TAGS: 容错插入,ignore

===== sql-delete-join | sql-dml | DELETE JOIN | 进阶 =====
TAGLINE: 用连接条件一次删多张表的行
PLAIN: 多表 DELETE 把 JOIN 和删除合在一起：FROM 前写要删的别名，FROM 后写连接关系，WHERE 决定删哪些行。适合按关联表条件清理数据；没写 WHERE 或写错别名时影响面会很大，执行前先用同样连接 SELECT 验证。
SYNTAX: DELETE <别名1> [, <别名2>]
FROM <表1> AS <别名1>
JOIN <表2> AS <别名2> ON <连接条件>
WHERE <条件>;
KEYPOINTS:
  - FROM 前面的别名决定删哪张表；写两个别名就会同时删两张表的数据。
  - 多表 DELETE 不支持 ORDER BY 和 LIMIT，只能靠 WHERE 精确圈定行。
  - 另一种写法是 DELETE FROM t1 USING t1 JOIN t2 ...，语义相同，别名写法更常见。
  - 外键的 ON DELETE 级联会额外删除关联行，删前确认外键规则。
EXAMPLES:
  [1] 删除已取消订单的明细
      DELETE oi FROM order_items oi JOIN orders o ON oi.order_id = o.id WHERE o.status = 'canceled';
  [2] 同时删除订单和它的明细
      DELETE o, oi FROM orders o JOIN order_items oi ON oi.order_id = o.id WHERE o.id = 6;
PITFALLS:
  - DELETE o, oi 会同时删两张表，只想删一张时别名写全，删前先 SELECT 确认。
  - 漏写 WHERE 会把连接到的所有行都删掉，多表删除无法用 LIMIT 兜底。
  - 外键级联删除可能带走更多行，删除顺序和约束规则要先确认。
DOCS: MySQL 8.0 手册：DELETE 语句（多表删除） <https://dev.mysql.com/doc/refman/8.0/en/delete.html>
TAGS: 多表删除,delete join
