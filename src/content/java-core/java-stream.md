---
id: java-stream
topic: java-core
title: Stream 实战：分组、去重与并行流的边界
level: 进阶
readingMinutes: 9
summary: Stream 从创建、转换到收集的实用写法，重点讲 toMap 键冲突、groupingBy 分组、去重前提和并行流不该用的场景。
tags: [Stream, Collectors, 分组, 去重, 并行流]
sources:
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Stream.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Collectors.html
  - https://dev.java/learn/api/streams/
related:
  - java-core/java-collections
  - java/java-hashmap
  - java/java-equals-hashcode
---

## 一句话答案

Stream 是一条「把集合当管道」的声明式写法：源头创建流，中间用 `map`、`filter`、`flatMap` 转换，最后用 `collect`、`reduce` 或者 `forEach` 收口。日常用得最多的是 `Collectors.groupingBy` 做分组、`toMap` 转映射、`joining` 拼字符串；要注意 `toMap` 遇到重复键会抛异常、`distinct` 依赖 `equals` 和 `hashCode`、并行流默认跑在 `ForkJoinPool.commonPool` 上且只适合纯 CPU 计算。

## 关键点清单

这张表按「创建流、转换、收集、并行」四段整理常用 API，包含每个方法最常用的重载和容易出错的边界。

| 知识点 | 关键 API/关键字 | 用途 | 备注 |
| --- | --- | --- | --- |
| 创建流 | `Stream` / `IntStream` | 从集合、数组、区间造流 | `IntStream.range` 省去装箱 |
| 元素转换 | `map` / `flatMap` | 一对一映射、展平嵌套集合 | `flatMap` 用于 `List<List<T>>` |
| 过滤元素 | `filter` | 按条件保留 | 惰性执行，终止操作才真正跑 |
| 收集列表 | `Collectors` / `toList` | 转回 List | Java 16+ 可直接 `stream.toList()` |
| 分组 | `groupingBy` | 按 key 分成 Map | 默认 HashMap，可传下游收集器 |
| 计数与拼接 | `counting` / `joining` | 分组计数、拼字符串 | `joining` 可传分隔符和前后缀 |
| 转映射 | `toMap` / `merge` | 列表转 Map | 键重复必须给 merge 函数 |
| 排序去重 | `sorted` / `distinct` | 排序、按内容去重 | `distinct` 依赖 equals/hashCode |
| 归约 | `reduce` | 把流合成一个值 | 三参数版本第三个参数用于并行合并 |
| 空值处理 | `Optional` / `orElseGet` | 收集结果可能为空 | `orElse` 会无条件求值 |
| 数值流 | `IntStream` | 求和、均值 | average 返回 OptionalDouble |

## 用法与示例

### 创建流与 map、filter、flatMap

流的源头可以是集合、数组或数值区间；`map` 一对一转换，`filter` 保留满足条件的元素，`flatMap` 把每个元素展开成流再合并。中间操作都是惰性的，只有碰到终止操作才会真正执行。

```java
import java.util.List;
import java.util.stream.IntStream;

List<String> raw = List.of("  1001 ", "2002", " 3003");

// map 一对一转换：先把每行的空格去掉，再解析成整数
List<Integer> ids = raw.stream()
        .map(String::trim)                // 去掉首尾空格，元素类型仍是 String
        .filter(s -> !s.isEmpty())        // 过滤空串，惰性执行
        .map(Integer::parseInt)           // 转成 Integer，后面按数字处理
        .toList();

// flatMap 把嵌套集合摊平：List<List<Integer>> 变成一条连续的流
List<List<Integer>> grouped = List.of(List.of(1, 2), List.of(3, 4));
List<Integer> flat = grouped.stream()
        .flatMap(List::stream)            // 每个内层 List 展开成流，再合并
        .toList();

// IntStream 生成区间，避免逐个装箱；rangeClosed 包含右端点
long count = IntStream.rangeClosed(1, 100).filter(n -> n % 2 == 0).count();
```

### collect：groupingBy、counting、joining

收集器是 Stream 的收口方式，`Collectors` 提供了一整套现成实现。分组用 `groupingBy`，分组后还能再挂一个下游收集器做计数、求和或转列表；拼接用 `joining`，比手写 `StringBuilder` 简洁。

```java
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

record Order(String region, String status, int amount) {}

List<Order> orders = List.of(
        new Order("east", "paid", 100),
        new Order("east", "unpaid", 200),
        new Order("west", "paid", 300));

// 按区域分组，下游用 counting 统计每组订单数
Map<String, Long> countByRegion = orders.stream()
        .collect(Collectors.groupingBy(Order::region, Collectors.counting()));

// 按区域把订单对象聚成列表，默认结果是 HashMap，不保证顺序
Map<String, List<Order>> ordersByRegion = orders.stream()
        .collect(Collectors.groupingBy(Order::region));

// 按状态分组并求金额合计，下游换成 summingInt
Map<String, Integer> amountByStatus = orders.stream()
        .collect(Collectors.groupingBy(Order::status, Collectors.summingInt(Order::amount)));

// joining 拼接：传分隔符，再传前缀后缀，元素会自动 toString
String regions = orders.stream()
        .map(Order::region)
        .collect(Collectors.joining(",", "[", "]"));
```

### toMap 的键冲突与 merge 函数

`Collectors.toMap` 把流转成 Map，两个参数版本遇到重复键会直接抛 `IllegalStateException`，因为收集器不知道该保留哪一个值。要么先用 `distinct` 去重，要么给第三个参数 merge 函数，明确冲突时怎么合并。

```java
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

record Product(String sku, int stock) {}

List<Product> products = List.of(
        new Product("A-1", 10),
        new Product("A-2", 20),
        new Product("A-1", 5));

// 两个参数的 toMap：键重复时抛 IllegalStateException，线上直接报错
// Map<String, Integer> bad = products.stream()
//         .collect(Collectors.toMap(Product::sku, Product::stock));

// 三参数版本：冲突时用 merge 决定保留哪个，这里取库存大的那条
Map<String, Integer> stockBySku = products.stream()
        .collect(Collectors.toMap(
                Product::sku,
                Product::stock,
                (oldValue, newValue) -> Math.max(oldValue, newValue)));

// 需要保持插入顺序时，第四个参数显式传 LinkedHashMap::new
Map<String, Integer> ordered = products.stream()
        .collect(Collectors.toMap(Product::sku, Product::stock,
                (a, b) -> b, java.util.LinkedHashMap::new));
```

### sorted、distinct 与 equals/hashCode

`sorted` 接受 `Comparator`，直接传 `Comparator.comparing` 即可；`distinct` 按 `equals` 和 `hashCode` 判重，对自定义对象来说，这两个方法没重写等于没去重。`record` 会自动生成这两个方法，所以用 record 做 DTO 时去重是可靠的。

```java
import java.util.Comparator;
import java.util.List;

record Tag(String name) {}

List<Tag> tags = List.of(new Tag("java"), new Tag("spring"), new Tag("java"));

// distinct 依赖 equals/hashCode：record 自动生成，所以这里能去掉重复的 java
List<Tag> distinct = tags.stream()
        .distinct()
        .toList();

// sorted 传 Comparator：按名称长度升序，长度相同按字典序
List<Tag> sorted = distinct.stream()
        .sorted(Comparator.comparingInt((Tag t) -> t.name().length())
                .thenComparing(Tag::name))
        .toList();

// 排序不影响原集合：stream 是视图，结果要接收成新集合
int originalSize = tags.size();
```

### reduce、数值流与 Optional 收口

`reduce` 把整条流压成一个值，两参数版本给初始值，三参数版本的第三个参数只在并行时用于合并各段结果。求和求平均优先用 `IntStream` 的 `sum`、`average`，能避免装箱；结果可能为空时用 `Optional` 的 `orElseGet` 兜底。

```java
import java.util.List;
import java.util.Optional;
import java.util.OptionalDouble;
import java.util.stream.IntStream;

List<Integer> amounts = List.of(100, 200, 300);

// reduce 两参数：初始值 0，累加器把当前结果与元素相加
int total = amounts.stream().reduce(0, Integer::sum);

// 三参数版本：并行时第三个参数负责合并各线程的中间结果，串行下基本用不到
int totalParallel = amounts.parallelStream().reduce(0, Integer::sum, Integer::sum);

// IntStream 求和求平均不装箱，average 结果用 OptionalDouble 表达可能为空
IntStream values = IntStream.of(100, 200, 300);
int sum = values.sum();
OptionalDouble avg = IntStream.of(100, 200, 300).average();

// Optional 收口：map 转换、orElseGet 惰性兜底，不要用 orElse 传有副作用的方法
Optional<Integer> firstBig = amounts.stream().filter(a -> a > 500).findFirst();
int result = firstBig.map(a -> a * 2).orElseGet(() -> 0);
```

### 并行流的边界：commonPool、共享状态与有序性

`parallelStream` 底层用 `ForkJoinPool.commonPool`，适合纯 CPU 计算、数据量大、无共享状态的场景。它默认不保证 `forEach` 的顺序，往非线程安全集合里写、做 IO 或更新共享变量都可能出错；而且 commonPool 是全 JVM 共享的，阻塞任务会拖慢其他并行流。

```java
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

List<Integer> ids = IntStream.rangeClosed(1, 100_000).boxed().toList();

// 纯计算、无共享状态：求和适合并行，commonPool 会自动拆分任务
long sum = ids.parallelStream()
        .mapToLong(Integer::longValue)
        .sum();

// 有序收集用 collect(toList())，它会按原始顺序合并各段结果
List<Integer> evens = ids.parallelStream()
        .filter(id -> id % 2 == 0)
        .collect(Collectors.toList());

// 反例：并行写 ArrayList 是线程不安全的，可能少元素甚至抛数组越界
List<Integer> unsafe = new ArrayList<>();
ids.parallelStream().forEach(unsafe::add); // 不要在生产代码里这么写

// 需要保顺序又要并行时用 forEachOrdered，但会牺牲一部分并行收益
ids.parallelStream().filter(id -> id % 1000 == 0).forEachOrdered(id -> {
    // 这里的执行顺序与源数据一致，适合有顺序要求的输出
});
```

## 底层它是干嘛的

Stream 的职责是把「遍历 + 判断 + 转换 + 汇总」这套循环模板从业务代码里抽出去，让调用方只描述「要什么」而不写「怎么循环」。它由源头、中间操作和终止操作三段组成，中间操作会攒成一条流水线，直到终止操作才真正开始消费数据，所以过滤和映射可以合并成一次遍历，避免为每一步生成临时集合。`Collectors` 是把元素收进容器或聚合值的策略集合，分组、计数、拼接都是它的不同实现。并行流则是在终止操作时把数据源切成多段，交给 `ForkJoinPool` 的工作线程分治处理，再合并结果，因此它只适合无共享状态、可切分、计算密集的任务。

## 追问与加分点

- 为什么 Stream 的中间操作是惰性的：中间操作只是往流水线里注册一个阶段，没有触发遍历；只有终止操作才会拉取数据，这样多个 `filter`、`map` 能合并成一次循环，减少中间集合。
- `map` 和 `flatMap` 什么时候用哪个：元素一对一变换用 `map`，元素本身是集合、需要摊平成一条流时用 `flatMap`，返回类型一个是 `Stream<R>`、一个必须是 `Stream<? extends R>`。
- `Collectors.toMap` 的四个参数分别管什么：键映射、值映射、冲突合并函数、结果 Map 的构造器；不给合并函数时重复键直接抛异常，这是默认行为而不是 bug。
- 并行流的 commonPool 有多大：默认大小是 CPU 核数减一，可以通过 `-Djava.util.concurrent.ForkJoinPool.common.parallelism` 调整，但阻塞型任务不要塞进去，否则会拖慢全 JVM 的并行流。
- 为什么 `stream.toList()` 返回的列表不能改：Java 16 新增的 `toList()` 返回不可变列表，和 `Collectors.toList()` 返回的可变 `ArrayList` 不同，需要后续修改就用收集器版本。

## 别踩的坑

- **现象**：`Collectors.toMap` 在数据有重复键时抛 `IllegalStateException: Duplicate key`。**原因**：两个参数的 `toMap` 没有冲突合并策略，收集器发现同一个键要放第二个值就直接失败。**修法**：加第三个参数 merge 函数，比如 `(oldValue, newValue) -> newValue`，或者先去重再收集。
- **现象**：自定义对象用 `distinct` 去重没生效，重复数据还在。**原因**：`distinct` 按 `equals` 和 `hashCode` 判断是否重复，类没重写这两个方法时按对象地址比较，内容相同也被当成不同元素。**修法**：重写 `equals` 和 `hashCode`（或改用 `record`），也可以按业务键用 `TreeSet` 或 `toMap` 去重。
- **现象**：`parallelStream().forEach` 往 `ArrayList` 里加元素，结果数量对不上甚至抛 `ArrayIndexOutOfBoundsException`。**原因**：`ArrayList` 不是线程安全的，多个工作线程同时扩容会互相覆盖，`forEach` 也不保证顺序。**修法**：改用 `collect(Collectors.toList())`、`ConcurrentLinkedQueue` 等线程安全容器，或者干脆用串行流。
- **现象**：`optional.orElse(loadFromDb())` 明明有值，数据库查询还是执行了。**原因**：`orElse` 的参数是普通方法调用，进入 `orElse` 之前就已经求值，不管 Optional 里有没有值。**修法**：需要惰性兜底时用 `orElseGet(() -> loadFromDb())`，只有确实为空才执行。