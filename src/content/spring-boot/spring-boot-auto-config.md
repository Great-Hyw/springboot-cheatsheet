---
id: spring-boot-auto-config
topic: spring-boot
title: 自动配置原理：从启用到条件装配
level: 进阶
readingMinutes: 10
summary: 拆解 @EnableAutoConfiguration 的导入、过滤与排序，说明自动配置类怎么写，以及用户自定义 Bean 为什么优先、条件评估报告怎么看。
tags: [自动配置, AutoConfiguration, 条件装配]
sources:
  - https://docs.spring.io/spring-boot/3.5/reference/using/auto-configuration.html
  - https://docs.spring.io/spring-boot/3.5/reference/features/developing-auto-configuration.html
  - https://docs.spring.io/spring-boot/3.5/reference/features/spring-application.html
related:
  - project/project-skeleton
  - interview/interview-auto-configuration
  - spring-boot/spring-boot-conditional
---

## 一句话答案

自动配置的本质是「按约定加载一批普通配置类，再由条件注解决定装不装」。`@SpringBootApplication` 里的 `@EnableAutoConfiguration` 导入 `AutoConfigurationImportSelector`，它读取 `META-INF/spring/...AutoConfiguration.imports` 拿到候选类列表，先做快速过滤、再去重排序，最后交给容器像普通 `@Configuration` 一样解析。所以「自动配置」没有魔法，只是候选类多、条件和排序有约定。

## 展开讲

### 1. 三个注解合成启动入口

`@SpringBootApplication` 由 `@SpringBootConfiguration`、`@EnableAutoConfiguration`、`@ComponentScan` 组成。自动配置只跟 `@EnableAutoConfiguration` 有关，它通过 `@Import(AutoConfigurationImportSelector.class)` 引入选择器。

选择器的执行链是：`getAutoConfigurationEntry` → `ImportCandidates.load` 读取 imports 文件 → 用 `AutoConfigurationImportFilter` 做快速过滤（主要是 `OnClassCondition`、`OnWebApplicationCondition`，避免加载 classpath 上不存在的类）→ 去重 → 用 `AutoConfigurationSorter` 按 `@AutoConfigureOrder`、`@AutoConfigureBefore`、`@AutoConfigureAfter` 排序 → 返回类名列表。

### 2. 自动配置类长什么样

一个典型的自动配置类：

```text
@AutoConfiguration(after = DataSourceAutoConfiguration.class)
@ConditionalOnClass(JdbcTemplate.class)
@ConditionalOnSingleCandidate(DataSource.class)
@EnableConfigurationProperties(JdbcProperties.class)
public class JdbcTemplateAutoConfiguration {

    @Bean
    @ConditionalOnMissingBean
    public JdbcTemplate jdbcTemplate(DataSource dataSource, JdbcProperties properties) {
        return new JdbcTemplate(dataSource);
    }
}
```

三层条件各有分工：类级条件决定「整包配置要不要参与」，`@ConditionalOnMissingBean` 决定「用户已经自己定义时是否退让」，`@AutoConfigureAfter/Before` 决定「和别的自动配置的先后」。少了退让条件，用户自定义的 bean 就会被顶掉或冲突。

### 3. 为什么用户自定义 Bean 优先

自动配置类被当作配置类导入，但它的处理顺序在用户自己的配置类之后（`AutoConfigurationImportSelector` 用 `DeferredImportSelector` 实现延迟导入）。容器解析 `@ConditionalOnMissingBean` 时，只检查「已经处理过的 BeanDefinition」，此时用户定义的 bean 已经登记，所以自动配置看到「已有就不注册」，用户赢。

反过来，如果条件判断依赖的 bean 在自动配置之后才注册，`@ConditionalOnMissingBean` 就会误判。这也是官方要求「自动配置之间用 order 明确先后」的原因。

### 4. 条件评估与排查

启动加 `--debug`，或把 `org.springframework.boot.autoconfigure.logging.ConditionEvaluationReportLoggingListener` 的日志级别调到 DEBUG，会打印一份条件评估报告：哪些自动配置匹配、哪些没匹配、没匹配的原因（缺类、缺 bean、属性不满足）。Actuator 的 `conditions` 端点也能在线看同一份报告。

常见排查路径是：bean 不存在 → 查它属于哪个自动配置 → 看报告里该配置为什么没匹配 → 缺类就补依赖、缺 bean 就查上游、属性不满足就改配置。比在代码里到处打断点快。

### 5. 用纯 JDK 模拟一次条件筛选

下面的代码模拟「候选自动配置 + 条件过滤」的过程，条件包括类是否存在、属性是否满足、是否已有用户 Bean：

```java
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 模拟自动配置候选类的筛选：类条件、属性条件、缺 bean 条件依次评估。
 * 真实实现还会做去重、排序和快速过滤，这里只演示判定逻辑。
 */
public class AutoConfigConditionDemo {

    static final class ConditionContext {
        final Map<String, Boolean> classpath = new LinkedHashMap<>();
        final Map<String, String> properties = new LinkedHashMap<>();
        final Map<String, List<String>> beans = new LinkedHashMap<>();
    }

    interface Condition {
        String name();

        boolean matches(ConditionContext context);
    }

    record Candidate(String name, List<Condition> conditions) {
    }

    static Condition onClass(String className) {
        return new Condition() {
            public String name() {
                return "@ConditionalOnClass(" + className + ")";
            }

            public boolean matches(ConditionContext context) {
                return Boolean.TRUE.equals(context.classpath.get(className));
            }
        };
    }

    static Condition onProperty(String key, String value) {
        return new Condition() {
            public String name() {
                return "@ConditionalOnProperty(" + key + "=" + value + ")";
            }

            public boolean matches(ConditionContext context) {
                return value.equals(context.properties.get(key));
            }
        };
    }

    static Condition onMissingBean(String type) {
        return new Condition() {
            public String name() {
                return "@ConditionalOnMissingBean(" + type + ")";
            }

            public boolean matches(ConditionContext context) {
                return context.beans.getOrDefault(type, List.of()).isEmpty();
            }
        };
    }

    static List<String> select(ConditionContext context, List<Candidate> candidates) {
        List<String> selected = new ArrayList<>();
        for (Candidate candidate : candidates) {
            String failed = null;
            for (Condition condition : candidate.conditions()) {
                if (!condition.matches(context)) {
                    failed = condition.name();
                    break;
                }
            }
            if (failed == null) {
                selected.add(candidate.name());
            } else {
                System.out.println("跳过 " + candidate.name() + "，原因: " + failed);
            }
        }
        return selected;
    }

    public static void main(String[] args) {
        ConditionContext context = new ConditionContext();
        context.classpath.put("org.springframework.jdbc.core.JdbcTemplate", true);
        context.classpath.put("org.springframework.data.redis.core.RedisTemplate", false);
        context.properties.put("app.cache.enabled", "true");
        context.beans.put("DataSource", List.of("dataSource"));

        List<Candidate> candidates = List.of(
                new Candidate("JdbcTemplateAutoConfiguration", List.of(
                        onClass("org.springframework.jdbc.core.JdbcTemplate"),
                        onMissingBean("JdbcTemplate"))),
                new Candidate("RedisAutoConfiguration", List.of(
                        onClass("org.springframework.data.redis.core.RedisTemplate"))),
                new Candidate("CacheAutoConfiguration", List.of(
                        onProperty("app.cache.enabled", "true"),
                        onMissingBean("CacheManager"))));

        System.out.println("最终装配: " + select(context, candidates));
    }
}
```

### 6. 排除与覆盖

排除自动配置有三种方式：启动类上 `@SpringBootApplication(exclude = RedisAutoConfiguration.class)`、注解 `@EnableAutoConfiguration(exclude = ...)`、配置项 `spring.autoconfigure.exclude`。排除的是「自动配置类」，不是依赖本身；如果只是不想要默认 bean，优先用自己定义 bean 加 `@ConditionalOnMissingBean` 退让，比排除更稳，也更容易被后续模块兼容。

### 7. 和相邻模块的关系

候选类怎么来、starter 怎么聚合依赖，见 `spring-boot-starter`；条件注解的细节（`@Conditional`、`Condition#matches`、评估顺序）见 `spring-boot-conditional`；自动配置在 refresh 的哪一步生效，见 `spring-container-refresh`；项目骨架怎么组织自己的自动配置，见 `project/project-skeleton`。

## 追问与加分点

- **@ConditionalOnMissingBean 为什么只能用在自动配置类里**：它的语义是「按已处理的定义退让」，在普通配置类里依赖处理顺序，容易得到不确定结果；官方建议只在自动配置中使用。
- **自动配置为什么不用组件扫描**：扫描依赖包路径，而自动配置类在依赖 jar 里、包路径不受控；用 imports 文件显式登记更可控，也便于过滤和排序。
- **`@AutoConfigureBefore/After` 与 `@Order` 的区别**：前者约束自动配置之间的相对顺序，后者是通用排序；对自动配置类，官方优先用 `@AutoConfigureOrder` 系列。
- **排除自动配置后为什么还会生效**：检查是不是有别的 starter 传递引入了它，或配置项写在了 profile 文件里没被加载；排除项对同一配置类的多个注册入口都要覆盖。
- **条件报告能定位到什么程度**：能告诉你哪个条件没满足、缺哪个类/属性；但「为什么缺」需要自己对照依赖树和配置来源。
- **自定义自动配置怎么注册**：写 `@AutoConfiguration` 类，在 `AutoConfiguration.imports` 中登记，用 `ApplicationContextRunner` 测条件组合。

## 别踩的坑

- **自动配置类没加 `@ConditionalOnMissingBean`**：现象是用户自定义 bean 被覆盖或启动报重复定义；原因是自动配置无条件注册；修法是给可替换 bean 加退让条件。
- **依赖条件字段的注册顺序**：现象是「本地能跑、换环境不生效」，条件时有时无；原因是自动配置之间没有声明先后；修法是补 `@AutoConfigureAfter/Before`。
- **以为排除一个自动配置就排除了依赖**：现象是排除后仍加载出相关类或冲突；原因是依赖还在 classpath，别的配置也会引用；修法是按需排除或整体移除依赖。
- **把 `@ConditionalOnClass` 写成字符串类名拼错**：现象是该自动配置永远不生效且没有明显报错；原因是条件只是不匹配，不报错；修法是用 `--debug` 看条件报告，或直接引用 Class 对象获得编译期检查。
- **在自动配置里 `new` 依赖对象而不走容器**：现象是配置属性、生命周期回调都不生效；原因是对象不受容器管理；修法是注入 `ObjectProvider` 或让 Binder 绑定。