---
id: spring-circular-dependency
topic: spring-core
title: 循环依赖：三级缓存到底解决了什么
level: 进阶
readingMinutes: 9
summary: 说清单例 setter 循环依赖靠三级缓存如何提前暴露引用、构造器循环为什么直接失败，以及为什么不该把它当设计目标。
tags: [循环依赖, 三级缓存, BeanCurrentlyInCreationException]
sources:
  - https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html
  - https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-lazy-init.html
related:
  - project/project-service
  - interview/interview-circular-dependency
  - spring-core/spring-aop
---

## 一句话答案

Spring 只能解决「单例 + setter 或字段注入」的循环依赖，手段是提前暴露未初始化完的对象引用：容器先把刚创建、属性还没填的 Bean 放进缓存，另一个 Bean 需要它时先拿到这个早期引用，等两边都装配完再继续。构造器注入的循环没有「先有鸡还是先有蛋」的缝，启动时直接抛 `BeanCurrentlyInCreationException`。这是容错机制，不是设计目标。

## 展开讲

本文引用的 Spring Framework 参考文档为 latest 页面，语义已按 Framework 6.2 基线核对。

### 1. 三级缓存各自是什么

它是单例注册表 `DefaultSingletonBeanRegistry` 的实现细节，官方参考文档只描述行为、不讲这三张表，所以要把「文档承诺」和「源码实现」分开说：

- 一级缓存 `singletonObjects`：成品单例，完全初始化好的 Bean。
- 二级缓存 `earlySingletonObjects`：提前暴露的早期引用，也就是已经实例化但还没完成属性填充和初始化的对象。
- 三级缓存 `singletonFactories`：`ObjectFactory` 工厂，真正决定「提前暴露的是原对象还是它的代理」。

另外还有一个 `singletonsCurrentlyInCreation` 集合，记录当前线程正在创建哪些 Bean，用来检测环和抛 `BeanCurrentlyInCreationException`。

### 2. 一次循环依赖的完整流程

创建 A，实例化 A，在 `populateBean` 之前调用 `addSingletonFactory` 把 A 的 ObjectFactory 放进三级缓存；填充 A 的属性时发现依赖 B，转去创建 B；填充 B 的属性时发现依赖 A，`getSingleton("a", true)` 走到三级缓存的工厂，工厂被调用产出 A 的早期引用（必要时提前生成代理），放进二级缓存并清掉三级；B 拿着这个引用完成初始化，进入一级缓存；A 再用 B 完成初始化，也进入一级缓存。二级缓存的价值是避免同一个 Bean 被反复调用工厂，早期引用一旦生成就缓存住。

源码上要能说出三个方法：`addSingletonFactory`（暴露工厂）、`getSingleton(String, boolean allowEarlyReference)`（先查一二级，再回退三级）、`getEarlyBeanReference`（让 `SmartInstantiationAwareBeanPostProcessor` 提前生成代理）。

### 3. 为什么是三级而不是两级

因为提前暴露的可能不是原始对象，而是代理对象。工厂里可以调用 `getEarlyBeanReference`，让 `SmartInstantiationAwareBeanPostProcessor`（比如 AOP 的 `AbstractAutoProxyCreator`）在必要时提前生成代理。如果只需要原始对象，两级缓存也够；Spring 用 ObjectFactory 把「要不要代理」这个决策推迟到真正被依赖的那一刻，这就是第三级存在的意义。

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
        // 对应 addSingletonFactory 提前暴露：a 先实例化，依赖还是 null
        ServiceA a = new ServiceA();
        // B 在构造时拿到 A 的早期引用
        ServiceB b = new ServiceB(a);
        // 回填，两边都装配完成
        a.setB(b);
        System.out.println(b.hello());
        System.out.println("a 是否持有 b: " + (a.b == b));
    }
}
```

ServiceA 先实例化，此时 b 还是 null；ServiceB 构造时拿到的 a 就是早期引用；等 b 建好再回填给 a。这就是 setter 循环依赖能走通的原因，也是「对象已经存在、但还没完全初始化」的真实含义。

### 4. 构造器为什么不行

A 的构造器要 B，B 的构造器要 A，两个对象都必须在对方构造完成前存在，没有提前暴露的窗口，容器只能检测到正在创建中的 Bean 并抛异常。文档在 factory-collaborators 里写得很清楚：构造器注入的循环依赖会在运行时被检测到，抛出 `BeanCurrentlyInCreationException`。文档同时说 setter 注入虽然能绕过，但并不推荐，因为循环依赖通常意味着职责划分有问题，而且一个 Bean 被注入时另一个还没完全初始化，行为会依赖初始化顺序。

### 5. @Lazy 与关闭开关

给注入点加 `@Lazy` 后，容器注入的是一个延迟解析的代理：`ContextAnnotationAutowireCandidateResolver#buildLazyResolutionProxy` 生成代理，真正调用时才去容器拿 Bean，从而把创建时机错开。它解决的是启动期的依赖环，不是运行期语义问题。另外，Spring Boot 2.6 起默认禁止循环依赖（`spring.main.allow-circular-references=false`），要开启得显式配置，这是 Boot 的默认值变化，不是 Framework 强制的。

### 6. 和相邻模块的差异

构造器注入的循环属于设计问题，见 `spring-ioc-di`；AOP 与事务代理会让「早期引用还是最终代理」的判断变复杂，见 `spring-aop` 与 `spring-transaction`；Boot 启动失败时如何定位到具体 Bean，见 `spring-boot-startup`。项目里 service 之间互相注入形成环，通常说明事务边界或职责边界需要重画（落点见 `project/project-service`）。

## 追问与加分点

- **prototype 为什么解不了**：prototype 不缓存，容器不为它保留早期引用，循环时同样抛 `BeanCurrentlyInCreationException`。
- **构造器注入加 @Lazy 能启动吗**：能，注入的是代理，构造时不需要真实 Bean 存在。
- **三级缓存里为什么放 ObjectFactory 而不是实例**：把「是否提前生成代理」延迟到被依赖时，否则所有 Bean 都得提前代理，AOP 的正常流程会被打乱。
- **循环依赖叠加 AOP 容易错位**：如果提前暴露的是原始对象，后面生成的代理和早期引用就对不上，可能出现「注入的是原对象、容器里是代理」，这正是需要 `getEarlyBeanReference` 的原因。
- **检测到循环依赖怎么排查**：先看异常里的 Bean 名和创建链，再临时把 `spring.main.allow-circular-references` 打开确认是否真是环，最后决定拆依赖、改事件解耦还是用 `@Lazy`。
- **@Lazy 注入的是什么**：一个实现接口的代理对象，每次方法调用都去容器取真实 Bean，所以能打破环，但也让「依赖是否已就绪」变得不直观。

## 别踩的坑

- **用字段注入「修好」循环依赖**：现象是启动能过、单测和代理一致性却出问题；原因是把设计问题藏进了注入方式；修法是拆服务边界或事件解耦，别把「能启动」当正确。
- **以为 @Lazy 让循环依赖彻底消失**：现象是运行期偶发拿不到 Bean 或初始化顺序错乱；原因只是把创建推迟，调用链仍然互相依赖；修法是审视依赖方向，必要时引入第三个协调者。
- **在 @PostConstruct 里调用循环依赖的另一半**：现象是拿到未完成初始化的对象、偶发空指针；原因是对方可能还停在早期引用阶段；修法是移到 `ApplicationReadyEvent` 或 `SmartInitializingSingleton`。
- **关掉 allow-circular-references 后启动失败就急着开开关**：现象是启动直接报 `BeanCurrentlyInCreationException`；原因是环确实存在；修法是先按异常里的创建链拆环，而不是关掉检测。
- **把「能解决循环依赖」当 Spring 的优点讲**：文档明确不推荐，Boot 默认也禁了；这属于兼容历史代码的容错能力。