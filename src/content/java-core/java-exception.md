---
id: java-exception
topic: java-core
title: 异常处理：自定义异常、异常链与资源关闭
level: 入门
readingMinutes: 7
summary: 从受检异常与非受检异常的选择讲起，说清自定义业务异常、异常链包装、try-with-resources 关闭资源与 finally 吞异常的坑。
tags: [异常, try-with-resources, 异常链]
sources:
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Throwable.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/AutoCloseable.html
  - https://dev.java/learn/exceptions/
related:
  - java-core/java-basics
  - java/java-jvm-memory
  - java/java-classloading
---

## 一句话答案

异常是方法无法正常返回时向上传递失败的通道：`Error` 表示 JVM 层面不可恢复的错误，`RuntimeException` 及其子类是非受检异常，其余 `Exception` 是受检异常、编译期强制调用方处理。业务代码应当把能恢复的失败包装成带错误码的自定义异常、带着原始 cause 向上抛，并用 try-with-resources 保证资源关闭。判断用哪一种时先问「调用方能不能补救」，补救不了就做成非受检异常直接失败。

## 关键点清单

先记住三类异常的分工，再看表格里自定义异常、异常链和关闭资源的 API，日常排查时多半是最后两列的问题。

| 知识点 | 关键 API/关键字 | 用途 | 备注 |
| --- | --- | --- | --- |
| Throwable 体系 | `java.lang.Throwable` / `java.lang.Error` | 区分可恢复失败与不可恢复错误 | 业务代码不要捕获 Error |
| 受检异常 | `java.lang.Exception` | 编译器强制调用方声明或捕获 | 只有调用方能补救时才用 |
| 非受检异常 | `java.lang.RuntimeException` | 参数非法、状态不对时抛出 | 不强制 catch，沿调用链上抛 |
| 自定义业务异常 | `java.lang.RuntimeException` | 继承后携带业务错误码字段 | 类名统一以 Exception 结尾 |
| 异常链 | `java.lang.IllegalStateException` | 包装底层异常并保留根因 | 构造函数第二个参数传原始异常 |
| 资源关闭 | `java.lang.AutoCloseable` | try-with-resources 自动关闭 | 关闭顺序与打开顺序相反 |
| 显式关闭 | `java.io.Closeable` | 老代码里 finally 手动关流 | 关闭前先判空 |
| 关闭失败的压制 | `try-with-resources` | 主异常保留、关闭异常挂 suppressed | 用 getSuppressed 取出来 |
| 多重捕获 | `multi-catch` | 一个 catch 处理多种异常 | 类型之间不能有继承关系 |
| finally 的陷阱 | `finally` | 必然执行的收尾逻辑 | 里面 return 会吞掉原异常 |
| 参数校验 | `java.util.Objects.requireNonNull` | 入口快速失败并指明参数 | 消息里直接写参数名 |
| 受检转非受检 | `java.io.UncheckedIOException` | 把 IOException 包成非受检异常 | 保留 cause 方便定位 |

## 用法与示例

### 自定义业务异常：把错误码放进异常

业务异常继承非受检异常，调用方愿意处理就 catch，不愿意处理也不会污染方法签名。把订单号、错误码这类字段放进去，上层接口层可以直接取出返回给前端，而不用解析异常文案。

```java
public class OrderNotFoundException extends RuntimeException {
    private final String orderNo;              // 业务错误码字段，接口层取出来直接回给前端

    public OrderNotFoundException(String orderNo) {
        super("订单不存在: " + orderNo);       // 统一文案，避免每个抛出点各写一遍
        this.orderNo = orderNo;
    }

    public OrderNotFoundException(String orderNo, Throwable cause) {
        super("订单不存在: " + orderNo, cause); // 有 cause 才能保留底层失败原因
        this.orderNo = orderNo;
    }

    public String getOrderNo() {
        return orderNo;
    }
}
```

### 异常链：包装时把 cause 传下去

受检异常在业务层往往没法就地恢复，常见做法是包装成非受检异常继续上抛。关键是构造函数里把原始异常作为 cause 传进去，否则日志里只剩一句「读取配置失败」，根因彻底丢失。

```java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

public class ConfigLoader {
    private final Path path;

    public ConfigLoader(Path path) {
        this.path = path;
    }

    public String load() {
        try {
            return Files.readString(path);
        } catch (IOException e) {
            // 受检异常在业务层没法就地恢复，向上抛又不该污染签名
            // 包装成非受检异常，第二个参数传 e 才能保留根因
            throw new IllegalStateException("读取配置失败: " + path, e);
        }
    }
}
```

### try-with-resources：按相反顺序关闭

实现了 AutoCloseable 的资源放进 try 的括号里，代码块结束或中途抛异常都会自动关闭，关闭顺序与打开顺序正好相反。关闭时再次失败不会覆盖主异常，而是作为 suppressed 异常挂上去，排查时要显式取出来看。

```java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.stream.Stream;

public class OrderFileStore {
    private final Path path;

    public OrderFileStore(Path path) {
        this.path = path;
    }

    public long countLines() throws IOException {
        // Files.lines 返回的 Stream 也是 AutoCloseable，必须靠 try-with-resources 关闭
        // lines() 是惰性的，不消费就关掉等于没读过，这里用 count 触发消费
        try (Stream<String> lines = Files.lines(path)) {
            return lines.count();
        }
    }
}
```

### multi-catch 与 finally 里的 return

两个互不相关的异常要共用一段处理逻辑时用 multi-catch，写成一个竖线分隔的 catch；但类型之间不能有继承关系，否则编译不过。更要小心 finally 里的 return 或 throw：它会把 try 里正在抛出的异常直接吞掉。

```java
import java.io.IOException;
import java.sql.SQLException;

public class ReportService {
    public String load() {
        try {
            return readFromDb();
        } catch (IOException | SQLException e) {
            // 两个异常的处理逻辑完全一样，合并成一个 catch 比写两段重复代码干净
            // multi-catch 合并处理互不相关的异常，类型间不能是父子关系
            throw new IllegalStateException("加载报表失败", e);
        }
    }

    private String readFromDb() throws IOException, SQLException {
        return "report";
    }
}
```

```java
import java.io.IOException;

public class FallbackReader {
    public String read() throws IOException {
        try {
            throw new IOException("磁盘读取失败");
        } finally {
            // 无论 try 里发生什么，finally 都会执行，看起来像兜底
            // 但 finally 里 return 会吞掉上面抛出的异常，调用方只看到默认值
            return "默认值";
        }
    }
}
```

### Objects.requireNonNull：入口就失败

构造器或方法入口用 requireNonNull 校验必填参数，失败时抛出带参数名的 NPE，比一路带着 null 到深层方法再爆炸更容易定位。消息里写清参数名，日志里一眼能看出是谁没传。

```java
import java.util.Objects;

public class OrderQuery {
    private final String orderNo;
    private final Long tenantId;

    public OrderQuery(String orderNo, Long tenantId) {
        // 入口快速失败，比 null 一路传到下游再 NPE 好排查得多
        this.orderNo = Objects.requireNonNull(orderNo, "orderNo 不能为空");
        // 第二个参数会出现在异常消息里，直接标出是哪个参数没传
        this.tenantId = Objects.requireNonNull(tenantId, "tenantId 不能为空");
    }
}
```

## 底层它是干嘛的

编译期，JVM 会给每个方法生成一张异常表，记录 try 覆盖的字节码区间、能处理的异常类型和 catch 入口地址。抛出异常时 JVM 沿调用栈回溯，逐个方法查异常表，找到匹配的 handler 就跳过去执行，全部不匹配才走线程的默认处理器；受检异常在字节码层面只是编译器额外要求的 throws 检查，运行时与普通异常同一条路径。finally 由编译器复制到正常出口和异常出口各一份，所以 finally 里的 return 会直接覆盖正在传播的异常；try-with-resources 则被改写成嵌套的 close 调用，先保存主异常，关闭失败就用 addSuppressed 挂上去。

## 追问与加分点

- 受检异常和非受检异常怎么选？调用方有明确补救动作才用受检异常，否则用非受检异常直接失败。
- 包装异常时忘了传 cause 会怎样？日志里只剩你写的文案，原始堆栈被截断，跨服务排查基本没法定位。
- try-with-resources 的关闭顺序是什么？与打开顺序相反，后声明的先关闭，这是由编译器展开成嵌套 try 保证的。
- 为什么不要在 finally 里 return？它会丢弃 try 块里正在传播的异常，甚至让 catch 里的 return 也被覆盖。
- 自定义异常要不要继承 RuntimeException？业务异常通常继承它以免污染签名，框架级、确实需要强制处理的才用受检异常。

## 别踩的坑

- **现象**：日志里只有「读取配置失败」一行，看不到 FileNotFoundException 的堆栈。**原因**：包装时写成 `throw new IllegalStateException("读取配置失败")`，没有把原始异常作为 cause 传入。**修法**：统一用带 cause 的构造函数 `throw new IllegalStateException("读取配置失败", e)`，并在日志里打整个异常对象。
- **现象**：资源明明在 finally 里关闭了，接口偶发报「流已关闭」或文件句柄耗尽。**原因**：try 里已经抛出异常，finally 里再次 close 又抛新异常，把原异常覆盖掉了，或者多个流只关了外层没关内层。**修法**：改用 try-with-resources 声明所有资源，让编译器按逆序关闭，关闭异常自动进 suppressed。
- **现象**：catch 了异常、方法也正常返回，但调用方拿到的返回值不对、异常像凭空消失。**原因**：finally 块里写了 return 或 throw，直接覆盖了 try 块正在传播的异常。**修法**：finally 只做资源清理和日志，不写 return、不抛新异常。
- **现象**：单元测试里 mock 抛出的 SQLException 收到的是包装后的 IllegalStateException，断言对不上。**原因**：catch 里包装时没保留原异常类型，或 multi-catch 后又重新抛了新的异常。**修法**：断言时用 `assertThatThrownBy(...).hasCauseInstanceOf(SQLException.class)` 检查 cause 链。
- **现象**：类加载时报 `ExceptionInInitializerError`，之后再访问该类变成 `NoClassDefFoundError: Could not initialize class X`。**原因**：静态初始化块或静态字段初始化抛了异常，类初始化失败且不可重试。**修法**：把易失败的静态初始化挪到实例初始化或显式 `init()`，用 `ExceptionInInitializerError#getCause` 看原始异常；修复后必须重启 JVM 才能重新加载该类。