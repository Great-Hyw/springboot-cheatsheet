---
id: java-new-features
topic: java-core
title: Java 8 到 21：Lambda、Record 与虚拟线程
level: 进阶
readingMinutes: 9
summary: 按版本把 Java 8 到 21 的关键语法串起来：Lambda、var、文本块、record、sealed、模式匹配、虚拟线程与顺序集合，给出真实写法与升级注意点。
tags: [Java 21, Lambda, Record, 模式匹配, 虚拟线程]
sources:
  - https://openjdk.org/jeps/444
  - https://openjdk.org/jeps/395
  - https://openjdk.org/jeps/431
related:
  - java-core/java-basics
  - java-core/java-stream
  - java-core/java-concurrency
---

## 一句话答案

Java 8 到 21 的演进主线是「少写样板、把约束前移」：8 用 Lambda、方法引用和 Stream 把行为当参数传；10 的 `var` 只做局部变量推断；15 的文本块解决多行字符串；16 的 `record` 用一行声明不可变数据类，`instanceof` 模式匹配省掉强转；17 的 `sealed` 限定继承关系，给模式匹配提供穷尽性；21 的 `switch` 模式匹配、record 解构、`SequencedCollection` 和虚拟线程把表达力和并发能力再推一步。升级时注意 API 移除、`synchronized` 与虚拟线程的配合，以及不要池化虚拟线程。

## 关键点清单

这张表按版本顺序整理，第二列是可以直接搜官方文档的入口，备注里写清它解决什么问题。

| 知识点 | 关键 API/关键字 | 用途 | 备注 |
| --- | --- | --- | --- |
| 函数式接口 | `@FunctionalInterface` | 标记只有一个抽象方法的接口 | Lambda 的落点，可加 `default` 方法 |
| Lambda 表达式 | `Function` / `Consumer` / `Predicate` | 把行为当参数传 | 编译成 invokedynamic 调用点 |
| 方法引用 | `Supplier` | 引用已有方法当实现 | `String::length` 是 Lambda 的简写 |
| 接口默认方法 | `default` | 给接口加方法不破坏实现类 | 多接口冲突时实现类必须重写 |
| 局部类型推断 | `var` | 省掉重复的左侧类型 | 只用于局部变量，编译期定型 |
| 文本块 | `text-block` | 多行字符串 | 三引号包裹，缩进按最小公共缩进剥离 |
| Record | `record` | 不可变数据载体 | 自动生成构造器、访问器、equals、hashCode |
| 紧凑构造器 | `compact-constructor` | 在 record 里写校验 | 不写参数列表，赋值由编译器补 |
| 密封类型 | `sealed` / `permits` | 限定哪些类能继承 | 子类必须 final、sealed 或 non-sealed |
| 类型模式匹配 | `instanceof` | 判断类型并绑定变量 | 16 起正式，省掉强制转换 |
| Switch 模式匹配 | `switch` / `yield` | 按类型分支并绑定 | 21 起正式，sealed 可做穷尽检查 |
| Record 解构 | `record` | 在 case 里直接拆字段 | 21 的 record patterns |
| 顺序集合 | `List` / `Deque` | 统一首尾访问 | 21 的 SequencedCollection 接口 |
| 虚拟线程 | `Thread` / `Executors` | 高并发阻塞任务 | 21 起正式，JVM 调度而非线程池 |

## 用法与示例

### Lambda 与方法引用

函数式接口就是只有一个抽象方法的接口，Lambda 是它的简写实现，方法引用又是 Lambda 的进一步简写。日常写集合处理、回调、排序比较器时基本都在用这套；接口想加新方法又不破坏老实现类，就用 `default` 方法。

```java
import java.util.List;
import java.util.function.Function;

// 函数式接口只有一个抽象方法，Lambda 就是它的实现，参数类型可省略
Function<String, Integer> length = String::length;

// 方法引用指向已有方法，比 Lambda 更短，也更容易读
List<String> names = List.of("tom", "jerry");
List<String> upper = names.stream().map(String::toUpperCase).toList();

// 接口默认方法让老实现类不用改代码就能拿到新行为
interface Payable {
    String channel();

    default String settle() {
        // 默认方法里可以调用其他抽象方法，实现类只关心自己那块
        return "settled by " + channel();
    }
}
```

### var 与文本块

`var` 只做局部变量的类型推断，编译期类型就定死了，不是动态类型，别拿它当弱类型用；文本块用三个引号包裹多行字符串，换行和缩进按字面保留，拼 SQL、JSON、HTML 时不用再写一堆 `\n` 和转义。

```java
// var 只用于局部变量，右侧类型在编译期就确定，方法签名和字段不能用
var names = List.of("tom", "jerry");
var orderCount = 3;

// 文本块把多行内容原样保留，结束三引号的位置决定整体缩进
String sql = """
        SELECT id, name
        FROM orders
        WHERE status = 'PAID'
        """;

// 文本块里写 JSON 也不用转义引号，比字符串拼接可读得多
String payload = """
        {"orderId": 42, "status": "PAID"}
        """;
```

### record：不可变数据载体

`record` 一行就能声明一个不可变数据类，编译器自动生成规范构造器、访问器、`equals`、`hashCode` 和 `toString`。需要校验参数时用紧凑构造器，只写检查逻辑，字段赋值由编译器补上；注意 record 只保证引用不可变，集合字段仍要做防御性复制。

```java
import java.math.BigDecimal;
import java.util.List;

// record 自动生成访问器与 equals/hashCode/toString，适合 DTO、值对象
public record Order(Long id, String buyer, BigDecimal amount, List<String> items) {

    // 紧凑构造器：不写参数列表，负责参数校验，赋值由编译器补
    public Order {
        if (amount == null || amount.signum() < 0) {
            throw new IllegalArgumentException("金额不能为负");
        }
        // 集合字段必须防御性复制，否则外部改 list 会破坏「不可变」
        items = List.copyOf(items);
    }

    // 可以额外加方法，但不能加可变字段
    public boolean isBigOrder() {
        return amount.compareTo(new BigDecimal("1000")) > 0;
    }
}
```

### sealed 与 switch 模式匹配

`sealed` 限定一个接口或类只允许 `permits` 列出的子类型继承，子类型必须是 `final`、`sealed` 或 `non-sealed`。好处是编译器知道全部可能类型，`switch` 做模式匹配时可以检查穷尽性，不用写 `default` 也不会漏分支；每个 `case` 直接绑定变量，省掉强转。

```java
// sealed 把「有哪些子类型」写进类型系统，配合 switch 可做穷尽检查
sealed interface Shape permits Circle, Square {}
record Circle(double radius) implements Shape {}
record Square(double side) implements Shape {}

class AreaCalculator {
    // 21 的 switch 模式匹配：按类型分支并绑定变量，无需强转
    double area(Shape shape) {
        return switch (shape) {
            // 编译器知道 Shape 只有两种，漏写一种会直接编译失败
            case Circle c -> Math.PI * c.radius() * c.radius();
            case Square s -> s.side() * s.side();
        };
    }

    // 同一个 switch 结构也能用来拼描述文本，String 拼接比先强转再取值更直观
    String describe(Shape shape) {
        return switch (shape) {
            case Circle c -> "circle r=" + c.radius();
            case Square s -> "square side=" + s.side();
        };
    }
}
```

### instanceof 模式匹配与 Optional

`instanceof` 模式匹配在判断类型的同时把变量绑定好，省掉「判断完再强转」的两行代码；`Optional` 把「可能没有值」写进类型里，用链式调用代替层层判空，但它是返回值语义，不要拿来当字段或方法参数。

```java
import java.util.Optional;

// instanceof 模式匹配：判断类型的同时绑定变量，作用域内不用再强转
Object payload = "order-42";
if (payload instanceof String id && id.startsWith("order-")) {
    // id 在这里已经是 String，可以直接调用 String 的方法
    String orderId = id.substring("order-".length());
}

// Optional 把「可能为空」显式化，链式处理避免一层层 if 判空
Optional<String> buyer = Optional.ofNullable(payload)
        .map(Object::toString)
        .filter(s -> !s.isBlank());
// orElse 提供兜底值；要抛异常用 orElseThrow，别直接 get
String label = buyer.orElse("匿名买家");
```

### 虚拟线程与顺序集合

虚拟线程由 JVM 调度而不是一对一绑定操作系统线程，阻塞时自动让出载体线程，所以适合大量「等待 IO」的任务，但它不能提升 CPU 密集型计算，也不应该池化。另外 Java 21 的 `SequencedCollection` 给 `List`、`Deque` 统一了首尾访问方法，`addFirst`、`getLast`、`reversed` 可以直接用。

```java
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executors;

// 每个任务一条虚拟线程，用 try-with-resources 管理，close 时等待全部完成
try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
    for (int i = 0; i < 1000; i++) {
        // 任务里是阻塞调用也没关系，虚拟线程会挂起自己让出载体线程
        executor.submit(() -> {
            Thread.sleep(Duration.ofMillis(100));
            return null;
        });
    }
}

// 21 的 SequencedCollection 给 List/Deque 统一了首尾语义，不用再区分实现类
List<String> steps = new ArrayList<>();
steps.addFirst("下单");
steps.addLast("发货");
String lastStep = steps.getLast();
```

## 底层它是干嘛的

这些特性的职责可以分成三层来看。语言层，`var`、文本块、record、sealed 和模式匹配都是编译期能力：`var` 由编译器推导局部变量类型，文本块在编译期就变成普通字符串常量，record 被编译成一个 final 类并生成规范构造器与访问器，sealed 把允许的子类型写进 class 文件的 permits 列表，模式匹配则由编译器生成类型检查、类型转换和变量绑定。字节码层，Lambda 不是匿名内部类，而是通过 invokedynamic 在运行时链接到方法句柄，所以启动时少生成大量类。运行时层，虚拟线程是 JVM 自己调度的轻量线程，阻塞时把 continuation 挂起、把载体线程还给其他任务，调度开销远小于平台线程；SequencedCollection 只是给集合接口补上统一的首尾访问契约，实现仍复用原来的数据结构。

## 追问与加分点

- Lambda 和匿名内部类有什么区别：Lambda 用 invokedynamic 链接到方法句柄，不在编译期生成 `Xxx$1.class`；`this` 指向外层实例而不是 Lambda 自身，也不能像匿名类那样声明自己的字段。
- record 真的完全不可变吗：record 的字段是 final，但引用类型内部仍可能可变，集合字段要在紧凑构造器里 `List.copyOf` 做防御性复制，数组字段更要复制。
- sealed 和 final 怎么选：final 只封死单个类，sealed 是「限定一组已知子类型」，适合建模状态机、表达式树这类封闭集合，配合 switch 模式匹配能做穷尽性检查。
- 虚拟线程适合什么场景：适合大量阻塞等待 IO 的任务；不适合 CPU 密集型计算，也不该放进线程池复用，因为创建虚拟线程本身就很便宜。
- 升级到 21 要注意什么：移除的 API 要先替换（如 Security Manager 相关），`synchronized` 块里长时间阻塞会让虚拟线程被 pin 在载体线程上，考虑换成 `ReentrantLock`；自定义集合实现要留意新默认方法带来的行为变化。

## 别踩的坑

- **现象**：编译报错 `variable used in lambda should be final or effectively final`。**原因**：Lambda 捕获的是外部局部变量的值，要求变量在初始化后不再改变。**修法**：把值复制到一个新的 final 局部变量再进 Lambda，或用 `AtomicInteger` 之类容器承载可变状态。
- **现象**：以为 record 是不可变对象，结果外部修改了传进来的 List，对象的 `hashCode` 跟着变了。**原因**：record 只把字段声明为 final，集合内容本身仍可变，引用没变但内容变了。**修法**：在紧凑构造器里 `items = List.copyOf(items)`，数组用 `clone()` 复制。
- **现象**：给 sealed 接口加了新模式后，原来的 switch 编译失败，提示不完整。**原因**：sealed 类型要求 switch 覆盖所有 permits 子类型，这正是穷尽性检查的目的。**修法**：补全新类型的 case，或者显式加 `default` 放弃检查，但推荐补全。
- **现象**：把虚拟线程放进固定大小的线程池后，吞吐没有提升，线程还经常卡住。**原因**：虚拟线程的廉价性来自「按任务创建」，池化后反而限制并发；`synchronized` 块里阻塞会 pin 住载体线程，其他虚拟线程无法复用。**修法**：用 `Executors.newVirtualThreadPerTaskExecutor()` 每个任务一条虚拟线程，临界区改用 `ReentrantLock` 替代 `synchronized`。