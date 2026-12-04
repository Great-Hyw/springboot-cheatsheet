---
id: java-collections
topic: java-core
title: 集合实战：List、Map、Set 怎么选
level: 入门
readingMinutes: 9
summary: 按使用场景选 List、Map、Set，讲清 ArrayList 与 LinkedList 的代价、HashMap 容量、不可变集合与遍历删除的正确写法。
tags: [集合, List, Map, Set, 遍历]
sources:
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Collections.html
related:
  - java/java-arraylist-linkedlist
  - java/java-hashmap
  - java/java-equals-hashcode
---

## 一句话答案

日常选集合先看两件事：要不要按位置取、要不要按键找。按索引频繁读写用 `ArrayList`，只有频繁在头尾插删才考虑 `LinkedList`；按键查找用 `HashMap`，要求顺序用 `LinkedHashMap` 或 `TreeMap`；去重用 `Set`，要保留插入顺序选 `LinkedHashSet`。集合创建后如果就不该再改，直接用 `List.of` 这类不可变工厂，或者用 `Collections.unmodifiableList` 包一层，把「改错集合」挡在运行期。

## 关键点清单

这张表按「随机访问、键值查找、顺序、去重、遍历删除」把常用集合和 API 列出来，查的时候先看用途，再看备注里的边界。

| 知识点 | 关键 API/关键字 | 用途 | 备注 |
| --- | --- | --- | --- |
| 随机访问列表 | `ArrayList` | 按下标读写元素 | 底层数组，`get` 是 O(1) |
| 链表列表 | `LinkedList` | 频繁头尾插删 | 按下标访问要遍历，O(n) |
| 哈希表容量 | `HashMap` | 键值查找 | 容量按 2 的幂增长，扩容会 rehash |
| 保持插入顺序 | `LinkedHashMap` | 有序 Map | 构造器第三个参数传 true 变成访问顺序 |
| 排序映射 | `TreeMap` | 按 key 排序遍历 | `firstKey` 取最小键，操作 O(log n) |
| 去重集合 | `HashSet` / `LinkedHashSet` / `TreeSet` | 元素去重 | 保顺序用 `LinkedHashSet`，要排序用 `TreeSet` |
| 不可变工厂 | `List.of` / `Map.of` / `Set.of` | 创建只读集合 | 增删改都抛 `UnsupportedOperationException` |
| 只读视图 | `Collections.unmodifiableList` | 包装已有集合 | 原集合被改时，视图内容跟着变 |
| 数组转列表 | `Arrays.asList` | 把数组当 List 用 | 定长，`add`/`remove` 抛异常，`set` 可以 |
| 遍历中删除 | `Iterator` | 边遍历边删元素 | 或改用 removeIf 一行表达 |
| 多字段排序 | `Comparator.comparing` | 按字段排序 | 多字段继续链 thenComparing，null 用 nullsFirst |
| 键值累加 | `computeIfAbsent` / `merge` | 分组缓存、计数 | 键不存在才写，减少一次判空 |

## 用法与示例

### ArrayList 与 LinkedList：随机访问和中间插入的代价

`ArrayList` 底层是一块连续数组，按下标取元素直接算偏移量；`LinkedList` 底层是双向链表，按下标取元素要从头一个个走。所以绝大多数业务用 `ArrayList`，只有确实在两端频繁插删时才考虑链表。

```java
import java.util.ArrayList;
import java.util.LinkedList;
import java.util.List;

// ArrayList：连续数组，按下标访问不用遍历，适合分页、按下标取第 n 条
List<String> arrayList = new ArrayList<>(16);
arrayList.add("order-1");        // 尾部追加，均摊 O(1)
String first = arrayList.get(0); // 直接算出偏移量，O(1)

// LinkedList：双向链表，按下标取要一路 next，数据量大时非常慢
List<String> linkedList = new LinkedList<>();
linkedList.add(0, "order-0");    // 头部插入只改两个指针，O(1)
String head = linkedList.get(0); // 这里刚好取第一个，但它并不擅长随机访问
```

### HashMap 初始化容量与扩容

`HashMap` 的容量总是 2 的幂，默认 16、负载因子 0.75。元素数超过「容量 × 0.75」就会扩容成两倍并重新分配所有元素。能预估数据量时，构造时直接给足容量，比反复扩容更划算。

```java
import java.util.HashMap;
import java.util.Map;

// 预计放 1000 条：1000 / 0.75 约 1334，向上取到 2 的幂就是 2048
Map<String, Integer> stock = new HashMap<>(2048);
stock.put("SKU-1", 10);                 // 一次算好容量，避免中途扩容 rehash

// 计数场景不写 if (map.get(k) == null)，直接用 computeIfAbsent 或 merge
stock.computeIfAbsent("SKU-2", key -> 0); // 键不存在才放入默认值，存在则直接返回旧值
stock.merge("SKU-3", 5, Integer::sum);    // 键不存在放入 5，存在则用旧值加 5
```

### LinkedHashMap 顺序与 TreeMap 排序

需要「按插入顺序遍历」用 `LinkedHashMap`，它内部多维护一条双向链表，遍历顺序就是放入顺序；构造器第三个参数传 true 会变成访问顺序，每次 `get` 把该键挪到末尾，这就是最简单的 LRU 实现。需要按键排序则用 `TreeMap`。

```java
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeMap;

// 插入顺序：遍历顺序等于 put 的顺序，适合给前端返回稳定的字段顺序
Map<String, Integer> insertOrder = new LinkedHashMap<>();
insertOrder.put("b", 2);
insertOrder.put("a", 1);

// 访问顺序：第三个参数 true，每次 get 把该键移到链表尾部
Map<String, Integer> accessOrder = new LinkedHashMap<>(16, 0.75f, true);
accessOrder.put("a", 1);
accessOrder.put("b", 2);
accessOrder.get("a");                    // a 被访问后移到队尾，最久没用的在队头

// TreeMap 用红黑树按键排序，firstKey 直接拿到最小键
TreeMap<String, Integer> sorted = new TreeMap<>();
sorted.put("c", 3);
sorted.put("a", 1);
String smallest = sorted.firstKey();     // "a"：按键自然顺序的最小值
```

### 不可变集合、只读视图与定长列表

`List.of`、`Map.of`、`Set.of` 创建的是真正不可变的集合，任何修改都抛异常；`Collections.unmodifiableList` 只是在原集合外层套一个只读视图，原集合变了视图跟着变；`Arrays.asList` 返回的是定长列表，底层就是那个数组，改元素可以、增删不行。三者用途不同，别混着用。

```java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

// Java 9+ 的 of 工厂：创建后不可增删改，元素为 null 会直接抛 NPE
List<String> immutable = List.of("a", "b");
immutable.add("c");                      // 抛 UnsupportedOperationException

// 只读视图：拦住了写操作，但原集合仍然可以改，视图会看到新值
List<String> mutable = new ArrayList<>();
mutable.add("a");
List<String> view = Collections.unmodifiableList(mutable);

// Arrays.asList 是定长列表：set 改元素可以，add/remove 抛异常
List<String> fixed = Arrays.asList("a", "b");
fixed.set(0, "c");                       // 改元素可行，因为它写回原数组
```

### 遍历删除：Iterator.remove 与 removeIf

边遍历边删最容易踩的坑是「for-each 里直接 `remove`」，因为 for-each 背后是迭代器，集合结构一变迭代器就抛 `ConcurrentModificationException`。正确姿势只有两种：显式用 `Iterator.remove`，或者用 `removeIf` 把判断交给集合。

```java
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

List<String> names = new ArrayList<>(List.of("apple", "banana", "blueberry"));

// 正确做法一：显式拿 Iterator，用迭代器自己的 remove 同步 modCount
Iterator<String> it = names.iterator();
while (it.hasNext()) {
    String name = it.next();
    if (name.startsWith("b")) {
        it.remove();                     // 通过迭代器删，集合结构才算安全
    }
}

// 正确做法二：removeIf 内部同样走迭代器，一行表达意图，可读性更好
names.removeIf(name -> name.isBlank());
```

### 排序、Map 遍历与 computeIfAbsent

排序用 `Comparator.comparing` 起步，多字段就链 `thenComparing`，别手写减法的比较器。`Map` 的遍历方式有四种，按场景选：要键值对用 `entrySet`，只按键用 `keySet`，只按值用 `values`，简单处理用 `forEach`。

```java
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

// 先按年龄升序，年龄相同再按姓名；comparing 让字段名直接参与排序表达
record Student(String name, int age) {}

// List.of 返回不可变列表，排序前先复制成可变的 ArrayList
List<Student> students = new ArrayList<>(List.of(new Student("b", 20), new Student("a", 20)));
students.sort(Comparator.comparingInt(Student::age).thenComparing(Student::name));

Map<String, Integer> score = new LinkedHashMap<>();
score.put("math", 90);
score.put("english", 85);

// 要键和值就用 entrySet，避免 get(key) 多一次哈希查找
for (Map.Entry<String, Integer> entry : score.entrySet()) {
    String subject = entry.getKey();
    Integer value = entry.getValue();
}

// forEach 适合只做一件事的场景，逻辑复杂还是用 for 循环更清楚
score.forEach((subject, value) -> System.out.println(subject + "=" + value));
```

## 底层它是干嘛的

集合框架的职责是把「一组对象怎么存、怎么找、怎么遍历」抽象成统一接口：`List` 负责顺序、`Map` 负责键值映射、`Set` 负责去重，接口约定行为，具体实现类各自选择底层结构。`ArrayList` 用连续数组换来按下标的常数时间访问，代价是中间插入要搬动元素；`LinkedList` 用节点指针换来头尾插删的常数时间，代价是随机访问要遍历；`HashMap` 用数组加链表、冲突严重时把链转成红黑树，把查找压到接近常数时间；`TreeMap` 用红黑树保证按键有序。不可变工厂则是用一层禁止修改的实现把集合冻结，让读的一方不必担心被别处改掉。选型本质上是在空间、顺序和访问方式之间做权衡。

## 追问与加分点

- 为什么 `HashMap` 的容量必须是 2 的幂：计算下标时用 `(n - 1) & hash` 代替取模，只有容量是 2 的幂时这个位运算才等价于取模，同时让哈希结果分布更均匀。
- `HashMap` 的负载因子为什么默认 0.75：这是空间和冲突概率的折中，调小会减少冲突但更早扩容，调大能省内存但链表变长、查询变慢，一般不要改。
- `LinkedHashMap` 怎么做 LRU：构造器传 `accessOrder = true`，每次 `put` 或 `get` 把节点移到链表尾部，重写 `removeEldestEntry` 在超过容量时返回 true 即可淘汰队头。
- `ArrayList` 的 `subList` 返回的是视图不是拷贝：对子列表的修改会写回原列表，原列表结构一变子列表就失效，需要独立数据时用 `new ArrayList<>(list.subList(from, to))`。
- `Set` 去重依赖 `equals` 和 `hashCode`：自定义对象没重写这两个方法，去重就不生效，因为 `HashSet` 先按哈希找桶再按 `equals` 确认。

## 别踩的坑

- **现象**：for-each 遍历 `ArrayList` 时调用 `list.remove(x)`，程序抛 `ConcurrentModificationException`。**原因**：for-each 底层是迭代器，集合修改后 modCount 与迭代器记录的期望值不一致，迭代器下一次 `next` 就检测到并抛异常。**修法**：改用 `Iterator.remove()` 或 `list.removeIf(...)`。
- **现象**：`Arrays.asList("a", "b").add("c")` 抛 `UnsupportedOperationException`。**原因**：`Arrays.asList` 返回的是定长列表，底层直接复用了传入的数组，没有实现增删。**修法**：需要可变列表就包一层 `new ArrayList<>(Arrays.asList(...))`，或者用 `List.of` 明确当只读集合用。
- **现象**：`List.of(...)` 返回的集合被下游代码一改就抛异常，线上才暴露。**原因**：`of` 工厂创建的是不可变集合，任何 `add`、`set`、`remove` 都会拒绝。**修法**：接口边界明确返回只读集合，调用方要改就先复制成 `new ArrayList<>(immutable)`。
- **现象**：自定义对象放进 `HashSet` 后，明明有重复元素却没被去掉。**原因**：类没有重写 `equals` 和 `hashCode`，`HashSet` 按对象地址判等，两个内容相同的对象被视为不同。**修法**：同时重写 `equals` 与 `hashCode`，或者用 `record` 让编译器生成这两个方法。
- **现象**：往 `TreeSet`/`TreeMap` 里放未实现 `Comparable` 的对象，第一次插入就抛 `ClassCastException: class X cannot be cast to class java.lang.Comparable`。**原因**：有序集合要靠比较排序，没提供 `Comparator` 时要求元素自然有序。**修法**：让元素实现 `Comparable`，或在构造时传入 `Comparator.comparing(...)`；排序字段为 null 时用 `Comparator.nullsFirst` 明确处理。