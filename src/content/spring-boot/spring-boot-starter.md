---
id: spring-boot-starter
topic: spring-boot
title: 'Starter 机制：依赖聚合与自动配置注册'
level: 入门
readingMinutes: 8
summary: 讲清 starter 只做依赖聚合、自动配置代码在 autoconfigure 模块，以及自定义 starter 的目录、注册文件与条件边界。
tags: [Starter, 依赖管理, 自动配置]
sources:
  - https://docs.spring.io/spring-boot/3.5/reference/using/build-systems.html
  - https://docs.spring.io/spring-boot/3.5/reference/features/developing-auto-configuration.html
related:
  - spring-boot/spring-boot-auto-config
  - interview/interview-starter-principle
  - project/project-skeleton
---

## 一句话答案

Starter 本身几乎不写代码，它只做两件事：把一组常用依赖聚合进来，再通过依赖 autoconfigure 模块把默认配置带进来。真正的自动配置类、条件判断和 imports 注册文件都在 autoconfigure 模块里。所以自定义 starter 的标准做法是拆成两个模块：starter 只有 pom，autoconfigure 放配置类和注册文件；使用方引 starter，Boot 启动时通过 imports 清单和条件注解决定装不装。版本则统一交给 `spring-boot-dependencies` 这个 BOM 或 `spring-boot-starter-parent` 管，依赖坐标里不要自己写版本号。

## 配置清单

这篇的「配置」更多是自动配置注解与开关，而不是业务属性；parent、BOM、maven 插件这类坐标见下方模块分工，依赖与注册文件也在正文里说明。下表逐行对照自动配置的开关与条件注解即可。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `@AutoConfigureAfter` | 无 | 声明自动配置在指定类之后生效 | 两个自动配置有依赖顺序时用 |
| `@AutoConfigureBefore` | 无 | 声明自动配置在指定类之前生效 | 与 @AutoConfigureAfter 二选一即可 |
| `spring.autoconfigure.exclude` | 无 | 排除指定自动配置类 | 值写全限定类名，多个用逗号分隔 |
| `@ConditionalOnWebApplication` | 无 | 仅在 Web 环境才装配 | Web starter 与普通 starter 的常见分界 |
| `@ConditionalOnMissingClass` | 无 | classpath 不存在指定类时才装配 | 与 @ConditionalOnClass 反向控制 |
| `@AutoConfiguration` | 无 | 标记自动配置类并支持排序 | Boot 3 用它取代 `@Configuration` 加 `@AutoConfigureAfter` |
| `@ConditionalOnClass` | 无 | classpath 存在指定类时才装配 | starter 做到「引了才生效」的关键 |
| `@ConditionalOnMissingBean` | 无 | 容器里没有同类型 Bean 时才注册 | 保证用户自定义能覆盖 starter 的默认值 |
| `@EnableConfigurationProperties` | 无 | 注册配置类并开启属性绑定 | 自动配置读取自身可配项的标准姿势 |
| `@ConfigurationProperties` | 无 | 把 starter 的可配项绑到一个 POJO | 前缀建议用 artifact 名，避免和业务配置撞车 |
| `@ConditionalOnProperty` | 无 | 按配置开关决定是否装配 | 用来给 starter 提供全局 enabled 开关 |
| `@ImportAutoConfiguration` | 无 | 手动导入自动配置类 | 测试切片与集成场景用，生产一般不用 |
| `@ConditionalOnBean` | 无 | 容器里已有指定 Bean 时才装配 | 与 @ConditionalOnMissingBean 成对出现 |
| `spring.main.allow-bean-definition-overriding` | false | 允许同名 BeanDefinition 覆盖 | starter 与业务同名 Bean 冲突时才用，优先条件注解 |

## 用法与示例

### 两个模块分工：starter 只聚合依赖，autoconfigure 才是代码

自定义 starter 的第一件事是拆模块。starter 模块只有一个 pom，负责把依赖组合好；autoconfigure 模块放自动配置类、条件、配置属性类和注册文件。这样使用方引 starter 时，依赖和默认配置一起到达，但代码又不会混在依赖清单里。

```xml
<!-- starter 模块自己不写一行 Java 代码，只负责把需要的依赖聚合进来 -->
<dependencies>
    <dependency>
        <groupId>com.example</groupId>
        <artifactId>sms-spring-boot-autoconfigure</artifactId>
        <version>${project.version}</version>
    </dependency>
    <!-- 依赖 spring-boot-starter 而不是 starter-web，避免把 Web 强加给使用方 -->
    <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter</artifactId>
    </dependency>
</dependencies>
```

### 写自动配置类：条件让「引了才生效」成立

autoconfigure 模块的核心是一个带条件的配置类。类级条件决定整个配置参不参与，Bean 级条件决定默认实现要不要让位，配置属性类则把使用方能配的项收拢到一个前缀下。三者配合，starter 才能既开箱即用又不霸道。

```java
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;

// 只有使用方真的引了 sms-sdk，这个自动配置才会参与解析
@AutoConfiguration
@ConditionalOnClass(SmsClient.class)
@EnableConfigurationProperties(SmsProperties.class)
public class SmsAutoConfiguration {

    // 使用方自己定义了 SmsClient 就用它的，starter 只提供缺省实现
    @Bean
    @ConditionalOnMissingBean
    public SmsClient smsClient(SmsProperties properties) {
        return new SmsClient(properties.getEndpoint());
    }
}
```

### 注册自动配置：AutoConfiguration.imports 文件

类写好了不等于生效，必须登记到 imports 文件里，Boot 启动时才会把它列为候选。文件路径和文件名都是固定的，写错位置的现象是「类在、条件也对，但就是不装配」。

```properties
# 文件路径固定在 META-INF/spring/ 下，Boot 3 只认这个文件名
com.example.sms.autoconfigure.SmsAutoConfiguration
# 一行一个类，多个自动配置用 @AutoConfiguration(after) 控制顺序而不是行序
com.example.sms.autoconfigure.SmsMetricsAutoConfiguration
```

### 在自己的项目里引 starter 并管好版本

使用方只引 starter，不写版本号，版本由 BOM 统一提供。单模块项目直接继承 `spring-boot-starter-parent`，多模块项目或已有父 POM 时改用 import 方式引入 BOM，两种方式不要混着用。

```xml
<dependencyManagement>
    <dependencies>
        <!-- 多模块项目用 BOM 统一版本，子模块引 starter 时不必写 version -->
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-dependencies</artifactId>
            <version>3.5.0</version>
            <type>pom</type>
            <scope>import</scope>
        </dependency>
    </dependencies>
</dependencyManagement>
<!-- 有了上面的 BOM，这里再引 starter 就不需要写版本号 -->
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-web</artifactId>
</dependency>
```

### 给 starter 留开关和默认值

成熟的 starter 都会给一个总开关，用 `@ConditionalOnProperty` 控制是否装配，再给每个配置项一个合理默认值。这样使用方可以整体关掉，也可以只覆盖某一项，不用改代码。

```yaml
# starter 的配置按前缀集中写，前缀用 artifact 名避免和业务配置撞车
app:
  sms:
    # 关闭后 @ConditionalOnProperty 条件不匹配，整个自动配置都不会装配
    enabled: true
    # 默认值建议写在 @ConfigurationProperties 字段上，这里只是显式覆盖
    endpoint: https://sms.example.com
```

### 验证 starter 到底装配了没有

排查 starter 问题不要靠猜，先看条件报告：装配成功会在 Positive matches 里出现，被否决则出现在 Negative matches 里。生产不方便开日志时，临时暴露 conditions 端点用 HTTP 查。

```properties
# 启动加 debug，能在条件报告里看到 SmsAutoConfiguration 是 Positive 还是 Negative
debug=true
# 也可以临时暴露 conditions 端点，在线确认是不是被某个条件否决了
management.endpoints.web.exposure.include=health,conditions
```

## 底层它是干嘛的

Starter 在链路里负责两件事：依赖聚合和默认配置的入口。它自己不参与运行时逻辑，使用方把它加进 pom 的那一刻，构建工具就按传递依赖把 SDK、自动配置模块、配置元数据处理器一起带进 classpath。真正干活的是 autoconfigure 模块：Boot 启动时扫描所有 jar 的 imports 文件，把候选自动配置类收集起来，条件注解再逐层筛选，最后像普通配置类一样注册 Bean。版本管理则交给 BOM，它是一份已经测试过的依赖组合，保证几十个 Spring 生态 jar 彼此兼容。理解这个分工就能明白：starter 里加业务代码是错位的，改默认行为应该去改 autoconfigure 模块的条件和配置属性类。

## 追问与加分点

- **starter 和 autoconfigure 为什么要拆成两个模块？** 职责不同：starter 是给使用方引的依赖入口，autoconfigure 是代码与默认配置。拆开后使用方可以只引 autoconfigure 复用自动配置，也可以做多个 starter 共享同一份自动配置，避免重复代码。
- **自定义 starter 一定要拆成两个模块吗？** 不强制，小团队可以一个模块里同时放 pom 和自动配置类。但只要这个 starter 会被多个项目引用，拆开更清晰，也方便单独发布 autoconfigure 的版本。
- **为什么自定义 starter 最好依赖 `spring-boot-starter` 而不是 `spring-boot-starter-web`？** 依赖 Web starter 等于强制所有使用方引入 Tomcat 和 MVC，非 Web 应用会被迫排除一堆东西。需要 Web 能力时应该由使用方自己引。
- **`spring-boot-configuration-processor` 为什么要标 optional？** 它只在当前模块编译期生成配置元数据，不需要传递给使用方；不标 optional 会把注解处理器传染给下游项目，增加构建负担。
- **`spring-boot-starter-parent` 和 `spring-boot-dependencies` 怎么选？** 单模块、没有既有父 POM 时用 parent 最省事；公司规范已有父 POM 或多模块工程时，用 import 方式引 BOM，parent 只保留一个。

## 别踩的坑

- **现象**：使用方引了自定义 starter，启动后自动配置却没生效，条件报告里也找不到它。**原因**：注册文件路径或文件名写错，或者仍沿用 Boot 2 的 `spring.factories`。**修法**：确认文件在 `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`，内容是一行一个全限定类名。
- **现象**：使用方自己声明的 Bean 不生效，或者启动报 Bean 定义冲突。**原因**：自动配置的 `@Bean` 没写 `@ConditionalOnMissingBean`，默认实现和用户实现同时注册。**修法**：给每个默认实现的 `@Bean` 补上该条件，让用户定义优先。
- **现象**：引了一个短信 starter，项目里却莫名其妙多了 Tomcat。**原因**：starter 的 pom 直接依赖了 `spring-boot-starter-web`。**修法**：把依赖降级为核心 starter，Web 能力交给使用方按需引入。
- **现象**：application 配置里写 starter 的属性没有 IDE 补全和提示。**原因**：没引入 `spring-boot-configuration-processor`，或者 `@ConfigurationProperties` 的字段注释没写。**修法**：加 optional 的元数据处理器依赖，给字段补 Javadoc，重新编译后元数据 JSON 才会生成。
- **现象**：升级 Boot 后启动报 `NoSuchMethodError`（如 `'void Foo.setBar(...)'`）或 `NoClassDefFoundError`。**原因**：starter 与手动依赖版本不一致，BOM 管理的版本被另一个依赖传递降级，运行期加载到旧类。**修法**：用 `mvn dependency:tree -Dincludes=groupId:artifactId` 找出实际版本，统一交给 BOM 管理，别在子模块里锁单个版本。