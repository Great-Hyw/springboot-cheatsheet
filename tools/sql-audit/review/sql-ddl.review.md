
===== sql-create-database | sql-ddl | CREATE DATABASE | 入门 =====
TAGLINE: 新建数据库并指定字符集
PLAIN: CREATE DATABASE 用来新建一个库，库是表、视图、索引的容器。建库时顺手指定字符集和排序规则，后面建表就不用反复设置；已经存在时加 IF NOT EXISTS，脚本重复执行也不会报错。
SYNTAX: CREATE {DATABASE | SCHEMA} [IF NOT EXISTS] <库名>
    [DEFAULT] CHARACTER SET <字符集名>
    [DEFAULT] COLLATE <排序规则名>;
KEYPOINTS:
  - DATABASE 和 SCHEMA 是同义词，两种写法效果完全一样
  - IF NOT EXISTS 让库已存在时不报错，但不会校验已有库的字符集
  - CHARACTER SET 决定库里表默认用的字符集，COLLATE 决定比较和排序规则
  - 不写字符集时用服务端默认值，8.0 是 utf8mb4 / utf8mb4_0900_ai_ci
EXAMPLES:
  [1] 创建库并显式指定 utf8mb4 字符集
      CREATE DATABASE IF NOT EXISTS shop CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
  [2] 查看库的字符集和排序规则
      SHOW CREATE DATABASE shop;
PITFALLS:
  - 库已存在且没写 IF NOT EXISTS 会直接报错，建库脚本重跑就失败
  - 建库时的字符集只影响之后新建表的默认值，改已有数据的字符集要另做转换
DOCS: MySQL 8.0 CREATE DATABASE 语法 <https://dev.mysql.com/doc/refman/8.0/en/create-database.html>
TAGS: 数据库,建库,DDL

===== sql-create-table | sql-ddl | CREATE TABLE | 入门 =====
TAGLINE: 定义表结构：列、类型、约束和索引
PLAIN: CREATE TABLE 描述一张表长什么样：有哪些列、每列什么类型、哪里不能为空、主键和外键怎么建。列定义后面也能顺手声明索引和约束；加上 IF NOT EXISTS 可以让建表脚本重复执行不报错。
SYNTAX: CREATE [TEMPORARY] TABLE [IF NOT EXISTS] <表名> (
    <列名> <类型> [NOT NULL] [DEFAULT <默认值>] [AUTO_INCREMENT],
    [PRIMARY KEY (<列名>, ...)],
    [UNIQUE KEY <索引名> (<列名>)],
    [KEY <索引名> (<列名>, ...)],
    [CONSTRAINT <约束名> FOREIGN KEY (<列名>) REFERENCES <父表> (<列名>)]
) [ENGINE = InnoDB] [DEFAULT CHARSET = <字符集>];
KEYPOINTS:
  - 列定义按「列名 类型 约束」的顺序写，NOT NULL、DEFAULT、AUTO_INCREMENT 都是可选项
  - 主键、唯一键、普通索引和外键可以写在列定义后面，一次建表建齐
  - IF NOT EXISTS 只防止表已存在时报错，不检查已有表结构是否一致
  - 表的默认字符集取自库，可以在建表时用 DEFAULT CHARSET 覆盖
EXAMPLES:
  [1] 用户表：自增主键、唯一邮箱、非空和默认值
      CREATE TABLE IF NOT EXISTS users (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          name VARCHAR(50) NOT NULL,
          email VARCHAR(100) NOT NULL,
          age TINYINT UNSIGNED DEFAULT NULL,
          city VARCHAR(20) DEFAULT NULL,
          status VARCHAR(16) NOT NULL DEFAULT 'active',
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uk_users_email (email)
      );
  [2] 订单表：组合索引加指向 users 的外键
      CREATE TABLE IF NOT EXISTS orders (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          user_id INT UNSIGNED NOT NULL,
          amount DECIMAL(10,2) NOT NULL,
          status VARCHAR(16) NOT NULL DEFAULT 'pending',
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_orders_user_status (user_id, status),
          CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      );
  [3] 订单明细表：引用 orders 的外键
      CREATE TABLE IF NOT EXISTS order_items (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          order_id BIGINT UNSIGNED NOT NULL,
          sku VARCHAR(40) NOT NULL,
          qty INT UNSIGNED NOT NULL DEFAULT 1,
          PRIMARY KEY (id),
          KEY idx_items_order (order_id),
          CONSTRAINT fk_items_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE
      );
PITFALLS:
  - 表建好后改列类型只能 ALTER TABLE，大表改类型往往要重建表，尽量一次设计到位
  - TIMESTAMP 只到 2038-01-19，做长期表结构时时间列优先用 DATETIME
DOCS: MySQL 8.0 CREATE TABLE 语法 <https://dev.mysql.com/doc/refman/8.0/en/create-table.html>
TAGS: 建表,表结构,DDL

===== sql-data-types | sql-ddl | DATA TYPES | 入门 =====
TAGLINE: 按存什么数据选对列类型
PLAIN: 选类型就是决定每列能存多大、存多准：整数按范围选 INT 或 BIGINT，金额用 DECIMAL 别用 FLOAT，字符串用 VARCHAR，长文本用 TEXT，时间用 DATETIME。类型选大了浪费空间，选小了会截断或直接报错。
SYNTAX: DATA TYPES（常见列类型）：
<列名> TINYINT | SMALLINT | INT | BIGINT [UNSIGNED]
<列名> DECIMAL(M, D) | FLOAT | DOUBLE
<列名> CHAR(N) | VARCHAR(N) | TEXT
<列名> DATE | DATETIME | TIMESTAMP
KEYPOINTS:
  - INT 占 4 字节，范围 -2147483648 到 2147483647；BIGINT 占 8 字节；UNSIGNED 只存非负数
  - DECIMAL(M,D) 是精确小数，金额必须用它，M 最大 65；FLOAT/DOUBLE 是二进制浮点，会有误差
  - VARCHAR(N) 按实际内容存，CHAR(N) 定长且取出时会去掉尾部空格；TEXT/BLOB 分四档容量
  - DATETIME 范围 1000 到 9999 年不随时区换算，TIMESTAMP 只到 2038-01-19 且按会话时区换算
EXAMPLES:
  [1] 建表时按数据特点选类型
      CREATE TABLE IF NOT EXISTS demo_types (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
          title VARCHAR(100) NOT NULL,
          remark TEXT,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id)
      );
  [2] 对比 DECIMAL 和 DOUBLE 的计算精度
      SELECT CAST('0.1' AS DECIMAL(10,2)) + CAST('0.2' AS DECIMAL(10,2)) AS exact_sum,
             CAST(0.1 AS DOUBLE) + CAST(0.2 AS DOUBLE) AS approx_sum;
PITFALLS:
  - 金额用 FLOAT/DOUBLE 会因浮点误差算错账，存钱一律用 DECIMAL
  - 整数显示宽度（如 INT(11)）从 8.0.17 起已废弃，写类型名就够，不用再写宽度
  - utf8mb4 下 VARCHAR 虽然按字符计数，但整行最大 65535 字节，列开得太宽会建表失败
DOCS: MySQL 8.0 整数类型 <https://dev.mysql.com/doc/refman/8.0/en/integer-types.html> | MySQL 8.0 CHAR 与 VARCHAR 类型 <https://dev.mysql.com/doc/refman/8.0/en/char.html>
TAGS: 数据类型,列类型,DECIMAL
VERSIONNOTE: MySQL 8.0.17 起整数的显示宽度（例如 INT(11)）被废弃，官方手册建议不要再依赖它。

===== sql-primary-key | sql-ddl | PRIMARY KEY | 入门 =====
TAGLINE: 每行的唯一标识，表按它组织数据
PLAIN: 主键唯一标识表里的每一行：不能重复、不能为 NULL，一张表只能有一个。InnoDB 会按主键顺序组织表数据，所以主键要尽量短、稳定、单调递增，自增整数是最常见的选择。
SYNTAX: PRIMARY KEY (<列名>, ...)
或写在列定义后面：<列名> <类型> PRIMARY KEY
KEYPOINTS:
  - 主键自动带唯一索引，并且主键列自动变成 NOT NULL
  - 一张表只能有一个 PRIMARY KEY，索引名固定叫 PRIMARY
  - InnoDB 表数据按主键物理排列（聚簇索引），主键越长二级索引也越大
  - AUTO_INCREMENT 列必须被索引且不能有 DEFAULT，自增值从 1 开始
EXAMPLES:
  [1] 用自增整数做单列主键
      CREATE TABLE IF NOT EXISTS demo_pk (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          name VARCHAR(50) NOT NULL,
          PRIMARY KEY (id)
      );
  [2] 插入三行，主键自动递增
      INSERT INTO demo_pk (name) VALUES ('一'), ('二'), ('三');
  [3] 查看自增主键分配到的值
      SELECT id, name FROM demo_pk;
PITFALLS:
  - 用 UUID 这类随机字符串当主键，插入位置随机会造成页分裂，InnoDB 更适合自增整数
  - 主键重复的插入会直接报错，批量导入要用 INSERT IGNORE 或 ON DUPLICATE KEY UPDATE
DOCS: MySQL 8.0 主键优化（聚簇索引） <https://dev.mysql.com/doc/refman/8.0/en/primary-key-optimization.html>
TAGS: 主键,聚簇索引,AUTO_INCREMENT

===== sql-constraints | sql-ddl | CONSTRAINTS | 进阶 =====
TAGLINE: 非空、唯一、默认值和检查约束
PLAIN: 约束是数据库替你做的校验：列不能为空、值不能重复、没传值时给默认值、取值范围要合法。能放进数据库的约束就别只写在业务代码里，否则手工改数据、脚本导入、并发写入都可能绕过校验留下脏数据。
SYNTAX: CONSTRAINTS（列级与表级常见写法）：
<列名> <类型> NOT NULL DEFAULT <默认值>
<列名> <类型> UNIQUE
[CONSTRAINT <约束名>] CHECK (<表达式>)
[CONSTRAINT <约束名>] UNIQUE (<列名>, ...)
KEYPOINTS:
  - NOT NULL 列不能写 NULL；DEFAULT 只在插入时没给该列才生效
  - UNIQUE 允许出现多个 NULL，PRIMARY KEY 不允许 NULL，两者语义不同
  - CHECK 约束从 8.0.16 起才会真正执行，之前版本只解析语法但会忽略
  - 不显式命名时 MySQL 会自动生成约束名，显式命名要避免和已有约束冲突
EXAMPLES:
  [1] 在列定义上写非空、唯一、默认值和 CHECK
      CREATE TABLE IF NOT EXISTS demo_constraints (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          email VARCHAR(100) NOT NULL,
          age TINYINT UNSIGNED DEFAULT NULL,
          status ENUM('active', 'disabled') NOT NULL DEFAULT 'active',
          PRIMARY KEY (id),
          UNIQUE KEY uk_demo_email (email),
          CONSTRAINT chk_demo_age CHECK (age BETWEEN 0 AND 150)
      );
  [2] 插入符合约束的数据
      INSERT INTO demo_constraints (email, age) VALUES ('a@example.com', 30), ('b@example.com', NULL);
  [3] 查看表上的约束定义
      SHOW CREATE TABLE demo_constraints;
PITFALLS:
  - CHECK 写在 5.7 上不报错也不校验，升级到 8.0 后同样的 DDL 才开始真正拦截脏数据
  - UNIQUE 对 NULL 不生效，多行 NULL 不算冲突，别把可空列的唯一性当业务保证
  - 给已有表加约束会先校验存量数据，历史脏数据会让 ALTER TABLE 执行失败
DOCS: MySQL 8.0 CREATE TABLE 列约束 <https://dev.mysql.com/doc/refman/8.0/en/create-table.html> | MySQL 8.0 CHECK 约束 <https://dev.mysql.com/doc/refman/8.0/en/create-table-check-constraints.html>
TAGS: 约束,CHECK,UNIQUE,NOT NULL
VERSIONNOTE: CHECK 约束在 MySQL 8.0.16 才开始真正执行，之前的版本只解析 CHECK 语法但会忽略。

===== sql-foreign-key | sql-ddl | FOREIGN KEY | 进阶 =====
TAGLINE: 把子表绑到父表，保证引用有效
PLAIN: 外键把子表的列绑到父表的主键或唯一键上，保证不会出现指向不存在父行的数据。它同时规定删除和更新父行时子表怎么办：级联、置空还是拒绝。外键由 InnoDB 强制检查，能挡住脏数据，但会给写入加锁和开销。
SYNTAX: FOREIGN KEY (<列名>) REFERENCES <父表> (<列名>)
    [ON DELETE {RESTRICT | CASCADE | SET NULL | NO ACTION | SET DEFAULT}]
    [ON UPDATE {RESTRICT | CASCADE | SET NULL | NO ACTION | SET DEFAULT}]
KEYPOINTS:
  - 子表的外键列需要索引，没有合适索引时 InnoDB 会自动创建
  - 父表被引用的列必须有索引，通常就是主键或唯一键
  - ON DELETE / ON UPDATE 的动作有 RESTRICT、CASCADE、SET NULL、NO ACTION、SET DEFAULT
  - 外键检查会给父子行加锁，高并发写入时要评估开销，导数据可临时 FOREIGN_KEY_CHECKS=0
EXAMPLES:
  [1] 先建被引用的父表
      CREATE TABLE IF NOT EXISTS demo_fk_parent (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          name VARCHAR(30) NOT NULL,
          PRIMARY KEY (id)
      );
  [2] 子表声明外键，父行删除时级联删子行
      CREATE TABLE IF NOT EXISTS demo_fk_child (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          parent_id INT UNSIGNED NOT NULL,
          PRIMARY KEY (id),
          CONSTRAINT fk_child_parent FOREIGN KEY (parent_id)
              REFERENCES demo_fk_parent (id) ON DELETE CASCADE
      );
  [3] 插入父行，再用 LAST_INSERT_ID 插子行
      INSERT INTO demo_fk_parent (name) VALUES ('A');
      INSERT INTO demo_fk_child (parent_id) VALUES (LAST_INSERT_ID());
  [4] 删父行，子行被级联删除
      DELETE FROM demo_fk_parent WHERE id = 1;
      SELECT COUNT(*) AS child_left FROM demo_fk_child;
PITFALLS:
  - 外键列和父列的类型要兼容：整数要同大小同符号，字符串要同字符集同排序规则，否则建外键失败
  - ON DELETE CASCADE 会连带删子表数据，改外键动作前先查清业务依赖
  - 大表加外键要校验存量数据并加锁，务必在低峰执行，必要时先人工确认数据一致
DOCS: MySQL 8.0 外键约束 <https://dev.mysql.com/doc/refman/8.0/en/create-table-foreign-keys.html>
TAGS: 外键,级联,引用完整性
VERSIONNOTE: MySQL 8.0.16 起 FOREIGN KEY 后面的索引名会被忽略、约束名自动生成；要固定名字请用 CONSTRAINT 显式指定。

===== sql-alter-table | sql-ddl | ALTER TABLE | 进阶 =====
TAGLINE: 改已有表：加列、改类型、加索引
PLAIN: ALTER TABLE 改已有表的结构：加列、改类型、删列、加索引、加约束。MySQL 8.0 有 INSTANT、INPLACE、COPY 三种算法，能原地完成的尽量原地做；但删列、改类型这类操作仍可能拷整张表，大表要在低峰动。
SYNTAX: ALTER TABLE <表名> <操作> [, <操作> ...];
常用操作：
ADD COLUMN <列名> <类型> | MODIFY COLUMN <列名> <新类型> | CHANGE COLUMN <旧名> <新名> <类型>
DROP COLUMN <列名> | ADD INDEX <索引名> (<列名>) | ADD CONSTRAINT <约束名> ...
KEYPOINTS:
  - 一条 ALTER TABLE 可用逗号合并多个操作，只重建或扫描一次表
  - 不指定 ALGORITHM 时优先 INSTANT，其次 INPLACE，都不支持才用 COPY
  - INSTANT 只改元数据，例如在表尾加列；改列类型、删列通常要重建表
  - DROP COLUMN 会永久删掉该列数据，执行前先备份并确认没有代码还在读它
EXAMPLES:
  [1] 先建一张演示表
      CREATE TABLE IF NOT EXISTS demo_alter (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
          PRIMARY KEY (id)
      );
  [2] 加一列可空的备注字段
      ALTER TABLE demo_alter ADD COLUMN note VARCHAR(100) NULL;
  [3] 改列类型并补上非空和默认值
      ALTER TABLE demo_alter MODIFY COLUMN note VARCHAR(200) NOT NULL DEFAULT '';
  [4] 加索引，再删掉这列
      ALTER TABLE demo_alter ADD INDEX idx_note (note);
      ALTER TABLE demo_alter DROP COLUMN note;
PITFALLS:
  - 大表 ALTER 可能长时间锁表或拷表，线上要用 gh-ost、pt-osc 这类工具在线变更
  - 给已有列加 NOT NULL 前要先把 NULL 清掉，否则语句直接报错
  - 指定 ALGORITHM 但该操作不支持时会报错，不会偷偷降级成别的算法
DOCS: MySQL 8.0 ALTER TABLE 语法 <https://dev.mysql.com/doc/refman/8.0/en/alter-table.html>
TAGS: 改表,加列,在线DDL

===== sql-drop-table | sql-ddl | DROP TABLE | 入门 =====
TAGLINE: 删除整张表和它的全部数据
PLAIN: DROP TABLE 直接删掉表定义和表里的全部数据，不能回滚，也不像 DELETE 那样能按条件只删部分行。删之前先确认表名、做好备份、看清有没有外键或视图依赖，别在生产库上随手执行。
SYNTAX: DROP [TEMPORARY] TABLE [IF EXISTS] <表名> [, <表名> ...]
    [RESTRICT | CASCADE];
KEYPOINTS:
  - 一次删表会移除表定义和所有数据，事务 ROLLBACK 也救不回来
  - IF EXISTS 让表不存在时不报错，适合放在初始化或迁移脚本里
  - RESTRICT 和 CASCADE 在 MySQL 里只是兼容写法，实际什么也不做
  - 加 TEMPORARY 只删临时表，可避免误删同名正式表
EXAMPLES:
  [1] 先建两张演示表
      CREATE TABLE IF NOT EXISTS demo_drop_a (id INT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS demo_drop_b (id INT PRIMARY KEY);
  [2] 一条语句删除多张表
      DROP TABLE IF EXISTS demo_drop_a, demo_drop_b;
  [3] 只删临时表，不碰正式表
      CREATE TEMPORARY TABLE IF NOT EXISTS tmp_demo (id INT PRIMARY KEY);
      DROP TEMPORARY TABLE IF EXISTS tmp_demo;
PITFALLS:
  - 没写 IF EXISTS 时表不存在会报错；多表删除中途失败可能只删掉一部分
  - 有外键引用的父表不能直接删，要先删子表或先去掉外键
  - DROP TABLE 属于 DDL 会隐式提交当前事务，在事务里删表回滚无效
DOCS: MySQL 8.0 DROP TABLE 语法 <https://dev.mysql.com/doc/refman/8.0/en/drop-table.html>
TAGS: 删表,DDL,危险操作

===== sql-create-view | sql-ddl | CREATE VIEW | 进阶 =====
TAGLINE: 给常用查询起名字，复用逻辑
PLAIN: 视图就是给一条 SELECT 起个名字存进数据库，查视图等于执行它里面那条查询，本身不存数据。适合把多表连接、常用过滤条件封装起来，让调用方只看到需要的列，也可以配合权限只暴露部分数据。
SYNTAX: CREATE [OR REPLACE] [ALGORITHM = {UNDEFINED | MERGE | TEMPTABLE}]
    VIEW <视图名> AS <SELECT 语句>
    [WITH [CASCADED | LOCAL] CHECK OPTION];
KEYPOINTS:
  - 视图不存数据，每次查询视图都会重新执行底层 SELECT
  - MERGE 把视图定义合并进外层查询，TEMPTABLE 先物化到临时表，UNDEFINED 交给优化器选
  - 简单的一对一视图可以 UPDATE/INSERT/DELETE，带聚合、DISTINCT、GROUP BY、UNION 等通常不可更新
  - WITH CHECK OPTION 限制通过视图写入的行必须满足视图的 WHERE 条件
EXAMPLES:
  [1] 封装「只看活跃用户」的查询
      CREATE OR REPLACE VIEW v_active_users AS
      SELECT id, name, email, city
      FROM users
      WHERE status = 'active';
  [2] 像表一样查视图
      SELECT id, name FROM v_active_users;
  [3] 用视图封装按用户汇总的订单金额
      CREATE OR REPLACE VIEW v_order_total AS
      SELECT o.user_id, SUM(o.amount) AS total
      FROM orders o
      GROUP BY o.user_id;
  [4] 按汇总结果过滤
      SELECT * FROM v_order_total WHERE total >= 500;
PITFALLS:
  - 底层表改列名或删列后，视图可能直接报错，需要重建视图
  - 视图套视图、TEMPTABLE 视图太多会放大查询开销，链路要控制层数
  - 带函数或表达式的列通常不可更新，通过视图写入前先确认可更新性
DOCS: MySQL 8.0 CREATE VIEW 语法 <https://dev.mysql.com/doc/refman/8.0/en/create-view.html>
TAGS: 视图,封装,可更新视图

===== sql-charset-collation | sql-ddl | CHARACTER SET | 进阶 =====
TAGLINE: 字符集决定能存什么、排序规则决定怎么比
PLAIN: 字符集决定能存哪些字符、每个字符占几个字节，排序规则决定字符串怎么比较和排序。中文和 emoji 都用 utf8mb4；8.0 的默认字符集就是 utf8mb4，但连老系统、迁库时仍要显式写明，避免客户端和表不一致导致乱码。
SYNTAX: CHARACTER SET <字符集名> [COLLATE <排序规则名>]
可写在：建库、建表、列定义、字符串字面量（_utf8mb4'...' COLLATE ...）
KEYPOINTS:
  - utf8mb4 才是完整 UTF-8，能存 emoji；MySQL 里的 utf8 是 utf8mb3 的别名，只占 3 字节
  - 字符集和排序规则可以设在服务端、库、表、列、字面量五级，就近生效
  - utf8mb4_0900_ai_ci 不区分大小写和重音；要区分大小写可用 utf8mb4_0900_as_cs 或 utf8mb4_bin
  - 两个列排序规则不一致时比较可能用不上索引，关联字段要统一字符集
EXAMPLES:
  [1] 建库时指定 utf8mb4 和 0900 排序规则
      CREATE DATABASE IF NOT EXISTS demo_charset CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
  [2] 到列级别单独指定字符集和排序规则
      CREATE TABLE IF NOT EXISTS demo_charset.t1 (
          id INT PRIMARY KEY,
          nickname VARCHAR(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci
      );
  [3] 查看服务端默认字符集和排序规则
      SHOW VARIABLES LIKE 'character_set_server';
      SHOW VARIABLES LIKE 'collation_server';
PITFALLS:
  - utf8 别名只能存 3 字节字符，存 emoji 会报 Incorrect string value
  - 连接字符集（SET NAMES）和表字符集不一致时会乱码或截断，客户端要先统一
  - 两表关联字段字符集不同（utf8mb4 对 latin1）时索引可能失效，比较前先统一
DOCS: MySQL 8.0 字符集与排序规则 <https://dev.mysql.com/doc/refman/8.0/en/charset.html> | MySQL 8.0 可用字符集列表 <https://dev.mysql.com/doc/refman/8.0/en/charset-charsets.html>
TAGS: 字符集,乱码,排序规则
VERSIONNOTE: MySQL 8.0 的默认字符集是 utf8mb4、默认排序规则是 utf8mb4_0900_ai_ci（官方字符集章节原文），所以 8.0 上不写 CHARACTER SET 一般也是 utf8mb4。

===== sql-create-index | sql-index | CREATE INDEX | 入门 =====
TAGLINE: 给已有表的列加索引
PLAIN: CREATE INDEX 给已有表的列加索引，让按这列查询、排序、连接时不必扫全表。索引能加速读，但会拖慢写入并占磁盘；只给真正出现在 WHERE、JOIN、ORDER BY 里的列建，优先用组合索引一次覆盖多个条件。
SYNTAX: CREATE [UNIQUE | FULLTEXT | SPATIAL] INDEX <索引名>
    ON <表名> (<列名> [(<长度>)], ...)
    [ALGORITHM = {DEFAULT | INPLACE | COPY}];
KEYPOINTS:
  - 普通索引允许重复值，UNIQUE INDEX 额外保证列值唯一
  - 索引名在同一张表内唯一，建议用 idx_表名_列名 这类可读命名
  - 建索引会读全表并排序，大表要在低峰建；8.0 支持 ALGORITHM=INPLACE 减少阻塞
  - InnoDB 二级索引的叶子节点存主键值，查到索引后还要回表取其他列
EXAMPLES:
  [1] 给用户的城市列建普通索引
      CREATE INDEX idx_users_city ON users (city);
  [2] 给订单创建时间建索引，加速按时间范围查询
      CREATE INDEX idx_orders_created_at ON orders (created_at);
  [3] 确认查询走了新建的索引
      EXPLAIN SELECT id, name FROM users WHERE city = '上海';
PITFALLS:
  - 列上套函数、隐式类型转换、组合索引不满足最左前缀，都会让索引用不上
  - 同一列上重复建索引或建冗余索引只会浪费写入性能，加之前先 SHOW INDEX 看一眼
  - 只有两三种取值的低基数列，单独建索引通常不如放进组合索引里有用
DOCS: MySQL 8.0 CREATE INDEX 语法 <https://dev.mysql.com/doc/refman/8.0/en/create-index.html>
TAGS: 索引,建索引,查询优化

===== sql-composite-index | sql-index | COMPOSITE INDEX | 进阶 =====
TAGLINE: 多列放进一个索引，按最左前缀生效
PLAIN: 组合索引把多列放进同一个索引，适合一条查询里经常一起出现的条件，比如先按 user_id 再按 status。它遵循最左前缀：查询条件要从第一列开始连续用上才能命中后面的列，跳过前面的列就用不上。
SYNTAX: COMPOSITE INDEX（组合索引）的建法：
CREATE [UNIQUE] INDEX <索引名> ON <表名> (<列1>, <列2>, ...);
查询条件必须从最左列开始连续用到索引列才能命中
KEYPOINTS:
  - 组合索引 (a, b, c) 能以 (a)、(a, b)、(a, b, c) 作为查找前缀，单查 b 或 (b, c) 不行
  - 列顺序按查询频率和区分度定：最常用、等值条件多的列放最左边
  - 一个组合索引可以同时服务 WHERE、ORDER BY 和覆盖索引，比多个单列索引更省
  - 对最左列用范围条件（>、<、BETWEEN）时，等值列只能当过滤条件，没法再用于定位
EXAMPLES:
  [1] 建一张演示表
      CREATE TABLE IF NOT EXISTS demo_composite (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          user_id INT UNSIGNED NOT NULL,
          status VARCHAR(16) NOT NULL,
          amount DECIMAL(10,2) NOT NULL,
          PRIMARY KEY (id)
      );
  [2] 建 (user_id, status) 组合索引并插入几行数据
      CREATE INDEX idx_dc_user_status ON demo_composite (user_id, status);
      INSERT INTO demo_composite (user_id, status, amount) VALUES (1, 'paid', 10.00), (2, 'paid', 20.00), (1, 'pending', 30.00);
  [3] 从最左列 user_id 查，能命中索引
      EXPLAIN SELECT * FROM demo_composite WHERE user_id = 1;
  [4] 只查 status 跳过最左列，索引失效走全表扫描
      EXPLAIN SELECT * FROM demo_composite WHERE status = 'paid';
PITFALLS:
  - 组合索引 (user_id, status) 下只写 status = 'paid' 用不上索引，执行计划会变成全表扫描
  - 把区分度最低的列放最左，索引过滤效果很差，等于白建
  - 已经有 (a, b) 组合索引时再单独建 (a) 属于冗余，只会拖慢写入
DOCS: MySQL 8.0 多列索引与最左前缀 <https://dev.mysql.com/doc/refman/8.0/en/multiple-column-indexes.html>
TAGS: 组合索引,最左前缀,索引顺序

===== sql-explain | sql-index | EXPLAIN | 进阶 =====
TAGLINE: 看优化器打算怎么执行这条查询
PLAIN: EXPLAIN 不真跑查询，只让优化器给出执行计划：走哪个索引、估算扫多少行、有没有额外排序。排查慢查询先看它，重点盯 type、key、rows、Extra 四列，比凭感觉加索引靠谱。
SYNTAX: EXPLAIN [FORMAT = {TRADITIONAL | JSON | TREE}]
    <SELECT | INSERT | UPDATE | DELETE 语句>;
KEYPOINTS:
  - type 表示访问类型，从好到坏常见为 const、eq_ref、ref、range、index、ALL，ALL 是全表扫描
  - possible_keys 是候选索引，key 是实际选中的索引；key 为 NULL 说明这次没走索引
  - rows 是估算需要检查的行数，不是返回行数；filtered 是条件过滤后剩下的百分比
  - Extra 里 Using index 是覆盖索引，Using where 是回表后再过滤，Using filesort 和 Using temporary 往往要优化
EXAMPLES:
  [1] 看按 user_id 查询的执行计划
      EXPLAIN SELECT * FROM orders WHERE user_id = 1;
  [2] 只按 status 查，组合索引最左前缀不满足
      EXPLAIN SELECT * FROM orders WHERE status = 'paid';
  [3] 用树形格式看更细的计划
      EXPLAIN FORMAT=TREE SELECT id, amount FROM orders WHERE user_id = 1;
PITFALLS:
  - rows 只是估算，数据分布倾斜时偏差会很大，必要时 ANALYZE TABLE 更新统计信息
  - EXPLAIN 显示走了索引不代表一定更快，回表太多时可能比全表扫描还慢
  - 只看 key 有值还不够，要结合 type 和 Extra 一起判断索引是不是真用上了
DOCS: MySQL 8.0 EXPLAIN 语句 <https://dev.mysql.com/doc/refman/8.0/en/explain.html> | MySQL 8.0 EXPLAIN 输出列说明 <https://dev.mysql.com/doc/refman/8.0/en/explain-output.html>
TAGS: 执行计划,慢查询,优化

===== sql-covering-index | sql-index | COVERING INDEX | 进阶 =====
TAGLINE: 查询要的列都在索引里，不用回表
PLAIN: 如果一条查询要的列都在索引里，MySQL 只扫索引就能拿到结果，不用回表再读整行，这就是覆盖索引。EXPLAIN 的 Extra 出现 Using index 就是覆盖了；把 SELECT 的列收窄，或把常用列加进组合索引，常能明显减少 IO。
SYNTAX: COVERING INDEX（覆盖索引）：查询涉及的列全部包含在同一个索引中，
EXPLAIN 的 Extra 显示 Using index，不需要回表读取整行。
KEYPOINTS:
  - 覆盖索引指查询用到的列全部在同一个索引里，Extra 显示 Using index
  - 覆盖索引通常比全表扫描快，因为索引通常比整张表的数据小，扫的页更少
  - InnoDB 二级索引的叶子存索引列加主键，所以索引里天然包含主键列
  - 覆盖索引减少回表，但索引列越多索引越大，别为了覆盖盲目塞列
EXAMPLES:
  [1] 查询列都在 (user_id, status) 索引里，Extra 显示 Using index
      EXPLAIN SELECT user_id, status FROM orders WHERE user_id = 1;
  [2] id 是主键，也在二级索引里，同样能覆盖
      EXPLAIN SELECT id, user_id, status FROM orders WHERE user_id = 1;
  [3] SELECT * 要回表取其他列，覆盖索引用不上
      EXPLAIN SELECT * FROM orders WHERE user_id = 1;
PITFALLS:
  - SELECT * 几乎必然回表，覆盖索引用不上，查询只取需要的列
  - 索引列顺序不影响覆盖，但 WHERE 条件仍要满足最左前缀才能定位到行
  - EXPLAIN 里 key 有值只说明用了索引，Extra 里出现 Using index 才算真的覆盖
DOCS: MySQL 8.0 EXPLAIN 输出中的 Using index <https://dev.mysql.com/doc/refman/8.0/en/explain-output.html> | MySQL 8.0 索引的工作原理 <https://dev.mysql.com/doc/refman/8.0/en/mysql-indexes.html>
TAGS: 覆盖索引,回表,IO优化

===== sql-index-not-used | sql-index | INDEX NOT USED | 进阶 =====
TAGLINE: 索引失效的常见原因和排查
PLAIN: 建了索引不代表查询一定用得上。EXPLAIN 里 key 为 NULL、type 为 ALL，说明这次仍是全表扫描；常见原因是条件写法让索引失效，或者优化器估算全表更快。先复现执行计划，再改 SQL 或索引，别盲目加索引。
SYNTAX: INDEX NOT USED（索引失效的典型特征）：
EXPLAIN 里 type = ALL、key = NULL、possible_keys 为空或没有目标索引；
常见原因：列上套函数、隐式类型转换、LIKE '%...' 前导通配、组合索引不满足最左前缀、字符集或排序规则不一致
KEYPOINTS:
  - 列上套函数或表达式时（如 DATE(created_at) = '2026-01-01'）普通索引无法直接用于定位
  - 字符串列和数字比较会触发隐式转换，可能导致索引失效，手册明确说字符串列这种比较会排除索引
  - LIKE 以 % 开头无法用普通 B 树索引定位；只有前缀匹配 'abc%' 才可能走索引
  - 组合索引不满足最左前缀、两列字符集或排序规则不一致，也会让索引用不上
EXAMPLES:
  [1] 列上套 DATE() 函数，索引失效
      EXPLAIN SELECT * FROM users WHERE DATE(created_at) = '2026-01-01';
  [2] 前导通配的 LIKE 无法用索引定位
      EXPLAIN SELECT * FROM users WHERE email LIKE '%example.com';
  [3] 字符串列和数字比较触发隐式转换
      EXPLAIN SELECT * FROM users WHERE email = 123;
PITFALLS:
  - 函数套在索引列上时改写成范围条件（created_at >= 当天 0 点且小于次日 0 点）才能走索引
  - email 这类字符串列误传数字会扫全表，参数类型要严格按列类型传
  - 小表只有几行时优化器会故意选全表扫描，别在测试小表上判断索引好坏
DOCS: MySQL 8.0 索引使用与隐式转换 <https://dev.mysql.com/doc/refman/8.0/en/mysql-indexes.html> | MySQL 8.0 避免全表扫描 <https://dev.mysql.com/doc/refman/8.0/en/table-scan-avoidance.html>
TAGS: 索引失效,隐式转换,全表扫描

===== sql-index-hint | sql-index | INDEX HINT | 进阶 =====
TAGLINE: 提示优化器该用或不该用哪个索引
PLAIN: 索引提示用来干预优化器选索引：USE INDEX 只允许用列出的索引，IGNORE INDEX 排除某些索引，FORCE INDEX 在表扫描代价很高时强制优先用索引。它是应急手段，优化器估算不准时才用，用错了反而更慢。
SYNTAX: INDEX HINT（表名后面跟提示）：
<表名> USE INDEX (<索引名>, ...)
<表名> IGNORE INDEX (<索引名>, ...)
<表名> FORCE INDEX (<索引名>, ...)
KEYPOINTS:
  - USE INDEX 限定候选索引，但条件本身用不上时仍会退化成全表扫描
  - IGNORE INDEX 用来排除走错索引的情况，比 FORCE INDEX 温和
  - FORCE INDEX 假定全表扫描非常昂贵，能走索引就尽量走索引
  - 8.0.20 起推荐使用 JOIN_INDEX、NO_INDEX 等优化器 hint 替代旧式索引提示
EXAMPLES:
  [1] 只允许使用组合索引
      EXPLAIN SELECT * FROM orders USE INDEX (idx_orders_user_status) WHERE user_id = 1;
  [2] 排除组合索引，看优化器改走什么
      EXPLAIN SELECT * FROM orders IGNORE INDEX (idx_orders_user_status) WHERE user_id = 1;
  [3] 强制用组合索引，但条件不满足最左前缀时仍然失效
      EXPLAIN SELECT * FROM orders FORCE INDEX (idx_orders_user_status) WHERE status = 'paid';
PITFALLS:
  - USE INDEX 和 FORCE INDEX 都不能让不满足最左前缀的条件用上索引，实测 type 仍是 ALL
  - 索引改名或删除后，写死名字的提示会报错或失效，升级前要检查一遍
  - 用提示强行固定执行计划可能随数据增长变慢，优先改 SQL 或补合适的索引
DOCS: MySQL 8.0 索引提示 <https://dev.mysql.com/doc/refman/8.0/en/index-hints.html>
TAGS: 索引提示,FORCE INDEX,执行计划

===== sql-prefix-index | sql-index | PREFIX INDEX | 进阶 =====
TAGLINE: 只取字符串前几位建索引，省空间
PLAIN: 前缀索引只取列值的前 N 个字符建索引，适合 URL、邮箱、备注这类长字符串列，能明显减小索引体积。代价是索引只保证前缀级定位，查完整值时可能要多回表过滤；N 取到区分度够用就行。
SYNTAX: PREFIX INDEX（前缀索引）：
CREATE INDEX <索引名> ON <表名> (<列名>(<前缀长度>));
KEYPOINTS:
  - 语法是列名(length)，非二进制字符串按字符数，二进制类型按字节数；CHAR、VARCHAR、BINARY、VARBINARY 都能用
  - BLOB 和 TEXT 建索引必须指定前缀长度，不能整列建
  - 前缀越短索引越小，但区分度越低，回表过滤的行越多
  - 前缀索引只按前缀定位，不能当整列的唯一性约束用，唯一性要建在完整列上
EXAMPLES:
  [1] 给用户名前 3 个字符建前缀索引
      CREATE INDEX idx_users_name_prefix ON users (name(3));
  [2] 前缀匹配能用上这个索引
      EXPLAIN SELECT id, name FROM users WHERE name LIKE '张%';
  [3] 前导通配的 LIKE 用不上前缀索引
      EXPLAIN SELECT id FROM users WHERE name LIKE '%三';
PITFALLS:
  - 只取前 1 到 2 个字符区分度太低，索引几乎起不到过滤作用
  - 前缀索引无法保证完整值唯一，别拿它当唯一约束使用
  - 对完整列做排序或等值比较时，可能因为只存前缀而无法覆盖，需要回表
DOCS: MySQL 8.0 列索引与前缀长度 <https://dev.mysql.com/doc/refman/8.0/en/column-indexes.html> | MySQL 8.0 CREATE INDEX 语法 <https://dev.mysql.com/doc/refman/8.0/en/create-index.html>
TAGS: 前缀索引,长字符串,索引体积

===== sql-start-transaction | sql-transaction | START TRANSACTION | 入门 =====
TAGLINE: 显式开启一个事务
PLAIN: START TRANSACTION 显式开启一个事务：之后的 INSERT、UPDATE、DELETE 要么一起 COMMIT 生效，要么 ROLLBACK 全部撤销。它把当前会话的自动提交临时关掉，直到事务结束；转账、扣库存这类要么全做要么全不做的操作都靠它。
SYNTAX: START TRANSACTION
    [WITH CONSISTENT SNAPSHOT | READ WRITE | READ ONLY];
也可以简写：BEGIN;
KEYPOINTS:
  - START TRANSACTION 或 BEGIN 开启事务，事务进行期间 autocommit 相当于关闭
  - 结束必须 COMMIT 或 ROLLBACK，连接断开时未提交的事务会被回滚
  - READ ONLY 开启只读事务，适合只读报表，事务里修改正式表会被拒绝（临时表除外）
  - WITH CONSISTENT SNAPSHOT 在事务开始时就建立一致性快照
EXAMPLES:
  [1] 开启事务、插入一行、回滚掉
      CREATE TABLE IF NOT EXISTS demo_tx (id INT UNSIGNED NOT NULL AUTO_INCREMENT, amount DECIMAL(10,2) NOT NULL, PRIMARY KEY (id));
      START TRANSACTION;
      INSERT INTO demo_tx (amount) VALUES (100.00);
      ROLLBACK;
  [2] 只读事务里只做查询
      START TRANSACTION READ ONLY;
      SELECT COUNT(*) AS total FROM demo_tx;
      COMMIT;
  [3] 事务结束后自动提交状态恢复为 1
      SELECT @@autocommit;
PITFALLS:
  - 事务里执行 DDL（CREATE、ALTER、DROP）会隐式提交，前面的修改会提前生效
  - 长事务一直不提交会占锁、撑大 undo 日志，业务代码要尽快结束事务
  - 连接断开不会自动提交，未提交的修改会丢，但也别指望它当回滚开关
DOCS: MySQL 8.0 START TRANSACTION / COMMIT / ROLLBACK <https://dev.mysql.com/doc/refman/8.0/en/commit.html>
TAGS: 事务,只读事务,一致性快照

===== sql-commit-rollback | sql-transaction | COMMIT | 入门 =====
TAGLINE: 提交或回滚事务里的修改
PLAIN: COMMIT 把当前事务里的修改永久写进数据库，ROLLBACK 把这次事务的所有修改撤销掉。显式事务里两者必须执行一个；自动提交模式下每条语句本身就是小事务，写 COMMIT 更多是养成了显式收尾的习惯。
SYNTAX: COMMIT [WORK] [AND [NO] CHAIN] [[NO] RELEASE];
ROLLBACK [WORK];
KEYPOINTS:
  - COMMIT 之后修改不能再回滚；ROLLBACK 撤销当前事务内所有未提交修改
  - autocommit=1 时每条语句自动提交，只有显式 START TRANSACTION 后才由你控制
  - 事务里夹了 DDL 会隐式提交，DDL 之前的修改也一并生效、无法回滚
  - 连接断开时服务器会回滚未提交的事务，不会留下半截数据
EXAMPLES:
  [1] 提交后修改永久生效
      START TRANSACTION;
      INSERT INTO demo_tx (amount) VALUES (200.00);
      COMMIT;
  [2] 回滚撤销本次更新
      START TRANSACTION;
      UPDATE demo_tx SET amount = 300.00 WHERE amount = 200.00;
      ROLLBACK;
  [3] 确认回滚后还是原来的 200，没有被改成 300
      SELECT amount FROM demo_tx ORDER BY id DESC LIMIT 1;
PITFALLS:
  - 以为在事务里但 autocommit=1，每条语句已经自动提交，后面 ROLLBACK 什么也撤不掉
  - 迁移脚本把 DDL 和 DML 混在一个事务里，DDL 隐式提交后失败会留下部分结果
  - 大批量删除或更新塞进一个超大事务，锁和 undo 会拖垮整个实例，要分批提交
DOCS: MySQL 8.0 COMMIT / ROLLBACK 语法 <https://dev.mysql.com/doc/refman/8.0/en/commit.html> | MySQL 8.0 隐式提交的语句 <https://dev.mysql.com/doc/refman/8.0/en/implicit-commit.html>
TAGS: 提交,回滚,事务

===== sql-savepoint | sql-transaction | SAVEPOINT | 进阶 =====
TAGLINE: 事务里的中间检查点，可部分回滚
PLAIN: 保存点是事务里的中间检查点：大事务执行到一半发现某步错了，可以 ROLLBACK TO SAVEPOINT 只撤销这之后的部分，前面的修改保留，事务本身也不结束。适合批量处理里按条回退、子流程失败不影响整体。
SYNTAX: SAVEPOINT <保存点名>;
ROLLBACK [WORK] TO [SAVEPOINT] <保存点名>;
RELEASE SAVEPOINT <保存点名>;
KEYPOINTS:
  - SAVEPOINT 在事务内打点，名字允许重复，重名会覆盖旧点
  - ROLLBACK TO SAVEPOINT 只撤销该点之后的修改，不结束事务
  - 该点之后创建的保存点会一起被删除，之前的保存点保留
  - 事务提交或整体回滚后，保存点全部消失；ROLLBACK TO 不释放之前的行锁
EXAMPLES:
  [1] 回滚到保存点，保留保存点之前的插入
      START TRANSACTION;
      INSERT INTO demo_tx (amount) VALUES (10.00);
      SAVEPOINT sp1;
      INSERT INTO demo_tx (amount) VALUES (20.00);
      ROLLBACK TO SAVEPOINT sp1;
      COMMIT;
  [2] 验证只留下了 10.00，20.00 被撤销
      SELECT amount FROM demo_tx WHERE amount IN (10.00, 20.00);
  [3] 释放保存点后继续提交
      START TRANSACTION;
      SAVEPOINT sp_a;
      RELEASE SAVEPOINT sp_a;
      COMMIT;
PITFALLS:
  - 保存点只在当前事务有效，事务提交后再 ROLLBACK TO 会报 SAVEPOINT does not exist
  - ROLLBACK TO 不会释放保存点之前的行锁，锁一直持有到事务结束
  - 应用层把保存点当嵌套事务用时要保证异常路径回滚到对应点，否则状态不干净
DOCS: MySQL 8.0 SAVEPOINT 语法 <https://dev.mysql.com/doc/refman/8.0/en/savepoint.html>
TAGS: 保存点,部分回滚,事务

===== sql-isolation-level | sql-transaction | SET TRANSACTION | 进阶 =====
TAGLINE: 设置事务隔离级别：读多新才叫新
PLAIN: 隔离级别决定并发事务之间能看到对方多少已提交或未提交的修改。InnoDB 默认 REPEATABLE READ：同一事务里重复读同一行结果不变；READ COMMITTED 每条语句重新取快照；SERIALIZABLE 最严格但并发最差。改之前先确认业务能接受哪种一致性。
SYNTAX: SET [GLOBAL | SESSION] TRANSACTION
    ISOLATION LEVEL
        {READ UNCOMMITTED | READ COMMITTED | REPEATABLE READ | SERIALIZABLE};
KEYPOINTS:
  - InnoDB 默认隔离级别是 REPEATABLE READ，用 MVCC 快照读保证同一事务内结果稳定
  - READ COMMITTED 每条语句新建快照，能读到别人新提交的值，同一事务两次查可能不同
  - SET TRANSACTION 不带 SESSION 或 GLOBAL 时只对下一条事务生效
  - 隔离级别只影响读行为，死锁由写操作的加锁顺序产生，调级别不能消除死锁
EXAMPLES:
  [1] 查看当前会话隔离级别
      SELECT @@transaction_isolation;
  [2] 改当前会话后续事务的隔离级别
      SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED;
  [3] 只对下一条事务生效的写法
      SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
PITFALLS:
  - 事务进行中执行 SET TRANSACTION 会报 1568；要改会话级别用 SET SESSION TRANSACTION，事务中也可以
  - REPEATABLE READ 下读到的旧快照可能让你以为数据没更新，需要新事务或加锁读
  - READ UNCOMMITTED 能读到未提交数据（脏读），业务上几乎不该用
DOCS: MySQL 8.0 SET TRANSACTION 语法 <https://dev.mysql.com/doc/refman/8.0/en/set-transaction.html> | MySQL 8.0 InnoDB 隔离级别 <https://dev.mysql.com/doc/refman/8.0/en/innodb-transaction-isolation-levels.html>
TAGS: 隔离级别,MVCC,并发

===== sql-select-for-update | sql-transaction | SELECT FOR UPDATE | 进阶 =====
TAGLINE: 查询时锁住命中行，防止并发改写
PLAIN: SELECT ... FOR UPDATE 在查询的同时给命中的行加排他锁，别的事务改这些行会被挡住，直到你提交或回滚。适合「先查再改」要防并发覆盖的场景，比如扣库存、抢任务队列；注意必须在事务里才有意义。
SYNTAX: SELECT <列> FROM <表名> [WHERE <条件>]
    [FOR UPDATE [OF <表名>] [NOWAIT | SKIP LOCKED]];
KEYPOINTS:
  - FOR UPDATE 对扫描到的索引记录加排他锁，其他事务的 UPDATE、FOR UPDATE 会被阻塞
  - 锁在事务 COMMIT 或 ROLLBACK 时释放，自动提交模式下语句结束就释放
  - 必须显式开启事务（START TRANSACTION 或 autocommit=0）锁才有意义
  - NOWAIT 拿不到锁立刻报错，SKIP LOCKED 跳过已锁行，适合队列抢任务
EXAMPLES:
  [1] 事务里锁住一行再更新
      START TRANSACTION;
      SELECT id, amount FROM orders WHERE id = 1 FOR UPDATE;
      UPDATE orders SET status = 'paid' WHERE id = 1;
      COMMIT;
  [2] 跳过已被其他事务锁住的行
      START TRANSACTION;
      SELECT id FROM orders WHERE status = 'pending' ORDER BY id LIMIT 3 FOR UPDATE SKIP LOCKED;
      COMMIT;
  [3] NOWAIT：拿不到锁立刻报错，不排队
      START TRANSACTION;
      SELECT id FROM orders WHERE id = 2 FOR UPDATE NOWAIT;
      COMMIT;
PITFALLS:
  - WHERE 条件没走索引会锁住大量行甚至整表，FOR UPDATE 的条件必须能用上索引
  - 不在事务里用 FOR UPDATE 等于没锁，自动提交模式下语句结束锁就释放了
  - 多个事务加锁顺序不一致容易死锁，业务上按固定顺序锁行
DOCS: MySQL 8.0 加锁读（FOR UPDATE / FOR SHARE） <https://dev.mysql.com/doc/refman/8.0/en/innodb-locking-reads.html>
TAGS: 行锁,排他锁,并发控制

===== sql-select-for-share | sql-transaction | SELECT FOR SHARE | 进阶 =====
TAGLINE: 加共享锁读，别人能读不能改
PLAIN: SELECT ... FOR SHARE 给读到的行加共享锁：别人也能读，但在你提交前不能改这些行。适合先读出来算一算、稍后再决定要不要改的场景；如果只是普通查询，用一致性读不加锁就够了。
SYNTAX: SELECT <列> FROM <表名> [WHERE <条件>]
    [FOR SHARE [OF <表名>] [NOWAIT | SKIP LOCKED]];
KEYPOINTS:
  - FOR SHARE 是共享锁，多个事务可同时持有，但任何写操作要等它们结束
  - 它是 LOCK IN SHARE MODE 的替代写法，8.0 里两者等价
  - 支持 OF table_name、NOWAIT、SKIP LOCKED 选项
  - 共享锁之间不冲突，但和排他锁（UPDATE、FOR UPDATE）冲突
EXAMPLES:
  [1] 用共享锁读一行
      START TRANSACTION;
      SELECT id, status FROM orders WHERE id = 2 FOR SHARE;
      COMMIT;
  [2] 共享锁加 NOWAIT
      START TRANSACTION;
      SELECT id FROM orders WHERE id = 2 FOR SHARE NOWAIT;
      COMMIT;
  [3] 读任务队列时跳过已锁行
      START TRANSACTION;
      SELECT id FROM orders WHERE status = 'pending' FOR SHARE SKIP LOCKED;
      COMMIT;
PITFALLS:
  - 共享锁持有太久会让后面的写操作排队，事务要尽量短
  - 先 FOR SHARE 再 UPDATE 同一行容易升级锁冲突，并发高时直接 FOR UPDATE
  - 8.0.22 之前 FOR SHARE 还需要 UPDATE 等权限，从旧版本升级时要留意授权
DOCS: MySQL 8.0 加锁读（FOR UPDATE / FOR SHARE） <https://dev.mysql.com/doc/refman/8.0/en/innodb-locking-reads.html>
TAGS: 共享锁,加锁读,并发控制
VERSIONNOTE: 8.0 起 SELECT ... FOR SHARE 是 LOCK IN SHARE MODE 的替代写法，两者等价；8.0.22 起执行它只需要 SELECT 权限。

===== sql-deadlock | sql-transaction | DEADLOCK | 进阶 =====
TAGLINE: 两个事务互相等锁，InnoDB 回滚一个
PLAIN: 死锁是两个事务各持有对方想要的锁，谁都走不下去。InnoDB 默认开启死锁检测，发现后立刻回滚一个事务并返回 ERROR 1213；业务侧捕获这个错误重试整个事务即可，同时用 SHOW ENGINE INNODB STATUS 看谁和谁锁成了环。
SYNTAX: DEADLOCK（死锁）：两个事务各持有对方需要的锁，InnoDB 检测到后回滚其中一个；
排查：SHOW ENGINE INNODB STATUS; 查看 LATEST DETECTED DEADLOCK 段
KEYPOINTS:
  - InnoDB 默认开启死锁检测（innodb_deadlock_detect=ON），检测到就回滚一个事务并返回 1213
  - 死锁是正常并发现象，应用要捕获 1213 重试整个事务，而不是当成致命错误
  - SHOW ENGINE INNODB STATUS 的 LATEST DETECTED DEADLOCK 段能看到两个事务各持什么锁、在等什么锁
  - 降低死锁：事务尽量短、按固定顺序加锁、一次锁尽量少的行
EXAMPLES:
  [1] 查看最近一次死锁的详细信息
      SHOW ENGINE INNODB STATUS;
  [2] 确认死锁检测是否开启
      SHOW VARIABLES LIKE 'innodb_deadlock_detect';
  [3] 是否把所有死锁都写进错误日志
      SHOW VARIABLES LIKE 'innodb_print_all_deadlocks';
PITFALLS:
  - 把 1213 当程序 bug 直接抛给用户，正确做法是有限次重试整个事务
  - 死锁信息只保留最近一次，想留全部要开 innodb_print_all_deadlocks
  - 关掉死锁检测后死锁会退化成锁等待超时（1205），问题更隐蔽，线上不建议关
DOCS: MySQL 8.0 InnoDB 死锁 <https://dev.mysql.com/doc/refman/8.0/en/innodb-deadlocks.html> | MySQL 8.0 减少和排查死锁 <https://dev.mysql.com/doc/refman/8.0/en/innodb-deadlocks-handling.html>
TAGS: 死锁,1213,加锁顺序

===== sql-lock-wait-timeout | sql-transaction | LOCK WAIT TIMEOUT | 进阶 =====
TAGLINE: 等锁超时：默认 50 秒后报 1205
PLAIN: 锁等待超时是事务等某一行锁太久后放弃：InnoDB 默认等 50 秒，还没拿到就报 ERROR 1205，并默认只回滚当前这条语句而不是整个事务。看到 1205 先查谁在占锁、事务为什么长，而不是只把超时时间调大。
SYNTAX: LOCK WAIT TIMEOUT（锁等待超时）：
SET [GLOBAL | SESSION] innodb_lock_wait_timeout = <秒>;
默认 50 秒；超时报 ERROR 1205 (HY000): Lock wait timeout exceeded
KEYPOINTS:
  - innodb_lock_wait_timeout 默认 50 秒，可按 GLOBAL 或 SESSION 设置，只作用于 InnoDB 行锁
  - 超时报 ERROR 1205 (HY000): Lock wait timeout exceeded; try restarting transaction
  - 默认只回滚当前语句，整个事务不结束，之前的修改还在
  - 死锁检测开启时死锁走 1213，不走这个超时；关掉检测才靠它兜底
EXAMPLES:
  [1] 查看默认锁等待超时时间
      SHOW VARIABLES LIKE 'innodb_lock_wait_timeout';
  [2] 只把当前会话的超时改成 10 秒
      SET SESSION innodb_lock_wait_timeout = 10;
  [3] 确认会话变量已生效
      SELECT @@innodb_lock_wait_timeout;
PITFALLS:
  - 调大超时只是让等待更久，不解决锁冲突根因，还会放大连接堆积
  - 超时后当前语句被回滚但事务没结束，应用要显式 ROLLBACK 或重做，否则半截状态会继续提交
  - 长事务或未提交修改是锁等待的常见来源，先用 SHOW PROCESSLIST 和 information_schema.innodb_trx 查
DOCS: MySQL 8.0 innodb_lock_wait_timeout 参数 <https://dev.mysql.com/doc/refman/8.0/en/innodb-parameters.html>
TAGS: 锁等待,1205,超时
