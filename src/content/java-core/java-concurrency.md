---
id: java-concurrency
topic: java-core
title: 并发实战：线程池、CompletableFuture 与容器
level: 进阶
readingMinutes: 10
summary: 线程池七参数、Future 超时、CompletableFuture 组合与 ThreadLocal 清理的实战写法。
tags: [并发, 线程池, CompletableFuture, ThreadLocal]
sources:
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/ThreadLocal.html
related:
  - java/java-threadpool
  - java/java-threadlocal
  - java/java-synchronized-volatile
  - java-core/java-basics
---

## 一句话答案

并发代码的坑基本都不在语法，而在资源边界：线程池要用 `ThreadPoolExecutor` 把七个参数写清楚，队列必须有界、拒绝策略必须显式给；取结果一律用带超时的 `Future.get`，异步编排用 `CompletableFuture` 并配 `exceptionally` 兜底；`ThreadLocal` 每次用完在 finally 里 `remove`；容器按读写比例选 `ConcurrentHashMap`、`CopyOnWriteArrayList` 或 `BlockingQueue`；应用关闭时先 `shutdown` 再 `awaitTermination`。记住一条：默认配置几乎都是「便利优先」，生产必须自己加边界。

## 关键点清单

| 知识点 | 关键 API/关键字 | 用途 | 备注 |
| --- | --- | --- | --- |
| 显式建池 | `ThreadPoolExecutor` / `Executors.newFixedThreadPool` | 前者七参数全可控，后者只是快捷工厂 | 工厂方法常配无界队列或无上限线程 |
| 池容量 | `ThreadPoolExecutor` / `TimeUnit` | 核心线程数、最大线程数、空闲回收时间 | 任务先填核心线程，再进队列，队列满才扩容 |
| 任务提交 | `submit` / `execute` | submit 返回 Future，execute 无返回值 | 要结果就用 submit，纯执行用 execute |
| 结果与超时 | `Future` / `get` | 阻塞取结果，超时抛 TimeoutException | 不带超时的 get 能把业务线程一起拖死 |
| 异步组合 | `CompletableFuture.thenApply` / `thenCompose` | 上一步结果继续加工，或拼另一个异步任务 | thenCompose 专门用于返回 CompletableFuture 的函数 |
| 异常兜底 | `exceptionally` / `handle` | 异常时给默认值，或统一收口记日志 | 不处理就只剩一个 CompletionException |
| 线程封闭 | `ThreadLocal` / `remove` | 每个线程独立副本，用完必须清理 | 线程池复用线程，不 remove 就会串数据 |
| 原子与同步 | `AtomicInteger` / `synchronized` / `volatile` | 计数用原子类，复合操作用锁 | volatile 只保证可见性和有序性，不保证原子性 |
| 并发容器 | `ConcurrentHashMap` / `CopyOnWriteArrayList` / `BlockingQueue` | 替代同步包装集合，按读写比例选择 | 写多读少时 CopyOnWriteArrayList 反而更慢 |
| 优雅关闭 | `shutdown` / `awaitTermination` | 不再接新任务，等存量任务跑完 | 顺序是先 shutdown，再 await，最后才 shutdownNow |
| 定时任务 | `ScheduledExecutorService` / `Executors.newScheduledThreadPool` | 替代 Timer 做周期调度 | 单线程池里一个任务卡住会拖慢后续任务 |
| 虚拟线程 | `Executors.newVirtualThreadPerTaskExecutor` | 每个任务一条虚拟线程，适合高并发 IO | 别拿平台线程数去套虚拟线程的池大小 |

## 用法与示例

### ① 线程池七参数：队列有界、拒绝策略显式

`Executors` 的几个工厂方法适合快速试验，不适合生产：`newFixedThreadPool` 配的是无界队列，任务堆积时直接吃内存；`newCachedThreadPool` 的线程数没有上限。自己 `new ThreadPoolExecutor`，七个参数就是资源预算。

```java
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

// 核心 4 线程、最多 8 线程，空闲 60 秒回收，队列只放 200 个任务
ThreadPoolExecutor pool = new ThreadPoolExecutor(
        4, 8, 60L, TimeUnit.SECONDS,
        // 队列必须有界：无界队列会让 maximumPoolSize 永远用不上，任务堆到 OOM
        new ArrayBlockingQueue<>(200),
        // 线程名带业务前缀，出问题时 jstack 一眼能认出来
        r -> new Thread(r, "order-pool-" + r.hashCode()),
        // 拒绝策略显式指定：CallerRunsPolicy 让提交线程自己做，天然限流不丢任务
        new ThreadPoolExecutor.CallerRunsPolicy());
```

### ② submit 拿 Future，get 一定带超时

线程池执行有返回值的任务用 `submit`，结果在 `Future` 里。`get()` 无参版本会一直等下去，上游一旦卡住，调用线程也跟着挂死，所以线上代码一律传超时，超时后记得取消任务。

```java
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

ExecutorService pool = Executors.newFixedThreadPool(4);
Future<Integer> future = pool.submit(() -> {
    // 真实业务里这里是远程调用或计算，模拟耗时 200 毫秒
    Thread.sleep(200);
    return 42;
});
try {
    // 超时上限按上游接口的 SLA 给，不要用 get() 裸等
    int result = future.get(1, TimeUnit.SECONDS);
    System.out.println("结果: " + result);
} catch (TimeoutException e) {
    // 超时后取消，避免任务继续占用线程和下游资源
    future.cancel(true);
} finally {
    // 用完就关，shutdown 不会中断已提交的任务
    pool.shutdown();
}
```

### ③ CompletableFuture：用 thenCompose 拼异步，allOf 等一批

`CompletableFuture` 的价值是把「等结果」改成回调链。`thenApply` 做同步转换，`thenCompose` 用来拍平返回 `CompletableFuture` 的下一步，`allOf` 等一组任务全部完成，`exceptionally` 或 `handle` 收口异常。

```java
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

// supplyAsync 默认用 ForkJoinPool.commonPool，慢任务多时建议传自己的线程池
CompletableFuture<String> user = CompletableFuture.supplyAsync(() -> "user-1");
CompletableFuture<String> order = user
        // thenCompose 用于下一步本身也是异步的情况，避免套出 CompletableFuture<CompletableFuture>
        .thenCompose(id -> CompletableFuture.supplyAsync(() -> "order-of-" + id))
        // 任何一步抛异常都会短路到 exceptionally，给个兜底值
        .exceptionally(ex -> "fallback");

// allOf 只等全部完成，不替你收集结果，所以后面要逐个 join
CompletableFuture<Void> all = CompletableFuture.allOf(user, order);
all.orTimeout(2, TimeUnit.SECONDS).join();
List<String> results = List.of(user.join(), order.join());
System.out.println(results);
```

### ④ ThreadLocal 用完必须 remove

`ThreadLocal` 给每个线程存一份副本，常见用途是放当前用户、租户、链路 ID。问题在于线程池会复用线程，不清理就会把上一个请求的数据带给下一个请求，而且 value 还被 `ThreadLocalMap` 强引用着，长期不删就是内存泄漏。

```java
import java.text.SimpleDateFormat;
import java.util.Date;

// SimpleDateFormat 不是线程安全的，用它做示例最能说明 ThreadLocal 的用途
private static final ThreadLocal<SimpleDateFormat> FORMATTER =
        ThreadLocal.withInitial(() -> new SimpleDateFormat("yyyy-MM-dd HH:mm:ss"));

String format(Date date) {
    try {
        // 每个线程拿到自己的 SimpleDateFormat 实例，互不干扰
        return FORMATTER.get().format(date);
    } finally {
        // 线程池复用线程，不 remove 就会把旧值留给下一个请求，还占着内存
        FORMATTER.remove();
    }
}
```

### ⑤ 并发容器按读写比例选

`Collections.synchronizedMap` 是一把大锁，并发高时全排队。`ConcurrentHashMap` 用 CAS 加桶级同步做高并发读写，`CopyOnWriteArrayList` 适合读多写极少（每次写都复制整个数组），`BlockingQueue` 是生产者消费者之间最省事的交接方式。

```java
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

ConcurrentHashMap<String, Integer> counts = new ConcurrentHashMap<>();
// 用原子方法做读-改-写，别先 get 再 put，那两步之间会被别的线程插进来
counts.merge("order", 1, Integer::sum);
counts.computeIfAbsent("user", k -> 0);

// 读多写少的配置清单适合写时复制，读操作完全不加锁
List<String> whitelist = new CopyOnWriteArrayList<>();
whitelist.add("127.0.0.1");

// 有界阻塞队列把背压交给调用方：队列满时 put 会阻塞，避免无限堆积
BlockingQueue<String> queue = new ArrayBlockingQueue<>(100);
queue.put("task-1");
String head = queue.take();
```

### ⑥ 优雅关闭：shutdown 后 awaitTermination

应用下线时直接杀进程会让正在执行的任务中断，数据库写到一半、消息重复消费都由此而来。正确顺序是先 `shutdown` 停止接收新任务，再用 `awaitTermination` 给存量任务一个期限，超时才 `shutdownNow` 中断。

```java
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

ExecutorService pool = Executors.newFixedThreadPool(4);
pool.submit(() -> System.out.println("处理中"));

// shutdown 是平滑的：不再接受新任务，已提交的继续跑完
pool.shutdown();
try {
    // 给存量任务一个固定窗口，这个值要小于容器/发布的停机宽限期
    if (!pool.awaitTermination(30, TimeUnit.SECONDS)) {
        // 超时还没跑完才强杀，同时能看出是哪个任务拖住了关闭
        pool.shutdownNow();
    }
} catch (InterruptedException e) {
    // 关闭线程被中断时补一次强杀，并把中断状态还回去
    pool.shutdownNow();
    Thread.currentThread().interrupt();
}
```

## 底层它是干嘛的

线程池内部是 worker 线程集合加一个任务队列，外加一个拒绝策略对象。`execute` 的逻辑就三步：运行中的线程少于核心数就新建线程；否则往队列里放；队列满了再尝试扩容到最大线程数，还是满就交给拒绝策略。这套顺序决定了「队列长度」其实是真正的缓冲预算，无界队列等于把拒绝策略废掉。`Future` 本身只是一个共享结果容器，`get` 在结果没就绪时把调用线程挂起，所以必须配超时。`CompletableFuture` 用完成阶段的回调链代替阻塞等待，异常沿链传递成 `CompletionException`。`ThreadLocal` 的数据挂在每个 `Thread` 自己的 `ThreadLocalMap` 里，key 是弱引用的 `ThreadLocal` 实例，value 是强引用，key 被回收后 value 仍挂在 map 上，这就是必须 `remove` 的原因。并发容器则是用 CAS、桶级同步和写时复制，把锁的粒度从「整个集合」缩小到「一个桶」或「一次快照」。

## 追问与加分点

- **为什么规范禁止用 `Executors.newFixedThreadPool`？** 它配的 `LinkedBlockingQueue` 没有容量上限，任务堆积时先吃满内存，表现为 OOM 而不是拒绝，排查时很难联想到线程池。
- **`submit` 里抛异常为什么线上看不到堆栈？** `execute` 会把异常交给线程的未捕获异常处理器，`submit` 则把异常封进 `Future`，不调用 `get` 就永远看不到；这也是「接口 500 但日志没异常」的常见原因。
- **`CompletableFuture` 的异常在哪一步被吞掉？** 链上没有 `exceptionally`、`handle`、`whenComplete` 时，异常只是让后续阶段不执行，`join` 才把它包成 `CompletionException` 抛出。
- **`volatile` 和 `synchronized` 的边界在哪？** `volatile` 保证可见性和禁止指令重排，但不保证复合操作原子性；`i++`、先查再改这类场景必须用锁或原子类。
- **虚拟线程能替代线程池吗？** 它是「每任务一线程」的模型，适合大量 IO 阻塞；CPU 密集任务仍要限并发，数据库连接池这类有限资源也照样是瓶颈。
- **`ThreadLocal` 会不会导致内存泄漏？** 会，而且泄漏的是 value：线程池线程长期存活，`ThreadLocalMap` 里的 entry 继续引用 value，所以用完要 `remove`。

## 别踩的坑

- 现象：线程池任务越积越多，堆内存持续上涨最终 OOM。原因：用了 `newFixedThreadPool` 这类无界队列，拒绝策略永远不会触发。修法：换成 `ThreadPoolExecutor` 加有界队列，显式指定拒绝策略，并监控队列长度和活跃线程数。
- 现象：接口偶发超时，线程转储里一堆线程卡在 `Future.get`。原因：`get()` 没传超时，上游慢请求把调用线程全部拖住。修法：统一用 `get(timeout, TimeUnit)`，超时后 `cancel`，并把超时时间纳入 SLA 设计。
- 现象：不同用户的请求偶尔拿到别人的登录信息或租户 ID。原因：`ThreadLocal` 用完没 `remove`，线程复用后把上一次的值带到了下一次请求。修法：`try/finally` 里必定 `remove`，或者改用请求作用域的显式参数传递。
- 现象：发布重启时部分任务丢失，日志里有 `RejectedExecutionException`。原因：只调用了 `shutdownNow`，或者没等 `awaitTermination` 就退出。修法：先 `shutdown`、再 `awaitTermination`、超时才 `shutdownNow`，并把等待窗口放进发布流程。
- 现象：异步任务报错但接口只返回 500，日志里没有堆栈。原因：`CompletableFuture` 的异常被包进 `CompletionException` 没人处理。修法：每条件链末尾加 `exceptionally` 或 `whenComplete` 记日志，对外统一返回兜底结果。
- 现象：`future.join()` 抛 `CompletionException`，日志里看不到业务异常类名。原因：`join()`/`get()` 把任务内的异常包了一层 `CompletionException`，原始异常在 cause 里。修法：捕获后取 `getCause()` 解包再记录或转换；链式任务里用 `handle(whenComplete)` 在中间处理，别让异常一路传到最外层。