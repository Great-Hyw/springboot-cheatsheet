---
id: java-generics
topic: java-core
title: 泛型实战：泛型方法、通配符与擦除
level: 进阶
readingMinutes: 8
summary: 泛型类与泛型方法的写法、PECS 通配符、擦除带来的限制与绕法，以及反射读取泛型参数的真实用法。
tags: [泛型, 通配符, 类型擦除, PECS, 反射]
sources:
  - https://dev.java/learn/generics/
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Class.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/reflect/ParameterizedType.html
related:
  - java-core/java-collections
  - java/java-generics-erasure
  - java/java-hashmap
---

## 一句话答案

泛型是编译期的类型检查工具：把类型写成参数，让编译器替你在编译阶段挡住类型错误，运行时这些参数会被擦除成上界或 `Object`。写代码时记住三件事：方法自己声明类型参数就写成泛型方法，接收数据用 `? extends`、写入数据用 `? super`，碰到擦除导致的限制就改用 `Class<T>`、反射数组或 `ParameterizedType` 兜底。

## 关键点清单

这张表把泛型从声明、通配符到擦除后的补救手段串起来，遇到「为什么这里编译不过」时先对一遍。

| 知识点 | 关键 API/关键字 | 用途 | 备注 |
| --- | --- | --- | --- |
| 泛型类与接口 | `Comparable` | 类本身带类型参数 | 集合框架全都是泛型类 |
| 泛型方法 | `Collections` | 方法级声明类型参数 | 类型由实参推断，调用方不写 |
| 类型上界 | `Comparable` | 限定 T 必须可比较 | 上界之后方法体才能调 `compareTo` |
| 通配符读取 | `List` | `? extends` 只读不写 | 可以取出，不能 `add`（null 除外） |
| 通配符写入 | `List` | `? super` 只写不读 | 写进去安全，读出来只能当 `Object` |
| 类型擦除 | `Class` | 运行时没有泛型参数 | 两个不同泛型的 `List` 是同一个类 |
| 泛型数组 | `Arrays` | 擦除后不能 `new T[]` | 用 `Array.newInstance` 反射创建 |
| 可变参数安全 | `@SafeVarargs` | 抑制堆污染警告 | 只能标在 static、final 或 private 方法上 |
| 桥方法 | `Method` | 编译器生成的转发方法 | 泛型重载冲突时用 `javap` 看 |
| 反射取泛型 | `ParameterizedType` | 运行时拿实际类型参数 | `TypeReference` 的经典实现方式 |
| 类型转换 | `Class.cast` | 运行时检查后再转换 | 比裸强转更早暴露类型错误 |

## 用法与示例

### 泛型类、泛型方法与类型上界

泛型类把类型参数写在类名后面，实例化时由调用方决定具体类型；泛型方法把类型参数写在返回值前面，调用时由实参自动推断。需要调用类型自己的方法时，必须加上界，否则编译器只知道它是 `Object`。

```java
import java.util.List;

// 泛型类：T 在创建实例时确定，编译器负责检查读写类型是否一致
public class Result<T> {
    private final T data;

    public Result(T data) {
        this.data = data;
    }

    public T get() {
        return data;                      // 取出时不需要强转，类型由调用方指定
    }

    // 泛型方法：类型参数 E 写在返回值前面，由调用方的实参推断
    public static <E extends Comparable<E>> E max(List<E> list) {
        E best = list.get(0);
        for (E item : list) {
            if (item.compareTo(best) > 0) { // 没有上界的话这行编译不过
                best = item;
            }
        }
        return best;
    }
}
```

### PECS：? extends 读、? super 写

通配符的核心口诀是 PECS（Producer Extends, Consumer Super）：集合只往外提供数据时用 `? extends`，只往里接收数据时用 `? super`。这样调用方既能传子类型集合，又不会让你往一个「实际元素类型未知」的集合里乱写。

```java
import java.util.List;

// Producer：只读，能接受 List<Integer>、List<Double> 等任意 Number 子类型集合
public static double sum(List<? extends Number> numbers) {
    double total = 0;
    for (Number number : numbers) {
        total += number.doubleValue();    // 取出来一定可以当 Number 用
    }
    return total;
}

// Consumer：只写，能接受 List<Integer> 及其父类型 List<Number>、List<Object>
public static void addDefaults(List<? super Integer> target) {
    target.add(1);                        // 写入安全，元素类型一定是 Integer 的父类
    target.add(2);
    // Integer first = target.get(0);     // 读出来只能当 Object，编译不过
}
```

### 擦除之后：不能 new T[]、不能 instanceof 带参数

泛型只在编译期存在，字节码里 `List<String>` 和 `List<Integer>` 都是 `List`，所以运行时分不清参数类型。这类限制无法绕过，只能换写法：需要数组就用反射创建，需要判断类型就只判原始类型。

```java
import java.lang.reflect.Array;
import java.util.ArrayList;
import java.util.List;

List<String> names = new ArrayList<>();
List<Integer> ages = new ArrayList<>();

// 擦除后两者的运行时 class 完全相同，下面的比较结果是 true
boolean sameClass = names.getClass() == ages.getClass();

// 不能写 new T[10]：运行时不知道 T 是什么，编译直接报「generic array creation」
// 需要泛型数组时用反射，显式把元素类型传进去
String[] array = (String[]) Array.newInstance(String.class, 10);

// 也不能写 obj instanceof List<String>：参数类型被擦除，语法层面就不允许
boolean isList = names instanceof List;   // 只能判断原始类型 List
```

### @SafeVarargs：把「堆污染」警告压下去

泛型可变参数在编译期会被擦除成 `Object[]`，编译器担心你把不同类型的元素混进同一个数组，于是给出「可能的堆污染」警告。确认方法内不依赖数组的运行时元素类型时，用 `@SafeVarargs` 明确承诺安全。

```java
import java.util.List;

// 可变参数底层是数组，泛型数组不允许直接创建，编译器因此报堆污染警告
@SafeVarargs
public static <T> List<T> listOf(T... items) {
    return List.of(items);                // 只把数组当容器用，不读取元素类型，安全
}

// 反例：方法内部把 elements 当成具体类型数组用，就不该标 @SafeVarargs
```

### 桥方法与重载冲突：擦除后签名一样

擦除会让「参数类型不同、擦除后相同」的两个重载撞车，比如 `print(List<String>)` 和 `print(List<Integer>)` 擦除后都是 `print(List)`，编译直接冲突。而子类实现泛型接口时，编译器会自动生成一个桥方法转发到具体实现，可以用 `javap` 看到。

```java
import java.util.function.Consumer;

// 下面两个重载擦除后都是 print(List)，编译报「name clash」，只能改方法名
// public static void print(List<String> list) {}
// public static void print(List<Integer> list) {}

// 实现 Consumer<String> 时，编译器会额外生成 accept(Object) 的桥方法转发到这里
public class StringPrinter implements Consumer<String> {
    @Override
    public void accept(String value) {
        String trimmed = value.trim();    // 具体实现只关心 String
    }
}
```

```bash
# 先编译这个类，字节码里才会出现桥方法
# 再看字节码：accept(String) 是真实实现，accept(Object) 是编译器生成的 bridge
javac StringPrinter.java
javap -p -c StringPrinter.class | grep -A2 "accept(java.lang.Object)"
```

### 反射拿泛型与 Class.cast

擦除只擦掉运行时的类型参数，泛型信息仍然以 `Signature` 属性的形式留在 class 文件里，通过 `ParameterizedType` 可以读回来。常见的 `TypeReference` 套路就是让匿名子类把泛型参数固定住，父类构造器里反射读取。`Class.cast` 则是带运行时检查的强转，类型不对时直接抛异常而不是把错误带到后面。

```java
import java.lang.reflect.ParameterizedType;
import java.lang.reflect.Type;
import java.util.Map;

// 抽象父类在构造器里读取子类声明的泛型参数
public abstract class TypeReference<T> {
    private final Type type;

    protected TypeReference() {
        // getGenericSuperclass 保留泛型签名，普通 getSuperclass 只剩原始类型
        this.type = ((ParameterizedType) getClass().getGenericSuperclass()).getActualTypeArguments()[0];
    }

    public Type getType() {
        return type;                      // 拿到的是 Map<String, Integer> 这个完整类型
    }
}

// 业务侧继承一次，把 T 固定成 Map<String, Integer>，父类构造器就能读到完整类型
class OrderType extends TypeReference<Map<String, Integer>> {}

// Class.cast 先检查再转换，比 (String) value 这种裸强转更早暴露问题
class Converter {
    static String asText(Object value) {
        return String.class.cast(value);  // 类型不符时这里直接抛 ClassCastException
    }
}
```

## 底层它是干嘛的

泛型是编译器的类型检查机制，不是运行时机制。编译器在编译期检查类型参数是否一致，然后把泛型参数擦除成它的上界（没有上界就是 `Object`），并在字节码里按需插入强制转换，所以运行时集合里存的仍然是 `Object`，只是取出来时由编译器补了 `checkcast`。为了让擦除后的类型仍然能多态调用，编译器还会为泛型接口或父类的实现生成桥方法，这就是 `javap` 里能看到多出来一个 `accept(Object)` 的原因。泛型信息本身会保留在 class 文件的 `Signature` 属性中供反射读取，但实例和方法调用在运行时并不携带类型参数，所以 `new T[]`、`instanceof List<String>` 这类依赖运行时参数的操作被语言禁止。

## 追问与加分点

- 为什么 Java 的泛型要擦除：为了兼容 Java 5 之前的字节码和已有集合 API，擦除保证泛型代码与老代码能在同一份字节码上互操作，代价是运行时拿不到类型参数。
- `? extends` 和 `? super` 怎么选：只读用 `extends`、只写用 `super`，如果既要读又要写，就不要用通配符，直接写确定的类型参数。
- 为什么 `@SafeVarargs` 不能标在普通实例方法上：可变参数数组可能被调用方共享，普通实例方法无法保证不把数组泄漏出去，语言只允许 static、final、private 方法做这个承诺。
- 反射读泛型为什么常配合匿名子类：`ParameterizedType` 只有在「父类或接口的泛型参数被固定」的地方才拿得到实际类型，匿名子类把类型实参写死在字节码里，父类构造器就能读出来。
- 泛型方法和通配符怎么取舍：返回值依赖类型、或者多个参数之间要建立类型关系时写泛型方法；只关心「能读」或「能写」时用通配符，接口签名更简洁。

## 别踩的坑

- **现象**：写 `new T[10]` 或 `new List<String>[10]`，编译直接报 generic array creation。**原因**：泛型参数运行时被擦除，JVM 无法在数组创建时做类型检查，数组协变会把类型错误推迟到运行时。**修法**：用 `Array.newInstance(clazz, length)` 反射创建，或者干脆用 `List<T>` 代替泛型数组。
- **现象**：两个重载 `print(List<String>)` 和 `print(List<Integer>)` 编译报 name clash。**原因**：擦除后两个方法签名都是 `print(List)`，JVM 层面无法区分，重载规则不成立。**修法**：改方法名，或者把参数类型改成擦除后也不同的类型，比如一个收 `List`、一个收 `Collection`。
- **现象**：给泛型可变参数方法加了 `@SafeVarargs`，运行时还是抛出 `ClassCastException`。**原因**：`@SafeVarargs` 只是压掉编译警告，并不会阻止调用方传入不同类型的元素，方法内部一旦按具体类型读取就会炸。**修法**：确认方法内不依赖数组元素的具体类型，否则去掉注解、改用 `List` 参数或显式检查元素类型。
- **现象**：`list instanceof List<String>` 编译不过，运行期也判断不出泛型。**原因**：泛型参数被擦除，运行时只有原始类型 `List`，JVM 没有 `List<String>` 这个概念。**修法**：只判断 `instanceof List`，需要精确类型时通过 `Class<T>` 参数传入并在转换前用 `isInstance` 检查。
- **现象**：取泛型集合元素时报 `ClassCastException: class java.lang.String cannot be cast to class java.lang.Integer`，可代码里明明只放了 Integer。**原因**：混用原始类型（raw type）导致堆污染，编译器在赋值处插入的隐式转换在运行时才发现类型不对。**修法**：编译加 `-Xlint:unchecked` 把警告当错误处理，避免原始类型与 unchecked 赋值；必要时在边界处显式 `isInstance` 检查。