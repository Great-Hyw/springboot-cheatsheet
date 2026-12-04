---
id: spring-data-jdbc-template
topic: spring-data
title: JdbcTemplate：SQL 直写与结果映射
level: 入门
readingMinutes: 9
summary: 薄封装 JDBC，SQL 自己写、映射自己给；事务靠 DataSourceTransactionManager 与线程绑定连接。
tags: [JdbcTemplate, RowMapper, 批处理, 事务]
sources:
  - https://docs.spring.io/spring-framework/reference/data-access/jdbc/core.html
  - https://docs.spring.io/spring-framework/reference/data-access/jdbc/advanced.html
related:
  - project/project-repository
  - spring-data/spring-data-jpa-basics
  - interview/interview-transaction-failure
---

## 一句话答案

`JdbcTemplate` 是 JDBC 的薄封装：它帮你取连接、编译 `PreparedStatement`、绑参数、遍历结果集、释放资源，再把 `SQLException` 翻译成统一的 `DataAccessException`，但不做对象映射和缓存，SQL 完全由你写。行到对象的转换交给 `RowMapper`，具名参数用 `NamedParameterJdbcTemplate` 的 `:name`，批量与主键回填要显式处理。事务不归模板管，只要和 `@Transactional` 用同一个 `DataSource`，它就会自动加入当前事务。

## 配置清单

数据源参数来自 `spring.datasource.*`，连接池细节在 `spring.datasource.hikari.*` 下，初始化脚本走 `spring.sql.init.*`。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `spring.datasource.url` | 无 | 数据库连接串 | 不配就建不出数据源，启动直接失败 |
| `spring.datasource.username` / `spring.datasource.password` | 无 | 连接账号与密码 | 生产用 `${DB_PASSWORD}` 从环境变量或配置中心注入 |
| `spring.datasource.driver-class-name` | 无（按 URL 自动探测） | 指定 JDBC 驱动 | 多数据源或非标准 URL 时才需要显式写 |
| `spring.datasource.hikari.maximum-pool-size` | `10`（HikariCP 默认） | 连接池上限 | 和数据库最大连接数、并发量一起算，别只调大 |
| `spring.datasource.hikari.connection-timeout` | `30000ms`（HikariCP 默认） | 借连接超时 | 超时抛 `SQLTransientConnectionException`，可调短做快速失败 |
| `spring.datasource.hikari.idle-timeout` | `600000ms`（HikariCP 默认） | 空闲连接回收时间 | 应小于数据库 wait_timeout，避免拿到已被服务端断开的连接 |
| `spring.sql.init.mode` | `embedded` | 是否执行初始化脚本 | 生产默认不跑，避免误建表或误删数据 |
| `spring.sql.init.schema-locations` | 无 | 建表脚本位置 | 不配就按约定位置找，配了就只认这里 |
| `spring.sql.init.data-locations` | 无 | 初始化数据脚本位置 | 和建表脚本分开，便于只灌数据不动结构 |
| `@Transactional` | 无 | 声明事务边界 | 只对运行时异常回滚，自调用同样会失效 |
| `JdbcTemplate` | 无 | 核心模板 bean | 单例、线程安全，注入直接用 |
| `NamedParameterJdbcTemplate` | 无 | 具名参数模板 | 参数多、列表批量传参时更可读 |
| `RowMapper` | 无 | 单行结果映射 | 每行调用一次，里面不要再查库 |

## 用法与示例

### `query` 加 `RowMapper`：SQL 与映射各管一段

查询 API 把「执行 SQL」和「怎么变成对象」拆开，`RowMapper` 只负责一行到对象的转换，SQL 里的列名用什么、别名怎么起，都由你控制。列名和属性名不一致时要在 SQL 里起别名，别指望映射器自己猜。

```java
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public class UserRepository {

    // 列名和属性名对不上时，用 SQL 别名对齐，映射器只按名字取值
    private static final RowMapper<User> ROW_MAPPER = (rs, rowNum) -> new User(
            rs.getLong("id"), rs.getString("user_name"), rs.getInt("age"));

    private final JdbcTemplate jdbcTemplate;

    public UserRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    // 参数用 ? 占位交给 PreparedStatement 绑定，别改成字符串拼接
    public List<User> findByAge(int age) {
        return jdbcTemplate.query("select id, user_name, age from t_user where age = ?", ROW_MAPPER, age);
    }

    // queryForObject 要求恰好一行：查不到抛 EmptyResultDataAccessException
    public User findOne(long id) {
        return jdbcTemplate.queryForObject("select id, user_name, age from t_user where id = ?", ROW_MAPPER, id);
    }
}
```

### 具名参数：参数一多，`?` 就不好维护

`NamedParameterJdbcTemplate` 用 `:name` 代替按位置传参，SQL 里改个顺序不用动参数列表，`in` 列表可以直接传集合，框架会展开成多个占位符。它同样走预编译，安全性没有打折。

```java
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public class ReportRepository {

    private final NamedParameterJdbcTemplate namedParameterJdbcTemplate;

    // 构造器注入即可，Boot 已经按同一个数据源自动配好这个模板
    public ReportRepository(NamedParameterJdbcTemplate namedParameterJdbcTemplate) {
        this.namedParameterJdbcTemplate = namedParameterJdbcTemplate;
    }

    // in 列表用集合传参，由框架展开占位符，绝不拼字符串进 SQL
    public List<Long> findIdsByStatus(List<String> statuses) {
        String sql = "select id from t_order where status in (:statuses)";
        MapSqlParameterSource params = new MapSqlParameterSource("statuses", statuses);
        return namedParameterJdbcTemplate.queryForList(sql, params, Long.class);
    }
}
```

### 批处理：合并发送才有意义

`batchUpdate` 会把多条语句交给驱动，但驱动默认仍可能一条条发；MySQL 要加 `rewriteBatchedStatements=true`，PostgreSQL 要加 `reWriteBatchedInserts=true`，否则只是省了往返调用的开销。批量大小也要控制，太大容易撞包体积上限。

```java
import org.springframework.jdbc.core.BatchPreparedStatementSetter;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.List;

@Repository
public class OrderBatchRepository {

    private final JdbcTemplate jdbcTemplate;

    public OrderBatchRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    // 一批控制在几百到一千条，太大容易超出 max_allowed_packet
    public int[] batchInsert(List<Order> orders) {
        return jdbcTemplate.batchUpdate("insert into t_order(order_no, amount_cents) values (?, ?)",
                new BatchPreparedStatementSetter() {
                    @Override
                    public void setValues(PreparedStatement ps, int i) throws SQLException {
                        // 第 i 条记录绑定参数，是否真正合并由连接串参数决定
                        ps.setString(1, orders.get(i).getOrderNo());
                        ps.setLong(2, orders.get(i).getAmountCents());
                    }

                    @Override
                    public int getBatchSize() {
                        return orders.size();
                    }
                });
    }
}
```

### 主键回填要显式告诉驱动

自增主键不是默认返回的，得在创建 `PreparedStatement` 时声明要回填哪一列，再用 `KeyHolder` 取回来。单条插入没问题，批量场景下部分驱动拿不到完整的 key，可移植性要求高时优先用应用侧生成的 id。

```java
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.sql.PreparedStatement;

@Repository
public class OrderRepository {

    private final JdbcTemplate jdbcTemplate;

    public OrderRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    // 第二个参数声明主键列名，驱动才会把生成的主键带回来
    public Long insert(String orderNo, long amountCents) {
        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(connection -> {
            PreparedStatement ps = connection.prepareStatement(
                    "insert into t_order(order_no, amount_cents) values (?, ?)", new String[]{"id"});
            ps.setString(1, orderNo);
            ps.setLong(2, amountCents);
            return ps;
        }, keyHolder);
        // 单列主键用 getKey；复合键用 getKeys，批量时部分驱动返回 null
        return keyHolder.getKey().longValue();
    }
}
```

### 与 `@Transactional` 配合：同一个 `DataSource` 才共享事务

模板本身不开启事务，它每次执行都从 `DataSourceUtils` 取连接：当前线程有事务就返回事务绑定的连接，没有就去池里借。所以只要事务管理器管的是同一个 `DataSource`，多条 SQL 就在一个事务里，异常按注解规则回滚。

```java
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TransferService {

    private final JdbcTemplate jdbcTemplate;

    public TransferService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    // 模板内部走 DataSourceUtils，会自动复用事务绑定的那条连接
    @Transactional
    public void transfer(long fromId, long toId, long amount) {
        jdbcTemplate.update("update t_account set balance = balance - ? where id = ?", amount, fromId);
        // 这里抛运行时异常，两条更新一起回滚；受检异常要补 rollbackFor
        jdbcTemplate.update("update t_account set balance = balance + ? where id = ?", amount, toId);
    }
}
```

### YAML：连接串里藏着批量的开关

数据源配置里有三个关键点：连接串上的批量改写参数、连接池上限、初始化脚本的开关。少写 `rewriteBatchedStatements`，批处理代码看着没错但实际还是一条条发。

```yaml
spring:
  datasource:
    # 同一条连接串，JdbcTemplate 与 @Transactional 才能共用事务连接
    url: jdbc:mysql://db:3306/shop?rewriteBatchedStatements=true
    username: ${DB_USER}
    password: ${DB_PASSWORD}
    hikari:
      # 池上限不是越大越好，超过数据库连接上限会互相挤占
      maximum-pool-size: 20
      # 借连接超时给短一点，快速失败比线程一起挂起更好排查
      connection-timeout: 3000
  sql:
    init:
      # 只在嵌入式库跑 schema.sql，生产库默认不执行初始化脚本
      mode: embedded
```

## 底层它是干嘛的

`JdbcTemplate` 把 JDBC 的样板代码包起来：从 `DataSourceUtils` 取连接，有事务就返回线程绑定的那条，没有才去池里借；把 SQL 编译成 `PreparedStatement`，用参数绑定器设值；执行后遍历 `ResultSet`，交给 `RowMapper` 或 `ResultSetExtractor` 转成对象；最后统一释放资源，并把 `SQLException` 翻译成 `DataAccessException` 体系。事务边界由 `DataSourceTransactionManager` 负责，它把 `ConnectionHolder` 绑定到线程并控制提交、回滚。所以模板是无状态的单例，真正有状态的是线程上绑定的连接。

## 追问与加分点

- **JdbcTemplate 和 JPA 怎么选？** 报表、批量、复杂 SQL、跨表更新用 JdbcTemplate 更直接；领域模型稳定、以单表 CRUD 为主用 JPA 省事。两者可以混用，前提是事务管理器和 `DataSource` 一致。
- **为什么批量插入还是慢？** 驱动没开启批量改写时，`batchUpdate` 仍是一条条发；MySQL 加 `rewriteBatchedStatements=true`、PostgreSQL 加 `reWriteBatchedInserts=true` 才会合并成多值语句。
- **`queryForObject` 为什么抛异常而不是返回 null？** 它的契约是「恰好一行」，零行抛 `EmptyResultDataAccessException`，多行抛 `IncorrectResultSizeDataAccessException`；可选结果就用 `query` 加 `Optional` 自己处理。
- **列名和属性名不一致怎么映射？** 在 SQL 里起别名对齐，或用 `BeanPropertyRowMapper` 并保证列名能对上属性名；下划线转驼峰在 JDBC 层没有自动配置，要靠别名或自定义 `RowMapper`。
- **JdbcClient 是什么？** Spring Framework 6.1 引入的链式 API，底层仍是 `JdbcTemplate`，代码更短；老项目不必迁移，新代码可以按团队习惯选。

## 别踩的坑

- **现象**：循环里一条条 `update`，一万行跑了几十秒。**原因**：每次调用都是一次往返，没走批量。**修法**：改成 `batchUpdate`，分片控制每批大小，并在连接串上打开批量改写参数，用执行计划确认合并后的 SQL。
- **现象**：插入成功但返回的主键是 `null`，`keyHolder.getKey()` 抛空指针。**原因**：没声明要回填主键列，或批量插入时驱动不支持返回 key。**修法**：单条用 `new String[]{"id"}` 声明列名，批量场景改为应用侧生成 id，或逐条插入后回填。
- **现象**：两条更新都执行了，异常后查库发现只成功了一半。**原因**：方法没有 `@Transactional`，或者事务管理器管的是另一个 `DataSource`。**修法**：补事务注解并确认模板与事务管理器用同一个数据源，加一个回滚断言测试。
- **现象**：`BeanPropertyRowMapper` 映射出来对象字段全是 `null`。**原因**：SQL 返回的列名和属性名对不上，又没有别名，映射器按名字找不到就不赋值。**修法**：SQL 里起别名对齐属性名，或换成手写 `RowMapper` 显式取值，并给映射加单测。
- **现象**：`queryForObject` 明明只查一条却报错，消息是 `IncorrectResultSizeDataAccessException: Incorrect result size: expected 1, actual 0`（或 actual 2）。**原因**：期望恰好一行的查询实际返回 0 行或多行。**修法**：可能为空的查询改用 `query` 取列表再判断，或 `queryForList` 后显式取首条；多行结果用 `query` 接收，别硬用单值 API。