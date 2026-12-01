---
id: spring-data-jdbc-template
topic: spring-data
title: JdbcTemplate：批处理、主键回填与事务
level: 入门
readingMinutes: 8
summary: JdbcTemplate 只是薄封装：SQL 自己写、参数自动绑定；批处理与主键回填靠 KeyHolder，事务靠 @Transactional。
tags: [JdbcTemplate, 批处理, 主键回填, RowMapper]
sources:
  - https://docs.spring.io/spring-framework/reference/data-access/jdbc/core.html
  - https://docs.spring.io/spring-framework/reference/data-access/jdbc/advanced.html
  - https://docs.spring.io/spring-boot/3.5/reference/data/sql.html
related:
  - project/project-repository
  - spring-data/spring-data-jpa-basics
  - interview/interview-transaction-failure
---

## 一句话答案

`JdbcTemplate` 是 Spring 对 JDBC 的一层薄封装：帮你做连接获取与释放、`PreparedStatement` 创建与参数绑定、结果集遍历、异常转换，但 SQL 仍然由你写。它没有 ORM 的实体映射和脏检查，也没有 MyBatis 的 XML 动态 SQL，换来的是可控、可读、没有魔法。批处理用 `batchUpdate`，要拿数据库生成的主键用 `GeneratedKeyHolder` 配合 `RETURN_GENERATED_KEYS`；事务还是 Spring 那套 `@Transactional`，只要 `JdbcTemplate` 和事务管理器用同一个 `DataSource`，它就能自动加入当前事务。

Spring Framework 6.1 起还提供了 `JdbcClient`，用流式 API 写起来更顺（`sql(...).param(...).query(RowMapper)`），底层仍是 `JdbcTemplate`，新项目可以优先用它，老代码继续用模板也没问题。

## 展开讲

### 核心对象与入口

`JdbcTemplate` 依赖一个 `DataSource`，构造后线程安全，可以单例复用。常用入口分四类：`query` 系列返回列表或单对象，`update` 系列执行增删改并返回影响行数，`batchUpdate` 执行批量语句，`execute` 执行任意 SQL（DDL、存储过程）。参数绑定有两种风格：位置参数 `?` 配 `Object...`，具名参数用 `NamedParameterJdbcTemplate` 的 `:name`，`in` 子句传集合时后者更省事。结果映射用 `RowMapper<T>`（每行一个对象）或 `ResultSetExtractor<T>`（自己控制整个结果集），简单 DTO 可以用 `BeanPropertyRowMapper` 按列名自动映射，但列名别名要写对。

### 一次 `query` 的机制时序

1. `JdbcTemplate.query()` 通过 `DataSourceUtils.getConnection(dataSource)` 取连接。
2. 如果当前线程有事务，`DataSourceUtils` 返回事务绑定的连接，并把 `autoCommit` 关掉；没有事务则取新连接并设自动提交。
3. `applyStatementSettings()` 设置 fetch size、max rows、query timeout。
4. `PreparedStatementCreator` 创建 `PreparedStatement`，`ArgumentPreparedStatementSetter` 逐个 `setObject` 绑定参数。
5. 执行后用 `RowMapper` 遍历 `ResultSet`，逐行映射成对象；`queryForObject` 会额外校验结果数量，0 行或超过 1 行都抛异常。
6. `finally` 里关闭 `ResultSet`、`Statement`，再通过 `DataSourceUtils.releaseConnection()` 归还连接——有事务时归还的是事务持有者，不会真正关闭。

这条链解释了为什么「忘了关连接」在 JdbcTemplate 里很少见：它自己保证释放；但也解释了另一个坑——事务外每次调用都拿新连接，循环里调 `query` 等于循环取连接，批量场景要合并成一次 `in` 查询或批处理。

### 批处理：batchUpdate 与 BatchPreparedStatementSetter

`batchUpdate(sql, List<Object[]>)` 适合参数简单的批量插入/更新；需要按索引控制每条参数时用 `BatchPreparedStatementSetter` 的 `setValues(ps, i)` 和 `getBatchSize()`。批处理是否真正「批」取决于驱动：MySQL 默认需要在连接串加 `rewriteBatchedStatements=true`，否则驱动可能逐条发送；PostgreSQL 需要 `reWriteBatchedInserts=true`。另外一次 `batchUpdate` 的条数别太大，几千条一批、分批提交更稳，避免长事务和超大 SQL 包。

### 主键回填：GeneratedKeyHolder

单条插入回填主键，用 `PreparedStatementCreator` 在创建语句时指定 `Statement.RETURN_GENERATED_KEYS`，执行后把 `GeneratedKeyHolder` 传进去，再从 `getKey()` 或 `getKeys()` 取。批量插入回填主键要看驱动支持程度：MySQL 能返回多条生成键，PostgreSQL 需要 `getGeneratedKeys()` 配合 `RETURNING` 或 JDBC 的 generated keys 支持，部分驱动只返回最后一条。跨库可移植性差时，可以改用业务主键（UUID、雪花 id）在应用层生成，彻底绕开回填问题。

### 与 JPA、MyBatis 的取舍

JPA 省代码但 SQL 不可控、复杂查询和批量操作容易踩坑；MyBatis 把 SQL 交给你、有动态 SQL 和结果映射，适合复杂查询；JdbcTemplate 最轻，适合批量导入、幂等更新、报表统计、存储过程、数据迁移这些「一条 SQL 解决」的活儿。三者可以共存，前提是共享同一个 `DataSource` 和事务管理器；如果 JdbcTemplate 自己 new 了一个 `DataSource`，它就不在 Spring 事务里，回滚时它写的行不会回滚。

### 和 `@Transactional` 配合

`JdbcTemplate` 不自己管事务，它通过 `DataSourceUtils` 感知当前线程绑定的事务连接。所以把 `update` 放在 `@Transactional` 方法里，多条语句共享一个连接、一起提交或回滚；默认只对 `RuntimeException` 回滚，受检异常要写 `rollbackFor`。查询方法可以加 `@Transactional(readOnly = true)`，提示驱动和连接池走只读优化。注意自调用不经过代理，事务不生效；也注意事务里做远程调用会长时间持有连接和行锁。

```java
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class BatchKeyDemo {

    record Row(long id, String sku, int qty) {
    }

    // 模拟数据库：自增主键 + 存储
    static final class FakeTable {
        private long seq = 100;
        private final Map<Long, Row> rows = new LinkedHashMap<>();

        // 对应 batchUpdate + GeneratedKeyHolder：批量写入并回填自增主键
        List<Long> insertBatch(List<String> skus, List<Integer> qtys) {
            if (skus.size() != qtys.size()) {
                throw new IllegalArgumentException("列数与值数不一致");
            }
            List<Long> keys = new ArrayList<>();
            for (int i = 0; i < skus.size(); i++) {
                long id = ++seq;
                rows.put(id, new Row(id, skus.get(i), qtys.get(i)));
                keys.add(id);
            }
            return keys;
        }
    }

    public static void main(String[] args) {
        FakeTable table = new FakeTable();
        List<Long> keys = table.insertBatch(List.of("SKU-1", "SKU-2", "SKU-3"), List.of(2, 5, 1));
        System.out.println("回填主键：" + keys);
        System.out.println("落库行：" + table.rows);
    }
}
```

## 追问与加分点

- **`JdbcTemplate` 和 `JdbcClient` 怎么选？** 新代码优先 `JdbcClient`，链式 API 可读性好；已有代码、需要底层控制（自定义 `PreparedStatementCreator`、`ResultSetExtractor`）继续用 `JdbcTemplate`，两者可以共存。
- **为什么 `queryForObject` 会抛 `EmptyResultDataAccessException`？** 它要求恰好一行；查不到是异常而不是 null。要么 `catch` 转成可选，要么用 `query(...).stream().findFirst()`。
- **批处理为什么感觉没变快？** 驱动没开批量重写（MySQL 的 `rewriteBatchedStatements`、PG 的 `reWriteBatchedInserts`），或者每条语句都带不同 SQL 文本，无法复用预编译语句。
- **主键回填能跨库通用吗？** 不能完全通用，各驱动对 generated keys 的支持不同。要求可移植时用应用层生成 id，或显式查询 `RETURNING`。
- **`NamedParameterJdbcTemplate` 的 `in` 查询怎么写？** 传集合给具名参数，模板会展开成对应数量的 `?`；集合为空要提前返回，否则生成 `in ()` 语法错误。
- **怎么防止大结果集 OOM？** 用 `setFetchSize` 配合 `ResultSetExtractor` 流式处理，或分页查询；`queryForList` 会把整个结果集读进内存。

## 别踩的坑

- **现象**：在 `@Transactional` 方法里调用 JdbcTemplate，异常后数据库仍有部分数据。**原因**：JdbcTemplate 用的是另一个 `DataSource`，或方法未被代理（自调用），没加入当前事务。**修法**：统一注入同一个 `DataSource`，确认调用经过代理，并写回滚测试。
- **现象**：批量插入几万条时超时或内存飙升。**原因**：一次 `batchUpdate` 条数过多，长事务加超大包。**修法**：分批（几百到一千条）提交，必要时用 `BatchPreparedStatementSetter` 控制。
- **现象**：批量插入后拿不到主键，或只拿到最后一条。**原因**：没传 `RETURN_GENERATED_KEYS`，或驱动不支持批量返回。**修法**：用 `PreparedStatementCreator` 指定标志并读 `KeyHolder`；跨库场景改用应用层生成的 id。
- **现象**：`BeanPropertyRowMapper` 映射出来的字段全是 null。**原因**：列名与属性名不匹配（下划线/别名），或类型不兼容。**修法**：SQL 里写别名，或改自定义 `RowMapper` 显式取值。
- **现象**：循环里逐条 `update`，接口很慢。**原因**：每次调用都取连接、开语句、网络往返。**修法**：合并成 `batchUpdate` 或一条多值 `insert`，并用事务包住。