---
id: spring-boot-startup
topic: spring-boot
title: '启动流程：SpringApplication.run 做了什么'
level: 进阶
readingMinutes: 9
summary: 按「准备环境、创建容器、refresh、调用 Runner」拆解启动流程，梳理事件顺序、初始化器与监听器的分工，以及失败排查入口。
tags: [SpringApplication, 启动流程, 事件监听]
sources:
  - https://docs.spring.io/spring-boot/3.5/reference/features/spring-application.html
  - https://docs.spring.io/spring-boot/3.5/api/java/org/springframework/boot/SpringApplication.html
  - https://docs.spring.io/spring-boot/3.5/reference/features/spring-application.html#features.spring-application.application-events-and-listeners
related:
  - project/project-overview
  - interview/interview-auto-configuration
  - spring-boot/spring-boot-auto-config
---

## 一句话答案

`SpringApplication.run` 的骨架可以按官方列出的四步记：根据 classpath 创建合适的 `ApplicationContext`、把命令行参数注册成 `PropertySource`、`refresh` 容器并实例化所有单例 bean、最后触发 `CommandLineRunner`。这四步之间还夹着环境准备、初始化器回调、容器事件和可用性状态变更。理解这条主线，启动慢、启动失败、初始化顺序这几类问题才有下手的地方。

## 展开讲

### 1. 构造 SpringApplication 与 run

`new SpringApplication(MyApplication.class)` 阶段只做准备工作：推断应用类型（Servlet、Reactive 还是普通应用）、加载 `ApplicationContextInitializer` 和 `ApplicationListener`。监听器和初始化器仍通过 `META-INF/spring.factories` 注册，注意这和自动配置用的 `AutoConfiguration.imports` 不是同一个文件，两个机制不要混。

`run` 开始后先准备 `Environment`：合并命令行参数、系统属性、配置文件等属性源，激活 profile。这一步结束会发布 `ApplicationEnvironmentPreparedEvent`，此时容器还没创建，所以监听器里拿不到 bean，只能操作 `Environment`。

### 2. 创建容器与 refresh

环境就绪后创建 `ApplicationContext`，把 `Environment` 设置进去，依次调用初始化器，然后加载 bean 定义。之后进入 `refresh`，这是 Spring Framework 的标准容器刷新流程：调用 `BeanFactoryPostProcessor`、注册 `BeanPostProcessor`、初始化单例 bean、发布容器刷新完成事件。大部分「启动时创建了什么」都发生在这里，十二个步骤的细节见 `spring-container-refresh`。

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

### 3. 事件顺序与 Runner

官方文档列出的事件顺序值得记牢：

| 事件 | 时机 | 容器可用吗 |
| --- | --- | --- |
| `ApplicationStartingEvent` | run 最开始 | 否 |
| `ApplicationEnvironmentPreparedEvent` | Environment 就绪后 | 否 |
| `ApplicationContextInitializedEvent` | 容器创建、初始化器执行后 | 部分 |
| `ApplicationPreparedEvent` | bean 定义加载完、refresh 前 | 否 |
| `ApplicationStartedEvent` | refresh 完成后、Runner 执行前 | 是 |
| `ApplicationReadyEvent` | 所有 Runner 执行完之后 | 是 |
| `ApplicationFailedEvent` | 启动失败时 | 否 |

`ApplicationStartedEvent` 在容器刷新完成后、Runner 执行前发布；`ApplicationReadyEvent` 在所有 `ApplicationRunner` 和 `CommandLineRunner` 执行完之后发布，紧接着可用性状态切到「可接收流量」。所以想在启动完成后做一次预热，放在 Runner 或 `ApplicationReadyEvent` 监听器里，比塞进 `@PostConstruct` 更合适。

### 4. Initializer 与 Listener 的分工

`ApplicationContextInitializer` 在容器 refresh 之前拿到 `ConfigurableApplicationContext`，适合注册属性源、设置环境、做容器级初始化；`ApplicationListener` 按事件时机工作，适合在特定阶段做动作。两者都不该做耗时操作：初始化器在所有初始化器链上串行执行，监听器默认在发布事件的主线程同步执行，阻塞它们就是阻塞启动。

Boot 3 还有一个 `ApplicationStartup` 机制，可以在启动过程中记录 `StartupStep`，把「哪个阶段花了多久」量化出来。排查启动慢时，比在每处加 `System.currentTimeMillis()` 更系统。

### 5. 启动失败怎么排查

启动失败时，注册的 `FailureAnalyzer` 会尝试把异常翻译成「问题 + 建议动作」，比如端口被占用会直接告诉你换端口。分析器覆盖不到的情况，打开 debug 属性或给 `ConditionEvaluationReport` 开 DEBUG 日志，能看到自动配置的条件评估报告，判断是哪个条件没满足。

定位 bean 创建失败时，异常栈里通常已经包含 bean 名称和依赖链，先看最内层的 `Caused by`；再对照 refresh 的步骤判断是「定义加载」「后置处理」「单例创建」还是「Web 服务器启动」阶段。Spring Boot 3 的 `APPLICATION FAILED TO START` 段落通常已经给出「Description」和「Action」，比翻完整堆栈更快。

### 6. 启动任务该放哪

官方明确建议启动时该执行的任务交给 `ApplicationRunner`、`CommandLineRunner`，不要用 `@PostConstruct` 这类 bean 生命周期回调。Runner 在容器完全就绪后执行，失败语义和顺序也更清晰；需要控制顺序时用 `@Order` 或 `Ordered`，需要按参数类型解析时用 `ApplicationRunner`。

还要区分「就绪」和「可用」：`ApplicationReadyEvent` 之后进程活着，但外部依赖（数据库、消息队列）未必可用，所以预热逻辑要有降级和超时，不能无限阻塞。

### 7. 和相邻模块的关系

refresh 的十二步见 `spring-container-refresh`；自动配置在这个流程里由 `ConfigurationClassPostProcessor` 解析 `@Import` 时生效，见 `spring-boot-auto-config`；条件评估结果决定了哪些 bean 存在，见 `spring-boot-conditional`；项目从启动到就绪的整体视角见 `project/project-overview`。

## 追问与加分点

- **`ApplicationContextInitializer` 和 `ApplicationListener` 用哪个**：前者在容器 refresh 之前拿到 `ConfigurableApplicationContext`，适合改环境、注册属性源；后者按事件时机工作。两者都不该做耗时操作。
- **为什么启动任务推荐用 Runner 而不是 `@PostConstruct`**：Runner 在容器完全就绪后执行，`@PostConstruct` 在单例创建阶段执行，异常会被包成 bean 创建失败，语义和排查都更绕。
- **`ApplicationStartedEvent` 和 `ApplicationReadyEvent` 差在哪**：前者表示容器已经刷新完，但 Runner 可能还没跑；后者表示 Runner 也跑完了，应用可以接流量。做健康检查、发就绪通知要用后者。
- **非 Web 应用为什么跑完就退出**：`run` 会返回上下文，但如果没有非守护线程撑着，JVM 会退出；这不是启动失败，是普通 Java 进程的正常行为。
- **怎么让启动失败时保留现场**：`SpringApplication` 默认会报告失败并关闭上下文；排查阶段可以开启 `--debug`、保留 `FailureAnalyzer` 输出，必要时用 `ApplicationStartup` 记录步骤耗时。
- **`run` 的返回值能做什么**：拿到 `ConfigurableApplicationContext` 后可以手动 `getBean`、注册关闭钩子、在测试里主动 `close()` 释放资源。

## 别踩的坑

- **在 `ApplicationEnvironmentPreparedEvent` 监听器里注入普通 bean**：现象是空指针或注入失败；原因是这时容器还没创建；修法是只从事件对象拿 `Environment`，需要 bean 的动作放到 `ApplicationReadyEvent`。
- **把耗时初始化塞进 `@PostConstruct`**：现象是启动变慢、失败信息被包成 bean 创建异常；原因是它跑在单例创建锁内；修法是移到 Runner，并加超时和日志。
- **在 `ApplicationReadyEvent` 监听器里做阻塞操作**：现象是探针一直判未就绪、流量进不来；原因是可用性状态要等事件处理完才切换；修法是异步执行，就绪信号只做轻量确认。
- **把 `spring.factories` 和 `AutoConfiguration.imports` 当成同一个注册文件**：现象是监听器或自动配置静默失效；原因是两者分工不同；修法是按扩展点类型分别登记。
- **启动失败后继续持有上下文**：现象是后续请求偶发空指针、资源没释放；原因是 refresh 中途失败，单例只创建了一部分；修法是让启动失败直接退出或显式 close。