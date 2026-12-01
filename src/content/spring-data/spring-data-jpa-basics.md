---
id: spring-data-jpa-basics
topic: spring-data
title: Spring Data JPA：Repository 抽象与查询派生
level: 入门
readingMinutes: 8
summary: 只写接口不用写实现，方法名就是查询；派生查询省事，但别名陷阱和 N+1 要提前防。
tags: [JPA, Repository, 查询派生, 分页]
sources:
  - https://docs.spring.io/spring-data/jpa/reference/3.5/repositories/definition.html
  - https://docs.spring.io/spring-data/jpa/reference/3.5/jpa/query-methods.html
  - https://docs.spring.io/spring-data/jpa/reference/3.5/jpa/query-by-example.html
related:
  - project/project-entity
  - interview/interview-transaction-failure
  - spring-data/spring-data-jdbc-template
---

## 一句话答案

Spring Data JPA 帮你把「DAO 实现」省掉了：声明一个继承 `JpaRepository` 的接口，框架在启动时生成实现并注册成 bean。普通增删改查来自父接口，自定义查询两种写法——按方法名派生查询（`findByStatusAndAmountGreaterThan`），或者用 `@Query` 手写 JPQL。派生查询读起来像自然语言，代价是方法名一长就没法维护，而且参数为 null 时默认生成 `IS NULL` 条件，不是「忽略这个条件」。

它真正省掉的是三样东西：接口实现类、`EntityManager` 的样板调用（`createQuery`、`getResultList`、`persist`、`merge`）、分页与排序的参数拼接。但它不省掉对 JPA 本身的理解——懒加载、一级缓存、脏检查、事务边界这些语义仍然是 JPA 的，Repository 只是把入口换成了接口方法。

## 展开讲

### 接口继承关系决定你拿到什么方法

最基础的是 `Repository` 标记接口，它不提供任何方法；要 CRUD 就继承 `CrudRepository`（Spring Data 3.0 起还有 `ListCrudRepository`，多结果方法直接返回 `List` 而不是 `Iterable`）；要分页排序加 `PagingAndSortingRepository`；JPA 场景通常直接继承 `JpaRepository`，它把前两者的能力和 JPA 特有的批量操作、`flush`、`deleteInBatch` 合在一起。如果抽了公共父接口，记得给中间接口加 `@NoRepositoryBean`，否则框架会给它本身也创建一个实现 bean，启动时报错或行为异常。

### 启动时到底发生了什么

1. 启动类上的 `@EnableJpaRepositories`（Spring Boot 自动配置里默认开启）导入 `JpaRepositoriesRegistrar`，后者注册一个 `ImportBeanDefinitionRegistrar`。
2. `RepositoryConfigurationDelegate` 扫描 base package 下所有继承 `Repository` 的接口，跳过 `@NoRepositoryBean` 标注的中间接口。
3. 对每个接口，`JpaRepositoryFactory` 基于 `SimpleJpaRepository` 生成代理，注册成 bean，类型就是你的接口。
4. 代理里挂上 `QueryExecutorMethodInterceptor`，方法调用先走它，再决定是交给 `SimpleJpaRepository` 的默认实现，还是执行派生查询。
5. 派生查询由 `PartTree` 解析方法名，配合 `JpaQueryCreator` 生成 JPQL，第一次调用时创建 `TypedQuery` 并缓存。
6. 真正执行时，Repository 从 `EntityManager` 拿事务上下文；所以 Repository 方法本身不带事务，只是调用方事务的一部分。

### 派生查询靠关键词翻译

方法名从 `find…By` 开始，`By` 后面是条件：`And`、`Or` 连接多个属性，`IsNull`、`NotNull` 判空，`Between`、`LessThan`、`GreaterThan` 做比较，`Like`、`StartingWith`、`EndingWith`、`Containing` 做模糊匹配，`IgnoreCase` 忽略大小写，`OrderBy…Asc/Desc` 排序，`findTop3By…` 限制条数，`existsBy…`、`countBy…`、`deleteBy…` 各自对应一种返回语义。两个细节：`StartingWith` 这类关键词会自动转义参数里的 `%`、`_`，而 `@Query` 里手写的 `like %?1` 不会；方法名里的属性名必须和实体字段一致，拼错不会在编译期报错，首次调用才抛 `No property found`。

### 参数为 null 是坑，不是特性

`findByFirstname(String name)` 传 null 时，生成的条件是 `firstname IS NULL`，不是「不限名字」。想要「有值才过滤」，要么在业务层做条件分支，要么用 `Specification` 和 `Criteria` 动态拼条件，或者用 Query by Example 配 `ExampleMatcher.withIgnoreNullValues()`。别指望派生查询自动忽略空参数，这是新手最常见的「查不到数据」原因。

### 分页、排序与总数

给方法加一个 `Pageable` 参数，返回 `Page<T>` 就能拿到内容、总条数和总页数；返回 `Slice<T>` 则只判断有没有下一页，它按「取 size+1 条」实现，不发额外的 count 查询，滚动列表用它可以省一次聚合查询。文档提醒：只有简单查询能自动改写成 count，带 `join`、`distinct`、`group by` 的复杂查询要用 `@Query(countQuery = …)` 显式给出 count，否则总数可能偏大或偏小。

### 改数据要单独处理

`@Query` 默认只用于查询，做 update/delete 需要加 `@Modifying`，并且必须放在事务里执行，否则抛 `TransactionRequiredException` 或静默不生效。批量更新绕过一级缓存，更新后同一事务里已加载的实体仍是旧值，需要 `clearAutomatically = true`、`flushAutomatically = true` 配合；这两个开关也别无脑开，清理持久化上下文会让后续操作重新查库。

### 和 MyBatis、JdbcTemplate 的分工

JPA 把「对象到表」的映射和大部分 CRUD 包了，适合领域模型稳定、以单表或简单关联为主的后台系统；MyBatis 把 SQL 交回给你，适合复杂报表、多表联查、需要精细调优 SQL 的场景；JdbcTemplate 最底层，适合批量导入、幂等更新、存储过程这类「不想引入 ORM 但有事务」的活儿。三者可以在一个项目里共存，但事务管理器必须统一到同一个 `DataSource`，否则跨机制的事务根本不在一个物理事务里。

```java
import java.util.ArrayList;
import java.util.List;

public class DerivedQueryDemo {

    record Order(long id, String status, long amountCents) {
    }

    record Page<T>(List<T> content, int number, int size, long totalElements) {
        int totalPages() {
            return (int) Math.ceil((double) totalElements / size);
        }
    }

    // 对应 findByStatusAndAmountCentsGreaterThan：数据库里由方法名解析生成 JPQL
    static Page<Order> findByStatusAndAmountCentsGreaterThan(
            List<Order> all, String status, long amountCents, int page, int size) {
        List<Order> matched = new ArrayList<>();
        for (Order order : all) {
            if (order.status().equals(status) && order.amountCents() > amountCents) {
                matched.add(order);
            }
        }
        int from = Math.min(page * size, matched.size());
        int to = Math.min(from + size, matched.size());
        return new Page<>(matched.subList(from, to), page, size, matched.size());
    }

    public static void main(String[] args) {
        List<Order> orders = List.of(
                new Order(1, "PAID", 12_800), new Order(2, "PAID", 300), new Order(3, "NEW", 50_000));
        Page<Order> page = findByStatusAndAmountCentsGreaterThan(orders, "PAID", 1_000, 0, 10);
        System.out.println(page.content() + " 共 " + page.totalElements() + " 条，"
                + page.totalPages() + " 页");
    }
}
```

## 追问与加分点

- **`save()` 是插入还是更新？** 按主键判断：主键为空走 `persist`，非空走 `merge`（先查再合并）。所以它不会「只更新传进来的非空字段」，`merge` 是整实体覆盖；要局部更新用 `@Modifying` 的 update 语句或 `@DynamicUpdate`。
- **N+1 从哪来？** 懒加载的关联在遍历时逐条触发查询，一个列表页可能变成 1+N 次查询。用 `@EntityGraph`、`join fetch` 一次取回，或者用接口投影、DTO 构造器投影只查需要的列。
- **`getById` 和 `findById` 区别？** `getById` 返回延迟代理，不立刻查库，访问属性才触发，拿不到抛 `EntityNotFoundException`；`findById` 返回 `Optional`，查不到就是空。
- **分页总数不准怎么办？** 有 join、distinct 的查询，框架自动生成的 count 可能偏大，用 `countQuery` 显式写 `select count(distinct …)`。
- **Repository 方法要不要加 `@Transactional`？** 查询方法不需要；自定义的 update/delete 方法必须加，或者确保调用方在事务里。加在接口方法上同样生效，因为代理是接口级的。
- **同一个实体有两个 Repository 会怎样？** 可以，但两个代理都基于同一个 `EntityManager`，一级缓存共享，别指望它们隔离；更多是代码组织问题，不是运行时问题。

## 别踩的坑

- **现象**：方法名里的属性拼错（把 `amount` 写成 `ammount`），启动不报错，第一次调用抛 `No property found`。**原因**：派生查询在运行时解析方法名。**修法**：给 Repository 写集成测试跑一遍，或用 `@Query` 显式写 JPQL 让编译期/启动期暴露问题。
- **现象**：`@Query` 的 update/delete 执行后数据没变。**原因**：忘了加 `@Modifying`，或者方法不在事务里。**修法**：补 `@Modifying`，并在方法或调用方加 `@Transactional`。
- **现象**：事务外访问懒加载集合抛 `LazyInitializationException`。**原因**：`EntityManager` 已关闭，代理拿不到会话。**修法**：在事务内取完数据再返回 DTO，或用 `@EntityGraph` 提前抓取，不要直接把 `EAGER` 当解药。
- **现象**：用派生查询传 null 做「可选过滤」，结果查不到数据。**原因**：null 被翻译成 `IS NULL` 条件。**修法**：改用 `Specification` 或业务层分支，别指望自动忽略空参数。
- **现象**：分页列表的 total 比实际大。**原因**：复杂查询的自动 count 没有按 `distinct` 去重。**修法**：显式写 `countQuery`，并给列表查询加稳定的排序字段避免翻页重复。