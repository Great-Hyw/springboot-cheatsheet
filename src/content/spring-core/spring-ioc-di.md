---
id: spring-ioc-di
topic: spring-core
title: IoC 与 DI：容器到底帮你做了什么
level: 入门
readingMinutes: 7
summary: 从容器接管对象创建讲起，说清 IoC 与 DI 的关系、三种注入方式与推荐理由。
tags: [IoC, DI, 构造器注入, BeanDefinition]
sources:
  - https://docs.spring.io/spring-framework/reference/core/beans/introduction.html
  - https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html
  - https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired-qualifiers.html
related:
  - project/project-skeleton
  - interview/interview-ioc-bean-lifecycle
  - spring-core/spring-bean-lifecycle
---

## 一句话答案

IoC 是把「谁创建对象、谁装配依赖」的决定权从业务代码交给容器；DI 是容器实现这件事的手段，它在创建 Bean 时把依赖作为构造参数或属性传进去。Spring 先用 BeanDefinition 描述每个 Bean，再由 BeanFactory 负责创建和装配，ApplicationContext 在 BeanFactory 之上补了事件、国际化、资源加载等企业能力。日常开发优先构造器注入：依赖一次给全，字段能做 final，单测不用启动容器。

## 配置清单

这一张表覆盖声明 Bean、选择 Bean 和调整容器行为三类配置，日常注入问题基本都能在这里找到对应开关。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `@Component` | 无 | 把当前类登记为组件，由包扫描发现 | 自己写的业务类优先用它 |
| `@Bean` | 无 | 在配置类里声明方法级 Bean | 第三方类加不了注解时用 |
| `@Autowired(required)` | true | 按类型注入依赖，`required=false` 表示找不到时允许为 null | 只有一个构造器时可以省略 |
| `@Qualifier` | 无 | 同类型多个 Bean 中按名称或限定符选一个 | 优先级高于 `@Primary` |
| `@Primary` | 无 | 同类型多个候选时优先选中 | 给默认实现加，避免每个注入点都写 `@Qualifier` |
| `@ComponentScan(basePackages)` | 当前配置类所在包及其子包 | 指定组件扫描根路径 | Boot 启动类放在根包就不用改 |
| `@Configuration(proxyBeanMethods)` | true | 配置类是否生成 CGLIB 代理以保证 `@Bean` 方法是单例 | 设 false 减少启动开销，但方法间直接调用不再走代理 |
| `spring.main.allow-bean-definition-overriding` | false | 是否允许同名 BeanDefinition 覆盖 | Boot 2.1 起默认关闭，冲突会直接报错 |
| `spring.main.lazy-initialization` | false | 是否延迟初始化所有 Bean | 排障时保持关闭，让依赖问题在启动期暴露 |

## 用法与示例

### 构造器注入：把依赖写成 final 字段

构造器注入是最推荐的写法，依赖在对象创建时一次到位，字段能声明成 final，对象从创建完成那刻起就是可用状态。另外两种是 setter 注入和字段注入，写起来省事，但依赖藏在字段里、对象可能短暂处于半初始化状态。

```java
import org.springframework.stereotype.Service;

@Service
public class OrderService {

    private final PaymentClient paymentClient;
    // final 表示依赖在构造时固定下来，运行期不会被偷偷替换，线程安全也更好保证
    private final OrderRepository orderRepository;

    // 类里只有一个构造器时 @Autowired 可以省略，Spring 4.3 起会自动识别
    public OrderService(PaymentClient paymentClient, OrderRepository orderRepository) {
        this.paymentClient = paymentClient;
        this.orderRepository = orderRepository;
    }

    public void place(Long orderId) {
        // 依赖全部从构造参数进入，单测直接 new OrderService(假客户端, 假仓储) 就能跑
        orderRepository.save(orderId);
        paymentClient.charge(orderId);
    }
}
```

### 用 @Component 与 @Bean 两种方式注册 Bean

自己的类加 `@Component` 交给扫描最省事；第三方类改不了源码，就在 `@Configuration` 类里用 `@Bean` 方法手工构造。

```java
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.stereotype.Component;

@Component
class SmsNotifier {
    // 业务类自己加 @Component，容器扫描到就注册，不用写配置
}

@Configuration
@ComponentScan(basePackages = "com.example.order")
// 扫描范围限定到业务包，避免把测试类、示例类也注册成 Bean
public class NotifyConfig {

    @Bean
    public SmsTemplate smsTemplate() {
        // 第三方 SDK 的类加不了注解，只能在这里 new 出来交给容器管理
        return new SmsTemplate();
    }
}
```

### 同类型多个 Bean：@Qualifier 与 @Primary

一个接口有两个实现时容器不知道注入哪个，先用 `@Primary` 定默认值，再在个别注入点用 `@Qualifier` 精确指定。

```java
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Service;

@Configuration
public class PayConfig {

    @Bean
    @Primary
    // 默认首选微信支付：没写 @Qualifier 的注入点都会拿到它
    public PayChannel wechatPay() {
        return new WechatPayChannel();
    }

    @Bean
    public PayChannel alipay() {
        // 次要实现保留 Bean，需要它的地方用 @Qualifier 点名
        return new AlipayChannel();
    }
}

@Service
class CheckoutService {

    private final PayChannel payChannel;

    // @Qualifier 按 Bean 名称精确匹配，优先级高于 @Primary
    public CheckoutService(@Qualifier("alipay") PayChannel payChannel) {
        this.payChannel = payChannel;
    }
}
```

### BeanFactory 与 ApplicationContext：拿容器能做什么

BeanFactory 只提供 `getBean` 这类最底层能力，ApplicationContext 才是业务代码常拿到的容器，额外带事件、国际化、资源加载等能力。

```java
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;

public class ContainerProbe {

    public static ApplicationContext start() {
        // AnnotationConfigApplicationContext 是最常用的 ApplicationContext 实现，按配置类启动容器
        ApplicationContext context = new AnnotationConfigApplicationContext(PayConfig.class);
        // 拿到容器后按类型取 Bean；业务代码能用注入就别用 getBean，避免隐藏依赖
        return context;
    }
}
```

### 用 yaml 调整容器的覆盖与延迟初始化

遗留系统里经常出现同名 Bean，需要临时打开覆盖开关；延迟初始化只建议排障时试用，生产保持默认。

```yaml
spring:
  main:
    allow-bean-definition-overriding: true   # 默认 false，同名 Bean 会直接报错；只在迁移期临时打开
    lazy-initialization: false               # 保持启动即初始化，依赖缺失和循环依赖都能在启动阶段暴露
```

## 底层它是干嘛的

容器启动时先把每个候选类解析成 BeanDefinition，它记录类名、作用域、构造参数、依赖关系这些元数据；BeanFactory 拿着这些元数据决定什么时候创建、创建几个、给哪个构造器传什么参数。真正的注入发生在 Bean 创建阶段：容器按类型在已注册的定义里找候选，再用名称、`@Qualifier`、`@Primary` 这些规则收敛到一个，最后通过构造器参数或 setter 把已创建好的依赖塞进去。ApplicationContext 在这套骨架外面包了一层企业能力，比如事件发布、消息源、资源加载，所以业务代码通常拿 ApplicationContext。职责边界很清楚：容器管对象生命周期和装配，业务类只声明依赖、不关心依赖从哪来。

## 追问与加分点

- **IoC 和 DI 是一回事吗？** 不是。IoC 是设计原则，DI 是它的实现手段；Spring 用 DI 完成 IoC，所以容器负责 new 和装配，业务代码只声明依赖。
- **为什么推荐构造器注入？** 依赖在构造时一次性到位，字段能做 final，对象创建完就是可用状态；单测直接 new 加假实现，不依赖容器。字段注入写起来省事，但藏依赖、难单测。
- **@Autowired 按什么规则找 Bean？** 先按类型找候选；有多个候选时先按 `@Qualifier` 收窄，再看 `@Primary`，仍然多个且字段名或参数名与 Bean 名称恰好匹配时按名称兜底，最后仍收敛不到一个就抛 NoUniqueBeanDefinitionException；`required=false` 时单值依赖找不到会注入 null，集合类型则得到空集合。
- **BeanFactory 和 ApplicationContext 怎么选？** 业务代码用 ApplicationContext；只有写框架、做极简容器或需要延迟加载 Bean 的场景才会直接面向 BeanFactory。
- **@Component 和 @Bean 怎么选？** 自己写的类用 `@Component` 省事；第三方类改不了源码，用 `@Bean` 在配置类里手工构造，初始化逻辑也能写在方法里。

## 别踩的坑

- **启动报 NoUniqueBeanDefinitionException**：现象是注入同一接口时启动失败，消息形如 `No qualifying bean of type '...' available: expected single matching bean but found 2: a,b`。原因是接口有两个实现且都没标 `@Primary`；修法是给默认实现加 `@Primary`，或在注入点用 `@Qualifier` 指定 Bean 名称。
- **改包后注入不到**：现象是启动报 NoSuchBeanDefinitionException。原因是 `@ComponentScan` 的根包没覆盖新包，或者 Bean 名称按类名首字母小写生成后对不上；修法是调整扫描根包，注入点尽量按类型而不是按名称。
- **同名 Bean 被静默覆盖**：现象是两个配置类定义了同名 `@Bean`，启动直接失败。原因是 Boot 2.1 起 `spring.main.allow-bean-definition-overriding` 默认 false；修法是改 Bean 名称避免冲突，而不是顺手把覆盖开关打开。
- **构造器注入循环依赖启动失败**：现象是两个 Service 互相构造器注入时抛 BeanCurrentlyInCreationException。原因是构造对象前必须拿到对方，没有提前暴露的缝；修法是把其中一个依赖改成 `@Lazy` 延迟解析或重构职责，详见循环依赖篇。