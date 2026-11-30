---
id: spring-boot-auto-config
topic: spring-boot
title: 自动配置原理：从启用到条件装配
level: 进阶
readingMinutes: 6
summary: 讲清 @EnableAutoConfiguration 如何读 imports 文件、用条件注解筛选配置类，以及用户配置为何优先。
tags: [自动配置, 条件注解, EnableAutoConfiguration]
sources:
  - https://docs.spring.io/spring-boot/3.5/reference/using/auto-configuration.html
  - https://docs.spring.io/spring-boot/3.5/reference/features/developing-auto-configuration.html
---

## 一句话答案

`@SpringBootApplication` 是 `@SpringBootConfiguration`、`@EnableAutoConfiguration`、`@ComponentScan` 三个注解的组合，真正负责自动配置的是 `@EnableAutoConfiguration`。它把一批预先写好的配置类作为候选加载进来，每个候选配置类上用 `@Conditional` 系列注解判断「这个类在不在 classpath、容器里有没有对应的 bean、开关开没开」，条件满足才注册 bean。用户自己定义的 bean 先于自动配置生效，所以默认配置通常会自动退让。

## 展开讲

### 组合注解拆开看

`@SpringBootConfiguration` 本质是一个 `@Configuration`，标记这是配置类的入口；`@ComponentScan` 扫描启动类所在包及子包里的组件；`@EnableAutoConfiguration` 才是自动配置的开关。三者职责分开，所以只想要自动配置、不要组件扫描时，可以单独用 `@EnableAutoConfiguration`。

### Boot 3 的登记文件

候选配置类不是靠扫描发现的，而是写在 jar 里的 `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` 文件中，一行一个类的全限定名，`#` 开头是注释。这是 Spring Boot 3 的约定；Boot 2 时代用的是 `spring.factories`，两个版本不要混着写。每个候选类通常标注 `@AutoConfiguration`（它本身是 `@Configuration` 的派生），内部用 `@Bean` 方法提供默认 bean。

### 条件注解在做筛选

条件注解解决的是「装了依赖但没配、或者配了别的实现」这类组合问题。常见的有三类：`@ConditionalOnClass` 判断类是否在 classpath；`@ConditionalOnMissingBean` 判断容器里是否还没有某个 bean；`@ConditionalOnProperty` 判断配置项是否存在或等于某个值。它们都基于 `@Conditional` 扩展而来，其余如 Web 环境条件、资源条件、SpEL 条件也是同一套机制。

一个最小的自动配置类长这样（真实代码需要 Spring 依赖，这里用 JDK 模拟判断顺序）：

```java
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * 用 JDK 模拟自动配置的条件判断：类在不在、用户是否已定义同名 bean，决定默认配置装不装。
 * 真实实现由 @ConditionalOnClass / @ConditionalOnMissingBean 完成，这里只演示判断顺序。
 */
public class AutoConfigConditionDemo {

    record Candidate(String className, String beanName) {
    }

    static List<String> load(List<Candidate> candidates, Set<String> classpath, Set<String> userBeans) {
        List<String> loaded = new ArrayList<>();
        for (Candidate candidate : candidates) {
            boolean classPresent = classpath.contains(candidate.className());
            boolean userDefined = userBeans.contains(candidate.beanName());
            if (classPresent && !userDefined) {
                loaded.add(candidate.className());
            }
        }
        return loaded;
    }

    public static void main(String[] args) {
        // 用户 bean 先注册，自动配置后评估，@ConditionalOnMissingBean 才能看见并退让
        Set<String> userBeans = new LinkedHashSet<>(Set.of("dataSource"));
        Set<String> classpath = Set.of(
                "com.zaxxer.hikari.HikariDataSource",
                "org.springframework.web.client.RestClient");
        List<Candidate> candidates = List.of(
                new Candidate("com.zaxxer.hikari.HikariDataSource", "dataSource"),
                new Candidate("org.springframework.web.client.RestClient", "restClient"));
        System.out.println(load(candidates, classpath, userBeans));
    }
}
```

### 覆盖与排序

官方明确：自动配置类保证在用户定义的 bean 之后加载，所以 `@ConditionalOnMissingBean` 才敢用来做「你没配我就配」的默认值。要覆盖默认行为，最直接的是自己声明同类型 bean；整个配置类都不想要，可以在 `@SpringBootApplication(exclude = ...)` 里排除，类不在 classpath 时用 `excludeName` 写全限定名，也可以用 `spring.autoconfigure.exclude` 属性。

`@AutoConfigureBefore`、`@AutoConfigureAfter`、`@AutoConfigureOrder` 调整的是自动配置类之间的登记顺序，用来处理「B 的默认值依赖 A 先注册」这类情况；它们不决定 bean 的实例化顺序，bean 什么时候创建仍由依赖关系决定。排查某个自动配置为什么没生效，启动时加 `--debug`，条件评估报告会逐条列出匹配和不匹配的原因。

## 追问与加分点

- **为什么不能靠组件扫描加载自动配置类**：官方要求自动配置类只从 imports 文件加载，不要开着组件扫描去扫它们。扫描会改变加载顺序，还可能让本应退让的默认配置抢先注册。
- **`@ConditionalOnClass` 为什么不建议直接写在 `@Bean` 方法上**：方法的返回类型本身就是条件目标，等条件生效时 JVM 可能已经加载了该类，类不存在就会直接失败。官方建议把类条件放在独立的 `@Configuration` 类上，把 `@Bean` 方法隔离进去。
- **`@ConditionalOnBean` 为什么不可靠**：它只根据「到目前为止已处理的 bean 定义」判断，顺序不同结果可能不同。官方因此建议在自动配置类上只用 `@ConditionalOnBean` 和 `@ConditionalOnMissingBean`。
- **自动配置不是「什么都配好」**：它是有条件地帮你配默认值，条件不满足时什么都不会发生，理解这一点比背注解列表更有用。

## 别踩的坑

- 把 Boot 3 的注册文件写成 `spring.factories`：新版自动配置不会读它，自定义配置类会静默失效。版本差异要写进文档和注释。
- 以为自动配置优先级高：用户 bean 永远先注册，`@ConditionalOnMissingBean` 的存在就是为了让默认值退让；反过来，想强制覆盖时不要指望改条件注解的顺序。
- `exclude` 里写了一个 classpath 上不存在的类，启动会直接报错；这时应该用 `excludeName` 或属性方式，用字符串表达类名。
- 把 `@AutoConfigureAfter` 当成 bean 初始化顺序的保证：它只影响配置类登记顺序，真正决定创建顺序的是依赖注入关系。