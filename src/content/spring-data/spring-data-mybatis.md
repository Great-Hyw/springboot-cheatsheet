---
id: spring-data-mybatis
topic: spring-data
title: MyBatis 集成：Mapper、分页与事务
level: 入门
readingMinutes: 6
summary: 接口加 XML 就是 SQL 映射；#{} 走预编译、${} 是拼接；分页别用 RowBounds 扫全表。
tags: [MyBatis, Mapper, 分页]
sources:
  - https://mybatis.org/spring-boot-starter/mybatis-spring-boot-autoconfigure/
  - https://mybatis.org/spring/mappers.html
  - https://mybatis.org/mybatis-3/sqlmap-xml.html
---

## 一句话答案

MyBatis 的思路是「SQL 你自己写，映射交给我」：定义一个 Mapper 接口，用注解或同名的 XML 文件写 SQL，`mybatis-spring-boot-starter` 会自动创建 `SqlSessionFactory`、`SqlSessionTemplate`，并把接口注册成可以注入的代理 bean。参数占位用 `#{}`，它会被编译成 `PreparedStatement` 的 `?`，能防注入；`${}` 是纯字符串拼接，只该用在列名、表名这类没法参数化的结构上，而且必须白名单校验。分页别指望 `RowBounds`，它是查全量再截取。

## 展开讲

**Mapper 是怎么变成 bean 的。** MyBatis-Spring 不会让 Spring 的组件扫描直接扫接口，因为接口没法实例化；它用自己的扫描器为每个 Mapper 接口注册一个 `MapperFactoryBean`，由它生成线程安全的代理，所以你可以像普通 bean 一样注入 Mapper。启动类上加 `@MapperScan("com.example.order.mapper")` 可以批量注册；只写 `@Mapper` 注解则依赖 starter 的自动扫描。Mapper XML 和接口最好同包同名，框架能自动关联；放别处就要用 `mybatis.mapper-locations` 指定，类型别名用 `mybatis.type-aliases-package`，下划线转驼峰用 `mybatis.configuration.map-underscore-to-camel-case=true`。

**`#{}` 和 `${}` 是两件不同的事。** `#{}` 是参数占位，MyBatis 用 `PreparedStatement` 的 `?` 绑定值，值不进入 SQL 文本，所以引号、分号、注释都只是普通字符。`${}` 是文本替换，会把参数原样拼进 SQL，用它拼用户输入就是教科书级注入漏洞；它存在的意义是处理 `order by ${column}`、动态表名这类 JDBC 参数覆盖不到的语法位置，用的时候必须对着白名单校验。另外 `#{}` 还能指定 `jdbcType`、`javaType`，处理 null 值时有用。

**动态 SQL 和结果映射。** `<if>`、`<choose>`、`<foreach>`、`<where>` 这些标签让你按条件拼 SQL，`<foreach>` 常用于 `in` 查询和批量插入。结果映射两种：`resultType` 直接按列名或别名自动映射到 DTO/实体；`resultMap` 处理列名与属性不一致、一对多嵌套、类型转换这些复杂情况。二者只能用其一，别同时写。

**分页：RowBounds 是逻辑分页。** MyBatis 自带的 `RowBounds` 不会改写 SQL 加 `limit`，而是把结果集取回来后在内存里跳过 offset、截取 limit 条，数据量大时等于全表扫描。生产上要么手写 `limit #{offset}, #{limit}` 并单独查一次 `count(*)`，要么引入分页插件（例如 PageHelper），它通过拦截器改写 SQL。分页和排序参数一样，来自前端时必须校验范围。

**事务是 Spring 管的。** MyBatis 的 `SqlSession` 参与 Spring 的 `DataSourceTransactionManager`，在 `@Transactional` 方法里多次 Mapper 调用共享同一个连接和会话，异常回滚一起生效。注意 `@Transactional` 靠代理，同类内部方法调用不经过代理，事务不生效。MyBatis 的一级缓存是 `SqlSession` 级的，事务内默认开启，同一会话里重复查同一条 SQL 会命中缓存；如果中间被别的连接改了数据，可能读到旧值，必要时设 `flushCache` 或关掉。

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
    }
}
```

## 追问与加分点

- **MyBatis 和 JPA 怎么选？** SQL 复杂、要精细调优、团队熟悉 SQL 的选 MyBatis；领域模型稳定、CRUD 为主的选 JPA。两者也能共存，但要小心各管一个 `SqlSessionFactory` 和事务管理器时的配置冲突。
- **批量插入怎么做？** `<foreach>` 拼多值 `insert`，或者用 `ExecutorType.BATCH` 的批量会话；一次拼太多会撞 SQL 长度限制，分批提交更稳。
- **二级缓存能用吗？** 默认关闭，开了是命名空间级共享，多实例部署时本地缓存会不一致，除非能接受或改用 Redis 做集中缓存。
- **`@Transactional` 和 MyBatis 的会话是什么关系？** 事务开启时会话绑定到当前线程，事务提交后会话关闭并清理一级缓存；手动 `SqlSession` 一定要在 `finally` 里关闭，否则连接泄漏。

## 别踩的坑

- 用 `${}` 接收前端传入的排序字段或搜索词，直接构成 SQL 注入。
- 用 `RowBounds` 做线上分页，数据量一涨就变成全表扫描加内存截取。
- Mapper XML 放在 `resources` 下但路径没配 `mapper-locations`，启动时绑定不到语句，调用报 `Invalid bound statement`。
- 在 Service 同类内部调用带 `@Transactional` 的方法，误以为事务生效，实际每个 Mapper 调用各自提交。