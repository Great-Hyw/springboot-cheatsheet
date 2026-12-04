---
id: spring-boot-auto-config
topic: spring-boot
title: 自动配置原理：从@EnableAutoConfiguration说起
level: 进阶
readingMinutes: 9
summary: 讲清 @EnableAutoConfiguration 的导入选择器、imports 清单与条件过滤，并给出自定义自动配置与排除的写法。
tags: [自动配置, AutoConfiguration, 条件装配]
sources:
  - https://docs.spring.io/spring-boot/3.5/reference/using/auto-configuration.html
  - https://docs.spring.io/spring-boot/3.5/reference/features/developing-auto-configuration.html
  - https://docs.spring.io/spring-boot/3.5/appendix/application-properties/index.html
related:
  - spring-boot/spring-boot-conditional
  - interview/interview-auto-configuration
  - project/project-skeleton
---

## 一句话答案

自动配置不是运行时代码生成，而是启动时按约定注册一批普通配置类，再由条件注解决定装不装。`@SpringBootApplication` 里的 `@EnableAutoConfiguration` 会导入 `AutoConfigurationImportSelector`，它读取每个 jar 里的 `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`，先按 classpath 快速过滤，再按 `@AutoConfiguration` 的先后排序，最后交给容器当普通配置类解析。想关掉某个自动配置，用 `spring.autoconfigure.exclude` 或启动类上的 `exclude`；想查它为什么没生效，加 `debug=true` 看条件评估报告。

## 配置清单

自动配置相关的配置不多，真正要记的是「怎么排除」和「怎么看到它为什么没生效」两件事。下表属性名可以直接粘进配置文件，注解类的那几行是写自定义自动配置时必用的。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `spring.autoconfigure.exclude` | 无 | 按全限定类名排除自动配置类 | 多个用逗号分隔；与 `@EnableAutoConfiguration(excludeName)` 等价 |
| `@SpringBootApplication(exclude)` | 无 | 在启动类上排除自动配置类 | 写 Class 字面量，类名写错编译期就报错，比字符串稳 |
| `spring.main.web-application-type` | 无（按 classpath 推断） | 指定 SERVLET / REACTIVE / NONE | 要容器但不起 Web 服务时设 NONE |
| `spring.main.allow-bean-definition-overriding` | false | 允许同名 Bean 定义覆盖 | 自动配置普遍带 `@ConditionalOnMissingBean`，一般不用开 |
| `debug` | false | 打开调试日志并打印条件评估报告 | 等价于 `--debug` 启动参数；报告分 Positive / Negative matches |
| `management.endpoints.web.exposure.include` | health | 通过 HTTP 暴露的 Actuator 端点 | 要在线看条件报告，先把 conditions 加进来 |
| `management.endpoint.conditions.access` | 未显式设置（默认 unrestricted） | conditions 端点的访问级别 | 设 none 时端点直接不注册，read-only 只读，配合 Security 收紧 |
| `@AutoConfiguration(after)` | 无 | 声明当前自动配置在指定类之后解析 | Boot 3 用它取代 `@Configuration` 加 `@AutoConfigureAfter` |
| `@ConditionalOnClass` | 无 | classpath 存在指定类时才生效 | 类级条件，缺依赖时整块配置直接跳过 |
| `@ConditionalOnMissingBean` | 无 | 容器里没有同类型 Bean 时才注册 | 给用户自定义让路，自动配置的默认实现全靠它 |

## 用法与示例

### 先认入口：@SpringBootApplication 是三个注解的组合

`@SpringBootApplication` 只是把 `@SpringBootConfiguration`、`@EnableAutoConfiguration`、`@ComponentScan` 打包在一起，其中只有 `@EnableAutoConfiguration` 和自动配置有关。真正干活的是它通过 `@Import` 引入的 `AutoConfigurationImportSelector`。下面这个启动类顺手排除了数据源自动配置，适合没有数据库的纯任务应用。

```java
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration;

// exclude 写在启动类上，编译期就能发现类名写错，比用属性字符串安全
@SpringBootApplication(exclude = DataSourceAutoConfiguration.class)
public class PayApplication {

    public static void main(String[] args) {
        // run 内部触发 @EnableAutoConfiguration 的导入，用户 Bean 在这之后才注册
        SpringApplication.run(PayApplication.class, args);
    }
}
```

### 写一个自己的自动配置类

自定义自动配置要同时表达三件事：什么时候参与（类级条件）、在谁之后解析（排序）、用户已有实现时是否让位（Bean 级条件）。缺了让位条件，用户的自定义 Bean 就会被默认实现顶掉。

```java
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration;
import org.springframework.context.annotation.Bean;

// @AutoConfiguration 是 Boot 3 的自动配置标记，after 保证它在数据源配好之后再解析
@AutoConfiguration(after = DataSourceAutoConfiguration.class)
@ConditionalOnClass(SmsClient.class)
@ConditionalOnProperty(prefix = "app.sms", name = "enabled", havingValue = "true", matchIfMissing = true)
public class SmsAutoConfiguration {

    // 用户自己声明了 SmsClient 就退让，这是自动配置能被覆盖的关键约定
    @Bean
    @ConditionalOnMissingBean
    public SmsClient smsClient(SmsProperties properties) {
        return new SmsClient(properties.getEndpoint());
    }
}
```

### 注册自动配置：imports 清单文件

Boot 3 不再从 `spring.factories` 读取自动配置，改为每个 jar 自己的 imports 文件，一行一个类名。路径是固定的，写错位置等于没注册。下面就是自己 autoconfigure 模块里那个注册文件的内容。

```properties
# Boot 3 的注册文件，一行一个自动配置类全限定名，空行和 # 注释会被忽略
com.example.sms.autoconfigure.SmsAutoConfiguration
com.example.sms.autoconfigure.SmsHealthAutoConfiguration
# 不要靠文件里的行序控制先后，顺序由类上的 @AutoConfiguration(after/before) 决定
```

### 关掉某个自动配置的三种方式

属性、注解、imports 文件都能排除，但适用场景不同：属性适合按环境区分，注解适合全局写死，直接改 imports 只在你维护那个 jar 时可用。下面用属性方式演示，并顺手打开条件报告。

```yaml
# 属性方式最灵活，可以只在某个 profile 的配置文件里排除，其他环境照常启用
spring:
  autoconfigure:
    exclude:
      - org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration
      - org.springframework.boot.autoconfigure.security.servlet.SecurityAutoConfiguration
# 打开条件报告：启动日志会列出每一条自动配置是被哪个条件通过或否决的
debug: true
```

### 用 conditions 端点在线看条件报告

生产不方便开 debug 日志时，把 conditions 端点暴露出来，用 HTTP 查同一份条件评估结果。它只读，但会泄露 classpath 与配置结构，记得加鉴权。

```properties
# conditions 端点返回的正是启动时那份条件评估报告，不用重启就能查
management.endpoints.web.exposure.include=health,conditions
# 只读访问就够用，写权限没有意义，收紧到 read-only
management.endpoint.conditions.access=read-only
```

## 底层它是干嘛的

自动配置在链路里负责把第三方 jar 的默认装配方案接进容器，同时保证用户配置优先。`@EnableAutoConfiguration` 通过 `AutoConfigurationImportSelector` 收集 classpath 上所有 jar 的 imports 清单，先做一轮基于 classpath 的快速过滤，把依赖根本不在的候选直接扔掉；然后去重，按 `@AutoConfiguration` 的 before 与 after 排序，得到最终候选列表。这些候选类随后和普通配置类一样进入解析流程，类上的条件注解决定它是否注册、注册哪些 Bean。`@ConditionalOnMissingBean` 之所以重要，是因为自动配置类解析时用户配置类通常已经注册完，条件能读到已有的 Bean 定义，从而实现用户定义优先。整个过程的结果被记录进 `ConditionEvaluationReport`，debug 日志与 conditions 端点读的就是它。

## 追问与加分点

- **自动配置类和普通配置类有什么区别？** 解析方式完全一样，区别只在发现机制：普通配置类靠组件扫描，自动配置类靠 imports 清单加条件过滤。所以把自动配置类手动写进 `@Import` 也能用，只是失去条件带来的按需装配。
- **为什么自动配置类几乎都带 `@ConditionalOnMissingBean`？** 它是自动配置与用户配置的分界线。没有它，用户自己定义的 Bean 会和默认实现冲突或直接被顶掉；有了它，用户只要声明同类型 Bean 就能接管默认行为。
- **`AutoConfiguration.imports` 与 `spring.factories` 是什么关系？** Boot 3 用前者取代了后者，`spring.factories` 里的 `EnableAutoConfiguration` 键不再被读取，其他用途如 `EnvironmentPostProcessor` 仍然可用。升级 Boot 3 时自定义 starter 必须改注册文件。
- **自动配置能保证 Bean 的加载顺序吗？** 只能保证配置类解析的先后，不能保证 Bean 的初始化顺序。`@AutoConfiguration(after)` 影响的是定义注册顺序，运行期依赖关系仍要交给依赖注入或 `@DependsOn`。
- **`debug=true` 报告里的 Positive 与 Negative matches 怎么看？** Positive 是条件通过、确实参与装配的配置；Negative 是被某个条件否决的。排查 Bean 为什么没注入，先看 Negative 里有没有目标类，再看具体是哪个条件没满足。

## 别踩的坑

- **现象**：加了依赖但对应的自动配置没生效，启动日志里也看不到报错。**原因**：类级条件不满足，比如 `@ConditionalOnClass` 指定的类被 provided 作用域排除在运行期 classpath 之外。**修法**：设 `debug=true` 看 Negative matches 里被哪个条件否决，把依赖改成 runtime 或 compile 作用域。
- **现象**：`spring.autoconfigure.exclude` 写了类名，启动却报找不到类。**原因**：属性值要求全限定类名，写成简单类名或带空格都会解析失败，而且属性方式绑定时不校验类是否存在。**修法**：改成 `org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration` 这种全名，或者改用启动类 `exclude = Xxx.class` 让编译器检查。
- **现象**：自定义 starter 在 Boot 3 项目里完全不生效。**原因**：仍然沿用 Boot 2 的 `spring.factories` 注册方式，Boot 3 只读 imports 文件。**修法**：把文件挪到 `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`，并给类加 `@AutoConfiguration`。
- **现象**：用户自己定义的 Bean 被覆盖，运行行为变得莫名其妙。**原因**：自动配置类的 `@Bean` 没写 `@ConditionalOnMissingBean`，或自动配置的排序让它在用户配置之后解析。**修法**：给默认实现的 `@Bean` 补上 `@ConditionalOnMissingBean`，并用 `@AutoConfiguration(after)` 明确先后。
- **现象**：自动配置类加载时抛 `NoClassDefFoundError`，指向某个可选依赖的类。**原因**：依赖在编译期存在、运行期被 provided 作用域排除或被裁剪打包，类路径条件通过而真正实例化时类缺失。**修法**：把依赖声明为 runtime/compile，或把使用点收进条件内部；先用 `debug` 报告确认失败的是哪个自动配置类。