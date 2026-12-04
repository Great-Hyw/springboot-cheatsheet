---
id: spring-data-jpa-basics
topic: spring-data
title: Spring Data JPA：Repository 抽象与查询派生
level: 入门
readingMinutes: 9
summary: 接口即 DAO，方法名即查询；派生查询省事，但 null 参数、N+1 与复杂 count 要提前防。
tags: [JPA, Repository, 查询派生, 分页]
sources:
  - https://docs.spring.io/spring-data/jpa/reference/3.5/repositories/definition.html
  - https://docs.spring.io/spring-data/jpa/reference/3.5/jpa/query-methods.html
  - https://docs.spring.io/spring-data/jpa/reference/3.5/repositories/projections.html
related:
  - project/project-entity
  - interview/interview-transaction-failure
  - spring-data/spring-data-jdbc-template
---

## 一句话答案

Spring Data JPA 让你只声明接口、不写实现：继承 `JpaRepository` 就拿到整套增删改查，自定义查询要么按方法名派生，要么用 `@Query` 写 JPQL。它在启动时扫描接口，用 `SimpleJpaRepository` 生成代理并注册成 bean，省掉的是 DAO 实现和 `EntityManager` 的样板调用，不是 JPA 本身的语义。三处最容易翻车：派生查询传 null 会翻译成 `IS NULL` 条件，懒加载关联会打出 N+1，带 join 的复杂查询自动 count 可能不准。

## 配置清单

下面这些是 JPA 场景最常动的开关，默认值取自 Spring Boot 3.5 的属性附录。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `spring.jpa.hibernate.ddl-auto` | `none` | 启动时是否按实体建表改表 | 嵌入式库且没检测到 schema 管理器时默认 `create-drop`；生产别用 `create`/`update` |
| `spring.jpa.show-sql` | `false` | 把执行的 SQL 打到日志 | 只打印 SQL 文本，参数是占位符，要看真实值得开 Hibernate 的绑定日志 |
| `spring.jpa.properties.hibernate.format_sql` | 无 | 让日志里的 SQL 换行美化 | Hibernate 侧默认 `false`；和 `show-sql` 一起用才有意义 |
| `spring.jpa.open-in-view` | `true` | 请求全程绑定 `EntityManager` | Boot 启动时会打警告；不用视图渲染就显式关掉，让懒加载问题早点暴露 |
| `spring.jpa.properties.hibernate.default_batch_fetch_size` | 无 | 懒加载关联按批抓取 | 常设 50–100，把 1+N 压成 1+N/批；JPA 标准里没有这个键 |
| `spring.jpa.properties.hibernate.jdbc.batch_size` | 无 | 一次 flush 批量写多少条 | 要和 `order_inserts`/`order_updates` 一起开，否则批处理效果有限 |
| `spring.jpa.defer-datasource-initialization` | `false` | 等 JPA 建完表再执行 `data.sql` | 用 `ddl-auto` 建表又想用脚本灌数据时必须设 `true` |
| `spring.jpa.database-platform` | 无 | 指定数据库方言 | 按 URL 自动识别，多数据源且版本特殊时才手配 |
| `@Query` | 无 | 用 JPQL 或原生 SQL 声明查询 | 参数用 `:name` 占位，别把用户输入拼进语句 |
| `@Modifying` | 无 | 标记 `@Query` 是更新或删除 | 必须配合事务执行，否则运行期报错 |
| `@EntityGraph` | 无 | 声明查询时要一并抓取的关联 | 用在 Repository 方法上，能消掉整片 N+1 |

## 用法与示例

### 接口继承层次与 `@NoRepositoryBean`

最底层 `Repository` 只是标记接口，什么都不提供；要 CRUD 继承 `CrudRepository`，要分页排序就加 `PagingAndSortingRepository`，JPA 场景通常直接继承 `JpaRepository`。自己抽公共父接口时记得加 `@NoRepositoryBean`，否则框架会给中间接口本身也生成一个 bean。

```java
// 公共接口复用能力，但必须标 @NoRepositoryBean，否则框架会给它本身也生成 bean
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.NoRepositoryBean;

@NoRepositoryBean
public interface BaseRepository<T, ID> extends JpaRepository<T, ID> {
    // 这里只放通用方法声明，具体实体由子接口补齐，避免泛型参数无法解析属性
}

// 业务接口只继承一行，启动时由 JpaRepositoryFactory 生成实现并注册成 bean
public interface OrderRepository extends BaseRepository<Order, Long> {
    // 派生查询：属性名必须与实体字段一致，拼错启动不报错，第一次调用才炸
    java.util.List<Order> findByStatusAndAmountCentsGreaterThan(String status, long amountCents);
}
```

### 方法名派生查询与 null 参数陷阱

方法名从 `find…By` 开始，`By` 后面是条件：`And`、`Or` 连接属性，`GreaterThan`、`Between`、`Containing`、`IgnoreCase` 负责比较与模糊匹配，`Top3`、`OrderBy…Desc` 控制条数与排序。注意参数为 null 时生成的是 `IS NULL` 条件，而不是「忽略这个条件」。

```java
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderRepository extends JpaRepository<Order, Long> {

    // 返回 Optional：查不到是空而不是异常，调用方必须自己决定缺省分支
    java.util.Optional<Order> findByOrderNo(String orderNo);

    // 关键词组合：Containing 自动把参数拼成 like ?，不用自己加百分号
    java.util.List<Order> findTop10ByBuyerIdAndOrderNoContainingOrderByCreatedAtDesc(
            Long buyerId, String keyword);

    // 传 null 进来时生成的是 status IS NULL，不是「不限状态」，可选过滤要另想办法
    Page<Order> findByStatus(String status, Pageable pageable);
}
```

### `@Query`、`@Modifying` 与接口投影

派生查询表达力有限，多表、聚合、更新删除就交给 `@Query`。做更新或删除必须加 `@Modifying` 并放在事务里；只想查几列时用接口投影，Hibernate 不会实例化整个实体。

```java
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.query.Param;

public interface OrderRepository extends JpaRepository<Order, Long> {

    // 接口投影：只 select 需要的列，SQL 结果直接映射到接口的 getter 上
    @Query("select o.orderNo as orderNo, o.amountCents as amountCents "
            + "from Order o where o.buyerId = :buyerId")
    java.util.List<OrderSummary> findSummaries(@Param("buyerId") Long buyerId);

    // 改数据必须标 @Modifying，clearAutomatically 让持久化上下文里的旧实体失效
    @Modifying(clearAutomatically = true)
    @Query("update Order o set o.status = :status where o.id = :id")
    int updateStatus(@Param("id") Long id, @Param("status") String status);

    interface OrderSummary {
        // 投影接口的 getter 名要和 select 子句的别名对上，否则拿到 null
        String getOrderNo();
        long getAmountCents();
    }
}
```

### 开发期 YAML：建表、SQL 日志与批量抓取

YAML 里最值得改的四项是 DDL 策略、SQL 日志、`open-in-view` 和批量抓取大小。开发期放开日志，上线前把它们收回去，否则日志量和内存都会被拖垮。

```yaml
spring:
  jpa:
    hibernate:
      # 只在开发环境让 Hibernate 按实体建表，生产把 DDL 交给 Flyway 这类迁移工具
      ddl-auto: update
    # 开发期把 SQL 打出来，配合 format_sql 才能看清换行
    show-sql: true
    # 不需要 Web 层懒加载就关掉，留着它只会把懒加载问题推迟到更难查的地方
    open-in-view: false
    properties:
      hibernate:
        # 日志里的 SQL 格式化输出，排查复杂查询时很省眼力
        format_sql: true
        # 懒加载关联按批抓取，把逐条查询压成每批 100 条
        default_batch_fetch_size: 100
        # 批量写入一次 flush 的条数，配合 order_inserts 才能减少往返
        jdbc:
          batch_size: 50
```

### 懒加载与 N+1：用 `@EntityGraph` 一次抓回

一对多关联默认懒加载，列表页遍历订单再点明细，就是 1 条主查询加 N 条从查询。`@EntityGraph` 或 `join fetch` 能把它们合成一条 SQL，接口投影则从根上只查用得到的列。

```java
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OrderRepository extends JpaRepository<Order, Long> {

    // attributePaths 生成 left join fetch，一条 SQL 带回订单和两层明细
    @EntityGraph(attributePaths = {"items", "items.product"})
    java.util.List<Order> findByBuyerId(Long buyerId);

    // 手写 join fetch 也行，distinct 用来消掉 join 放大出来的重复订单行
    @Query("select distinct o from Order o join fetch o.items where o.buyerId = :buyerId")
    java.util.List<Order> findWithItems(@Param("buyerId") Long buyerId);
}
```

## 底层它是干嘛的

启动阶段，`@EnableJpaRepositories`（Boot 自动配置默认打开）导入 `JpaRepositoriesRegistrar`，它扫描 base package 下所有继承 `Repository` 的接口、跳过 `@NoRepositoryBean` 中间接口，再对每个接口用 `JpaRepositoryFactory` 基于 `SimpleJpaRepository` 生成代理注册成 bean。方法调用先经过代理里的 `QueryExecutorMethodInterceptor`：命中派生查询就由 `PartTree` 解析方法名、生成 JPQL 并缓存 `TypedQuery`，命中 `@Query` 就直接执行声明好的语句，其余转给 `SimpleJpaRepository` 的默认实现。真正执行时 Repository 从当前线程拿 `EntityManager` 和事务上下文；`SimpleJpaRepository` 的读写方法自带 `@Transactional`，传播行为是 REQUIRED，调用方有事务就加入、没有才新建；分页、排序、投影以及 `@Modifying` 的 flush 与 clear 都在这层完成。

## 追问与加分点

- **`save()` 到底是插入还是更新？** 看主键：主键为空走 `persist`，非空走 `merge`（先查再合并）。所以它不会只更新你传进来的非空字段，`merge` 是整实体覆盖；局部更新用 `@Modifying` 的 update 或 `@DynamicUpdate`。
- **N+1 从哪来，怎么证明？** 懒加载关联在遍历时逐条触发查询，一个列表页就变成 1+N 次。打开 SQL 日志数一下语句条数最直接，修法用 `@EntityGraph`、`join fetch` 或投影。
- **`findById` 和 `getReferenceById` 有什么区别？** 后者返回延迟代理、不立刻查库，访问属性才加载，查不到抛 `EntityNotFoundException`；前者直接查库返回 `Optional`。
- **派生查询传 null 为什么查不到数据？** 框架把 null 翻译成 `IS NULL` 条件，等于要求字段为空。可选过滤要用 `Specification`、`ExampleMatcher.withIgnoreNullValues()` 或业务层分支。
- **分页总数不准怎么办？** 带 join、distinct 的查询自动生成的 count 可能偏大，用 `@Query(countQuery = "select count(distinct o.id) …")` 显式给出，并给列表加稳定排序避免翻页重复。

## 别踩的坑

- **现象**：Repository 方法名里的属性拼错（把 `amount` 写成 `ammount`），启动正常，第一次调用抛 `No property found`。**原因**：派生查询在运行时解析方法名，编译期无法校验。**修法**：给 Repository 写集成测试跑一遍，或改用 `@Query` 让错误在启动期暴露。
- **现象**：`@Query` 写的 update 执行完数据没变。**原因**：忘了 `@Modifying`，或者方法不在事务里，语句被当成查询执行。**修法**：补 `@Modifying` 并在方法或调用方加 `@Transactional`，同时用 `clearAutomatically` 清理旧实体。
- **现象**：事务外访问订单明细集合抛 `LazyInitializationException`。**原因**：`EntityManager` 已关闭，代理拿不到会话。**修法**：事务内取完数据转成 DTO 返回，或查询时用 `@EntityGraph`/`join fetch` 提前抓取，别直接把关联改成 `EAGER`。
- **现象**：用派生查询传 null 想做「可选过滤」，结果一条都查不到。**原因**：null 被当成 `IS NULL` 条件而不是忽略条件。**修法**：改 `Specification` 动态拼条件，或在业务层按参数分支调用不同方法。
- **现象**：重复用户名保存时接口 500，堆栈顶部是 `DataIntegrityViolationException`，根因是数据库唯一约束冲突。**原因**：唯一索引拦截了重复插入，Spring 把驱动异常统一包装成数据完整性异常。**修法**：在全局异常处理器里把它映射成 409 并给出业务文案；能预判的冲突先做存在性校验，但唯一索引仍是最后防线。