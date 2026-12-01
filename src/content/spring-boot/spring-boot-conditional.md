---
id: spring-boot-conditional
topic: spring-boot
title: 条件装配：@Conditional 的评估规则
level: 进阶
readingMinutes: 9
summary: 讲清 @Conditional 的元注解结构、Condition#matches 的两个参数、Boot 常用条件注解的实现方式，以及评估顺序与条件报告的用法。
tags: [Conditional, 条件装配, 自动配置]
sources:
  - https://docs.spring.io/spring-boot/3.5/reference/features/developing-auto-configuration.html
  - https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/condition-annotations.html
  - https://github.com/spring-projects/spring-boot/blob/main/spring-boot-project/spring-boot-autoconfigure/src/main/java/org/springframework/boot/autoconfigure/condition/OnClassCondition.java
related:
  - project/project-skeleton
  - interview/interview-auto-configuration
  - spring-boot/spring-boot-auto-config
---

## 一句话答案

`@Conditional` 是一个元注解：它把一组 `Condition` 实现绑到配置类或 `@Bean` 方法上，容器在解析配置、注册 Bean 时调用 `Condition#matches(ConditionContext, AnnotatedTypeMetadata)`，返回 false 就跳过。Spring Boot 的 `@ConditionalOnClass`、`@ConditionalOnBean`、`@ConditionalOnProperty` 都是它的组合封装，条件装配因此可以写成声明式、可组合、可报告的配置。

## 展开讲

### 1. 机制：一个元注解加一个接口

```text
@Target({ElementType.TYPE, ElementType.METHOD})
@Retention(RetentionPolicy.RUNTIME)
public @interface Conditional {
    Class<? extends Condition>[] value();
}

@FunctionalInterface
public interface Condition {
    boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata);
}
```

`@Conditional` 可以标在 `@Configuration` 类上，也可以标在单个 `@Bean` 方法上。多个 `Condition` 是「与」关系，全部匹配才生效。`ConditionContext` 能拿到 `BeanFactory`、`Environment`、`ResourceLoader`、`ClassLoader` 以及已注册的 `BeanDefinition`，`AnnotatedTypeMetadata` 能拿到注解属性，所以自定义条件可以按注解参数决定行为。

Spring Boot 的组合注解长这样（简化）：

```text
@Conditional(OnClassCondition.class)
public @interface ConditionalOnClass {
    Class<?>[] value() default {};
}
```

### 2. 常用条件注解与实现类

| 注解 | 实现类 | 判断依据 |
| --- | --- | --- |
| `@ConditionalOnClass` | `OnClassCondition` | classpath 上是否存在指定类 |
| `@ConditionalOnMissingClass` | `OnClassCondition` | 是否不存在指定类 |
| `@ConditionalOnBean` | `OnBeanCondition` | 容器中是否已有指定类型的 bean |
| `@ConditionalOnMissingBean` | `OnBeanCondition` | 是否没有指定类型的 bean |
| `@ConditionalOnProperty` | `OnPropertyCondition` | 属性是否存在且匹配 |
| `@ConditionalOnWebApplication` | `OnWebApplicationCondition` | 应用类型是 Servlet/Reactive |
| `@ConditionalOnExpression` | `OnExpressionCondition` | SpEL 表达式结果 |

### 3. 评估时机与顺序

条件不是随便什么时候都能评估，官方把配置类条件分成两类：`ConfigurationCondition.ConfigurationPhase.PARSE_CONFIGURATION`（解析配置类时评估）和 `REGISTER_BEAN`（注册 bean 时评估）。类级条件通常在解析阶段评估，方法级 `@ConditionalOnMissingBean` 在注册 bean 时评估，因为要等用户 bean 先登记。

自动配置的评估顺序还叠了三层：`AutoConfigurationImportFilter` 先按类条件快速过滤掉不可能匹配的候选；然后 `DeferredImportSelector` 让自动配置在用户配置之后处理；最后 `@AutoConfigureOrder/Before/After` 决定自动配置之间的先后。三者共同保证「用户 bean 优先、条件看到的状态尽量完整」。

这也解释了一个经典约束：`@ConditionalOnMissingBean` 只在自动配置类里可靠，因为那里能确保用户配置已处理完；写在普通配置类里，结果依赖配置类的解析顺序，官方明确不建议。

### 4. 用纯 JDK 模拟条件评估

下面的代码抽象出 `Condition`、`ConditionContext` 和几个最常见的条件，按顺序评估候选配置，并打印跳过原因：

```java
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 模拟 @Conditional 的评估：类条件、属性条件、缺 bean 条件。
 * 真实实现由 Condition#matches(ConditionContext, AnnotatedTypeMetadata) 完成。
 */
public class ConditionalMatchingDemo {

    interface ConditionContext {
        boolean hasClass(String className);

        String getProperty(String key);

        boolean hasBean(String type);
    }

    interface Condition {
        String describe();

        boolean matches(ConditionContext context);
    }

    record Candidate(String name, List<Condition> conditions) {
    }

    static Condition onClass(String className) {
        return new Condition() {
            public String describe() {
                return "@ConditionalOnClass(" + className + ")";
            }

            public boolean matches(ConditionContext context) {
                return context.hasClass(className);
            }
        };
    }

    static Condition onProperty(String key, String value) {
        return new Condition() {
            public String describe() {
                return "@ConditionalOnProperty(" + key + "=" + value + ")";
            }

            public boolean matches(ConditionContext context) {
                return value.equals(context.getProperty(key));
            }
        };
    }

    static Condition onMissingBean(String type) {
        return new Condition() {
            public String describe() {
                return "@ConditionalOnMissingBean(" + type + ")";
            }

            public boolean matches(ConditionContext context) {
                return !context.hasBean(type);
            }
        };
    }

    static void evaluate(ConditionContext context, List<Candidate> candidates) {
        List<String> matched = new ArrayList<>();
        for (Candidate candidate : candidates) {
            String skippedBy = null;
            for (Condition condition : candidate.conditions()) {
                if (!condition.matches(context)) {
                    skippedBy = condition.describe();
                    break;
                }
            }
            if (skippedBy == null) {
                matched.add(candidate.name());
            } else {
                System.out.printf("skip %-32s by %s%n", candidate.name(), skippedBy);
            }
        }
        System.out.println("matched = " + matched);
    }

    public static void main(String[] args) {
        Set<String> classpath = Set.of("java.sql.Connection", "org.slf4j.Logger");
        Map<String, String> properties = Map.of("app.cache.enabled", "true");
        Set<String> userBeans = Set.of("JdbcTemplate");

        ConditionContext context = new ConditionContext() {
            public boolean hasClass(String className) {
                return classpath.contains(className);
            }

            public String getProperty(String key) {
                return properties.get(key);
            }

            public boolean hasBean(String type) {
                return userBeans.contains(type);
            }
        };

        evaluate(context, List.of(
                new Candidate("JdbcAutoConfiguration", List.of(
                        onClass("java.sql.Connection"),
                        onMissingBean("JdbcTemplate"))),
                new Candidate("RedisAutoConfiguration", List.of(
                        onClass("org.springframework.data.redis.core.RedisTemplate"))),
                new Candidate("CacheAutoConfiguration", List.of(
                        onProperty("app.cache.enabled", "true")))));
    }
}
```

输出会显示：Jdbc 配置因为用户已定义 `JdbcTemplate` 被跳过，Redis 配置因为缺类被跳过，Cache 配置正常匹配。这就是条件装配的日常形态——没有异常，只有「静默不装配」，所以需要报告来辅助排查。

### 5. 条件报告与排查

启动加 `--debug` 会打印 `ConditionEvaluationReport`：按 Positive/Negative 分组列出每个自动配置的匹配结果，Negative 里写明是哪个条件不满足（`OnClassCondition` 会给出缺的类名）。Actuator 的 `conditions` 端点提供同样的信息。

排查思路：bean 不存在 → 找到负责它的自动配置 → 看报告里是哪个条件失败 → 缺类补依赖、缺 bean 查上游配置、属性不满足查配置来源。注意「条件全部通过但 bean 仍不存在」也可能发生，这时看是不是 `@Bean` 方法本身抛异常被包装成创建失败。

### 6. 自定义条件的边界

自定义 `Condition` 应只读环境与定义，不产生副作用：不要在里面 `getBean` 触发实例化，不要依赖 Bean 初始化顺序。判断类是否存在时用 `ClassUtils.isPresent(name, classLoader)` 而不是 `Class.forName`，后者会触发静态初始化。需要按注解参数判断时从 `AnnotatedTypeMetadata` 读属性，不要反射目标类。

### 7. 和相邻模块的关系

自动配置的候选加载、过滤、排序见 `spring-boot-auto-config`；条件不匹配导致启动失败的定位见 `spring-boot-startup`；项目里自定义 starter 的条件设计见 `project/project-skeleton`。

## 追问与加分点

- **类级条件和方法级条件的差别**：类级条件决定整个配置类是否解析；方法级条件决定单个 bean 是否注册，前者可以避免加载依赖类，后者灵活但更晚。
- **`@ConditionalOnMissingBean` 为什么不能写在普通 `@Configuration` 里**：依赖「用户定义已处理」这个前提，普通配置类之间没有这个保证，结果取决于解析顺序。
- **多个条件怎么组合**：同一个注解数组是「与」关系；需要「或」时用 `AnyNestedCondition`，需要「非」时用 `NoneNestedConditions`，Boot 内部常用。
- **条件能读 SpEL 吗**：能，`@ConditionalOnExpression` 用 SpEL 求值，但表达式难调试，能换专用注解就换。
- **`@ConditionalOnClass` 为什么不会因为缺类抛 `ClassNotFoundException`**：条件的判断走类加载器探测，且自动配置类本身要避免直接引用缺失类的签名，必要时用 `@Conditional` 加内部类隔离。
- **条件评估有缓存吗**：同一条件下同一上下文有缓存，但每次启动都会重新评估；不要把条件写成依赖时间的逻辑。

## 别踩的坑

- **`@ConditionalOnMissingBean` 放在自动配置类的字段注入上**：现象是条件判断时用户 bean 还没登记，导致重复注册；原因是评估时机与注册顺序不匹配；修法是放在 `@Bean` 方法上，并确保自动配置在用户配置之后处理。
- **自定义 Condition 里 `getBean` 触发实例化**：现象是启动时 bean 提前创建、后置处理器未全部注册；原因是条件评估阶段不应实例化；修法是只读 `BeanFactory` 的已有定义或类型信息。
- **`@ConditionalOnProperty` 的 `havingValue` 配了 `matchIfMissing` 仍不生效**：现象是默认值场景下条件不匹配；原因是属性存在但值为空时判定规则不同；修法是显式设置属性或用 `matchIfMissing = true` 并确认属性名拼写。
- **条件注解写在 `@Bean` 方法所在类的外部**：现象是条件完全不起作用；原因是条件只作用于被标注的类或方法；修法是把注解放在目标配置类/`@Bean` 方法上。
- **自定义条件依赖应用类型却用错注解**：现象是 Web/非 Web 环境下装配结果不同；原因是没考虑 `WebApplicationType`；修法是组合 `@ConditionalOnWebApplication` 或从 `ConditionContext` 的 Environment 判断。