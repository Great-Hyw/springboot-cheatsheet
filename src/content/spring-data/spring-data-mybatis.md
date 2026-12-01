---
id: spring-data-mybatis
topic: spring-data
title: MyBatis 集成：Mapper、分页与事务
level: 入门
readingMinutes: 8
summary: 接口加 XML 就是 SQL 映射；#{} 走预编译、${} 是拼接；分页别用 RowBounds 扫全表。
tags: [MyBatis, Mapper, 分页, 事务]
sources:
  - https://mybatis.org/spring-boot-starter/mybatis-spring-boot-autoconfigure/
  - https://mybatis.org/spring/mappers.html
  - https://mybatis.org/mybatis-3/sqlmap-xml.html
related:
  - project/project-repository
  - interview/interview-transaction-failure
  - spring-data/spring-data-jdbc-template
---

## 一句话答案

MyBatis 的思路是「SQL 你自己写，映射交给我」：定义一个 Mapper 接口，用注解或同名的 XML 文件写 SQL，`mybatis-spring-boot-starter` 会自动创建 `SqlSessionFactory`、`SqlSessionTemplate`，并把接口注册成可以注入的代理 bean。参数占位用 `#{}`，它会被编译成 `PreparedStatement` 的 `?`，能防注入；`${}` 是纯字符串拼接，只该用在列名、表名这类没法参数化的结构上，而且必须白名单校验。分页别指望 `RowBounds`，它是查全量再截取。

它和 JPA 的哲学差异只有一句话：JPA 让你面向对象写代码、由框架生成 SQL；MyBatis 让你面向 SQL 写代码、由框架负责参数映射和结果映射。没有谁更先进，只有「复杂查询多还是增删改多」的区别。

## 展开讲

### Mapper 是怎么变成 bean 的

1. `@MapperScan("com.example.order.mapper")` 导入 `MapperScannerRegistrar`，它注册 `MapperScannerConfigurer`。
2. `MapperScannerConfigurer` 扫描包下接口，为每个接口注册一个 `MapperFactoryBean` 的 bean 定义。
3. `MapperFactoryBean` 在 `getObject()` 时用 `SqlSessionTemplate` 创建 JDK 动态代理，代理的 `InvocationHandler` 是 `MapperProxy`。
4. 每次调用接口方法，`MapperProxy` 把方法包装成 `MapperMethod`，按「语句 id + 命令类型」找到 XML 里的 `<select>`、`<insert>`、`<update>`、`<delete>`。
5. `MapperMethod` 调 `SqlSessionTemplate`，后者从 `SqlSessionFactory` 拿 `SqlSession`，并通过动态代理保证线程安全与会话关闭。
6. `DefaultSqlSession` 选 `Executor`，`SimpleExecutor` 创建 `StatementHandler`、`ParameterHandler`、`ResultSetHandler`，依次完成预编译、设参、执行、结果映射。

XML 和接口最好同包同名，框架能自动关联；放在别处就要用 `mybatis.mapper-locations=classpath*:mapper/**/*.xml` 指定，类型别名用 `mybatis.type-aliases-package`，下划线转驼峰用 `mybatis.configuration.map-underscore-to-camel-case=true`。Spring Boot 3 里 starter 版本与 Boot 对齐，不要混用 2.x 的 starter 配置键。

### `#{}` 和 `${}` 是两件不同的事

`#{}` 是参数占位，MyBatis 生成 `?` 并通过 `PreparedStatement` 绑定值，值不进入 SQL 文本，所以引号、分号、注释都只是普通字符，还享受数据库的语句缓存。`${}` 是文本替换，把参数原样拼进 SQL，用它拼用户输入就是教科书级注入漏洞；它存在的意义是处理 `order by ${column}`、动态表名、`in` 里整段列表这类 JDBC 参数覆盖不到的语法位置，用的时候必须对着白名单校验。另外 `#{}` 还能指定 `jdbcType`、`javaType`、`typeHandler`，处理 null 值和自定义类型时有用。

### 动态 SQL 与结果映射

`<if>`、`<choose>`、`<foreach>`、`<where>`、`<set>`、`<trim>` 让你按条件拼 SQL，`<foreach>` 常用于 `in` 查询和批量插入。结果映射有两条路：`resultType` 按列名或别名自动映射到 DTO 或实体；`resultMap` 处理列名与属性不一致、一对多嵌套、类型转换、鉴别器这些复杂情况。二者只能选其一，同时写会报错。一对多建议用 `<collection>` 做嵌套查询或嵌套结果，别在 Java 层循环补查。

### 分页：RowBounds 是逻辑分页

MyBatis 自带的 `RowBounds` 不会改写 SQL 加 `limit`，而是把结果集全部取回内存，再跳过 offset、截取 limit 条，数据量大时等于全表扫描加内存放大。生产上三条路：手写 `limit #{offset}, #{limit}` 并单独查一次 `count(*)`；用分页插件（PageHelper、MyBatis-Plus 分页）通过拦截器改写 SQL；或者用数据库方言的游标分页（`where id > #{lastId} order by id limit #{size}`）。前端传来的排序字段同样要白名单，别直接拼进 `order by`。

### 事务是 Spring 管的

MyBatis 的 `SqlSession` 参与 Spring 的 `DataSourceTransactionManager`：在 `@Transactional` 方法里，`SqlSessionTemplate` 把会话绑定到当前线程，多次 Mapper 调用共享同一个连接和会话，异常回滚一起生效，方法结束才提交并关闭会话。注意 `@Transactional` 靠代理，同类内部方法调用不经过代理，事务不生效；`SqlSessionTemplate` 自己也保证会话用完即关，手写 `SqlSession` 时必须在 `finally` 里 close，否则连接泄漏。MyBatis 一级缓存是 `SqlSession` 级的、事务内默认开启，同一会话里重复查同一条 SQL 会命中缓存；如果中间被别的连接改了数据，可能读到旧值，必要时在语句上设 `flushCache="true"` 或直接关掉本地缓存。

### 和 JPA、JdbcTemplate 的取舍

JPA 适合实体关系清晰、以 CRUD 和简单查询为主的业务；MyBatis 适合报表、多表联查、SQL 需要人工调优的系统；JdbcTemplate 适合批量导入、幂等升级脚本、临时统计这类「一条 SQL 解决」的活儿。三者共存时要确认事务管理器绑定的是同一个 `DataSource`，并且 MyBatis 的 `SqlSessionFactory` 也指向它，否则混合调用时事务边界对不上，A 回滚了 B 却没回滚。

```java
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

public class ParameterizedSqlDemo {

    // 值一律用 ? 占位；只有列名这类结构片段才允许拼接，且必须白名单
    static final Set<String> SORTABLE = Set.of("id", "amount_cents", "created_at");

    record Query(String sql, List<Object> params) {
    }

    static Query query(String status, Long minAmountCents, String orderBy) {
        StringBuilder sql = new StringBuilder(
                "select id, status, amount_cents from t_order where 1 = 1");
        List<Object> params = new ArrayList<>();
        if (status != null) {
            sql.append(" and status = ?");
            params.add(status);
        }
        if (minAmountCents != null) {
            sql.append(" and amount_cents >= ?");
            params.add(minAmountCents);
        }
        if (!SORTABLE.contains(orderBy)) {
            throw new IllegalArgumentException("非法排序列：" + orderBy);
        }
        sql.append(" order by ").append(orderBy);
        return new Query(sql.toString(), List.copyOf(params));
    }

    public static void main(String[] args) {
        System.out.println(query("PAID", 1_000L, "created_at"));
        try {
            query("PAID", null, "id; drop table t_order");
        } catch (IllegalArgumentException e) {
            System.out.println("拦住了：" + e.getMessage());
        }
    }
}
```

## 追问与加分点

- **MyBatis 和 JPA 怎么选？** SQL 复杂、要精细调优、团队熟悉 SQL 的选 MyBatis；领域模型稳定、CRUD 为主的选 JPA。两者也能共存，但要小心各管一个 `SqlSessionFactory` 和事务管理器时的配置冲突。
- **批量插入怎么做？** `<foreach>` 拼多值 `insert`，或用 `ExecutorType.BATCH` 的批量会话；一次拼太多会撞 SQL 长度限制，分批提交更稳。
- **二级缓存能用吗？** 默认关闭，开了是命名空间级共享；多实例部署时本地缓存会不一致，除非能接受或改用 Redis 做集中缓存。
- **`@Transactional` 和 MyBatis 的会话是什么关系？** 事务开启时会话绑定到当前线程，事务提交后会话关闭并清理一级缓存；手动 `SqlSession` 一定要在 `finally` 里关闭，否则连接泄漏。
- **`resultMap` 里的 `association` 和 `collection` 什么时候用？** 一个对象对一/对多时用嵌套结果映射一次查回，避免循环查库；能用 join 一次拿回就别拆成 N+1。
- **Mapper 接口能重载吗？** 不能。MyBatis 用「接口全限定名 + 方法名」定位语句，重载会撞同一个语句 id，运行时抛 `BindingException`。

## 别踩的坑

- **现象**：接口能注入，调用报 `Invalid bound statement (not found)`。**原因**：XML 路径没配 `mapper-locations`，或 statement id 与接口方法名不一致。**修法**：把 XML 放到 `resources/mapper` 并显式配置 location，或改回同包同名。
- **现象**：搜索框输入 `' or 1=1 --` 后返回了全表。**原因**：用 `${}` 接收用户输入，SQL 文本被拼接。**修法**：值一律 `#{}`，结构片段走白名单，并给参数做长度和字符校验。
- **现象**：线上分页接口越翻越慢。**原因**：用 `RowBounds` 做逻辑分页，全量取回再截取。**修法**：改物理分页，`limit` 加独立 count；深页改用游标分页。
- **现象**：Service 同类内部调用带 `@Transactional` 的方法，事务没生效。**原因**：自调用绕过代理。**修法**：把事务方法拆到另一个 bean，或注入自身代理，并写测试验证回滚。
- **现象**：批量插入报 `PacketTooBigException` 或超时。**原因**：一次拼接的行数过多。**修法**：按 500–1000 行分批，用 `ExecutorType.BATCH`，并确认连接参数允许的包大小。