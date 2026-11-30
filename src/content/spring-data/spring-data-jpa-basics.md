---
id: spring-data-jpa-basics
topic: spring-data
title: Spring Data JPA：Repository 抽象与查询派生
level: 入门
readingMinutes: 6
summary: 只写接口不用写实现，方法名就是查询；派生查询省事，但别名陷阱和 N+1 要提前防。
tags: [JPA, Repository, 查询派生]
sources:
  - https://docs.spring.io/spring-data/jpa/reference/3.5/repositories/definition.html
  - https://docs.spring.io/spring-data/jpa/reference/3.5/jpa/query-methods.html
---

## 一句话答案

Spring Data JPA 帮你把「DAO 实现」省掉了：声明一个继承 `JpaRepository` 的接口，框架在启动时生成实现并注册成 bean。普通增删改查来自父接口，自定义查询两种写法——按方法名派生查询（`findByStatusAndAmountGreaterThan`），或者用 `@Query` 手写 JPQL。派生查询读起来像自然语言，代价是方法名一长就没法维护，而且参数为 null 时默认生成 `IS NULL` 条件，不是「忽略这个条件」。

## 展开讲

**接口继承关系决定你拿到什么方法。** 最基础的是 `Repository` 标记接口，它不提供任何方法；要 CRUD 就继承 `CrudRepository`（Spring Data 3.0 起还有 `ListCrudRepository`，多结果方法直接返回 `List` 而不是 `Iterable`）；要分页排序加 `PagingAndSortingRepository`；JPA 场景通常直接继承 `JpaRepository`，它把前两者的能力和 JPA 特有的批量操作、`flush` 合在一起。如果抽了公共父接口，记得给中间接口加 `@NoRepositoryBean`，否则框架会给它本身也创建一个实现 bean，启动时报错或行为异常。

**派生查询靠关键词翻译。** 方法名从 `find…By` 开始，`By` 后面是条件：`And`、`Or` 连接多个属性，`IsNull`、`NotNull` 判空，`Between`、`LessThan`、`GreaterThan` 做比较，`Like`、`StartingWith`、`EndingWith`、`Containing` 做模糊匹配，`IgnoreCase` 忽略大小写。`findTop3By…` 这类限制结果条数的写法也支持。注意两个细节：`StartingWith` 这类关键词会自动把参数里的 `%`、`_` 转义成字面量，防止用户输入通配符搞出意外匹配；而手写 `@Query` 里的 `like %?1` 则按你写的方式拼。

**参数为 null 是坑，不是特性。** `findByFirstname(String name)` 传 null 时，生成的条件是 `firstname IS NULL`，而不是「不限名字」。想要「有值才过滤」，要么在业务层做条件分支，要么用 Specification/Criteria 动态拼条件；别指望派生查询自动忽略空参数。

**分页和排序。** 给方法加一个 `Pageable` 参数，返回 `Page<T>` 就能拿到内容、总条数和总页数。文档提到框架只会对简单查询自动改写成分页 SQL，复杂查询要配合 JSqlParser，或者用 `@Query(countQuery = …)` 显式给 count 查询，否则总条数可能不准。只要总数不要内容时用 `Slice` 更省——它按「取 size+1 条」判断还有没有下一页，不额外发 count 查询。

**改数据要单独处理。** `@Query` 默认只用于查询，做 update/delete 需要加 `@Modifying`，并且要放在事务里执行，否则抛异常或改了不生效。批量更新会绕过一级缓存，更新后同一个事务里已加载的实体可能是旧值，需要 `clearAutomatically`、`flushAutomatically` 这类属性配合。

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
        System.out.println(page.content() + " 共 " + page.totalElements() + " 条");
    }
}
```

## 追问与加分点

- **`save()` 是插入还是更新？** JPA 里按主键判断：主键为空走 `persist`，非空走 `merge`（先查再合并），所以它不会「只更新传进来的非空字段」，整实体覆盖的语义要清楚。
- **N+1 从哪来？** 懒加载的关联在遍历时逐条触发查询。用 `@EntityGraph` 或 `join fetch` 一次取回，或者用 DTO 投影只查需要的列。
- **`getById` 和 `findById` 区别？** `getById` 返回的是延迟代理，不立刻查库，访问属性才触发；拿不到会抛异常。`findById` 返回 `Optional`，查不到就是空。
- **分页总数不准怎么办？** 有 join、distinct 的查询，框架自动生成的 count 可能偏大，用 `countQuery` 显式写 `select count(distinct …)`。

## 别踩的坑

- 方法名拼错属性（例如把 `amount` 写成 `ammount`），启动或首次调用才报 `No property found`。
- 把 `@Query` 的 update/delete 忘了加 `@Modifying`，执行后报错或静默不生效。
- 在事务外访问懒加载集合，抛 `LazyInitializationException`，然后改成 `EAGER` 把性能问题带进生产。
- 用派生查询传 null 做「可选过滤」，结果查不到数据，误以为是索引或数据问题。