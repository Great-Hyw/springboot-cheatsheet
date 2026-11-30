---
id: spring-boot-starter
topic: spring-boot
title: Starter 机制：依赖聚合与自动配置注册
level: 入门
readingMinutes: 5
summary: 讲清 starter 只是依赖聚合、自动配置代码在 autoconfigure 模块，以及自定义 starter 的目录与注册方式。
tags: [Starter, 依赖管理, 自动配置]
sources:
  - https://docs.spring.io/spring-boot/3.5/reference/using/build-systems.html
  - https://docs.spring.io/spring-boot/3.5/reference/features/developing-auto-configuration.html
---

## 一句话答案

Starter 本身几乎不写代码，它是一组依赖的描述符：把某个技术栈常用的一批库聚合起来，让使用者只加一个依赖就能开始。真正的自动配置代码放在配套的 autoconfigure 模块里，通过 `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` 注册。所以「加依赖」和「配 bean」是两件事，分别由 starter 和 autoconfigure 承担。

## 展开讲

### Starter 解决的是依赖版本与组合问题

不用 starter 时，接一个技术栈要自己找驱动、连接池、模板类，还要保证这些库的版本互相兼容。官方 starter 的价值在于：它把一批常用依赖打包，并且这些依赖的版本由 Spring Boot 的依赖管理统一给出，避免使用者逐个试版本。`spring-boot-starter` 是最基础的聚合，包含自动配置支持、日志和 YAML；`spring-boot-starter-web`、`spring-boot-starter-data-jpa` 这类则是按技术栈聚合。

### 官方命名规则

官方 starter 统一使用 `spring-boot-starter-*` 前缀。第三方项目不要占用这个前缀，官方文档的建议是：以项目名开头，例如 `thirdpartyproject-spring-boot-starter`。这样在 IDE 里搜索依赖时，一眼能分清哪些是官方维护、哪些是第三方。

### starter 与 autoconfigure 的分工

官方建议一个完整的自定义 starter 拆成两个模块：

- autoconfigure 模块：放自动配置类、`@ConfigurationProperties`、自定义回调接口，以及上面那个 imports 注册文件；
- starter 模块：只放一个 `pom.xml`，依赖 autoconfigure 模块、目标库本身，以及需要的基础依赖。

如果自动配置很简单、没有可选特性，两个模块合并成一个 starter 也完全可以。命名上，autoconfigure 模块叫 `acme-spring-boot`，starter 叫 `acme-spring-boot-starter`；只有一个模块时，直接叫 `acme-spring-boot-starter`。测试用的 starter 用 `-test` 后缀。

### 注册文件长什么样

Boot 3 的自动配置类必须在 autoconfigure 模块的 `src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` 里登记，一行一个全限定类名，`#` 开头是注释。下面是解析这个文件的纯 JDK 示例：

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

模块的 `pom.xml` 大致是：autoconfigure 模块依赖 `spring-boot-autoconfigure` 与目标库；starter 模块依赖 autoconfigure 模块和目标库。官方对 starter 的定性是「聚合 autoconfigure 模块、目标库与通常够用的其他依赖」，并没有逐字依赖清单，再依赖 `spring-boot-starter` 属于常见工程约定而非官方规定。版本交给 Spring Boot 的依赖管理，starter 里不要随手写死版本。

### 什么时候不该做 starter

Starter 的本质是「给一类使用场景提供有主见的默认值」。如果只是公司内部两个服务复用几个工具类，直接做成普通库更简单；硬包一层 starter，反而把依赖选择权藏起来了。官方也提醒：starter 不要塞一堆可选依赖，否则会把用不到的东西强加给所有使用者。

## 追问与加分点

- **为什么用户只引 starter，自动配置就生效**：starter 传递依赖了 autoconfigure 模块，后者的 jar 里带着 imports 文件；Boot 启动时读取这个文件，把候选配置类加载进来，再由条件注解决定装不装。
- **能不能只引 autoconfigure 模块**：可以，官方明确说这是支持的用法，适合想自己挑依赖组合的人，只是少了 starter 提供的默认依赖集合。
- **starter 里要写 `spring-boot-maven-plugin` 吗**：不需要。starter 是给别的应用用的依赖，不是可执行应用，插件配置属于应用模块。
- **配置项怎么放**：自定义 starter 的配置键要使用自己的命名空间，不要占用 `server`、`management`、`spring` 这些 Spring Boot 已用的前缀，否则容易冲突。

## 别踩的坑

- 只建了 starter 模块、忘了在 autoconfigure 模块里写 imports 注册文件：依赖加上了，但自动配置永远不会被加载，表现为「什么都没发生」。
- 把自动配置类放进 starter 模块并指望组件扫描扫到：自动配置不靠扫描，且这样会破坏加载顺序，条件判断可能失效。
- 给第三方 starter 起名 `spring-boot-starter-xxx`：前缀是官方保留的，第三方应按项目名命名。
- 在 starter 里塞大量 optional 依赖或写死版本：前者强迫所有使用者接受不需要的库，后者会让应用在升级 Boot 时出现版本冲突。