---
id: spring-container-refresh
topic: spring-core
title: 容器启动：refresh 的十二步
level: 进阶
readingMinutes: 10
summary: 按 AbstractApplicationContext#refresh 的顺序拆开十二个步骤，说明扩展点落在哪一步，以及启动失败时如何用步骤名定位。
tags: [refresh, ApplicationContext, 启动流程]
sources:
  - https://docs.spring.io/spring-framework/reference/core/beans/factory-extension.html
  - https://github.com/spring-projects/spring-framework/blob/main/spring-context/src/main/java/org/springframework/context/support/AbstractApplicationContext.java
related:
  - project/project-overview
  - interview/interview-auto-configuration
  - spring-core/spring-bean-lifecycle
---

## 一句话答案

Spring 容器的启动就是 `AbstractApplicationContext#refresh()` 这一个大方法：先准备上下文和 BeanFactory，再执行 BeanFactoryPostProcessor 改定义、注册 BeanPostProcessor，然后初始化消息源、事件广播器、监听器，预实例化所有单例，最后启动生命周期组件并发布 `ContextRefreshedEvent`。十二步的顺序就是扩展点的执行顺序，排错时看到哪一步报错，基本就能定位到哪类组件出了问题。

## 展开讲

本文引用的 Spring Framework 参考文档为 latest 页面，语义已按 Framework 6.2 基线核对；十二步的命名以 `AbstractApplicationContext` 源码为准。

### 1. 十二步各自做什么

1. `prepareRefresh`：记录启动时间、设置 active 标志、初始化属性源、校验必需属性，准备早期监听器与早期事件集合。
2. `obtainFreshBeanFactory`：刷新并拿到 `DefaultListableBeanFactory`，此时 BeanDefinition 已经加载（XML、注解、配置类都在这之前完成注册）。
3. `prepareBeanFactory`：设置类加载器、`ApplicationContextAwareProcessor`、可解析依赖、`Environment`、内嵌值解析器，并手动注册 `environment`、`systemProperties`、`systemEnvironment` 等单例。
4. `postProcessBeanFactory`：留给子类的钩子。`GenericWebApplicationContext` 在这里注册 request/session 作用域。
5. `invokeBeanFactoryPostProcessors`：执行所有 BeanFactoryPostProcessor。`ConfigurationClassPostProcessor` 在这步解析 `@Configuration`/`@ComponentScan`/`@Import`，`PropertySourcesPlaceholderConfigurer` 在这步替换 `${}` 占位符。**这是改 BeanDefinition 的最后时机。**
6. `registerBeanPostProcessors`：实例化并排序注册所有 BeanPostProcessor。
7. `initMessageSource`：初始化国际化消息源，没有则用 `DelegatingMessageSource` 兜底。
8. `initApplicationEventMulticaster`：初始化事件广播器，默认 `SimpleApplicationEventMulticaster`。
9. `onRefresh`：子类钩子。`ServletWebServerApplicationContext` 在这里创建并启动内嵌 Web 服务器，`ReactiveWebServerApplicationContext` 同理。
10. `registerListeners`：注册 `ApplicationListener` Bean，并把早期事件补发出去。
11. `finishBeanFactoryInitialization`：设置 `ConversionService`、内嵌值解析器，实例化 `LoadTimeWeaverAware` Bean，清理临时类加载器，最后 `preInstantiateSingletons` 把所有非懒加载单例创建完。**Bean 的生命周期（实例化、填充、初始化、AOP 代理）全部发生在这一步。**
12. `finishRefresh`：初始化 `LifecycleProcessor`，启动 `Lifecycle` 组件，发布 `ContextRefreshedEvent`，刷新 `LiveBeansView`。

### 2. 为什么顺序不能乱

顺序由依赖决定，不是随便排的：

- BeanFactoryPostProcessor 必须早于任何普通 Bean 的实例化，否则它改的定义来不及生效。所以第 5 步在预实例化（第 11 步）之前。
- BeanPostProcessor 必须先注册完（第 6 步），才能在第 11 步创建每个 Bean 时回调。
- 事件广播器（第 8 步）要早于监听器注册（第 10 步），否则监听器注册时没有可用的广播器。
- Web 服务器（第 9 步）要早于单例预实例化，这样单例里如果用到 `ServletContext` 之类的对象已经就绪。
- `ContextRefreshedEvent` 放在最后，保证发布时容器内所有单例都已经可用。

### 3. 扩展点对照表

| 想做的工作 | 扩展点 | 在第几步 |
| --- | --- | --- |
| 修改 BeanDefinition、扫描包 | `BeanFactoryPostProcessor` | 5 |
| 每个 Bean 初始化前后插手、生成代理 | `BeanPostProcessor` | 6 注册、11 回调 |
| 容器刷新后的初始化 | `ApplicationListener<ContextRefreshedEvent>` 或 `SmartInitializingSingleton` | 11 之后 / 12 |
| 启动后（Web 服务器已就绪） | `ApplicationRunner`、`CommandLineRunner` | refresh 之外，由 Boot 调用 |
| 启停资源 | `Lifecycle`、`SmartLifecycle` | 12（启动）、关闭时反向 |

注意 `SmartInitializingSingleton` 的触发时机在单例预实例化结束、`ContextRefreshedEvent` 之前，适合「等所有单例都建好后再汇总一次」的场景。

### 4. 启动失败怎么定位

refresh 里每一步都可能抛异常，异常类型基本能指回步骤：

- 读到坏配置、占位符解析失败：`BeanDefinitionStoreException`、`IllegalArgumentException`，通常在第 2、5 步。
- Bean 创建失败（构造器、依赖注入、初始化方法）：`BeanCreationException`，在第 11 步，堆栈会带 Bean 名。
- 找不到依赖：`NoSuchBeanDefinitionException`，在第 11 步的依赖解析阶段。
- 端口占用、Web 服务器启动失败：在第 9 步，异常来自具体的服务器实现。

Spring Boot 会把这些异常再做一层包装，用 `FailureAnalyzer` 输出「问题 + 建议动作」；看到 `APPLICATION FAILED TO START` 时，先把说明里的 Bean 名、属性名、端口号摘出来，比直接翻完整堆栈更快。

### 5. 纯 Java 模拟十二步与失败定位

下面的代码用一组步骤名模拟 refresh 的执行顺序，并在中途抛异常时打印出失败步骤，帮助你建立「步骤 → 异常」的映射：

```java
import java.util.ArrayList;
import java.util.List;

public class RefreshPhaseDemo {
    interface Step {
        String name();

        void run() throws Exception;
    }

    static class Context {
        private final List<String> completed = new ArrayList<>();

        void refresh(List<Step> steps) {
            for (Step step : steps) {
                long start = System.currentTimeMillis();
                try {
                    step.run();
                    completed.add(step.name());
                    System.out.printf("步骤 %-32s 完成 (%d ms)%n",
                            step.name(), System.currentTimeMillis() - start);
                } catch (Exception ex) {
                    System.err.println("启动失败于步骤: " + step.name());
                    System.err.println("已完成步骤: " + completed);
                    throw new IllegalStateException("refresh 中断", ex);
                }
            }
            System.out.println("容器刷新完成，发布 ContextRefreshedEvent");
        }
    }

    public static void main(String[] args) {
        List<Step> steps = List.of(
                step("prepareRefresh"),
                step("obtainFreshBeanFactory"),
                step("prepareBeanFactory"),
                step("postProcessBeanFactory"),
                step("invokeBeanFactoryPostProcessors"),
                step("registerBeanPostProcessors"),
                step("initMessageSource"),
                step("initApplicationEventMulticaster"),
                step("onRefresh"),
                step("registerListeners"),
                step("finishBeanFactoryInitialization"),
                step("finishRefresh")
        );
        new Context().refresh(steps);
    }

    private static Step step(String name) {
        return new Step() {
            @Override
            public String name() {
                return name;
            }

            @Override
            public void run() {
                // 每个真实步骤在这里做自己的事
            }
        };
    }
}
```

把某个 `run()` 改成抛异常，输出就会告诉你失败在第几步、之前完成了哪些步骤，这正是排查启动问题时需要的粒度。

### 6. 和相邻模块的关系

单例的创建细节在 `spring-bean-lifecycle`；条件装配决定哪些配置类被注册，发生在 `ConfigurationClassPostProcessor` 解析 `@Import` 时，见 `spring-boot-auto-config`；Boot 在 refresh 之外还包了环境准备、`ApplicationRunner` 调用等阶段，见 `spring-boot-startup`；项目启动的整体视角见 `project/project-overview`。

## 追问与加分点

- **`refresh()` 和 `refreshBeanFactory()` 的区别**：前者是上下文级的总流程，后者只负责重建 BeanFactory 并加载 BeanDefinition。
- **`ApplicationContext` 为什么能重复 refresh**：`AbstractRefreshableApplicationContext` 支持多次 refresh，每次销毁重建 BeanFactory；但 Boot 的上下文通常只 refresh 一次。
- **`ContextRefreshedEvent` 能监听几次**：父子容器都会发布，如果同时监听根上下文和子上下文，可能收到两次，要按 `event.getApplicationContext()` 过滤。
- **`preInstantiateSingletons` 会不会创建 prototype**：不会，只处理非懒加载单例，prototype 在每次 `getBean` 时创建。
- **`FactoryBean` 在什么时候被调用**：预实例化阶段处理 `FactoryBean` 本身，`getObject()` 在 `getBean("&name")` 或首次获取产物时调用，具体看 `isEagerInit`。
- **启动慢怎么拆**：在 `ApplicationStartup` 上记录步骤耗时（Boot 3 支持 `BufferingApplicationStartup`），或按十二步加日志逐段计时。

## 别踩的坑

- **在 BeanFactoryPostProcessor 里 `getBean` 普通业务 Bean**：现象是启动早期抛「not eligible for getting processed by all BeanPostProcessors」或初始化顺序错乱；原因是第 5 步普通 Bean 还没到创建时机；修法是只用 BeanDefinition API 或 `ObjectProvider` 延迟取。
- **`@PostConstruct` 里依赖 Web 服务器**：现象是启动时为空指针；原因是第 9 步 `onRefresh` 才创建服务器；修法是改到 `ApplicationReadyEvent` 之后。
- **`ContextRefreshedEvent` 里做耗时任务**：现象是启动被拖慢、健康检查超时；原因是监听器在 refresh 线程同步执行；修法是异步提交或改 `ApplicationRunner`。
- **`refresh()` 抛异常后容器状态不确定**：现象是捕获异常后继续用上下文，部分单例已创建；原因是 refresh 中途失败会走销毁流程但不保证完全一致；修法是让启动失败直接退出，不要在异常后复用上下文。
- **监听器里再手动 `refresh`**：现象是重复初始化、事件循环、内存泄漏；原因是 refresh 会重建 BeanFactory；修法是不要嵌套 refresh，需要重建上下文就新建实例。