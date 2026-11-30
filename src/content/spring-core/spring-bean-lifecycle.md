---
id: spring-bean-lifecycle
topic: spring-core
title: Bean 生命周期：从实例化到销毁
level: 进阶
readingMinutes: 7
summary: 按容器真实调用顺序串起实例化、属性填充、Aware、后置处理器、初始化和销毁，并说明 prototype 的回收边界。
tags: [Bean 生命周期, BeanPostProcessor, 作用域]
sources:
  - https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html
  - https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/postconstruct-and-predestroy-annotations.html
  - https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html
---

## 一句话答案

单例 Bean 的完整生命周期由容器驱动：实例化、属性填充、Aware 回调、BeanPostProcessor 前置处理、初始化方法、BeanPostProcessor 后置处理、使用，最后在容器关闭时销毁。销毁这一半只对容器管理的单例成立；prototype 交给调用方后容器不再持有引用，配置的销毁回调不会执行。

## 展开讲

本文引用的 Spring Framework 参考文档为 latest 页面，语义已按 Framework 6.2 基线核对。

按调用顺序过一遍容器创建一个单例 Bean 的关键节点，记住「谁在什么时候回调」比背名词有用。

1. **实例化**：调用构造器或 `@Bean` 工厂方法，对象已经存在，但依赖字段还是空的。
2. **属性填充**：处理 `@Autowired`、`@Value` 等注入，把依赖写进对象。
3. **Aware 回调**：`BeanNameAware`、`BeanClassLoaderAware`、`BeanFactoryAware` 由 BeanFactory 直接回调；`ApplicationContextAware`、`EnvironmentAware` 等由 `ApplicationContextAwareProcessor` 在初始化前回调。文档明确说 BeanNameAware 的回调发生在普通属性填充之后、初始化回调之前。
4. **BeanPostProcessor 前置处理**：调用 `postProcessBeforeInitialization`。
5. **初始化**：同一个 Bean 配了多种初始化机制时，顺序固定为 `@PostConstruct`、`InitializingBean#afterPropertiesSet`、自定义 init-method（XML 的 init-method 或 `@Bean(initMethod = ...)`）。
6. **BeanPostProcessor 后置处理**：调用 `postProcessAfterInitialization`。AOP 自动代理通常在这一步把目标对象包成代理，所以之后从容器拿到的、注入给别人的都是代理对象。
7. **使用**：Bean 可以被业务代码调用。
8. **销毁**：容器关闭时，销毁顺序与初始化对应，`@PreDestroy`、`DisposableBean#destroy`、自定义 destroy-method 依次执行。

`@PostConstruct` 值得单独说：它由 `CommonAnnotationBeanPostProcessor` 处理，本质仍是一个 BeanPostProcessor。JDK 11 移除了 `javax.annotation`，Spring Boot 3 用的是 `jakarta.annotation`。文档还提醒，`@PostConstruct` 和一般初始化方法都在容器的单例创建锁内执行，Bean 只有在 `@PostConstruct` 返回后才算完全初始化、才能发布给其他 Bean。由此带来的工程推断是：这里适合校验配置和准备数据结构，不适合发起远程调用或等待别的 Bean，否则会拖慢启动、放大启动期的串行等待；「死锁」是推断出来的风险，文档本身并没有这样承诺。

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

**prototype 的边界**：文档说得很直白，Spring 不管理 prototype Bean 的完整生命周期，容器实例化、配置、装配后就把对象交给调用方，不再保留记录。初始化回调仍会执行，但配置的销毁回调不会被调用，调用方要自己清理。单例则相反，容器在关闭阶段统一触发销毁回调，这也是「托管」和「不托管」的分水岭。

## 追问与加分点

- **BeanPostProcessor 和 BeanFactoryPostProcessor 的区别**：前者处理 Bean 实例，在初始化前后插手；后者处理 BeanDefinition，在 Bean 实例化之前改定义，例如占位符解析。两者执行时机不同，别混。
- **AOP 代理为什么在 afterInitialization 生成**：代理需要目标对象已经初始化完成才安全，`AbstractAutoProxyCreator` 正是实现 BeanPostProcessor 接口，在后置处理阶段包装对象。
- **`@PostConstruct` 和 `afterPropertiesSet` 怎么选**：前者是 Jakarta 标准注解，不耦合 Spring；后者是 Spring 接口。两者共存时不是二选一，而是按顺序都执行。
- **单例默认预实例化**：非懒加载单例在容器 refresh 阶段就创建，问题尽早暴露；`@Lazy` 或 `lazy-init` 才会推迟到第一次使用。

## 别踩的坑

- 在 `@PostConstruct` 里调用另一个还没初始化完的 Bean，可能拿到半成品，还会在启动期形成串行等待（死锁属于工程推断，文档只承诺「返回后才算完全初始化」）；初始化方法只做自身状态准备。
- 以为 `@PreDestroy` 一定执行：kill -9、断电、手动 new、prototype 都不会触发；优雅停机要靠容器关闭流程和 shutdown hook。
- 让 BeanPostProcessor 依赖普通业务 Bean，启动时可能看到「not eligible for getting processed by all BeanPostProcessors」警告，因为后置处理器创建得很早，被它依赖的 Bean 会错过后续的后置处理。
- 把耗时远程调用塞进 init-method，启动变慢，失败还会连带容器启动失败。
- 单例里直接注入 prototype Bean，单例只创建一次，prototype 不会每次调用都新建；需要 `ObjectProvider`、`@Lookup` 或 scoped proxy 才能拿到新实例。