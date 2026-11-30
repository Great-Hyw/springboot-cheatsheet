---
id: spring-circular-dependency
topic: spring-core
title: 循环依赖：三级缓存到底解决了什么
level: 进阶
readingMinutes: 8
summary: 说清单例 setter 循环依赖靠三级缓存如何提前暴露引用、构造器循环为什么直接失败，以及为什么不该把它当设计目标。
tags: [循环依赖, 三级缓存, BeanCurrentlyInCreationException]
sources:
  - https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html
  - https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-lazy-init.html
---

## 一句话答案

Spring 只能解决「单例 + setter 或字段注入」的循环依赖，手段是提前暴露未初始化完的对象引用：容器先把刚创建、属性还没填的 Bean 放进缓存，另一个 Bean 需要它时先拿到这个早期引用，等两边都装配完再继续。构造器注入的循环没有「先有鸡还是先有蛋」的缝，启动时直接抛 `BeanCurrentlyInCreationException`。这是容错机制，不是设计目标。

## 展开讲

本文引用的 Spring Framework 参考文档为 latest 页面，语义已按 Framework 6.2 基线核对。

**三级缓存是什么。** 它是单例注册表 `DefaultSingletonBeanRegistry` 的实现细节，官方参考文档只描述行为、不讲这三张表，所以要把「文档承诺」和「源码实现」分开说：

- 一级缓存 `singletonObjects`：成品单例，完全初始化好的 Bean。
- 二级缓存 `earlySingletonObjects`：提前暴露的早期引用，也就是已经实例化但还没完成属性填充和初始化的对象。
- 三级缓存 `singletonFactories`：`ObjectFactory` 工厂，真正决定「提前暴露的是原对象还是它的代理」。

**一次循环依赖的完整流程。** 创建 A，实例化 A，把 A 的 ObjectFactory 放进三级缓存；填充 A 的属性时发现依赖 B，转去创建 B；填充 B 的属性时发现依赖 A，从缓存里拿 A：三级缓存的工厂被调用，产出 A 的早期引用，放进二级缓存并清掉三级；B 拿着这个引用完成初始化，进入一级缓存；A 再用 B 完成初始化，也进入一级缓存。二级缓存的价值是避免同一个 Bean 被反复调用工厂，早期引用一旦生成就缓存住。

**为什么是三级而不是两级。** 因为提前暴露的可能不是原始对象，而是代理对象。工厂里可以调用 `getEarlyBeanReference`，让 `SmartInstantiationAwareBeanPostProcessor`（比如 AOP 的 `AbstractAutoProxyCreator`）在必要时提前生成代理。如果只需要原始对象，两级缓存也够；Spring 用 ObjectFactory 把「要不要代理」这个决策推迟到真正被依赖的那一刻，这就是第三级存在的意义。

下面的纯 Java 代码模拟「先实例化、再回填」的提前暴露过程：

```java
public class CircularDemo {
    static class ServiceA {
        private ServiceB b;

        void setB(ServiceB b) {
            this.b = b;
        }

        String hello() {
            return "A";
        }
    }

    static class ServiceB {
        private final ServiceA a;

        ServiceB(ServiceA a) {
            this.a = a;
        }

        String hello() {
            return "B -> " + a.hello();
        }
    }

    public static void main(String[] args) {
        ServiceA a = new ServiceA();
        ServiceB b = new ServiceB(a);
        a.setB(b);
        System.out.println(b.hello());
        System.out.println("a 是否持有 b: " + (a.b == b));
    }
}
```

ServiceA 先实例化，此时 b 还是 null；ServiceB 构造时拿到的 a 就是早期引用；等 b 建好再回填给 a。这就是 setter 循环依赖能走通的原因，也是「对象已经存在、但还没完全初始化」的真实含义。

**构造器为什么不行。** A 的构造器要 B，B 的构造器要 A，两个对象都必须在对方构造完成前存在，没有提前暴露的窗口，容器只能检测到正在创建中的 Bean 并抛异常。文档在 factory-collaborators 里写得很清楚：构造器注入的循环依赖会在运行时被检测到，抛出 `BeanCurrentlyInCreationException`。文档同时说 setter 注入虽然能绕过，但并不推荐，因为循环依赖通常意味着职责划分有问题，而且一个 Bean 被注入时另一个还没完全初始化，行为会依赖初始化顺序。

**@Lazy 是另一条路。** 给注入点加 `@Lazy` 后，容器注入的是一个延迟解析的代理，真正调用时才去容器拿 Bean，从而把创建时机错开。它解决的是启动期的依赖环，不是运行期语义问题。另外，Spring Boot 2.6 起默认禁止循环依赖（`spring.main.allow-circular-references=false`），要开启得显式配置，这是 Boot 的默认值变化，不是 Framework 强制的。

## 追问与加分点

- **prototype 为什么解不了**：prototype 不缓存，容器不为它保留早期引用，循环时同样抛 `BeanCurrentlyInCreationException`。
- **构造器注入加 @Lazy 能启动吗**：能，注入的是代理，构造时不需要真实 Bean 存在。
- **三级缓存里为什么放 ObjectFactory 而不是实例**：把「是否提前生成代理」延迟到被依赖时，否则所有 Bean 都得提前代理，AOP 的正常流程会被打乱。
- **循环依赖叠加 AOP 容易错位**：如果提前暴露的是原始对象，后面生成的代理和早期引用就对不上，可能出现「注入的是原对象、容器里是代理」，这正是需要 `getEarlyBeanReference` 的原因。
- **检测到循环依赖不一定是坏事**：它往往在提示你拆服务边界。

## 别踩的坑

- 用字段注入「修好」循环依赖只是掩盖问题，单测、初始化顺序、代理一致性都可能出问题。
- 以为 `@Lazy` 能让循环依赖彻底消失：它只是把创建推迟，调用链上仍然互相依赖，设计问题还在。
- 在 `@PostConstruct` 里调用循环依赖的另一半，可能拿到未完成初始化的对象。
- 关掉 `allow-circular-references` 后启动失败，不要第一时间去关开关，先看依赖方向能不能抽成第三个 Bean，或者改成事件解耦。
- 把「能解决循环依赖」当 Spring 的优点讲：文档明确不推荐，Boot 默认也禁了。