---
id: spring-container-refresh
topic: spring-core
title: refresh() 十二步：容器启动时到底做了什么
level: 进阶
readingMinutes: 9
summary: 按 refresh() 的执行顺序串起启动全过程，说清每一步的职责和 Boot 在哪些位置插入了扩展点。
tags: [refresh, 启动流程, 扩展点, 容器]
sources:
  - https://docs.spring.io/spring-framework/docs/6.2.x/javadoc-api/org/springframework/context/support/AbstractApplicationContext.html
  - https://docs.spring.io/spring-framework/reference/core/beans/factory-extension.html
  - https://docs.spring.io/spring-boot/3.5/reference/features/spring-application.html
related:
  - interview/interview-auto-configuration
  - project/project-lifecycle
  - spring-core/spring-bean-lifecycle
---

## 一句话答案

`refresh()` 是 ApplicationContext 启动的主流程，内部按固定顺序调用十二个模板方法：prepareRefresh、obtainFreshBeanFactory、prepareBeanFactory、postProcessBeanFactory、invokeBeanFactoryPostProcessors、registerBeanPostProcessors、initMessageSource、initApplicationEventMulticaster、onRefresh、registerListeners、finishBeanFactoryInitialization、finishRefresh，最后收尾清理公共缓存。核心记忆点是「先改定义、再改实例」：BeanFactoryPostProcessor 改 BeanDefinition，BeanPostProcessor 改 Bean 实例，单例预实例化放在最后。Boot 的自动配置就是在 BeanFactoryPostProcessor 阶段把自动配置类注册进容器；只有刷新中途失败时，异常分支才会销毁已创建的单例，并不存在「销毁旧 BeanFactory」这一步。

## 配置清单

启动日志、Banner、退出钩子这些开关都在这张表里；扩展点本身不是配置项，它们的写法放在下面的示例里。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `spring.main.banner-mode` | console | 控制启动 Banner 输出 | 结构化日志场景建议改 off |
| `spring.main.log-startup-info` | true | 是否打印启动摘要日志 | 排查启动问题时可临时关闭 |
| `spring.main.register-shutdown-hook` | true | 是否注册 JVM 关闭钩子 | 注册后容器关闭时会走销毁回调 |
| `spring.main.web-application-type` | 无（自动推断） | 强制指定 SERVLET/REACTIVE/NONE | 普通库项目用它关掉 Web 环境 |
| `spring.main.lazy-initialization` | false | 是否把所有 Bean 延迟到首次使用 | 注意会影响 refresh 末尾的单例预实例化 |
| `spring.main.allow-bean-definition-overriding` | false | 是否允许同名 BeanDefinition 覆盖 | 自动配置与自定义 Bean 冲突时相关 |
| `@SpringBootApplication` | 无 | 组合注解，开启自动配置与组件扫描 | 放在主类上，main 方法由它驱动启动 |
| `@EventListener` | 无 | 声明事件监听方法 | 监听 ContextRefreshedEvent 可在启动后执行 |
| `spring.main.sources` | 无 | 启动时补充配置源 | 等价于给 SpringApplication.run 传 sources 参数 |
| `spring.banner.location` | classpath:banner.txt | 自定义启动 Banner 的文件位置 | 文件不存在时静默跳过，不报错 |
| `spring.main.keep-alive` | false | 没有非守护线程时保持进程存活 | 常驻任务场景配合 shutdown hook 使用 |

## 用法与示例

### 自定义 BeanFactoryPostProcessor：在创建 Bean 前改定义

这个扩展点跑在单例实例化之前，适合批量改 BeanDefinition，比如给某类 Bean 统一改作用域。

```java
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.beans.factory.config.ConfigurableListableBeanFactory;
import org.springframework.stereotype.Component;

@Component
public class ScopeOverridePostProcessor implements BeanFactoryPostProcessor {

    @Override
    public void postProcessBeanFactory(ConfigurableListableBeanFactory beanFactory) {
        // 此时所有 BeanDefinition 已加载但还没有 Bean 实例，改定义最安全
        for (String name : beanFactory.getBeanDefinitionNames()) {
            // 示例：把指定前缀的 Bean 强制改成 prototype，避免共享有状态对象
            if (name.startsWith("task")) {
                beanFactory.getBeanDefinition(name).setScope("prototype");
            }
        }
    }
}
```

### 启动完成后执行任务：ApplicationRunner 与事件监听

refresh 末尾会发布 ContextRefreshedEvent，此时所有单例已就绪，适合做预热、缓存加载这类一次性任务。

```java
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.event.ContextRefreshedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
public class WarmUpRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(WarmUpRunner.class);

    @Override
    public void run(ApplicationArguments args) {
        // run 在 refresh 完成、所有单例就绪之后执行，适合加载本地缓存
        log.info("启动任务执行，参数 {}", args.getSourceArgs().length);
    }

    @EventListener(ContextRefreshedEvent.class)
    public void onRefreshed() {
        // 事件监听同样发生在刷新完成后，顺序比 Runner 更早，适合做轻量校验
        log.info("容器刷新完成");
    }
}
```

### ApplicationContextInitializer：在 refresh 之前介入

Initializer 在上下文准备好、refresh 尚未开始时执行，常用来注入属性源或设置激活的 profile。

```java
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.ApplicationContextInitializer;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.core.env.ConfigurableEnvironment;

@SpringBootApplication
public class Application {

    public static void main(String[] args) {
        SpringApplication app = new SpringApplication(Application.class);
        // 注册 Initializer：在 refresh 之前执行，此时 Environment 已可用但 Bean 还没创建
        app.addInitializers(new ProfileInitializer());
        app.run(args);
    }
}

class ProfileInitializer implements ApplicationContextInitializer<ConfigurableApplicationContext> {

    @Override
    public void initialize(ConfigurableApplicationContext context) {
        ConfigurableEnvironment env = context.getEnvironment();
        // 例如按环境变量追加一个默认 profile，避免每个环境的配置文件重复写
        env.addActiveProfile("bootstrap");
    }
}
```

### 用 yaml 控制启动行为

启动阶段的行为大多能通过 `spring.main.*` 调整，改完重启就能观察日志与钩子差异。

```yaml
spring:
  main:
    banner-mode: off              # 默认 console；容器化部署时关掉 Banner，日志更干净
    register-shutdown-hook: true  # 默认 true；注册 JVM 钩子，停机时才会执行 Bean 的销毁回调
    log-startup-info: true        # 默认 true；启动摘要包含激活 profile 与自动配置统计
```

## 底层它是干嘛的

refresh 的主线是先把上下文状态准备好，再拿到底层 BeanFactory 并设置类加载器、属性源、后置处理器这些基础组件。随后执行 BeanFactoryPostProcessor，让自动配置和自定义处理器有机会改 BeanDefinition；注册 BeanPostProcessor，为后面的 Bean 实例增强做准备。接着初始化国际化消息源、事件广播器并注册监听器，onRefresh 留给子类做容器相关初始化（Servlet 容器在这里创建内嵌 Web 服务器），再预实例化所有非延迟单例，最后 finishRefresh 发布 ContextRefreshedEvent 并清理公共缓存。职责可以概括成三件事：装配元数据、创建实例、发布事件；业务逻辑不该塞进这个流程，只该挂在它提供的扩展点上。异常分支里 destroyBeans 会销毁本轮已创建的单例再抛出异常，正常路径没有「销毁旧 BeanFactory」这回事。

## 追问与加分点

- **refresh() 里最关键的三个扩展点？** BeanFactoryPostProcessor 改定义、BeanPostProcessor 改实例、ApplicationListener 响应事件；三者分别对应「定义期、实例期、完成期」。
- **BeanFactoryPostProcessor 和 BeanPostProcessor 执行时机差在哪？** 前者在所有单例实例化之前，只能操作 BeanDefinition；后者在 Bean 实例化过程中，能拿到并替换 Bean 实例。
- **ContextRefreshedEvent 能用来做什么？** 所有单例就绪后触发，适合缓存预热、启动校验；注意可能被多次触发，监听方法要幂等。
- **Boot 的自动配置在 refresh 的哪一步？** 通过 BeanFactoryPostProcessor 完成：自动配置类先被解析成 BeanDefinition 注册进容器，再随单例预实例化一起创建。
- **refresh 失败会怎样？** 已创建的单例按登记顺序销毁并释放资源，然后抛出异常；所以初始化逻辑要可回滚，别做不可撤销的外部副作用。
- **启动失败怎么定位？** 先看 ConditionEvaluationReport：开启 debug 后能看到每个自动配置类命中或跳过的原因；再看 FailureAnalyzer 输出的专属报错块，它会把「哪个 Bean、哪个属性、建议怎么改」直接列出来，比堆栈更好读。

## 别踩的坑

- **监听 ContextRefreshedEvent 时 Bean 还没完全就绪**：现象是监听方法里取某些 Bean 报错或拿到半成品。原因是事件在单例预实例化之后才发布，但监听器本身也是 Bean，注册顺序会带来差异；修法是改用 ApplicationRunner，或把依赖声明为构造器注入，让顺序由容器保证。
- **在 BeanFactoryPostProcessor 里 getBean**：现象是提前实例化导致 BeanPostProcessor 没生效。原因是在定义期就把 Bean 创建出来，跳过了后续的增强步骤；修法是只改 BeanDefinition，需要实例的地方改用 BeanPostProcessor 或 Runner。
- **启动任务重复执行**：现象是多实例部署时预热跑了好几遍。原因是 ApplicationRunner 在每个实例上都会执行；修法是改用分布式锁或一次性的初始化表，不要假设单实例。
- **关掉 shutdown hook 后资源不释放**：现象是停机后连接池、临时文件没清理。原因是 `spring.main.register-shutdown-hook=false` 让容器收不到关闭信号；修法是保持默认 true，容器化环境确保 SIGTERM 正常传递。
- **同名 Bean 注册失败**：现象是启动失败，顶层 `BeanDefinitionOverrideException`，消息以 `Invalid bean definition with name 'x' defined in ...` 开头，根因是 `Cannot register bean definition ... There is already [...] bound`。原因是 Boot 2.1 起同名 Bean 默认不允许覆盖；修法是先排查重复定义（自动配置排除、扫描范围），迁移期才临时打开 `spring.main.allow-bean-definition-overriding`。