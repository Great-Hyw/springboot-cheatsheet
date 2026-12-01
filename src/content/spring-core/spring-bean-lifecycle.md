---
id: spring-bean-lifecycle
topic: spring-core
title: Bean 生命周期：从实例化到销毁
level: 进阶
readingMinutes: 9
summary: 按容器真实调用顺序串起实例化、属性填充、Aware、后置处理器、初始化和销毁，并说明 prototype 的回收边界。
tags: [Bean 生命周期, BeanPostProcessor, 作用域]
sources:
  - https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html
  - https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/postconstruct-and-predestroy-annotations.html
  - https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html
related:
  - project/project-lifecycle
  - interview/interview-ioc-bean-lifecycle
  - spring-core/spring-container-refresh
---

## 一句话答案

单例 Bean 的完整生命周期由容器驱动：实例化、属性填充、Aware 回调、BeanPostProcessor 前置处理、初始化方法、BeanPostProcessor 后置处理、使用，最后在容器关闭时销毁。销毁这一半只对容器管理的单例成立；prototype 交给调用方后容器不再持有引用，配置的销毁回调不会执行。源码入口是 `AbstractAutowireCapableBeanFactory#doCreateBean`，它把创建、填充、初始化、登记销毁四件事串在一条调用链上。

## 展开讲

本文引用的 Spring Framework 参考文档为 latest 页面，语义已按 Framework 6.2 基线核对。

### 1. 先看调用链，再记步骤

创建一个单例 Bean 时，`AbstractAutowireCapableBeanFactory#doCreateBean` 依次做四件事：

1. `createBeanInstance`：反射调用构造器或 `@Bean` 工厂方法，对象出现，但依赖字段还是空的。
2. `populateBean`：处理 `@Autowired`、`@Resource`、`@Value` 等注入，把依赖写进去。
3. `initializeBean`：`invokeAwareMethods` → `applyBeanPostProcessorsBeforeInitialization` → `invokeInitMethods` → `applyBeanPostProcessorsAfterInitialization`。
4. `registerDisposableBeanIfNecessary`：只有存在销毁回调（`@PreDestroy`、`DisposableBean`、destroy-method）才登记 `DisposableBeanAdapter`，否则容器关闭时不会为它做任何事。

记住这四个方法名，比背八个中文名词更能定位问题：启动报错时堆栈里通常就停在其中某一步。

### 2. 按调用顺序过一遍

1. **实例化**：调用构造器或 `@Bean` 工厂方法，对象已经存在，但依赖字段还是空的。
2. **属性填充**：处理 `@Autowired`、`@Value` 等注入，把依赖写进对象。
3. **Aware 回调**：`BeanNameAware`、`BeanClassLoaderAware`、`BeanFactoryAware` 由 BeanFactory 直接回调；`ApplicationContextAware`、`EnvironmentAware` 等由 `ApplicationContextAwareProcessor` 在初始化前回调。文档明确说 BeanNameAware 的回调发生在普通属性填充之后、初始化回调之前。
4. **BeanPostProcessor 前置处理**：调用 `postProcessBeforeInitialization`。
5. **初始化**：同一个 Bean 配了多种初始化机制时，顺序固定为 `@PostConstruct`、`InitializingBean#afterPropertiesSet`、自定义 init-method（XML 的 init-method 或 `@Bean(initMethod = ...)`）。
6. **BeanPostProcessor 后置处理**：调用 `postProcessAfterInitialization`。AOP 自动代理通常在这一步把目标对象包成代理，所以之后从容器拿到的、注入给别人的都是代理对象。
7. **使用**：Bean 可以被业务代码调用。
8. **销毁**：容器关闭时，`@PreDestroy`、`DisposableBean#destroy`、自定义 destroy-method 依次执行。

### 3. @PostConstruct 与销毁阶段的细节

`@PostConstruct` 由 `CommonAnnotationBeanPostProcessor`（父类 `InitDestroyAnnotationBeanPostProcessor`）处理，本质仍是一个 BeanPostProcessor。JDK 11 移除了 `javax.annotation`，Spring Boot 3 用的是 `jakarta.annotation`。文档还提醒，`@PostConstruct` 和一般初始化方法都在容器的单例创建锁内执行，Bean 只有在 `@PostConstruct` 返回后才算完全初始化、才能发布给其他 Bean。由此带来的工程推断是：这里适合校验配置和准备数据结构，不适合发起远程调用或等待别的 Bean，否则会拖慢启动、放大启动期的串行等待；「死锁」是推断出来的风险，文档本身并没有这样承诺。

销毁阶段的顺序和创建相反：容器关闭时 `DefaultSingletonBeanRegistry#destroySingletons` 处理缓存中的单例，`registerDependentBean` 记录过依赖关系的，会先销毁依赖者、再销毁被依赖者，这是实现细节；文档承诺的是「容器管理的单例在关闭阶段会收到销毁回调」，不承诺精确的全局顺序。`@PreDestroy` 同样由 `CommonAnnotationBeanPostProcessor` 处理。

### 4. prototype 的边界与作用域差异

文档说得很直白，Spring 不管理 prototype Bean 的完整生命周期，容器实例化、配置、装配后就把对象交给调用方，不再保留记录。初始化回调仍会执行，但配置的销毁回调不会被调用，调用方要自己清理。单例则相反，容器在关闭阶段统一触发销毁回调，这也是「托管」和「不托管」的分水岭。`request`、`session`、`application` 这些 Web 作用域的对象由对应的作用域实现管理销毁，语义又不一样。

下面的纯 Java 代码按上面的顺序把回调串了一遍，只保留方法调用，不依赖 Spring：

```java
public class LifecycleDemo {
    interface InitializingBean {
        void afterPropertiesSet();
    }

    interface DisposableBean {
        void destroy();
    }

    interface BeanPostProcessor {
        default Object beforeInit(Object bean, String name) {
            System.out.println("4. postProcessBeforeInitialization: " + name);
            return bean;
        }

        default Object afterInit(Object bean, String name) {
            System.out.println("6. postProcessAfterInitialization: " + name);
            return bean;
        }
    }

    static class CacheClient implements InitializingBean, DisposableBean {
        private String endpoint;

        CacheClient() {
            System.out.println("1. 实例化");
        }

        void setEndpoint(String endpoint) {
            this.endpoint = endpoint;
            System.out.println("2. 属性填充: " + endpoint);
        }

        @Override
        public void afterPropertiesSet() {
            System.out.println("5. afterPropertiesSet（@PostConstruct 更早）");
        }

        @Override
        public void destroy() {
            System.out.println("8. destroy（容器关闭时）");
        }

        void use() {
            System.out.println("7. 使用: " + endpoint);
        }
    }

    public static void main(String[] args) {
        CacheClient bean = new CacheClient();
        bean.setEndpoint("redis://localhost:6379");
        System.out.println("3. Aware 回调（示例从略）");
        BeanPostProcessor processor = new BeanPostProcessor() { };
        bean = (CacheClient) processor.beforeInit(bean, "cacheClient");
        bean.afterPropertiesSet();
        bean = (CacheClient) processor.afterInit(bean, "cacheClient");
        bean.use();
        bean.destroy();
    }
}
```

### 5. 和相邻模块的关系

生命周期挂在容器 refresh 的 `finishBeanFactoryInitialization` 阶段，十二步里它排在很后面（见 `spring-container-refresh`）；AOP 代理在 `postProcessAfterInitialization` 生成（见 `spring-aop`）；事务、缓存、异步这些能力都靠同一层的代理或拦截器挂上去。项目里「启动时初始化缓存、关闭时优雅停机」通常就落在 `@PostConstruct` 与 `@PreDestroy` 上（落点见 `project/project-lifecycle`）。

## 追问与加分点

- **BeanPostProcessor 和 BeanFactoryPostProcessor 的区别**：前者处理 Bean 实例，在初始化前后插手；后者处理 BeanDefinition，在 Bean 实例化之前改定义，例如占位符解析。两者执行时机不同，别混。
- **AOP 代理为什么在 afterInitialization 生成**：代理需要目标对象已经初始化完成才安全，`AbstractAutoProxyCreator` 正是实现 BeanPostProcessor 接口，在后置处理阶段包装对象。
- **`@PostConstruct` 和 `afterPropertiesSet` 怎么选**：前者是 Jakarta 标准注解，不耦合 Spring；后者是 Spring 接口。两者共存时不是二选一，而是按顺序都执行。
- **Aware 回调有哪些**：`BeanNameAware`、`BeanFactoryAware`、`ApplicationContextAware`、`EnvironmentAware`、`ResourceLoaderAware` 等；越贴近容器的回调越早，业务代码里尽量少用，它意味着和容器绑死。
- **销毁顺序能不能控制**：可以给实现 `DisposableBean` 的 Bean 加 `@DependsOn` 或用 `SmartLifecycle` 控制启停阶段，但不要依赖全局销毁顺序做数据一致性。
- **单例默认预实例化**：非懒加载单例在容器 refresh 阶段就创建，问题尽早暴露；`@Lazy` 或 `lazy-init` 才会推迟到第一次使用。

## 别踩的坑

- **`@PostConstruct` 里调用另一个还没初始化完的 Bean**：现象是偶尔拿到半成品、启动偶发失败；原因是 Bean 还未完全初始化就被引用；修法是初始化方法只做自身状态准备，跨 Bean 的依赖用 `SmartInitializingSingleton` 或 `ApplicationReadyEvent`。
- **以为 `@PreDestroy` 一定执行**：现象是进程退出时连接没关；原因是 kill -9、断电、手动 new、prototype 都不触发销毁回调；修法是靠容器关闭流程和 shutdown hook，必要时用 `SmartLifecycle` 兜底。
- **BeanPostProcessor 依赖普通业务 Bean**：现象是启动日志出现「not eligible for getting processed by all BeanPostProcessors」警告；原因是后置处理器创建得很早，被它依赖的 Bean 会错过后续后置处理；修法是让后置处理器只用 `ObjectProvider` 延迟取依赖。
- **把耗时远程调用塞进 init-method**：现象是启动变慢、依赖的服务不可用时整个应用起不来；原因是初始化在单例创建锁内串行执行；修法是改成启动后异步预热或健康检查。
- **单例里直接注入 prototype Bean**：现象是每次调用拿到的都是同一个实例；原因是单例只创建一次、注入只发生一次；修法是用 `ObjectProvider`、`@Lookup` 或 scoped proxy（`@RequestScope` 的代理模式）。