---
id: java-jvm
topic: java-core
title: JVM 实战：内存参数、GC 选择与排查工具
level: 进阶
readingMinutes: 10
summary: 从堆、元空间到直接内存的启动参数，G1 与 ZGC 的选型，OOM 现场保留和 jps、jstat、jstack、jcmd 的排查套路。
tags: [JVM, 内存参数, GC, OOM, 排查工具]
sources:
  - https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html
  - https://docs.oracle.com/en/java/javase/21/gctuning/
  - https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html
related:
  - java/java-jvm-memory
  - java/java-jvm-gc
  - java/java-classloading
---

## 一句话答案

JVM 调优先调「放得下」再调「收得快」：堆用 `-Xms`/`-Xmx` 定死并设成相等，容器环境用 `-XX:MaxRAMPercentage` 按比例算；元空间用 `-XX:MaxMetaspaceSize` 封顶，直接内存用 `-XX:MaxDirectMemorySize` 显式限制。GC 从默认的 G1 起步，停顿不达标再考虑 ZGC；上线前打开 `-XX:+HeapDumpOnOutOfMemoryError` 和 GC 日志，出事时用 `jps` 找进程、`jstat` 看回收、`jstack` 看线程、`jcmd`/`jmap` 拿堆快照。

## 关键点清单

这张表按「内存参数、GC 参数、现场保留、排查工具」四类整理，先确认参数属于哪块内存，再决定要不要动。

| 知识点 | 关键 API/关键字 | 用途 | 备注 |
| --- | --- | --- | --- |
| 堆初始/最大 | `-Xms` / `-Xmx` | 控制堆大小 | 生产建议两者相等，避免动态扩缩容 |
| 新生代大小 | `-Xmn` | 固定年轻代 | 用 G1 时一般交给自适应策略 |
| 元空间 | `-XX:MetaspaceSize` / `-XX:MaxMetaspaceSize` | 限制类元数据 | 不设上限时可能吃光物理内存 |
| 直接内存 | `-XX:MaxDirectMemorySize` | 限制堆外 NIO 内存 | 不显式设置时约等于最大堆 |
| 容器内存比例 | `-XX:MaxRAMPercentage` | 按容器可用内存算堆 | 默认 25，容器里比写死 `-Xmx` 稳 |
| GC 选型 | `-XX:+UseG1GC` / `-XX:+UseZGC` | 选择垃圾回收器 | Java 21 默认 G1，ZGC 适合大堆低停顿 |
| 停顿目标 | `-XX:MaxGCPauseMillis` | 给 G1 一个软目标 | 只是期望值，压太狠会降低吞吐 |
| OOM 自动转储 | `-XX:+HeapDumpOnOutOfMemoryError` / `-XX:HeapDumpPath` | 保留故障现场 | 路径要有写权限和足够磁盘 |
| GC 日志 | `-Xlog:gc` | 记录每次回收 | 排查频繁 Full GC 的第一手材料 |
| 进程列表 | `jps` | 找 Java 进程号 | `-l` 同时显示主类全名 |
| 回收监控 | `jstat` | 观察各区占用与停顿 | `-gcutil` 按百分比看最直观 |
| 线程栈 | `jstack` | 抓线程调用栈 | 死锁、卡住时连抓两次对比 |
| 运行时诊断 | `jcmd` | 查询堆、参数、触发 dump | 不需要额外 attach 工具 |
| 堆转储 | `jmap` | 生成堆快照 | 大堆 dump 会暂停应用 |
| 飞行记录 | `jfr` | 低开销采集运行时事件 | 用 `jcmd JFR.start` 启动、`jfr print` 离线分析 |

## 用法与示例

### 堆大小与容器内存参数

堆是所有对象生活的地方，`-Xms` 是初始大小、`-Xmx` 是上限。生产环境把两者设成相等，JVM 就不用反复向系统申请和归还内存；跑在容器里时别写死 `-Xmx`，用百分比让 JVM 按容器限制自动算，换规格时不用改启动脚本。

```bash
# 固定堆大小：生产建议 Xms 与 Xmx 相等，避免运行期扩缩容带来的抖动
java -Xms2g -Xmx2g -jar app.jar

# 容器里按可用内存的百分比设置堆，MaxRAMPercentage 默认只有 25%
java -XX:InitialRAMPercentage=50 -XX:MaxRAMPercentage=75 -jar app.jar

# 显式指定年轻代大小，适合老年代对象长期存活的场景
java -Xms4g -Xmx4g -Xmn2g -jar app.jar
```

### 元空间与直接内存

元空间存类的元数据，JDK 8 之后从永久代挪到了本地内存，默认不设上限，类加载出问题时会一路涨到把机器吃光；直接内存是 `ByteBuffer.allocateDirect`、Netty 这类堆外分配用的，不受 `-Xmx` 管，排查堆外泄漏时先看它。

```bash
# 元空间封顶：防类加载泄漏或大量动态代理把本地内存吃满
java -XX:MetaspaceSize=128m -XX:MaxMetaspaceSize=256m -jar app.jar

# 直接内存封顶：NIO/Netty 应用建议显式设置，默认约等于最大堆大小
java -Xmx2g -XX:MaxDirectMemorySize=512m -jar app.jar

# 打开类加载日志，确认是不是某个框架在不停生成新类
java -Xlog:class+load=info -jar app.jar
```

### GC 选择与停顿目标

Java 9 之后 G1 是默认回收器，它把堆切成多个 Region，按收益优先回收，适合大多数服务；ZGC 从 JDK 15 起生产可用，停顿几乎不随堆大小增长，适合超大堆和停顿敏感的场景，代价是额外内存和线程开销。`-XX:MaxGCPauseMillis` 只是给 G1 的软目标，压得越狠吞吐越低。

```bash
# 默认 G1 起步，先给一个 200ms 的停顿目标观察效果
java -XX:+UseG1GC -XX:MaxGCPauseMillis=200 -Xmx4g -jar app.jar

# 堆很大又要求低停顿时换 ZGC，注意它需要更多内存余量
java -XX:+UseZGC -Xmx16g -jar app.jar

# 并行回收适合批处理这类吞吐优先、不在乎停顿的任务
java -XX:+UseParallelGC -Xmx8g -jar app.jar
```

### OOM 现场保留：堆转储与 GC 日志

OOM 最怕的是「重启就好了、现场没了」。上线前打开 OOM 自动转储，把堆快照保留下来；再打开 GC 日志，记录每次回收前后的堆占用和耗时，判断是内存泄漏还是单纯堆不够，这两项基本是排查内存问题的标配。

```bash
# OOM 时自动 dump 堆，路径要提前建好并留足磁盘空间
java -Xmx2g -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/var/log/app -jar app.jar

# GC 日志记录时间、各代占用和停顿，排查频繁 Full GC 必看
java -Xmx2g -Xlog:gc*:file=/var/log/app/gc.log:time,uptime -jar app.jar

# 需要更详细的回收阶段信息时，把 gc+heap 的级别调到 debug
java -Xmx2g -Xlog:gc+heap=debug -jar app.jar
```

### 排查工具链：jps、jstat、jstack、jcmd

线上排查的固定顺序是：先用 `jps` 找到进程号，再用 `jstat` 看 GC 是否异常，接着用 `jstack` 抓线程栈确认是不是卡在锁或 IO 上，最后用 `jcmd` 问 JVM 要堆信息和启动参数，必要时 dump 堆带回本地分析。这些工具都在 JDK 的 bin 目录下，不需要额外安装。

```bash
# 第一步：列出本机 Java 进程，-l 显示主类全名
jps -l

# 第二步：每秒一次打印各区使用率和 GC 次数、耗时
jstat -gcutil 12345 1000

# 第三步：抓线程栈，间隔几秒抓两次对比，能看出线程卡在哪
jstack 12345 > /tmp/thread-1.txt
jstack 12345 > /tmp/thread-2.txt

# 第四步：jcmd 直接查询堆用量、JVM 启动参数，并生成堆快照
jcmd 12345 GC.heap_info
jcmd 12345 VM.flags
jcmd 12345 GC.heap_dump /tmp/heap.hprof

# 需要低开销持续采样时开一段 JFR，用 JDK Mission Control 打开分析
jcmd 12345 JFR.start duration=60s filename=/tmp/app.jfr
```

### 在代码里读堆内存

除了外部工具，代码里也能通过 MXBean 读到 JVM 的实时内存数据，适合做自检、健康检查或上报监控指标。`MemoryUsage` 里 `used` 是已用字节、`committed` 是已向操作系统申请的内存、`max` 是上限，未设置时可能是 -1。

```java
import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.lang.management.MemoryUsage;

// MXBean 是 JVM 暴露运行时数据的标准入口，不需要额外依赖
MemoryMXBean memoryBean = ManagementFactory.getMemoryMXBean();
MemoryUsage heap = memoryBean.getHeapMemoryUsage();

// used 已用字节、committed 已申请、max 对应 -Xmx，未设置时可能为 -1
long usedBytes = heap.getUsed();
long maxBytes = heap.getMax();
double usedRatio = maxBytes > 0 ? (double) usedBytes / maxBytes : 0;

// 堆使用率超过阈值时一般只记日志或打点，不要在业务线程里主动 GC
if (usedRatio > 0.9) {
    // 这里接监控上报：使用率持续高于 90% 说明该扩容或查泄漏了
}
```

## 底层它是干嘛的

JVM 的职责是把 class 文件加载进内存、解释或编译成机器码执行，并在这套执行环境里管理内存、回收垃圾、维护线程与锁。堆给对象分配空间，元空间存类元数据，虚拟机栈保存每个方法的栈帧，程序计数器记录当前字节码位置，直接内存则由 NIO 直接向操作系统申请。垃圾回收器负责找出不可达对象并释放空间，不同回收器只是在「停顿时间、吞吐量、内存占用」三者之间做不同取舍。启动参数就是把这些区域的容量和回收策略告诉 JVM，而 `jps`、`jstat`、`jstack`、`jcmd` 这些工具通过 attach 机制和 JMX 读取 JVM 暴露出来的运行时数据，所以不用改代码也能看到堆、线程和 GC 的真实状态。

## 追问与加分点

- 为什么生产环境建议 `-Xms` 等于 `-Xmx`：堆动态扩缩容要付出额外 GC 和内存整理开销，固定大小能避免运行期反复扩缩，代价是启动时就占住内存。
- G1 和 ZGC 怎么选：G1 适合堆在几十 GB 以内、吞吐和停顿都要兼顾的常规服务；ZGC 适合堆特别大、停顿要求毫秒级的场景，但要接受更高的内存占用和额外的并发线程开销。
- `-Xmn` 和 G1 的关系：G1 会把堆切成 Region 自适应调整年轻代，硬设 `-Xmn` 会限制它的调整空间，用 G1 时通常不设，改用 `-XX:MaxGCPauseMillis` 表达目标。
- OOM 有哪些类型：常见的有 Java heap space、Metaspace、Direct buffer memory、GC overhead limit exceeded、unable to create new native thread，分别对应堆、元空间、直接内存、回收效率过低和线程数超限。
- `OutOfMemoryError` 和 `StackOverflowError` 的区别：前者是内存区域分配不到空间，后者是单线程栈深度超限，通常由无限递归引起，调 `-Xss` 只能缓解不能根治。

## 别踩的坑

- **现象**：容器里 `-Xmx` 设了 4G，Pod 却被 OOMKilled 杀掉。**原因**：JVM 只限制了堆，元空间、直接内存、线程栈、JIT 代码缓存都占用容器内存，堆加上这些非堆部分超过了容器 limit。**修法**：用 `-XX:MaxRAMPercentage=75` 让堆按容器比例算，同时显式限制 `-XX:MaxMetaspaceSize` 和 `-XX:MaxDirectMemorySize`。
- **现象**：服务跑一段时间后元空间持续上涨，最后报 `OutOfMemoryError: Metaspace`。**原因**：没设元空间上限，动态生成类（代理、反射、热部署）不断加载新类，旧类又无法卸载，把本地内存吃光。**修法**：设 `-XX:MaxMetaspaceSize` 封顶，同时加 `-Xlog:class+load` 定位是哪个框架在生成类。
- **现象**：用 `jmap -dump` 抓大堆时应用卡住几十秒，甚至触发健康检查失败。**原因**：生成堆快照需要 Stop-The-World，堆越大暂停越久，`jmap` 还会额外遍历对象图。**修法**：优先用 `-XX:+HeapDumpOnOutOfMemoryError` 在 OOM 时自动 dump，或改用 `jcmd GC.heap_dump` 并挑低峰期执行。
- **现象**：`jstack` 抓到的线程全是 `java.lang.Thread.State: WAITING`，看不出问题。**原因**：线程栈只反映抓取瞬间的状态，单次快照无法判断是正常等待还是卡死。**修法**：间隔几秒连续抓两到三次对比，重点看一直停在同一个业务方法或锁上的线程，再结合 `jcmd Thread.print` 看锁信息。