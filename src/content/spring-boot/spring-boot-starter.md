---
id: spring-boot-starter
topic: spring-boot
title: Starter 机制：依赖聚合与自动配置注册
level: 入门
readingMinutes: 8
summary: 讲清 starter 只是依赖聚合、自动配置代码在 autoconfigure 模块，以及自定义 starter 的模块划分、注册文件和条件边界。
tags: [Starter, 依赖管理, 自动配置]
sources:
  - https://docs.spring.io/spring-boot/3.5/reference/using/build-systems.html
  - https://docs.spring.io/spring-boot/3.5/reference/features/developing-auto-configuration.html
  - https://docs.spring.io/spring-boot/3.5/reference/features/external-config.html
related:
  - project/project-skeleton
  - interview/interview-starter-principle
  - spring-boot/spring-boot-auto-config
---

## 一句话答案

Starter 本身几乎不写代码，它是一组依赖的描述符：把某个技术栈常用的一批库聚合起来，让使用者只加一个依赖就能开始。真正的自动配置代码放在配套的 autoconfigure 模块里，通过 `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` 注册。所以「加依赖」和「配 bean」是两件事，分别由 starter 和 autoconfigure 承担，混在一起就会得到「依赖加了但什么也没发生」的结果。

## 展开讲

### 1. Starter 解决的是依赖版本与组合问题

不用 starter 时，接一个技术栈要自己找驱动、连接池、模板类，还要保证这些库的版本互相兼容。官方 starter 的价值在于：它把一批常用依赖打包，并且这些依赖的版本由 Spring Boot 的依赖管理（`spring-boot-dependencies` BOM）统一给出，避免使用者逐个试版本。`spring-boot-starter` 是最基础的聚合，包含自动配置支持、日志和 YAML；`spring-boot-starter-web`、`spring-boot-starter-data-jpa` 这类则是按技术栈聚合。

从依赖图上看，starter 通常只是一个几乎没有源码的 jar，`pom.xml` 里声明对目标库和 autoconfigure 模块的依赖。使用者引入 starter 后，Maven/Gradle 会把整条传递依赖树拉下来，这正是「一个依赖接一个技术栈」的实现方式。

### 2. 官方命名规则

官方 starter 统一使用 `spring-boot-starter-*` 前缀。第三方项目不要占用这个前缀，官方文档的建议是：以项目名开头，例如 `thirdpartyproject-spring-boot-starter`。这样在 IDE 里搜索依赖时，一眼能分清哪些是官方维护、哪些是第三方。

### 3. starter 与 autoconfigure 的分工

官方建议一个完整的自定义 starter 拆成两个模块：

| 模块 | 放什么 | 命名 |
| --- | --- | --- |
| autoconfigure | 自动配置类、`@ConfigurationProperties`、自定义回调接口、`AutoConfiguration.imports` | `acme-spring-boot` |
| starter | 只放 `pom.xml`，依赖 autoconfigure 模块、目标库和基础依赖 | `acme-spring-boot-starter` |

如果自动配置很简单、没有可选特性，两个模块合并成一个 starter 也完全可以，此时直接叫 `acme-spring-boot-starter`；测试用的 starter 加 `-test` 后缀。拆分的意义在于：想只引 autoconfigure、自己挑依赖组合的人可以绕过 starter，官方明确支持这种用法。

### 4. 自定义 starter 的落地步骤

1. autoconfigure 模块的 `pom.xml` 依赖 `spring-boot-autoconfigure` 和目标库（目标库设为 optional 或 provided，由使用者决定是否引入）。
2. 写自动配置类：`@AutoConfiguration` + `@ConditionalOnClass(目标库的核心类)` + `@ConditionalOnMissingBean`，需要配置项时加 `@EnableConfigurationProperties`。
3. 写 `@ConfigurationProperties` 类，配置键用自己的命名空间，不要占用 `server`、`management`、`spring` 这类前缀。
4. 在 `src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` 里一行一个全限定类名登记，`#` 开头是注释。
5. 用 `ApplicationContextRunner` 写测试，覆盖「类存在时装配」「用户自定义 bean 时退让」「属性缺失时默认值」三种情况。

第 4 步最容易被忘。Boot 3 不再通过 `spring.factories` 加载自动配置，文件写错位置或名字拼错，依赖全在、配置类就是不生效。

### 5. 注册文件长什么样

下面解析这个文件，只保留「一行一个类名、空行和注释跳过」的最小规则：

```java
import java.io.BufferedReader;
import java.io.IOException;
import java.io.StringReader;
import java.util.ArrayList;
import java.util.List;

/**
 * 模拟 Spring Boot 3 读取 AutoConfiguration.imports 的最小逻辑：
 * 一行一个类名，空行和 # 注释跳过。
 */
public class AutoConfigurationImportsParser {

    static List<String> parse(String content) throws IOException {
        List<String> classes = new ArrayList<>();
        try (BufferedReader reader = new BufferedReader(new StringReader(content))) {
            String line;
            while ((line = reader.readLine()) != null) {
                String text = line.strip();
                if (text.isEmpty() || text.startsWith("#")) {
                    continue;
                }
                classes.add(text);
            }
        }
        return classes;
    }

    public static void main(String[] args) throws IOException {
        String imports = """
                # 自定义 starter 的自动配置登记
                com.acme.autoconfigure.AcmeAutoConfiguration
                com.acme.autoconfigure.AcmeMetricsAutoConfiguration
                """;
        System.out.println(parse(imports));
    }
}
```

真实实现还会做去重、排序和条件过滤，但加载入口就是「读这个文件、拿到候选类列表」。

### 6. 为什么用户只引 starter，自动配置就生效

starter 传递依赖了 autoconfigure 模块，后者的 jar 里带着 imports 文件；Boot 启动时读取候选配置类，再逐个跑条件注解，决定装不装。所以链路上有三道关卡：依赖有没有传递进来、注册文件有没有列上、条件满不满足。任何一道断了，表现都是「依赖在、bean 没有」。

### 7. 什么时候不该做 starter

Starter 的本质是「给一类使用场景提供有主见的默认值」。如果只是公司内部两个服务复用几个工具类，直接做成普通库更简单；硬包一层 starter，反而把依赖选择权藏起来了。官方也提醒：starter 不要塞一堆可选依赖，否则会把用不到的东西强加给所有使用者。

## 追问与加分点

- **只引 autoconfigure 模块行不行**：可以，官方明确支持，适合想自己挑依赖组合的人，只是少了 starter 提供的默认依赖集合。
- **starter 里要写 `spring-boot-maven-plugin` 吗**：不需要。starter 是给别的应用用的依赖，不是可执行应用，插件配置属于应用模块。
- **配置项怎么放**：自定义 starter 的配置键要使用自己的命名空间，并用 kebab-case；占位符引用和绑定走同一套名称归一逻辑。
- **条件注解写在哪一层**：类级条件决定整个自动配置是否装配，方法级条件决定单个 bean 是否装配；用户自定义 bean 的退让要靠 `@ConditionalOnMissingBean`。
- **为什么测试 starter 要专门写**：自动配置的坑几乎都在条件组合上，`ApplicationContextRunner` 能在不起完整应用的情况下验证每种组合。
- **第三方 starter 的版本策略**：跟 Spring Boot 大版本对齐，比如 Boot 3.x 的 starter 用 3.x 版本号，避免用户误引 Boot 2 的依赖。

## 别踩的坑

- **只建了 starter 模块、忘了写 imports 注册文件**：现象是依赖加上了、自动配置永远不加载；原因是 Boot 3 不再扫描 `spring.factories` 里的自动配置；修法是补上 `AutoConfiguration.imports` 并确认路径。
- **把自动配置类放进 starter 模块并指望组件扫描**：现象是本地能跑、作为依赖引入后失效；原因是自动配置不靠扫描，扫描范围也不包含依赖 jar 内的包；修法是按约定放在 autoconfigure 模块并注册。
- **自动配置类没加 `@ConditionalOnMissingBean`**：现象是用户自定义的 bean 被覆盖或启动冲突；原因是自动配置在用户配置之后装配却仍强行注册；修法是给每个可替换 bean 加退让条件。
- **给第三方 starter 起名 `spring-boot-starter-xxx`**：现象是看起来像官方组件、升级时混淆；原因是前缀官方保留；修法是按项目名加前缀命名。
- **starter 里塞大量 optional 依赖或写死版本**：现象是依赖冲突、升级 Boot 时版本对不上；原因是破坏了 BOM 的版本管理；修法是只声明必要依赖、版本交给 Boot 管理。