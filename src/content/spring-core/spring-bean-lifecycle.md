---
id: spring-bean-lifecycle
topic: spring-core
title: Bean 生命周期：从实例化到销毁
level: 进阶
readingMinutes: 8
summary: 按容器真实调用顺序串起实例化、属性填充、Aware、后置处理、初始化与销毁，说清 prototype 的回收边界。
tags: [Bean 生命周期, BeanPostProcessor, 作用域, 销毁回调]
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

单例 Bean 的一生由容器驱动：实例化、属性填充、Aware 回调、BeanPostProcessor 前置处理、初始化、后置处理，然后交给业务使用，容器关闭时再走销毁回调。`@PostConstruct` 和 `@PreDestroy` 是最常用的两个回调点，InitializingBean 和 DisposableBean 是它们的接口版。销毁只对容器管理的单例成立，prototype 交出去后容器不再持有引用，配置的销毁方法不会执行。

## 配置清单

回调、作用域和延迟初始化都在这张表里，先确认 Bean 由谁管理，再决定用哪个回调。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `@PostConstruct` | 无 | 属性填充完成后执行一次初始化逻辑 | 由 CommonAnnotationBeanPostProcessor 调用 |
| `@PreDestroy` | 无 | 容器销毁单例前执行清理 | prototype 作用域下不会触发 |
| `@Bean(destroyMethod = "")` | 空（按方法名推断） | 显式关闭销毁方法的自动推断 | 第三方类有 close/shutdown 但不想调用时置空 |
| `spring.main.register-shutdown-hook` | true | 容器关闭时触发所有单例的销毁回调 | 设为 false 后 JVM 停机不会触发容器关闭，只有手动 close 才走销毁 |
| `@Bean(initMethod/destroyMethod)` | 空（不指定方法） | 给 `@Bean` 指定初始化与销毁方法 | 适合第三方类，不侵入源码 |
| `@Scope("prototype")` | singleton | 指定 Bean 作用域 | 每次获取都新建，容器不负责销毁 |
| `@Lazy` | true（注解默认值） | 延迟到第一次使用时再创建 | 可缓解启动期依赖与循环依赖 |
| `spring.main.lazy-initialization` | false | 全局延迟初始化所有 Bean | 启动变快，但配置错误会延后暴露 |
| `@DependsOn` | 无 | 强制先创建指定 Bean | 只保证创建顺序，不保证销毁顺序 |

## 用法与示例

### 初始化与销毁回调的三种写法

同一个 Bean 可以同时用注解、接口、`@Bean` 属性三种方式挂回调，知道它们的执行顺序就能避免重复初始化。

```java
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.stereotype.Component;

@Component
public class ReportCache implements InitializingBean, DisposableBean {

    @PostConstruct
    public void warmUp() {
        // 此时属性已填充完，适合做预热：把热点报表提前加载进本地缓存
    }

    @Override
    public void afterPropertiesSet() {
        // 接口回调和 @PostConstruct 都会执行，@PostConstruct 先、接口方法后
    }

    @PreDestroy
    public void flush() {
        // 容器关闭时把脏数据刷盘；prototype 作用域下这个方法不会被调用
    }

    @Override
    public void destroy() {
        // DisposableBean 的销毁回调，适合释放连接池、线程池这类外部资源
    }
}
```

### 自定义 BeanPostProcessor：统计 Bean 初始化耗时

BeanPostProcessor 是容器留给框架和业务的增强入口，AOP 代理也是在它的后置处理里织进去的。

```java
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class TimingBeanPostProcessor implements BeanPostProcessor {

    private static final Logger log = LoggerFactory.getLogger(TimingBeanPostProcessor.class);
    private final Map<String, Long> startTimes = new ConcurrentHashMap<>();

    @Override
    public Object postProcessBeforeInitialization(Object bean, String beanName) {
        // 初始化方法执行前记录开始时间，用 beanName 区分不同的 Bean
        startTimes.put(beanName, System.nanoTime());
        return bean;
    }

    @Override
    public Object postProcessAfterInitialization(Object bean, String beanName) {
        Long start = startTimes.remove(beanName);
        // 初始化完成后算差值并记日志；返回原 Bean，别在这里偷换成不兼容的对象
        if (start != null) {
            log.info("{} 初始化耗时 {} ns", beanName, System.nanoTime() - start);
        }
        return bean;
    }
}
```

### @Scope 作用域与 prototype 的销毁边界

prototype 每次获取都是新对象，容器只负责创建，不登记销毁回调，资源必须由调用方自己关。

```java
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.config.ConfigurableBeanFactory;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Component;

@Component
@Scope(ConfigurableBeanFactory.SCOPE_PROTOTYPE)
// 每次注入或 getBean 都新建实例，适合有状态、用完即弃的计算对象
public class PriceCalculator {

    @PreDestroy
    public void cleanup() {
        // 这里永远不会执行：prototype 的销毁容器不管，临时资源要在调用方 finally 里关
    }
}
```

### Aware 回调：拿到容器基础设施

Aware 接口让 Bean 在初始化前拿到容器、环境、Bean 名称这类基础设施，业务代码能不用就不用。

```java
import org.springframework.beans.BeansException;
import org.springframework.context.ApplicationContext;
import org.springframework.context.ApplicationContextAware;
import org.springframework.stereotype.Component;

@Component
public class RuleRegistry implements ApplicationContextAware {

    private ApplicationContext context;

    @Override
    public void setApplicationContext(ApplicationContext context) throws BeansException {
        // Aware 回调在属性填充之后、初始化之前执行，此时容器基础设施已经就绪
        this.context = context;
    }

    public Object findRule(String name) {
        // 只有需要按名字动态取 Bean 时才用容器，普通依赖仍然走构造器注入
        return context.getBean(name);
    }
}
```

### 用 yaml 控制全局延迟初始化

全局延迟初始化会把创建时机整体后移，适合启动时间敏感的场景，排障时要记得关掉。

```yaml
spring:
  main:
    lazy-initialization: true   # 默认 false；开启后 Bean 第一次被调用才创建，启动快但错误延后暴露
    # 排障时建议改回 false，让缺依赖、循环依赖在启动阶段直接报出来
```

## 底层它是干嘛的

容器创建单例的主线在 `doCreateBean`：先反射实例化对象，再填充属性，接着回调 Aware 接口让 Bean 拿到容器基础设施，然后依次执行 BeanPostProcessor 的前置处理、初始化方法、后置处理，最后把成品放进单例池。初始化入口合并了三种来源：`@PostConstruct`、InitializingBean 的 afterPropertiesSet、`@Bean` 的 initMethod。销毁阶段在容器关闭时遍历已登记的单例，先回调 `@PreDestroy` 再调 DisposableBean.destroy，所以 prototype 从头到尾不在销毁名单里。BeanPostProcessor 是这条链上唯一能改 Bean 本身的扩展点，AOP 代理就是在后置处理里织进去的；BeanFactoryPostProcessor 更早，改的是 BeanDefinition 而不是 Bean 实例。

## 追问与加分点

- **@PostConstruct、InitializingBean、initMethod 的执行顺序？** 三种都配时，先 `@PostConstruct`，再 afterPropertiesSet，最后 initMethod；销毁顺序相反，先 `@PreDestroy`，再 destroy，最后 destroyMethod。
- **BeanPostProcessor 和 BeanFactoryPostProcessor 差别？** 前者处理已经实例化的 Bean，可以返回代理；后者在 Bean 创建之前改 BeanDefinition，此时还没有任何 Bean 实例。
- **为什么 prototype 的销毁方法不执行？** 容器只登记单例的销毁回调，prototype 创建后直接交给调用方，容器不再持有引用，也就无从调用销毁。
- **@Lazy 和 global lazy-initialization 有什么区别？** `@Lazy` 只作用于标注的 Bean 或注入点，全局开关影响所有 Bean；两者都只把创建时机后移，不改变依赖关系。
- **常用 Aware 接口有哪些？** ApplicationContextAware、BeanNameAware、BeanFactoryAware、EnvironmentAware 等，用来让 Bean 拿到容器基础设施，能用注入解决就别实现 Aware。
- **Aware 回调和 BeanPostProcessor 谁先执行？** Aware 在前，BPP 的前置处理在后：容器要先让 Bean 拿到基础设施，再交给增强器处理。
- **destroyMethod 怎么识别第三方类的 close/shutdown？** `@Bean(destroyMethod = "close")` 显式指定最稳；Spring 也能推断 close、shutdown 这类常见方法名，但推断不到就要手写。
- **单例池里的 Bean 什么时候被移除？** 容器关闭时统一销毁并清理单例池；运行期只有调用 `ConfigurableBeanFactory.destroySingleton`、销毁自定义作用域或刷新容器才会移除，removeBeanDefinition 只删定义、不动已经创建的单例。
- **Bean 初始化失败会怎样？** 当前 Bean 创建失败会中断 refresh，已创建的单例按登记顺序走销毁回调，所以初始化里别做不可回滚的外部副作用。

## 别踩的坑

- **@PostConstruct 不执行**：现象是初始化逻辑没跑，Bean 看起来却正常。原因常见于对象是自己 new 的、没被容器管理，或误以为 prototype 的初始化回调不会被调用；修法是确认类在扫描范围内、实例从容器获取。
- **容器关闭时 destroy 没触发**：现象是连接池没关、临时文件残留。原因是 prototype 的销毁回调容器不管，或者进程被强杀没走正常关闭；修法是 prototype 自己实现资源清理，单例确保注册了 shutdown hook 并正常停机。
- **BeanPostProcessor 返回了不兼容的对象**：现象是某个 Bean 突然变成代理，注入时报类型不匹配。原因是在后置处理里返回了包装对象，而调用方按原始类型注入；修法是只在确实需要增强时返回代理，并保证代理类型兼容。
- **@Bean 的 initMethod 写错**：现象是启动报找不到初始化方法。原因是 initMethod 写的是方法名、拼写或参数签名对不上；修法是核对方法名与签名，初始化方法保持无参。
- **初始化方法抛异常导致启动失败**：现象是应用起不来，顶层是 `BeanCreationException`，消息含 `Invocation of init method failed; nested exception is ...`，根因在 nested 里（`@PostConstruct`、afterPropertiesSet 或 initMethod 抛出的原始异常）。原因是初始化逻辑没处理可预期的失败；修法是让初始化只做本地校验，外部调用失败时记日志并降级，或挪到 ApplicationRunner。
- **销毁方法抛异常不阻止关闭**：现象是停机日志里出现 WARN 但进程正常退出。原因是容器销毁阶段捕获并记录销毁异常（如 `Destruction of bean with name '...' threw an exception`），不会中断关闭流程；修法是修掉销毁逻辑本身，别依赖异常来发现资源泄漏。