---
id: spring-ioc-di
topic: spring-core
title: IoC 与 DI：容器到底帮你做了什么
level: 入门
readingMinutes: 7
summary: 从容器接管对象创建讲起，说清 IoC 与 DI 的关系、三种注入方式的差别，以及一次依赖注入在容器里怎么发生。
tags: [IoC, DI, 构造器注入, BeanDefinition]
sources:
  - https://docs.spring.io/spring-framework/reference/core/beans/introduction.html
  - https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html
  - https://docs.spring.io/spring-framework/reference/core/beans/beanfactory.html
related:
  - project/project-skeleton
  - interview/interview-ioc-bean-lifecycle
  - spring-core/spring-bean-lifecycle
---

## 一句话答案

IoC 是「对象的创建和依赖关系交给容器管，而不是对象自己 new」的设计原则；DI 是实现这个原则的手段：容器在创建 Bean 时把依赖传进去。Spring 的 BeanFactory 是最底层的 IoC 容器，ApplicationContext 在它之上加了事件、国际化、资源加载等企业级能力，Spring Boot 再用组件扫描把业务类登记成 BeanDefinition。日常开发优先用构造器注入：依赖在构造时就齐了，字段能做 final，单测直接 new 加假实现就能跑。

## 展开讲

本文引用的 Spring Framework 参考文档为 latest 页面，语义已按 Framework 6.2 基线核对。

### 1. 控制反转反转了谁

传统写法里 `OrderService` 自己 `new EmailNotifier()`，它同时知道「我要做什么」和「用哪个实现」。反转之后，`OrderService` 只声明依赖的接口，具体实现由容器在启动时装配。控制权从业务类转移到容器，这就是 IoC；容器把依赖「推」给你，而不是你主动「拉」依赖，这个动作叫 DI。所以两者不是并列关系：IoC 是目标，DI 是手段，事件监听、模板方法、回调也能实现 IoC，只是 DI 最常用。

一个经常被忽略的点是：反转之后业务类仍然要「拿到」依赖，只是拿的方式从 `new` 变成了容器注入，依赖关系被声明在构造器、setter 或字段上，而不再散落在方法体里。

### 2. 两个容器接口与实例化时机

`BeanFactory` 提供最基础的 getBean、作用域和生命周期回调；`ApplicationContext` 继承它，并额外提供国际化、事件发布、资源加载、环境抽象等能力。更值得记住的是实例化时机的差异：ApplicationContext 启动时会预实例化所有非懒加载的单例 Bean，配置错误尽早暴露，这是文档明确承诺的；BeanFactory 接口本身不承诺实例化时机，实际使用 `DefaultListableBeanFactory` 且没有预实例化（未调用 `preInstantiateSingletons`）时，Bean 会在第一次 getBean 时才创建——这是实现行为，不是文档承诺。

这也解释了为什么 Spring Boot 启动阶段能看到大量构造器和 `@PostConstruct` 的输出：refresh 的 `finishBeanFactoryInitialization` 就在做这件事，完整十二步见 `spring-container-refresh`。

### 3. 三种注入方式的取舍

| 方式 | 依赖何时到位 | 字段能否 final | 单测成本 | 适合的场景 |
| --- | --- | --- | --- | --- |
| 构造器注入 | 实例化时一次性给齐 | 能 | 直接 new + 传参 | 必需依赖（默认首选） |
| Setter 注入 | 实例化后补依赖 | 不能 | 调 setter 或反射 | 可选依赖、运行期可替换 |
| 字段注入 | 反射直接写字段 | 不能 | 必须反射或起容器 | 快速演示，业务代码不建议 |

Spring 里对应的过程是 BeanDefinition 注册，以及在创建 Bean 时由 `DefaultListableBeanFactory` 解析依赖并完成注入；业务类本身不需要感知容器。

### 4. 一次注入在容器里怎么发生

1. **登记定义**：组件扫描时 `ClassPathBeanDefinitionScanner` 把 `@Component` 系列类注册成 BeanDefinition，`@Bean` 方法在配置类解析时登记。
2. **创建实例**：refresh 末尾 `preInstantiateSingletons` 遍历非懒加载单例，逐个 `getBean` → `createBean` → `doCreateBean`。
3. **选构造器**：`ConstructorResolver` 用 `SmartInstantiationAwareBeanPostProcessor.determineCandidateConstructors` 选构造器；只有一个构造器时不再需要 `@Autowired`。
4. **属性填充**：实例化完成后 `populateBean`，`AutowiredAnnotationBeanPostProcessor` 处理带 `@Autowired` 的字段和 setter，`@Value` 走内嵌值解析器。
5. **候选消歧**：按类型找到多个候选时，依次看 `@Primary`、`@Priority`、参数名与 Bean 名称是否匹配，都不行就抛 `NoUniqueBeanDefinitionException`。

### 5. 和 Spring Boot、项目代码的关系

`@SpringBootApplication` 是 `@SpringBootConfiguration`、`@EnableAutoConfiguration`、`@ComponentScan` 的组合，组件扫描的包边界决定了哪些类会被登记成 Bean。项目里 controller、service、repository 之所以能互相注入，靠的就是同一套扫描与装配流程（落点见 `project/project-skeleton`）；理解这条链，排查「某个 Bean 为什么没注册」「为什么注入了两个候选」才有方向。

下面的纯 Java 代码去掉了 Spring 依赖，只保留容器做的两件事：登记实现、按类型取出依赖并注入。

```java
import java.util.HashMap;
import java.util.Map;

public class MiniContainer {
    interface Notifier {
        void send(String message);
    }

    static class EmailNotifier implements Notifier {
        public void send(String message) {
            System.out.println("[email] " + message);
        }
    }

    static class OrderService {
        // final 字段：依赖在构造时一次性给齐，之后不可变
        private final Notifier notifier;

        OrderService(Notifier notifier) {
            this.notifier = notifier;
        }

        void placeOrder() {
            notifier.send("order created");
        }
    }

    public static void main(String[] args) {
        // 对应 BeanDefinition 登记 + 单例缓存
        Map<Class<?>, Object> beans = new HashMap<>();
        beans.put(Notifier.class, new EmailNotifier());
        // 对应容器按类型解析依赖并注入
        beans.put(OrderService.class, new OrderService((Notifier) beans.get(Notifier.class)));
        ((OrderService) beans.get(OrderService.class)).placeOrder();
    }
}
```

## 追问与加分点

- **只有一个构造器还要写 @Autowired 吗**：从 Spring Framework 4.3 起不需要，容器会隐式使用唯一的构造器；存在多个构造器时才需要标注其中一个。
- **@Autowired 按类型有多个候选怎么办**：先看 `@Primary`，再看 `@Priority`，然后尝试用字段名/参数名匹配 Bean 名称，最后才抛 `NoUniqueBeanDefinitionException`；名字匹配依赖编译参数 `-parameters`，所以显式 `@Qualifier` 更稳。
- **字段注入为什么不推荐**：依赖对构造过程不可见，对象可能处于半初始化状态；单测要靠反射注入；它还掩盖了「这个类依赖太多」的设计问题。
- **BeanFactory 和 FactoryBean 是两回事**：前者是容器本身，后者是一个能生产对象的特殊 Bean，`getBean("&name")` 拿到的才是 FactoryBean 本身。
- **DI 不等于 IoC**：IoC 还可以靠模板方法、回调、事件等实现，DI 只是其中最常用的一种。
- **构造器注入和 AOP 代理怎么配合**：容器会先创建并代理好依赖，再把代理对象作为构造参数传入；所以构造器注入的依赖在调用时是带增强的代理，只有「自己 new 出来的对象」才没有增强。

## 别踩的坑

- **自己 new 出来的对象不归容器管**：现象是里面的 `@Autowired` 不生效、`@Transactional`/`@Async` 也不套代理；原因是对象没经过 Bean 创建流程；修法是交给容器创建，需要手动取对象时用 `ApplicationContext#getBean` 或 `ObjectProvider`。
- **构造器注入写出循环依赖，启动直接失败**：现象是 `BeanCurrentlyInCreationException`；原因是构造器必须拿到对方的完整实例才能返回；修法是拆依赖、改 setter/字段、或对其中一边加 `@Lazy`（机制见 `spring-circular-dependency`）。
- **用 `@Autowired(required = false)` 掩盖「依赖可能不存在」**：现象是启动正常、运行到调用处才空指针；原因是缺依赖被静默放过；修法是让必需依赖保持默认 required，用 `ObjectProvider` 表达可选依赖。
- **非法字段注入量越来越大**：现象是一个类注了十几个依赖、单测无法快速构造；原因是字段注入让新增依赖没有成本；修法是看到构造器参数变长就拆分为多个职责更窄的类。
- **@Qualifier 名称写错或漏写**：现象是 `NoUniqueBeanDefinitionException` 或注入到错误的实现；原因是按类型匹配到多个候选、名称匹配又没命中；修法是用 `@Qualifier` 显式指定 Bean 名称并保留 `-parameters` 编译参数。