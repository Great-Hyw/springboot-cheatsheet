---
id: spring-ioc-di
topic: spring-core
title: IoC 与 DI：容器到底帮你做了什么
level: 入门
readingMinutes: 6
summary: 从容器接管对象创建讲起，说清 IoC 与 DI 的关系、三种注入方式的差别和构造器注入的取舍。
tags: [IoC, DI, 构造器注入]
sources:
  - https://docs.spring.io/spring-framework/reference/core/beans/introduction.html
  - https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html
  - https://docs.spring.io/spring-framework/reference/core/beans/beanfactory.html
---

## 一句话答案

IoC 是「对象的创建和依赖关系交给容器管，而不是对象自己 new」这个设计原则；DI 是实现 IoC 的具体手段，容器在创建 Bean 时把依赖传进去。Spring 的 BeanFactory 是最底层的 IoC 容器，ApplicationContext 在它之上增加了事件、国际化、资源加载等企业级能力。日常开发优先用构造器注入：依赖在构造时就齐了，字段能做 final，单测也不用启动容器。

## 展开讲

本文引用的 Spring Framework 参考文档为 latest 页面，语义已按 Framework 6.2 基线核对。

**控制反转反转了谁。** 传统写法里 `OrderService` 自己 `new EmailNotifier()`，它同时知道「我要做什么」和「用哪个实现」。反转之后，`OrderService` 只声明依赖的接口，具体实现由容器在启动时装配。控制权从业务类转移到容器，这就是 IoC；容器把依赖「推」给你，而不是你主动「拉」依赖，这个动作叫 DI。所以两者不是并列关系：IoC 是目标，DI 是手段。

**两种容器接口。** `BeanFactory` 提供最基础的 getBean、作用域和生命周期回调；`ApplicationContext` 继承它，并额外提供国际化、事件发布、资源加载、环境抽象等能力。更值得记住的是实例化时机的差异：ApplicationContext 启动时会预实例化所有非懒加载的单例 Bean，配置错误尽早暴露，这是文档明确承诺的；BeanFactory 接口本身不承诺实例化时机，实际使用 `DefaultListableBeanFactory` 且没有预实例化（未调用 `preInstantiateSingletons`）时，Bean 会在第一次 getBean 时才创建——这是实现行为，不是文档承诺。

**三种注入方式。** 构造器注入在对象创建时一次性给齐依赖；Setter 注入在实例化之后通过 setter 补依赖；字段注入直接给字段赋值。三者都能工作，区别在于「依赖什么时候必须齐」和「对象能不能保持不可变」。下面的纯 Java 代码去掉了 Spring 依赖，只保留容器做的两件事：登记实现、按类型取出依赖并注入。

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
        private final Notifier notifier;

        OrderService(Notifier notifier) {
            this.notifier = notifier;
        }

        void placeOrder() {
            notifier.send("order created");
        }
    }

    public static void main(String[] args) {
        Map<Class<?>, Object> beans = new HashMap<>();
        beans.put(Notifier.class, new EmailNotifier());
        beans.put(OrderService.class, new OrderService((Notifier) beans.get(Notifier.class)));
        ((OrderService) beans.get(OrderService.class)).placeOrder();
    }
}
```

Spring 里对应的过程是 BeanDefinition 注册，以及在创建 Bean 时由 `DefaultListableBeanFactory` 解析依赖并完成注入；业务类本身不需要感知容器。**为什么推荐构造器注入**：官方文档说 Spring 团队一般推荐构造器注入，因为它允许把组件实现成不可变对象，保证必需依赖不为 null，并且返回给调用方的组件总是完整初始化状态。另一个现实收益是单测：直接 new 并把假实现传进去即可，不用反射塞字段，也不用启动 Spring 上下文。Setter 注入则适合可选依赖和运行期可替换的依赖。

## 追问与加分点

- **只有一个构造器还要写 @Autowired 吗**：从 Spring Framework 4.3 起不需要，容器会隐式使用唯一的构造器；存在多个构造器时才需要标注其中一个。
- **字段注入为什么不推荐**：依赖对构造过程不可见，对象可能处于半初始化状态；单测要靠反射注入；它还掩盖了「这个类依赖太多」的设计问题。
- **BeanFactory 和 FactoryBean 是两回事**：前者是容器本身，后者是一个能生产对象的特殊 Bean，`getBean("&name")` 拿到的才是 FactoryBean 本身。
- **DI 不等于 IoC**：IoC 还可以靠模板方法、回调、事件等实现，DI 只是其中最常用的一种。

## 别踩的坑

- 自己 `new` 出来的对象不归容器管：里面的 `@Autowired` 不生效，AOP 代理、事务、`@Async` 也都不会套上。
- 构造器注入写出循环依赖时启动会直接失败，这不是配置问题，而是设计在提醒你拆依赖；用字段注入「绕过去」只是把问题藏起来。
- 用 `@Autowired(required = false)` 掩盖「依赖可能不存在」，往往运行到调用处才空指针，不如让启动时失败。
- 构造器参数越来越长时别急着改字段注入，先想想这个类是不是承担了太多职责。