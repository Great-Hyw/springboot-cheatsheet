---
id: spring-boot-startup
topic: spring-boot
title: '启动链路：main 到 ApplicationReadyEvent'
level: 进阶
readingMinutes: 9
summary: 把 SpringApplication 的启动链路拆成可观察的几段，讲清启动钩子该放哪、spring.main.* 怎么调、启动慢怎么量。
tags: [启动流程, SpringApplication, 生命周期]
sources:
  - https://docs.spring.io/spring-boot/3.5/reference/features/spring-application.html
  - https://docs.spring.io/spring-boot/3.5/api/java/org/springframework/boot/SpringApplication.html
related:
  - spring-boot/spring-boot-auto-config
  - interview/interview-graceful-shutdown
  - project/project-overview
---

## 一句话答案

`SpringApplication.run` 是一条有明确阶段的流水线：推断应用类型、准备 Environment、创建并刷新上下文、发布启动事件、最后调用 Runner 和就绪事件。日常开发要抓住三个可用钩子：`ApplicationRunner` 适合在上下文刷新完成后做初始化，`ApplicationReadyEvent` 适合在端口开始监听后做对外动作，`initializers` 和 `listeners` 适合更早的定制。启动慢的问题不要靠猜，先打开启动信息日志量出各阶段耗时，再决定是换懒加载、裁剪自动配置，还是把重初始化搬出主线程。`spring.main.*` 这组属性用来调整启动行为本身，比如 banner、启动信息、Web 类型和 JVM 关闭钩子。

## 配置清单

下面的属性都写在 application 文件里，影响的是启动过程而不是业务逻辑。默认值取自 Boot 3.5 的元数据，改动前先确认要解决的问题确实在启动阶段。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `spring.main.web-application-type` | 无（按 classpath 推断） | 显式指定启动的 Web 类型 | 可选 SERVLET、REACTIVE、NONE |
| `spring.main.banner-mode` | console | 控制启动 banner 的输出目标 | 生产与结构化日志场景设为 off |
| `spring.main.log-startup-info` | true | 启动时打印应用与环境信息 | 排查启动问题前先确认没被关掉 |
| `spring.main.lazy-initialization` | false | 全局改成懒加载 Bean | 启动变快，但问题推迟到首次调用 |
| `spring.main.register-shutdown-hook` | true | 注册 JVM 关闭钩子 | 想自己托管生命周期时设为 false |
| `spring.main.keep-alive` | false | 没有 Web 服务器时保持主线程存活 | 非 Web 常驻任务必须打开 |
| `spring.main.allow-circular-references` | false | 允许循环依赖 | 只在定位问题时临时打开 |
| `spring.main.allow-bean-definition-overriding` | false | 允许同名 Bean 定义覆盖 | 覆盖顺序不可控，优先用条件注解 |
| `spring.main.sources` | 无 | 补充程序入口的配置源 | 一般由启动类自己充当，很少手写 |
| `spring.banner.location` | classpath:banner.txt | 自定义 banner 文件位置 | 字符集由 `spring.banner.charset` 控制，默认 UTF-8 |
| `@SpringBootApplication` | 无 | 组合注解：配置类、自动配置、组件扫描 | 启动类里只应有一个 main 方法 |

## 用法与示例

### 启动类与 main 方法：先拿到上下文再决定做什么

启动类本身是一个配置类，`SpringApplication.run` 返回的是 `ConfigurableApplicationContext`。多数项目直接丢弃返回值，但只要需要在退出前收尾、或者想读启动后的实际配置，就应该把上下文留下来。

```java
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.ConfigurableApplicationContext;

@SpringBootApplication
public class OrderServiceApplication {

    private static final Logger logger = LoggerFactory.getLogger(OrderServiceApplication.class);

    public static void main(String[] args) {
        // 保留上下文引用，后面可以拿环境信息或注册关闭逻辑
        ConfigurableApplicationContext context = SpringApplication.run(OrderServiceApplication.class, args);
        // 启动完再读一次生效的 profile，避免以为配置了却没生效
        logger.info("order-service started, active profiles: {}", String.join(",", context.getEnvironment().getActiveProfiles()));
    }
}
```

### 启动后做一次初始化：ApplicationRunner 与 @Order

上下文刷新完成后、应用对外就绪前，Boot 会依次调用所有 Runner。做缓存预热、字典加载这类初始化就放在这里，配合 `@Order` 控制先后，不要塞进 `@PostConstruct` 里，那里拿不到完整的启动信息。

```java
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

// 实现 ApplicationRunner 的 Bean 会在上下文刷新后被统一调用一次
@Component
@Order(1)
public class CacheWarmUpRunner implements ApplicationRunner {

    @Override
    public void run(ApplicationArguments args) {
        // 字典与热点数据预热放这里，失败时能让启动直接失败，而不是带病上线
        loadDictionary();
        // 参数里能拿到 --key=value 形式的启动参数，用于一次性任务
        if (args.containsOption("warmup-only")) {
            return;
        }
        preloadHotItems();
    }
}
```

### 启动完成后再对外动作：监听 ApplicationReadyEvent

`ApplicationReadyEvent` 在端口已开始监听之后才发布，是所有「可以对外说话了」的时机。发上线通知、注册服务到注册中心、启动后台轮询，都适合挂在这个事件上。

```java
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
public class ReadyReporter {

    // 事件在 Web 服务器就绪后发布，此时外部调用本服务不会连接被拒
    @EventListener(ApplicationReadyEvent.class)
    public void onReady() {
        // 通知发布系统或注册中心，确保流量进来之前已经准备好
        registerToRegistry();
        // 打印一条明确的就绪日志，排障时好用 grep 定位
        logReady();
    }
}
```

### 用 spring.main.* 调整启动行为

这组属性直接改启动行为本身。生产环境常关掉 banner 和启动信息减少噪音；纯后台任务则必须打开 keep-alive，否则 main 返回后 JVM 会直接退出。

```properties
# 生产环境关掉 banner，日志里只保留真正有用的行
spring.main.banner-mode=off
# 启动信息里有大量环境与应用元数据，噪音大时再关
spring.main.log-startup-info=false
# 非 Web 常驻任务没有 Tomcat 撑着主线程，必须保持存活
spring.main.keep-alive=true
```

### 排查启动慢：先量出阶段耗时再动手

启动优化最常见的错误是上来就开全局懒加载，把启动问题换成运行时的偶发超时。正确顺序是先建立基线，拿到分阶段耗时，再针对具体阶段处理：`spring.main.log-startup-info` 只打印应用与环境信息，量不了阶段耗时，需要分阶段数据时用 `ApplicationStartup` 的缓冲实现。

```java
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.metrics.buffering.BufferingApplicationStartup;

@SpringBootApplication
public class OrderServiceApplication {

    public static void main(String[] args) {
        SpringApplication app = new SpringApplication(OrderServiceApplication.class);
        // 缓冲启动记录器会收集各阶段步骤耗时，最多保留 2048 条
        app.setApplicationStartup(new BufferingApplicationStartup(2048));
        // 启动后可从 /actuator/startup 读取这份分阶段数据，先看哪一段最慢再动手优化
        app.run(args);
    }
}
```

## 底层它是干嘛的

`SpringApplication` 的职责是把「一个带注解的类」变成「一个可用的应用上下文」。它先推断应用类型，决定要不要起 Web 服务器；然后准备 Environment，把命令行参数、配置文件、环境变量按优先级叠成一份配置视图。接着创建上下文、注册启动监听器、执行初始化器，再刷新上下文，这一步里完成 Bean 定义加载、自动配置筛选和单例实例化。刷新完成后它发布启动事件，再依次调用 Runner，最后广播就绪事件，整个启动过程结束。它本身不写业务逻辑，只负责按固定顺序驱动这些阶段并保证失败时能被观察到。

## 追问与加分点

- **`ApplicationRunner` 和 `CommandLineRunner` 有什么区别？** 前者拿到的是解析过的 `ApplicationArguments`，可以按名字取选项、区分非选项参数；后者只有原始字符串数组。新代码优先用 `ApplicationRunner`。
- **`@PostConstruct`、Runner、`ApplicationReadyEvent` 三者怎么分工？** `@PostConstruct` 属于单个 Bean 的初始化，此时其他 Bean 可能还没就绪；Runner 在上下文刷新完成后执行，适合跨 Bean 的初始化；就绪事件在端口监听之后，适合对外动作。
- **启动失败时怎么定位是哪个 Bean 的问题？** 看异常栈里的 `BeanCreationException` 链和失败分析报告，通常最后一行会给出具体配置类或自动配置；拿不准时开 debug 看条件报告，确认是不是某个自动配置被意外匹配。
- **`spring.main.lazy-initialization=true` 有什么代价？** 启动时间下降，但首次调用的延迟上升，配置错误和 Bean 依赖问题会从启动期推到运行期，监控和预热不到位时表现为偶发超时。
- **为什么非 Web 应用跑完 main 就退出了？** 没有 Web 服务器维持非守护线程，`run` 返回后 JVM 没有活跃线程就会结束。设置 `spring.main.keep-alive=true` 可以让主线程保持存活。

## 别踩的坑

- **现象**：非 Web 应用启动日志正常打印，进程却立刻退出。**原因**：没有 Web 服务器撑住主线程，`run` 返回后 JVM 直接结束。**修法**：设置 `spring.main.keep-alive=true`，或改用常驻的调度框架托管生命周期。
- **现象**：启动时报循环依赖，本地却时好时坏。**原因**：生产与本地加载的 Bean 集合不同，某个组合才触发环；有人为了跑通临时开了允许循环依赖。**修法**：定位到环上的两个 Bean，用构造器注入或拆出中间组件打破，别长期打开 `spring.main.allow-circular-references`。
- **现象**：Runner 里调用下游服务全部超时。**原因**：Runner 在端口监听之前执行，网关或注册中心还没把流量准备好。**修法**：把依赖外部可达性的动作挪到 `ApplicationReadyEvent` 监听器里。
- **现象**：改了启动配置却没生效，日志照旧。**原因**：启动信息日志被关掉了，看不到实际环境，或者属性写在了不生效的 profile 文件里。**修法**：先确认 `spring.main.log-startup-info` 没被关，再核对激活的 profile 是否正确。
- **现象**：ApplicationRunner 里的初始化逻辑失败，应用启动直接失败。**原因**：Runner 抛出的异常被包装成 `IllegalStateException: Failed to execute ApplicationRunner`，启动随之中止。**修法**：Runner 只做非关键预热并自行捕获异常记日志；必须成功才能对外服务的逻辑留在启动失败语义里，不要吞掉。