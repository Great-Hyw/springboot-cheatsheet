---
id: spring-boot-startup
topic: spring-boot
title: '启动流程：SpringApplication.run 做了什么'
level: 进阶
readingMinutes: 6
summary: 按「准备环境、创建容器、refresh、调用 Runner」拆解启动流程，并说明事件顺序与失败排查入口。
tags: [SpringApplication, 启动流程, 事件监听]
sources:
  - https://docs.spring.io/spring-boot/3.5/reference/features/spring-application.html
  - https://docs.spring.io/spring-boot/3.5/api/java/org/springframework/boot/SpringApplication.html
---

## 一句话答案

`SpringApplication.run` 的骨架可以按官方列出的四步记：根据 classpath 创建合适的 `ApplicationContext`、把命令行参数注册成 `PropertySource`、`refresh` 容器并实例化所有单例 bean、最后触发 `CommandLineRunner`。这四步之间还夹着环境准备、初始化器回调、容器事件和可用性状态变更。理解这条主线，启动慢、启动失败、初始化顺序这几类问题才有下手的地方。

## 展开讲

### 构造 SpringApplication 与 run

`new SpringApplication(MyApplication.class)` 阶段只做准备工作：推断应用类型（Servlet、Reactive 还是普通应用）、加载 `ApplicationContextInitializer` 和 `ApplicationListener`。监听器和初始化器仍通过 `META-INF/spring.factories` 注册，注意这和自动配置用的 `AutoConfiguration.imports` 不是同一个文件，两个机制不要混。

`run` 开始后先准备 `Environment`：合并命令行参数、系统属性、配置文件等属性源，激活 profile。这一步结束会发布 `ApplicationEnvironmentPreparedEvent`，此时容器还没创建，所以监听器里拿不到 bean，只能操作 `Environment`。

### 创建容器与 refresh

环境就绪后创建 `ApplicationContext`，把 `Environment` 设置进去，依次调用初始化器，然后加载 bean 定义。之后进入 `refresh`，这是 Spring Framework 的标准容器刷新流程：调用 `BeanFactoryPostProcessor`、注册 `BeanPostProcessor`、初始化单例 bean、发布容器刷新完成事件。大部分「启动时创建了什么」都发生在这里。

用纯 JDK 模拟这条阶段链（真实实现有大量 SPI 和事件，这里只演示顺序与失败位置）：

```java
import java.util.ArrayList;
import java.util.List;

/**
 * 模拟 SpringApplication.run 的阶段顺序：环境准备 → 创建容器 → refresh → Runner。
 * 失败时统一从阶段链中抛出，对应真实实现里发布 ApplicationFailedEvent 并交给 FailureAnalyzer。
 */
public class StartupPhaseDemo {

    interface StartupStep {
        void run() throws Exception;
    }

    static void run(List<StartupStep> steps) {
        long start = System.nanoTime();
        try {
            for (StartupStep step : steps) {
                step.run();
            }
        } catch (Exception ex) {
            throw new IllegalStateException("启动中止", ex);
        } finally {
            System.out.println("启动耗时 " + (System.nanoTime() - start) / 1_000_000 + " ms");
        }
    }

    public static void main(String[] args) {
        List<String> phases = new ArrayList<>();
        List<StartupStep> steps = List.of(
                () -> phases.add("准备 Environment"),
                () -> phases.add("创建 ApplicationContext"),
                () -> phases.add("refresh 容器"),
                () -> phases.add("调用 Runner"));
        run(steps);
        System.out.println(phases);
    }
}
```

### 事件顺序与 Runner

官方文档列出的事件顺序值得记牢：`ApplicationStartingEvent` → `ApplicationEnvironmentPreparedEvent` → `ApplicationContextInitializedEvent` → `ApplicationPreparedEvent` → `ApplicationStartedEvent` → `ApplicationReadyEvent`。`ApplicationStartedEvent` 在容器刷新完成后、Runner 执行前发布；`ApplicationReadyEvent` 在所有 `ApplicationRunner` 和 `CommandLineRunner` 执行完之后发布，紧接着可用性状态切到「可接收流量」。所以想在启动完成后做一次预热，放在 Runner 或 `ApplicationReadyEvent` 监听器里，比塞进 `@PostConstruct` 更合适。

### 启动失败怎么排查

启动失败时，注册的 `FailureAnalyzer` 会尝试把异常翻译成「问题 + 建议动作」，比如端口被占用会直接告诉你换端口。分析器覆盖不到的情况，打开 debug 属性或给 `ConditionEvaluationReport` 开 DEBUG 日志，能看到自动配置的条件评估报告，判断是哪个条件没满足。定位 bean 创建失败时，异常栈里通常已经包含 bean 名称和依赖链，先看最内层的 `Caused by`。

## 追问与加分点

- **`ApplicationContextInitializer` 和 `ApplicationListener` 用哪个**：前者在容器 refresh 之前拿到 `ConfigurableApplicationContext`，适合改环境、注册属性源；后者按事件时机工作，适合在特定阶段做动作。两者都不该做耗时操作。
- **为什么启动任务推荐用 Runner 而不是 `@PostConstruct`**：官方明确说，启动时该执行的任务交给 `ApplicationRunner`、`CommandLineRunner`，不要用 `@PostConstruct` 这类 bean 生命周期回调。Runner 在容器完全就绪后执行，失败语义和顺序也更清晰。
- **`ApplicationStartedEvent` 和 `ApplicationReadyEvent` 差在哪**：前者表示容器已经刷新完，但 Runner 可能还没跑；后者表示 Runner 也跑完了，应用可以接流量。做健康检查、发就绪通知要用后者。
- **非 Web 应用为什么跑完就退出**：`run` 会返回上下文，但如果没有非守护线程撑着，JVM 会退出；这不是启动失败，是普通 Java 进程的正常行为。

## 别踩的坑

- 在 `ApplicationEnvironmentPreparedEvent` 监听器里注入普通 bean：这时容器还没创建，注入不进去，只能通过事件对象拿到 `Environment`。
- 把耗时初始化塞进 `@PostConstruct`：会拉长 refresh 时间，异常还会被包在 bean 创建失败里，排查成本高；应该放到 Runner 并加上超时和日志。
- 在 `ApplicationReadyEvent` 监听器里做阻塞操作：可用性状态本来要在事件后切到可接流量，阻塞会把这段空窗拉长，外部探针可能一直判未就绪。
- 把 `spring.factories` 和 `AutoConfiguration.imports` 当成同一个注册文件：前者现在还承载监听器、初始化器等扩展点，后者只管自动配置候选类，写错文件对应功能会静默失效。