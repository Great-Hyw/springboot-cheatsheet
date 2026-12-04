---
id: java-basics
topic: java-core
title: Java 类型与字符串：装箱、String 与枚举
level: 入门
readingMinutes: 8
summary: 从基本类型与装箱讲起，说清 == 与 equals 的分工、字符串拼接的正确写法与带字段枚举的用法。
tags: [基本类型, 装箱, String, 枚举]
sources:
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Integer.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/String.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Enum.html
related:
  - java/java-equals-hashcode
  - java/java-string-pool
  - java-core/java-datetime
---

## 一句话答案

基本类型存的是值，包装类存的是对象引用，两者之间的转换由编译器自动补 `valueOf`／`xxxValue`；字符串不可变，所以比较内容用 `equals`、循环拼接用 `StringBuilder`；枚举适合表达有限状态，并且可以带字段和方法把状态码与描述绑在一起。日常写业务代码时，`==` 只用于基本类型和判断是否为同一个对象，其余一律用 `equals` 或 `Objects.equals`。

## 关键点清单

这张表把类型、比较、字符串、枚举四类日常操作对应的 API 列出来，查的时候先看「用途」再确认「备注」里的边界。

| 知识点 | 关键 API/关键字 | 用途 | 备注 |
| --- | --- | --- | --- |
| 基本类型与包装类 | `Integer` / `long` | 八种基本类型都有对应包装类 | 泛型、集合里只能放包装类 |
| 自动装箱拆箱 | `Integer.valueOf` / `intValue` | 基本类型与包装类互转 | 编译器自动插入，不用手写 |
| 整数缓存 | `Integer.valueOf` | 复用 -128~127 的对象 | 超出区间每次新建，`==` 失效 |
| 值比较 | `equals` / `==` | 比较内容与比较引用 | 字符串、包装类必须用 `equals` |
| 空安全比较 | `Objects.equals` | 左边可能为 null 时比较 | 避免手写 a != null && a.equals(b) |
| 字符串拼接 | `StringBuilder.append` | 循环内累积字符串 | 每轮 `+` 都会产生新 String |
| 字符串格式化 | `String.format` / `formatted` | 拼出带占位符的文案 | `formatted` 是 Java 15+ 实例写法 |
| 枚举定义 | `enum` / `values()` | 表达有限状态并遍历 | `valueOf` 按名字转，找不到抛异常 |
| 数字解析 | `Integer.parseInt` | 字符串转 int | 输入非法抛 `NumberFormatException` |
| 空值校验 | `Objects.requireNonNull` | 参数入口快速失败 | 抛 NPE 并带上参数名提示 |

## 用法与示例

### 装箱与拆箱：缓存区间决定 `==` 的结果

`int` 和 `Integer` 互转时编译器会自动调用 `Integer.valueOf` 和 `intValue`。`valueOf` 对 -128 到 127 的整数返回缓存对象，所以这个范围内两个 `Integer` 用 `==` 恰好为 true，超出范围就变成两个不同对象。

```java
Integer a = 100;          // 自动装箱，实际调用 Integer.valueOf(100)
Integer b = 100;          // 仍在缓存区间内，复用同一个对象
Integer c = 1000;         // 超出缓存区间，每次 valueOf 都新建对象
Integer d = 1000;

System.out.println(a == b);       // true：指向缓存里的同一个对象
System.out.println(c == d);       // false：两个独立对象，比较的是引用
System.out.println(c.equals(d));  // true：equals 比较的是数值
```

### `==` 与 `equals`：一个比引用，一个比内容

`==` 比较两个引用是否指向同一个对象，`equals` 由类自己决定比较规则，`String`、包装类都重写成「比内容」。字符串字面量会进入常量池复用，`new String` 则强制在堆上新建，所以两种写法的 `==` 结果完全不同。

```java
import java.util.Objects;

public class StringCompare {
    public static void main(String[] args) {
        String s1 = "abc";               // 字面量进常量池
        String s2 = "abc";               // 同一个池对象，== 为 true
        String s3 = new String("abc");   // new 会在堆上新建对象

        System.out.println(s1 == s2);              // true：常量池复用
        System.out.println(s1 == s3);              // false：一个在池里一个在堆上
        System.out.println(s1.equals(s3));         // true：String 重写了 equals
        System.out.println(Objects.equals(s1, s3)); // 推荐：左边可能为 null 也不 NPE
    }
}
```

### 循环拼接字符串：`StringBuilder` 才是正解

`String` 不可变，每做一次 `+` 都会新建一个对象，循环里拼接就会产生大量临时对象和 GC 压力。循环累积场景统一用 `StringBuilder`，能预估长度时把初始容量传进去，避免内部数组反复扩容。

```java
StringBuilder sb = new StringBuilder(64);   // 预估容量，减少扩容次数
for (int i = 0; i < 1000; i++) {
    sb.append("item").append(i).append(';'); // 追加到同一块缓冲，不产生中间字符串
}
String result = sb.toString();              // 最后一次性生成最终字符串
```

### 字符串格式化：`format` 与 `formatted` 的分工

需要把变量塞进文案模板时用格式化，别用 `+` 拼。`String.format` 是静态方法，`"模板".formatted(...)` 是 Java 15 起提供的实例方法，两者占位符规则一致。

```java
String name = "订单";
// %s 放字符串、%d 放整数、%.2f 保留两位小数
String msg = String.format("%s金额：%.2f 元", name, 19.9);
// formatted 挂在模板字符串上，参数顺序与占位符一一对应
String msg2 = "编号：%04d".formatted(42);   // 编号：0042
```

### 带字段的枚举：把状态码和描述绑在一起

枚举不是只能当常量用，它可以有 final 字段、构造器和方法，天然不可变、线程安全。用它表达订单状态这类有限集合，比散落的 `int` 常量更安全，还能按状态码反查。

```java
public enum OrderStatus {
    CREATED(0, "待支付"),   // 每个常量在构造时带上自己的编号和描述
    PAID(1, "已支付"),
    SHIPPED(2, "已发货");

    private final int code;       // 字段声明成 final，创建后不可修改
    private final String label;

    OrderStatus(int code, String label) {
        this.code = code;
        this.label = label;
    }

    public int getCode() {
        return code;
    }

    // 按数据库中的 code 反查枚举，遍历 values() 即可
    public static OrderStatus of(int code) {
        for (OrderStatus status : values()) {
            if (status.code == code) return status;
        }
        throw new IllegalArgumentException("未知状态码：" + code);
    }
}
```

## 底层它是干嘛的

基本类型直接以值的形式存在栈帧的局部变量表里，没有对象头、没有引用开销；包装类则是货真价实的对象，放在堆上，可以被泛型和集合接收。装箱就是让基本类型「变成对象」以便进入面向对象的体系，拆箱是反过来把对象里的值取出来，两者都由编译器在字节码里自动插入，所以能省掉手写转换，但也会隐藏对象创建成本。字符串的不可变设计让常量池复用、hash 缓存和线程安全成为可能，代价是每次修改都要新建对象；枚举则是在类加载阶段就把所有常量实例创建好，天然是单例且不可变。

## 追问与加分点

- 为什么 `Integer` 缓存只覆盖 -128~127：这个区间由 `IntegerCache` 在类加载时预创建，上限可以通过 `-XX:AutoBoxCacheMax` 调大，但默认值来自语言规范，不要依赖调大后的行为写业务逻辑。
- `equals` 和 `hashCode` 的约定：`equals` 判等就必须保证 `hashCode` 相等，否则对象放进 `HashMap`／`HashSet` 会出现「存进去查不到」的问题。
- 字符串常量池在 JDK 7 之后从永久代挪到了堆里，所以大量 `intern()` 会占用堆内存并可能触发 Full GC，别拿它当缓存用。
- 枚举的 `values()` 每次调用都会克隆一份数组，循环里频繁调用可以缓存成静态常量。

## 别踩的坑

- **现象**：两个 `Integer` 明明值相同，`==` 却返回 false。**原因**：值超出 -128~127 缓存区间，`valueOf` 每次新建对象，`==` 比较的是引用。**修法**：包装类一律用 `equals` 比较，或先拆箱成基本类型再比。
- **现象**：循环里用 `+` 拼接几万条字符串，CPU 飙高、GC 频繁。**原因**：`String` 不可变，每次 `+` 都新建对象并在常量池或堆上留下垃圾。**修法**：改用 `StringBuilder`，并给它一个合理的初始容量。
- **现象**：`"abc" == new String("abc")` 返回 false，但业务里以为字符串相等。**原因**：字面量走常量池，`new String` 在堆上新建，二者不是同一个对象。**修法**：比较字符串内容永远用 `equals`，可能为 null 时用 `Objects.equals`。
- **现象**：`Integer.parseInt("12.5")` 直接抛 `NumberFormatException`。**原因**：`parseInt` 只接受纯整数文本，带小数点或空格都会失败。**修法**：小数用 `Double.parseDouble` 或 `BigDecimal`，输入先 `trim()` 再解析并捕获异常。
- **现象**：空指针堆栈只有一行，定位不到是哪个字段为 null。**原因**：JDK 14 起开启 Helpful NullPointerException，消息会写成 `Cannot invoke "String.length()" because "s" is null`，但旧版本或关掉后只有 `NullPointerException`。**修法**：JDK 17/21 默认已开启该特性，直接读消息里的变量名定位；被 `-XX:-ShowCodeDetailsInExceptionMessages` 关掉时再打开它。