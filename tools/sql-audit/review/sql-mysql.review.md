
===== sql-count | sql-function | COUNT | 入门 =====
TAGLINE: 数行数与某列非空值的个数
PLAIN: 想知道表里有多少行，或者某一列有多少个非空值，用 COUNT。COUNT(*) 数行，COUNT(列) 跳过 NULL，两者差的正好是这一列的 NULL 行数；配合 GROUP BY 可做每类计数，常和 JOIN、HAVING 一起用。
SYNTAX: COUNT(*)
COUNT([DISTINCT] <列名>)
KEYPOINTS:
  - COUNT(*) 数的是行数，不关心列是否为 NULL；COUNT(<列名>) 只数该列非 NULL 的行
  - COUNT(DISTINCT <列名>) 先去重再计数，NULL 不计入；多列 DISTINCT 也受支持
  - 分组统计写成 SELECT <分类列>, COUNT(*) FROM ... GROUP BY <分类列>，没有 GROUP BY 就是全表一行
  - COUNT 返回 BIGINT；空表上 COUNT(*) 返回 0，而 COUNT(NULL) 恒为 0
EXAMPLES:
  [1] 数全表行数
      SELECT COUNT(*) FROM users;
  [2] 数有邮箱的用户（跳过 NULL）
      SELECT COUNT(*) AS total, COUNT(email) AS with_email FROM users;
  [3] 按状态分组计数并排序
      SELECT status, COUNT(*) AS cnt FROM users GROUP BY status ORDER BY cnt DESC;
PITFALLS:
  - COUNT(<列名>) 和 COUNT(*) 混用会让报表少算 NULL 行，比如统计邮箱数量时漏掉没填邮箱的用户
  - InnoDB 里不带条件的 SELECT COUNT(*) 要扫全表，大表上很慢，别在接口里无脑调用
DOCS: MySQL 8.0 聚合函数 <https://dev.mysql.com/doc/refman/8.0/en/aggregate-functions.html>
TAGS: 计数,count,聚合

===== sql-aggregate | sql-function | SUM | 入门 =====
TAGLINE: 求和、平均、最大最小聚合
PLAIN: 要算总金额、平均单价、最大最小值，就把整列交给 SUM、AVG、MIN、MAX 这几个聚合函数，得到一行结果。它们默认跳过 NULL，常配合 GROUP BY 按维度汇总，报表里的合计、均值都靠它。
SYNTAX: SUM([DISTINCT] <列名>)
AVG([DISTINCT] <列名>)
MIN(<列名>), MAX(<列名>)
KEYPOINTS:
  - 聚合函数把多行压成一行，NULL 值一律忽略；SUM 全是 NULL 时返回 NULL，COUNT 返回 0
  - SUM 和 AVG 对精确类型返回 DECIMAL，对 FLOAT/DOUBLE 返回 DOUBLE；金额用 DECIMAL 更稳
  - SELECT 里同时出现普通列和聚合函数时，普通列必须出现在 GROUP BY 中（ONLY_FULL_GROUP_BY 默认开启）
  - 同一个函数加 OVER 子句就变成窗口函数，按行累计；不加 OVER 只出一个总数
EXAMPLES:
  [1] 汇总订单金额
      SELECT SUM(amount) AS total, AVG(amount) AS avg_amount, MIN(amount) AS min_amount, MAX(amount) AS max_amount FROM orders;
  [2] 按日期分组汇总
      SELECT DATE(created_at) AS d, SUM(amount) AS total FROM orders GROUP BY DATE(created_at) ORDER BY d;
  [3] 去重后求和
      SELECT SUM(DISTINCT amount) FROM orders;
PITFALLS:
  - AVG 忽略 NULL，分母是非 NULL 行数；有 0 值但想算全部行时要写 SUM(x)/COUNT(*)
  - GROUP BY 维度写错会静默把不同类汇总到一起，分组前先 SELECT 看下数据
DOCS: MySQL 8.0 聚合函数 <https://dev.mysql.com/doc/refman/8.0/en/aggregate-functions.html>
TAGS: 聚合,sum,汇总

===== sql-round | sql-function | ROUND | 入门 =====
TAGLINE: 按指定位数四舍五入，注意精度
PLAIN: 报表里金额要保留两位小数，就用 ROUND(数值, 位数)。第二个参数可以是负数，表示把整数部分舍入；精确数值和浮点数的舍入规则不一样，金额计算建议用 DECIMAL 存、别用 DOUBLE。
SYNTAX: ROUND(<数值>[, <小数位数>])
KEYPOINTS:
  - ROUND(x, 2) 保留两位小数；省略第二参数按 0 位即取整；第二参数为负数时舍入到十位、百位
  - 精确值（整数、DECIMAL）遇到 .5 远离零舍入：ROUND(2.5)=3、ROUND(-2.5)=-3
  - 近似值（FLOAT、DOUBLE）依赖底层 C 库，常见是银行家舍入：ROUND(2.5e0)=2、ROUND(-2.5e0)=-2
  - ROUND 只计算返回值，不改表里的数据；要改存储值得 UPDATE 写回
EXAMPLES:
  [1] 金额保留两位
      SELECT ROUND(123.456, 2) AS a, ROUND(123.456) AS b;
  [2] 负数位数舍入到十位
      SELECT ROUND(1234.56, -1) AS a;
  [3] 精确值与浮点值对比
      SELECT ROUND(2.5) AS exact_half, ROUND(2.5e0) AS approx_half;
PITFALLS:
  - 金额存成 DOUBLE 再 ROUND 会出现 .5 进位不一致，金额字段用 DECIMAL 并在应用层确认舍入规则
  - ROUND 不改变数值类型，DECIMAL 结果再参与运算仍可能带多余小数位，需要 CAST 或格式化
DOCS: MySQL 8.0 数学函数 <https://dev.mysql.com/doc/refman/8.0/en/mathematical-functions.html>
TAGS: 舍入,round,数值

===== sql-string | sql-function | CONCAT | 入门 =====
TAGLINE: 拼接、截取、替换字符串常用函数
PLAIN: 拼接用户名和域名、截取手机号后四位、统计字符长度、做查找替换，都靠字符串函数。CONCAT 遇到 NULL 会整体变 NULL，SUBSTRING 支持负数下标，LENGTH 和 CHAR_LENGTH 对中文结果不同，写之前先分清。
SYNTAX: CONCAT(<字符串>, ...)
SUBSTRING(<字符串>, <起始位置>[, <长度>])
REPLACE(<字符串>, <旧串>, <新串>)
LENGTH(<字符串>), CHAR_LENGTH(<字符串>)
KEYPOINTS:
  - CONCAT 任一参数为 NULL 结果就是 NULL；需要忽略 NULL 用 CONCAT_WS 或 IFNULL 包一层
  - SUBSTRING 的位置从 1 开始，负数表示从末尾数：SUBSTRING('13800001111', -4) 取后四位
  - LENGTH 返回字节数（UTF-8 下一个汉字 3 字节），CHAR_LENGTH 返回字符数，中文长度用后者
  - REPLACE 全量替换并返回新串，不修改原数据；想落库要 UPDATE 写回
EXAMPLES:
  [1] 拼接展示字符串
      SELECT CONCAT(name, '-', status) AS label FROM users;
  [2] 取手机号后四位
      SELECT SUBSTRING(phone, -4) AS tail FROM users WHERE phone IS NOT NULL;
  [3] 中文字符数与字节数
      SELECT CHAR_LENGTH('中文') AS chars, LENGTH('中文') AS bytes;
  [4] 替换分隔符
      SELECT REPLACE('a-b-c', '-', '/') AS r;
PITFALLS:
  - 用 LENGTH 校验中文昵称会按字节数误判超长，长度限制按 CHAR_LENGTH 算
  - CONCAT 里拼了 NULL 列会整串变 NULL，拼接前对可能为空的字段用 COALESCE 兜底
DOCS: MySQL 8.0 字符串函数 <https://dev.mysql.com/doc/refman/8.0/en/string-functions.html>
TAGS: 字符串,concat,截取

===== sql-date | sql-function | DATE FORMAT | 入门 =====
TAGLINE: 格式化日期并按时间段统计
PLAIN: 要按天、按月出报表，或者把时间显示成 2026-03-01 这种格式，用日期函数。DATE_FORMAT 按格式符转字符串，DATE_ADD 做日期加减，DATEDIFF 算相差天数；注意 DATEDIFF 只算日期部分，不看时分秒。
SYNTAX: DATE_FORMAT(<日期>, '<格式>')
DATE_ADD(<日期>, INTERVAL <n> <单位>)
DATEDIFF(<日期1>, <日期2>)
KEYPOINTS:
  - 格式符区分大小写：%m 是两位月份、%i 是两位分钟、%M 是月份英文名、%W 是星期英文名
  - DATE_FORMAT 返回字符串；按天分组统计可以直接 GROUP BY DATE(created_at)，避免格式串不一致
  - DATE_ADD/DATE_SUB 用 INTERVAL 加单位；加月到 1 月 31 号会自动落到当月最后一天
  - DATEDIFF(a, b) 只取日期部分相减，TIMESTAMPDIFF 才能按小时、分钟精确算
EXAMPLES:
  [1] 格式化为年月日
      SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS d FROM users;
  [2] 按月统计订单
      SELECT DATE_FORMAT(created_at, '%Y-%m') AS ym, COUNT(*) AS cnt FROM orders GROUP BY ym ORDER BY ym;
  [3] 日期加减与相差天数
      SELECT DATE_ADD('2026-01-31', INTERVAL 1 MONTH) AS plus_month, DATEDIFF('2026-03-01', '2026-02-20') AS diff_days;
PITFALLS:
  - 把 DATE_FORMAT 结果当日期再比较会走字符串比较，范围查询要用 >= '<起始>' AND < '<结束>' 或 DATE() 包一层
  - DATE_ADD 遇到月末不是简单加天数，2026-01-31 加一个月是 2026-02-28
  - 格式符写错（如 %i 写成 %I）不会报错而是出错误结果，报表前先 SELECT 小样验证
DOCS: MySQL 8.0 日期时间函数 <https://dev.mysql.com/doc/refman/8.0/en/date-and-time-functions.html>
TAGS: 日期,date_format,统计

===== sql-null | sql-function | IS NULL | 入门 =====
TAGLINE: 判空用 IS NULL，别用等号
PLAIN: 字段没填就是 NULL，它既不等于 0 也不等于空串，用 = NULL 永远查不到东西。判空要写 IS NULL / IS NOT NULL；NULL 参与排序和 NOT IN 还有专门规则，写查询前先想清楚这一列能不能为空。
SYNTAX: IS NULL
IS NOT NULL
KEYPOINTS:
  - 任何值和 NULL 做 =、<>、<、> 比较结果都是 NULL，WHERE 里等同 false，所以查不到行
  - 判空只有 IS NULL / IS NOT NULL；NULL 安全比较可用 <=>，兜底值用 COALESCE、NULLIF
  - ORDER BY 升序时 NULL 排最前，降序时排最后；需要固定顺序用 ORDER BY col IS NULL, col
  - 聚合函数忽略 NULL：COUNT(col) 少算、AVG 的分母不含 NULL；分组时多个 NULL 视为同一组
EXAMPLES:
  [1] 查没填邮箱的用户
      SELECT id, name FROM users WHERE email IS NULL;
  [2] 演示 = NULL 查不到数据
      SELECT id FROM users WHERE email = NULL;
  [3] NULL 安全比较与兜底
      SELECT NULL <=> NULL AS eq, COALESCE(NULL, 0) AS fallback;
  [4] 固定 NULL 的排序位置
      SELECT id, email FROM users ORDER BY email IS NULL, email;
PITFALLS:
  - NOT IN 的列表里含 NULL 会让整个条件恒为 NULL，查询返回空结果，子查询先过滤 NULL
  - 把 NULL 当成 0 做 SUM/AVG 会得到意外结果，需要 0 用 COALESCE(col, 0)
  - 唯一索引允许多个 NULL；业务要求不能为空时列要加 NOT NULL 约束
DOCS: MySQL 8.0 NULL 值处理 <https://dev.mysql.com/doc/refman/8.0/en/working-with-null.html>
TAGS: NULL,判空,坑

===== sql-case | sql-function | CASE | 入门 =====
TAGLINE: SQL 里写 if-else 做条件分档
PLAIN: 要把状态码翻译成中文、按金额分档打标签，就在 SELECT 里用 CASE。简单 CASE 拿一个值逐个匹配，搜索 CASE 写任意条件；注意它只用 = 比较，NULL 永远不匹配，判空得单独用 CASE WHEN ... IS NULL。
SYNTAX: CASE <表达式> WHEN <值> THEN <结果> [ELSE <结果>] END
CASE WHEN <条件> THEN <结果> [ELSE <结果>] END
KEYPOINTS:
  - 简单 CASE 用等号逐个比较，找不到匹配走 ELSE，没有 ELSE 时返回 NULL
  - 搜索 CASE（CASE WHEN 条件）可以写范围、IS NULL、函数调用等任意布尔条件
  - CASE 可出现在 SELECT、ORDER BY、GROUP BY 里；分档后直接 GROUP BY 别名可统计各档数量
  - THEN 返回值类型会统一聚合（数值、字符串、日期），混用类型可能触发隐式转换
EXAMPLES:
  [1] 状态码翻译成中文
      SELECT id, CASE status WHEN 'active' THEN '正常' WHEN 'disabled' THEN '停用' ELSE '未知' END AS status_cn FROM users;
  [2] 按金额分档并分组统计
      SELECT CASE WHEN amount >= 1000 THEN '大额' WHEN amount >= 100 THEN '中额' ELSE '小额' END AS tier, COUNT(*) AS cnt FROM orders GROUP BY tier ORDER BY cnt DESC;
  [3] 按是否填写邮箱打标
      SELECT id, CASE WHEN email IS NULL THEN '未填' ELSE '已填' END AS email_state FROM users;
PITFALLS:
  - CASE NULL WHEN NULL THEN 1 END 返回 NULL，NULL = NULL 不成立；判空要写 WHEN col IS NULL
  - CASE 分支从上到下命中即停，条件有重叠时把更严格的分支放前面，ELSE 兜底别漏
DOCS: MySQL 8.0 流程控制函数 <https://dev.mysql.com/doc/refman/8.0/en/flow-control-functions.html>
TAGS: 条件,case,分档

===== sql-json | sql-function | JSON EXTRACT | 进阶 =====
TAGLINE: 从 JSON 列取字段，认清 -> 和 ->>
PLAIN: MySQL 8.0 的 JSON 列里存着对象和数组，取字段用 JSON_EXTRACT 或箭头写法：-> 取到的是带引号的 JSON 值，->> 会顺手去掉引号变成普通字符串，直接拿来比较、拼接、当 WHERE 条件更省事。
SYNTAX: JSON_EXTRACT(<json 列>, '<JSON 路径>')
<json 列>->'<JSON 路径>'
<json 列>->>'<JSON 路径>'
KEYPOINTS:
  - -> 是 JSON_EXTRACT(col, path) 的简写；->> 等于 JSON_UNQUOTE(JSON_EXTRACT(col, path))，结果去掉字符串引号
  - 路径用 $.key 表示对象字段、$.arr[0] 取数组元素；路径不存在返回 NULL，不会报错
  - JSON_CONTAINS(字段, '"值"') 判断数组是否含某元素，注意候选值要写成合法 JSON 字符串
  - WHERE 里比较字符串用 ->>；用 -> 比较会拿带引号的值去比，容易永远不相等
EXAMPLES:
  [1] 取 JSON 字段并去掉引号
      SELECT id, JSON_UNQUOTE(JSON_EXTRACT(profile, '$.name')) AS name FROM users;
  [2] 按 JSON 字段过滤
      SELECT id FROM users WHERE JSON_UNQUOTE(JSON_EXTRACT(profile, '$.city')) = '上海';
  [3] 判断数组是否包含元素
      SELECT id FROM users WHERE JSON_CONTAINS(JSON_EXTRACT(profile, '$.tags'), '"vip"');
  [4] 取数组第一个元素
      SELECT JSON_EXTRACT(profile, '$.tags[0]') AS first_tag FROM users WHERE id = 1;
PITFALLS:
  - 用 -> 取出的值再和 '上海' 比较不成立，要写成 col->>'$.city' = '上海' 或 JSON_UNQUOTE(JSON_EXTRACT(col, '$.city'))
  - JSON 路径里字段名含空格、特殊字符要用双引号：$."user name"；写错路径静默返回 NULL
  - 对 JSON 列做函数运算用不上普通索引，高频查询考虑生成列加索引
DOCS: MySQL 8.0 JSON 搜索函数 <https://dev.mysql.com/doc/refman/8.0/en/json-search-functions.html>
TAGS: JSON,json_extract,字段

===== sql-row-number | sql-function | ROW NUMBER | 进阶 =====
TAGLINE: 给每行按顺序编号，去重取最新
PLAIN: 要取每个用户最新一条订单、或者给结果集强行编号分页，用 ROW_NUMBER() OVER (ORDER BY ...)。它按排序给每行一个连续编号，配合 PARTITION BY 可以每组从 1 重新数；不会并列，要并列名次用 RANK。
SYNTAX: ROW_NUMBER() OVER (
  [PARTITION BY <列名>, ...]
  ORDER BY <列名> [ASC|DESC]
)
KEYPOINTS:
  - ROW_NUMBER 在窗口内按 ORDER BY 连续编号 1、2、3，没有并列；PARTITION BY 按组重新从 1 开始
  - 窗口函数只能出现在 SELECT 和 ORDER BY，不能直接写进 WHERE；要过滤先套一层子查询
  - 取每组最新一条的固定写法：先算出 rn，再在外层 WHERE rn = 1
  - 没有 ORDER BY 时编号顺序不确定，想去重必须给稳定的排序键（如时间 + id）
EXAMPLES:
  [1] 给用户按注册时间编号
      SELECT id, name, ROW_NUMBER() OVER (ORDER BY created_at) AS rn FROM users;
  [2] 取每个用户最新一条订单
      SELECT * FROM (SELECT o.*, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at DESC) AS rn FROM orders o) t WHERE rn = 1;
  [3] 编号在每个用户内重新开始
      SELECT id, user_id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY amount DESC) AS rn FROM orders;
PITFALLS:
  - 把 ROW_NUMBER 写进 WHERE 会报 ERROR 3593，必须包一层子查询再过滤
  - ORDER BY 键有重复值时编号结果可能每次不同，同分场景用 RANK/DENSE_RANK 或加 id 兜底
  - 分区里 ORDER BY 没加索引列会影响性能，大表先在 EXPLAIN 里确认排序方式
DOCS: MySQL 8.0 窗口函数描述 <https://dev.mysql.com/doc/refman/8.0/en/window-function-descriptions.html>
TAGS: 窗口函数,row_number,分组
VERSIONNOTE: 窗口函数由 MySQL 8.0 手册第 14.20 节提供；5.7 及更早版本没有 OVER 语法。

===== sql-rank | sql-function | RANK | 进阶 =====
TAGLINE: 排名允许并列，名次会留空档
PLAIN: 做排行榜用 RANK() OVER (ORDER BY 分数 DESC)，同分并列后名次会跳号（1、1、3）。如果希望并列后仍连续（1、1、2）要换 DENSE_RANK；只想每行唯一编号用 ROW_NUMBER。三者区别在数据报表里很常用。
SYNTAX: RANK() OVER (ORDER BY <列名> [DESC])
DENSE_RANK() OVER (ORDER BY <列名> [DESC])
KEYPOINTS:
  - RANK 并列后跳号：10、10、20 得 1、1、3；DENSE_RANK 不跳号：1、1、2；ROW_NUMBER 强制唯一：1、2、3
  - RANK 的窗口必须有 ORDER BY，否则全部并列第 1；PARTITION BY 可在每组内单独排名
  - 排名结果在 SELECT 里算好后再排序输出，别拿别名在 ORDER BY 里二次排名
  - RANK 和 DENSE_RANK 返回 BIGINT，行数很多时注意结果集大小
EXAMPLES:
  [1] 按金额排名
      SELECT id, amount, RANK() OVER (ORDER BY amount DESC) AS rnk FROM orders;
  [2] 对比 RANK 与 DENSE_RANK
      SELECT amount, RANK() OVER (ORDER BY amount DESC) AS rnk, DENSE_RANK() OVER (ORDER BY amount DESC) AS drnk FROM orders;
  [3] 每个用户按金额排名
      SELECT user_id, id, amount, RANK() OVER (PARTITION BY user_id ORDER BY amount DESC) AS rnk FROM orders;
PITFALLS:
  - 用 RANK 取 Top N 会因并列多返行，要求恰好 N 行时先用 ROW_NUMBER
  - ORDER BY 列类型不一致（字符串数字）排名会按字典序，先把类型转对
DOCS: MySQL 8.0 窗口函数描述 <https://dev.mysql.com/doc/refman/8.0/en/window-function-descriptions.html>
TAGS: 排名,rank,窗口函数
VERSIONNOTE: 窗口函数由 MySQL 8.0 手册第 14.20 节提供；5.7 及更早版本没有 OVER 语法。

===== sql-sum-over | sql-function | SUM OVER | 进阶 =====
TAGLINE: 逐行累计求和，做环比和进度
PLAIN: 要算每天的累计销售额、每个用户的累计消费，用 SUM(amount) OVER (ORDER BY 日期)。加上 PARTITION BY 就分组累计；窗口默认按 RANGE 取到当前行的所有同值行，想让重复日期各算各的就得显式写 ROWS 帧。
SYNTAX: SUM(<列名>) OVER (
  [PARTITION BY <列名>]
  [ORDER BY <列名>
   [ROWS BETWEEN <起点> AND <终点>]]
)
KEYPOINTS:
  - 带 ORDER BY 时默认帧是 RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW，即从分区头累计到当前行（含同值行）
  - 不带 ORDER BY 时默认帧是整个分区，SUM 就是每行都得到分区总额
  - ROWS 帧按物理行偏移、RANGE 帧按排序值；重复值想各行独立累计用 ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
  - 聚合窗口函数不能直接写在 WHERE，需要子查询包一层再过滤
EXAMPLES:
  [1] 按日期累计下单金额
      SELECT id, DATE(created_at) AS d, amount, SUM(amount) OVER (ORDER BY DATE(created_at)) AS running_total FROM orders;
  [2] 每个用户累计消费
      SELECT user_id, id, amount, SUM(amount) OVER (PARTITION BY user_id ORDER BY created_at) AS running_total FROM orders;
  [3] 用 ROWS 帧按行累计
      SELECT id, amount, SUM(amount) OVER (ORDER BY created_at ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_total FROM orders;
PITFALLS:
  - 默认 RANGE 帧遇到重复排序值会一起累计，同一天多笔订单会被重复算进每行，报表数字偏大
  - 累计求和必须给稳定排序（如 DATE(created_at), id），否则结果不确定
DOCS: MySQL 8.0 窗口帧定义 <https://dev.mysql.com/doc/refman/8.0/en/window-functions-frames.html> | MySQL 8.0 窗口函数用法 <https://dev.mysql.com/doc/refman/8.0/en/window-functions-usage.html>
TAGS: 累计,窗口函数,sum
VERSIONNOTE: 窗口函数由 MySQL 8.0 手册第 14.20 节提供；5.7 及更早版本没有 OVER 语法。

===== sql-show-databases | sql-mysql | SHOW DATABASES | 入门 =====
TAGLINE: 列出服务器上你能看到的库
PLAIN: 连上 MySQL 想知道有哪些库、自己有没有权限，先 SHOW DATABASES。它只列出你有权限看到的库；用 LIKE 过滤、或直接查 information_schema.SCHEMATA 也常见，跟 SHOW TABLES 搭配能快速摸清一个实例的结构。
SYNTAX: SHOW {DATABASES | SCHEMAS} [LIKE '<模式>' | WHERE <条件>]
KEYPOINTS:
  - SHOW DATABASES 只列当前账号有权限的库，有全局 SHOW DATABASES 权限才看全部
  - LIKE 用 % 通配，例如 SHOW DATABASES LIKE 'app%'；WHERE 只支持对结果的简单条件
  - 等价查询：SELECT SCHEMA_NAME FROM information_schema.SCHEMATA
  - MySQL 里库对应数据目录下的文件夹，输出可能包含不对应真实库的目录名（官方说明）
EXAMPLES:
  [1] 列出所有可见库
      SHOW DATABASES;
  [2] 过滤库名
      SHOW DATABASES LIKE '%schema%';
  [3] 从 information_schema 查
      SELECT SCHEMA_NAME FROM information_schema.SCHEMATA;
PITFALLS:
  - 生产账号常常只能看到业务库，别以为看不到就不存在；权限问题要看 SHOW GRANTS
  - 任何静态全局权限都会让你看到全部库名，误判权限范围时先确认账号的全局权限
  - 库多了别在脚本里 SHOW DATABASES 再 DROP，误删风险高，按明确库名操作
DOCS: MySQL 8.0 SHOW DATABASES <https://dev.mysql.com/doc/refman/8.0/en/show-databases.html>
TAGS: 库,show databases,权限

===== sql-show-create-table | sql-mysql | SHOW CREATE TABLE | 入门 =====
TAGLINE: 看完整的建表语句和引擎字符集
PLAIN: 要复制一张表的结构、确认索引和字符集、排查线上表到底怎么建的，用 SHOW CREATE TABLE。它返回可执行的完整 CREATE TABLE，包含默认引擎、字符集、排序规则和自增当前值，比 DESC 更全。
SYNTAX: SHOW CREATE TABLE <表名>
KEYPOINTS:
  - 输出第二列是可直接执行的建表语句，含 ENGINE、DEFAULT CHARSET、COLLATE、AUTO_INCREMENT
  - AUTO_INCREMENT 显示的是下一个自增值，不是当前最大 id；要当前值查 information_schema.TABLES
  - 还能查视图、临时表；表名含特殊字符时用反引号转义
  - 想看更结构化的字段信息用 DESCRIBE 或 SHOW FULL COLUMNS，SHOW CREATE TABLE 偏向还原 DDL
EXAMPLES:
  [1] 查看表完整建表语句
      SHOW CREATE TABLE users;
  [2] 查看库的默认字符集
      SHOW CREATE DATABASE mysql;
PITFALLS:
  - 输出里的 AUTO_INCREMENT 会随写入变化，复制建表语句时要删掉或重设，避免和线上冲突
  - 直接复制不带 IF NOT EXISTS，重复执行会报错；线上表结构变更先备份再改
DOCS: MySQL 8.0 SHOW CREATE TABLE <https://dev.mysql.com/doc/refman/8.0/en/show-create-table.html>
TAGS: 建表,结构,ddl

===== sql-show-index | sql-mysql | SHOW INDEX | 入门 =====
TAGLINE: 看表上有哪些索引、列顺序
PLAIN: 怀疑查询没走索引、或者想确认复合索引的列顺序，SHOW INDEX FROM 表名 能列出每个索引的列、顺序和基数。Cardinality 是优化器估的区分度，配合 EXPLAIN 能判断为什么索引没生效。
SYNTAX: SHOW {INDEX | INDEXES | KEYS} {FROM | IN} <表名> [{FROM | IN} <库名>] [WHERE <条件>]
KEYPOINTS:
  - 每行一个索引列，Key_name 相同的是同一个索引，Seq_in_index 是列在该索引里的顺序
  - Non_unique 为 0 表示唯一索引（含主键），1 表示普通索引；Key_name 为 PRIMARY 是主键
  - Cardinality 是优化器估算的不同值个数，估算值会滞后，不等于真实区分度
  - 索引信息也在 information_schema.STATISTICS 里，可按表名批量查
EXAMPLES:
  [1] 列出表上所有索引
      SHOW INDEX FROM users;
  [2] 只看主键索引
      SHOW INDEX FROM users WHERE Key_name = 'PRIMARY';
  [3] 从 information_schema 批量查看
      SELECT TABLE_NAME, INDEX_NAME, COLUMN_NAME, SEQ_IN_INDEX FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users';
PITFALLS:
  - Cardinality 是采样估算，不能当成精确的 distinct 值，判断索引有效性要结合 EXPLAIN
  - MySQL 8.0 起支持隐藏索引（Visible=NO），SHOW INDEX 会列出但对优化器不可见
  - 只看 SHOW INDEX 不够，WHERE 里的函数、隐式转换仍会让索引用不上
DOCS: MySQL 8.0 SHOW INDEX <https://dev.mysql.com/doc/refman/8.0/en/show-index.html>
TAGS: 索引,show index,explain

===== sql-describe | sql-mysql | DESCRIBE | 入门 =====
TAGLINE: 快速看表有哪些字段和类型
PLAIN: 接手一张陌生表，先 DESCRIBE 表名 看字段、类型、是否可空、键和默认值。它是 SHOW COLUMNS 的简写，比 SHOW CREATE TABLE 精简；要额外看注释和权限信息，用 SHOW FULL COLUMNS。
SYNTAX: DESCRIBE <表名> [<列名>]
DESC <表名>
KEYPOINTS:
  - DESCRIBE 等价于 SHOW COLUMNS，输出 Field、Type、Null、Key、Default、Extra
  - Key 列含义：PRI 主键、UNI 唯一索引首列、MUL 非唯一索引首列，空表示没索引
  - DESCRIBE 表名 列名 只看某一列；SHOW FULL COLUMNS 多出 Collation、Privileges、Comment
  - 表不存在会报 1146；库名可写成 库.表 跨库查看
EXAMPLES:
  [1] 查看表结构
      DESCRIBE users;
  [2] 只看某一列
      DESCRIBE users email;
  [3] 带注释和权限的完整列信息
      SHOW FULL COLUMNS FROM users;
PITFALLS:
  - DESCRIBE 不显示外键、CHECK 约束和索引详情，约束要看 SHOW CREATE TABLE
  - Extra 里的 auto_increment、on update CURRENT_TIMESTAMP 会直接影响写入行为，别忽略
  - SHOW FULL COLUMNS 不接受 LIMIT，想过滤用 WHERE
DOCS: MySQL 8.0 SHOW COLUMNS <https://dev.mysql.com/doc/refman/8.0/en/show-columns.html>
TAGS: 表结构,describe,字段

===== sql-show-variables | sql-mysql | SHOW VARIABLES | 入门 =====
TAGLINE: 查系统变量和当前会话配置
PLAIN: 参数调优第一步是看当前值：SHOW VARIABLES 查会话或全局系统变量，比如 max_connections、slow_query_log。默认看的是当前会话（SESSION），加 GLOBAL 看服务器默认值，用 LIKE 只过滤关心的变量。
SYNTAX: SHOW {GLOBAL | SESSION} VARIABLES [LIKE '<模式>' | WHERE <条件>]
KEYPOINTS:
  - 不写修饰符默认 SESSION，显示当前连接生效值；GLOBAL 显示新连接的初始化默认值
  - 变量作用域不同：有些只能 GLOBAL（如 max_connections），有些有 SESSION 值（如 sql_mode）
  - 也可以用 SELECT @@GLOBAL.<变量名> 或 @@SESSION.<变量名> 精确取值
  - SHOW VARIABLES 不需要特殊权限，只要能连上服务器
EXAMPLES:
  [1] 查慢查询相关变量
      SHOW VARIABLES LIKE 'slow_query%';
  [2] 查全局字符集设置
      SHOW GLOBAL VARIABLES LIKE 'character_set%';
  [3] 用 SELECT 精确取一个值
      SELECT @@GLOBAL.max_connections AS max_conn;
PITFALLS:
  - 改了 SESSION 变量只影响当前连接，SET GLOBAL 只影响之后新建的连接，已有连接不受影响
  - 显示宽度有限制，值很长可能被截断，用 SELECT @@GLOBAL.变量名 取完整值
  - GLOBAL 改动不会写进配置文件，重启后恢复默认，持久化要改 my.cnf
DOCS: MySQL 8.0 SHOW VARIABLES <https://dev.mysql.com/doc/refman/8.0/en/show-variables.html>
TAGS: 变量,配置,调优

===== sql-show-processlist | sql-mysql | SHOW PROCESSLIST | 进阶 =====
TAGLINE: 看当前连接和正在跑的 SQL
PLAIN: 数据库变慢、连接数飙升时，SHOW FULL PROCESSLIST 能看到当前所有连接、执行状态和正在跑的长 SQL，用来定位锁等待、慢查询和挂起会话；没 FULL 时只显示 SQL 前 100 个字符，关键语句可能被截断。
SYNTAX: SHOW [FULL] PROCESSLIST
KEYPOINTS:
  - Info 列是正在执行的语句；不加 FULL 只显示前 100 字符，排查要加 FULL
  - 有 PROCESS 权限才能看所有连接，否则只看得到自己的线程
  - information_schema.PROCESSLIST 可查询，方便按 time、state 过滤和聚合
  - Command 是 Sleep 表示连接空闲（可能是连接池占着），Query 表示正在执行
EXAMPLES:
  [1] 列出所有连接
      SHOW FULL PROCESSLIST;
  [2] 找执行超过 60 秒的会话
      SELECT id, user, time, state, info FROM information_schema.PROCESSLIST WHERE time >= 60 ORDER BY time DESC;
  [3] 按状态统计连接数
      SELECT state, COUNT(*) AS cnt FROM information_schema.PROCESSLIST GROUP BY state;
PITFALLS:
  - KILL 掉别人的会话要先确认业务影响，KILL 不是优雅退出，事务会回滚
  - 长事务可能一直显示 Sleep，别只按 Command 判断；要结合 time 和 state
  - 只读账号没有 PROCESS 权限，看不到全量会话，需要 DBA 协助
DOCS: MySQL 8.0 SHOW PROCESSLIST <https://dev.mysql.com/doc/refman/8.0/en/show-processlist.html>
TAGS: 连接,processlist,排查

===== sql-show-engine-innodb | sql-mysql | SHOW ENGINE INNODB STATUS | 进阶 =====
TAGLINE: 看 InnoDB 事务、锁和死锁现场
PLAIN: 排查死锁、锁等待、事务堆积，SHOW ENGINE INNODB STATUS 输出 InnoDB 监控信息：最近的死锁、当前事务、锁等待和 Buffer Pool 状态。它是文本报告，重点看 LATEST DETECTED DEADLOCK 和 TRANSACTIONS 两段。
SYNTAX: SHOW ENGINE INNODB STATUS
KEYPOINTS:
  - 输出是 InnoDB Monitor 的文本快照，含事务、锁等待、死锁、日志和缓冲池各段
  - LATEST DETECTED DEADLOCK 段保存最近一次死锁两边的 SQL 和锁信息，重启后清空
  - TRANSACTIONS 段列出活跃事务及其等待的锁，可用于判断锁等待链
  - 结构化的锁信息还能查 performance_schema.data_locks 和 data_lock_waits
EXAMPLES:
  [1] 查看 InnoDB 监控报告
      SHOW ENGINE INNODB STATUS;
  [2] 查当前锁等待关系
      SELECT * FROM performance_schema.data_lock_waits;
  [3] 查当前活动事务
      SELECT trx_id, trx_state, trx_started, trx_query FROM information_schema.INNODB_TRX;
PITFALLS:
  - STATUS 是瞬时快照，问题复现后再取；高并发下频繁执行本身有额外开销
  - LOCK WAIT 段的 SQL 可能被截断，看完整语句要结合 performance_schema 或慢日志
  - 需要 PROCESS 权限，权限不足会报错
DOCS: MySQL 8.0 SHOW ENGINE <https://dev.mysql.com/doc/refman/8.0/en/show-engine.html>
TAGS: innodb,死锁,锁

===== sql-grant | sql-mysql | GRANT | 进阶 =====
TAGLINE: 按最小权限给账号授权
PLAIN: 给应用建只读账号、只让某个账号查某张表，用 GRANT 精确到库.表。先 CREATE USER 建账号，再 GRANT SELECT ON 库.表；给完用 SHOW GRANTS 核对，REVOKE 收回。别用 GRANT ALL ON *.* 图省事，权限过大出问题很难查。
SYNTAX: GRANT <权限列表> ON <库名>.<表名> TO '<用户>'@'<主机>'
REVOKE <权限列表> ON <库名>.<表名> FROM '<用户>'@'<主机>'
SHOW GRANTS FOR '<用户>'@'<主机>'
KEYPOINTS:
  - 权限按 库.表 粒度授予，表名可用 * 表示整库；账号由 用户名@主机 唯一确定
  - 最小权限示例：只授 SELECT 给报表账号，需要写入再加 INSERT/UPDATE，别直接给 ALL
  - GRANT/REVOKE 改完立即对后续语句生效；只有直接改 mysql 系统表才需要 FLUSH PRIVILEGES
  - 改权限后用 SHOW GRANTS FOR 核对；权限不足的账号连库名都看不到
EXAMPLES:
  [1] 创建只读账号
      CREATE USER IF NOT EXISTS 'app_ro'@'localhost' IDENTIFIED BY 'App_ro#2026';
  [2] 给只读账号授单表查询权
      GRANT SELECT ON users TO 'app_ro'@'localhost';
  [3] 核对账号现有权限
      SHOW GRANTS FOR 'app_ro'@'localhost';
  [4] 收回查询权限
      REVOKE SELECT ON users FROM 'app_ro'@'localhost';
PITFALLS:
  - GRANT ALL ON *.* TO ... 等于超级权限，任何一条 SQL 写错都可能全库受损；只授业务需要的权限
  - 把主机写成 '%' 允许任意地址登录，生产要限定来源 IP 或 localhost
  - 权限改错会让应用连不上或查询被拒，改完用该账号执行目标 SQL 验证，别只看 SHOW GRANTS 就上线
DOCS: MySQL 8.0 GRANT <https://dev.mysql.com/doc/refman/8.0/en/grant.html>
TAGS: 权限,grant,账号

===== sql-show-engines | sql-mysql | SHOW ENGINES | 入门 =====
TAGLINE: 查看存储引擎及默认引擎
PLAIN: 建表要不要指定 ENGINE、当前默认是 InnoDB 还是别的引擎，SHOW ENGINES 一览。Support 列告诉你引擎是默认（DEFAULT）、可用（YES）还是禁用（NO），排查为什么表不支持事务、行锁时先看这里。
SYNTAX: SHOW [STORAGE] ENGINES
KEYPOINTS:
  - Support 取值：DEFAULT 是默认引擎（8.0 为 InnoDB）、YES 可用、NO 禁用
  - InnoDB 支持事务和行级锁，MEMORY 数据放内存重启丢失，MyISAM 不支持事务
  - 等价查询：SELECT ENGINE, SUPPORT, TRANSACTIONS FROM information_schema.ENGINES
  - 8.0 默认引擎固定为 InnoDB，新建表不写 ENGINE 就是 InnoDB
EXAMPLES:
  [1] 列出所有存储引擎
      SHOW ENGINES;
  [2] 从 information_schema 查引擎与事务支持
      SELECT ENGINE, SUPPORT, TRANSACTIONS FROM information_schema.ENGINES;
PITFALLS:
  - 别只看 Support=YES 就以为生产可用，NO 状态需要改配置才启用
  - 把表引擎混着用会让备份、事务和锁行为不一致，团队约定统一 InnoDB
DOCS: MySQL 8.0 SHOW ENGINES <https://dev.mysql.com/doc/refman/8.0/en/show-engines.html>
TAGS: 引擎,innodb,存储

===== sql-slow-query | sql-mysql | SET GLOBAL | 进阶 =====
TAGLINE: 开慢查询日志，抓执行慢的 SQL
PLAIN: 定位慢 SQL 先开慢查询日志：把 slow_query_log 打开、long_query_time 设成 1 秒，日志就会记录超过阈值的语句。默认日志关闭、阈值 10 秒；日志可以写文件也可以写 mysql.slow_log 表，分析完记得关掉避免磁盘膨胀。
SYNTAX: SET GLOBAL slow_query_log = {ON | OFF}
SET GLOBAL long_query_time = <秒数>
SET GLOBAL log_output = '<FILE|TABLE|NONE>'
KEYPOINTS:
  - slow_query_log 默认关闭（OFF），long_query_time 默认 10 秒；临时开启用 SET GLOBAL
  - log_output 决定输出到文件还是 mysql.slow_log 表，也能同时写；TABLE 模式要留意表增长
  - 记录条件：执行时间超过 long_query_time 且扫描行数达到 min_examined_row_limit；管理语句默认不记录
  - 改全局变量只影响新建连接，已有连接仍用旧值；持久化要写配置文件
EXAMPLES:
  [1] 开启慢查询日志
      SET GLOBAL slow_query_log = ON;
  [2] 把阈值调到 1 秒并确认
      SET GLOBAL long_query_time = 1; SHOW GLOBAL VARIABLES LIKE 'long_query_time';
  [3] 确认输出目标
      SHOW GLOBAL VARIABLES LIKE 'log_output';
  [4] 从日志表里取慢 SQL
      SELECT start_time, query_time, sql_text FROM mysql.slow_log ORDER BY start_time DESC LIMIT 10;
PITFALLS:
  - 忘了关慢日志会持续写盘，磁盘可能被撑满；分析完 SET GLOBAL slow_query_log = OFF
  - 阈值设太小会把日志打爆、影响性能；先 1–2 秒，缩小范围再降
  - long_query_time 是全局默认值，当前连接可能仍是旧值，用 SELECT @@long_query_time 确认
DOCS: MySQL 8.0 慢查询日志 <https://dev.mysql.com/doc/refman/8.0/en/slow-query-log.html>
TAGS: 慢查询,日志,调优

===== sql-optimize-table | sql-mysql | OPTIMIZE TABLE | 进阶 =====
TAGLINE: 重建表回收空间、更新统计信息
PLAIN: 表删了很多数据、文件很大但空间没释放，或者统计信息不准让执行计划跑偏，可以 OPTIMIZE TABLE。InnoDB 下它实际是 ALTER TABLE ... FORCE，重建表并更新索引统计；空间是否会还给操作系统，还取决于 innodb_file_per_table。
SYNTAX: OPTIMIZE [NO_WRITE_TO_BINLOG | LOCAL] TABLE <表名>, ...
KEYPOINTS:
  - InnoDB 里 OPTIMIZE TABLE 映射为 ALTER TABLE ... FORCE，重建表、更新统计信息并释放聚簇索引未用空间
  - 使用在线 DDL，只在准备和提交阶段短暂加排他锁；含 FULLTEXT 索引的表会退化为表拷贝
  - 空间能否还给操作系统取决于 innodb_file_per_table：独立表空间才可能真正释放
  - 输出里 note「Table does not support optimize, doing recreate + analyze instead」是正常提示，status 为 OK 即完成
EXAMPLES:
  [1] 优化单张表
      OPTIMIZE TABLE orders;
  [2] 批量优化多张表
      OPTIMIZE TABLE users, orders;
  [3] 确认独立表空间设置
      SHOW GLOBAL VARIABLES LIKE 'innodb_file_per_table';
PITFALLS:
  - 重建表期间会占额外磁盘空间和 IO，大表要挑低峰期做，并确认磁盘余量
  - InnoDB 日常不必频繁 OPTIMIZE，先判断是空间问题还是统计信息问题
  - 表很大时重建耗时长，期间 DDL 会阻塞后续结构变更，避开发布窗口
DOCS: MySQL 8.0 OPTIMIZE TABLE <https://dev.mysql.com/doc/refman/8.0/en/optimize-table.html>
TAGS: optimize,空间,innodb
