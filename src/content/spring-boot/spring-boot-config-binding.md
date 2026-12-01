---
id: spring-boot-config-binding
topic: spring-boot
title: '@ConfigurationProperties 与配置绑定'
level: 入门
readingMinutes: 8
summary: 对比 @Value 与 @ConfigurationProperties，讲清松散绑定、构造器与 record 绑定、校验、元数据以及配置来源优先级。
tags: [ConfigurationProperties, 配置绑定, 松散绑定]
sources:
  - https://docs.spring.io/spring-boot/3.5/reference/features/external-config.html
  - https://docs.spring.io/spring-boot/3.5/specification/configuration-metadata/annotation-processor.html
  - https://docs.spring.io/spring-boot/3.5/reference/features/spring-application.html
related:
  - project/project-database
  - interview/interview-config-priority
  - spring-boot/spring-boot-auto-config
---

## 一句话答案

`@Value` 适合注入单个值，写法就是占位符加 SpEL；`@ConfigurationProperties` 适合把一组有层级关系的配置绑定到一个对象上，支持松散绑定、JSR-303 校验和 IDE 元数据提示。配置项一多、结构一复杂，就应该用 `@ConfigurationProperties`，官方文档也明确说这种场景下 `@Value` 会比较笨重。

## 展开讲

### 1. 两种用法各自适合什么

| 维度 | `@Value` | `@ConfigurationProperties` |
| --- | --- | --- |
| 适合场景 | 零散的一两个值 | 一组有层级、有嵌套的配置 |
| 类型安全 | 弱，属性名是字符串 | 强，绑定到 Java 类型 |
| 原名 | 写死占位符 | 前缀 + 字段名 |
| 校验 | 需自己写逻辑 | 支持 `@Validated` + Bean Validation |
| 元数据/补全 | 无 | 有（配置处理器生成） |
| 松散绑定 | 有限（占位符需规范写法） | 完整支持 |

`@Value("${my.service.timeout}")` 把单个属性注入字段或构造参数，能写 SpEL，适合零散值。但它的属性名是写死的字符串，配置改名时编译期发现不了，也没有类型安全的批量绑定能力。

`@ConfigurationProperties(prefix = "my.service")` 则是把前缀下的属性整体绑定到一个 JavaBean 或 record 上：`my.service.timeout` 对应 `timeout` 字段，`my.service.security.username` 对应嵌套对象的 `username`。绑定由 Spring Boot 的 Binder 完成，字段多、有嵌套、需要校验时优势明显。

### 2. 松散绑定

同一个属性可以用多种写法表达，Boot 会把它们归一到规范形式。推荐在 `.properties` 和 YAML 里统一用 kebab-case，例如 `my.main-project.person.first-name`；`firstName`、`first_name` 这类写法也能绑上，环境变量则通常用大写加下划线。下面是名称归一的最小演示（真实 Binder 还会处理环境变量、集合下标等）：

```java
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 演示松散绑定的一步：把 camelCase / 下划线写法归一到推荐的 kebab-case 规范键。
 * 真实 Binder 还会处理环境变量、集合下标等，这里只演示名称归一。
 */
public class RelaxedBindingDemo {

    static String canonical(String key) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < key.length(); i++) {
            char c = key.charAt(i);
            if (c == '_') {
                out.append('-');
            } else if (c == '.') {
                out.append('.');
            } else if (Character.isUpperCase(c)) {
                if (out.length() > 0) {
                    char prev = out.charAt(out.length() - 1);
                    if (prev != '.' && prev != '-') {
                        out.append('-');
                    }
                }
                out.append(Character.toLowerCase(c));
            } else {
                out.append(c);
            }
        }
        return out.toString();
    }

    public static void main(String[] args) {
        Map<String, String> normalized = new LinkedHashMap<>();
        for (String key : new String[]{
                "my.service.first-name",
                "my.service.firstName",
                "my.service.first_name"}) {
            normalized.put(canonical(key), key);
        }
        normalized.forEach((canonical, original) -> System.out.println(canonical + " <- " + original));
    }
}
```

字段名同理：Java 里的 `firstName` 会被绑定到 `first-name`，所以属性文件里写 `first-name` 最稳，写 `firstName` 也能工作。规范键统一用 kebab-case 的好处是，占位符引用（`${...}`）和 `@ConfigurationProperties` 走同一套匹配逻辑，跨来源读取时不会因为写法不同漏掉。

### 3. 绑定方式与默认值

可变对象走 JavaBean 绑定：字段有 getter/setter，嵌套对象可以预先初始化，也可以由 Binder 通过默认构造器创建，所以类不能只有带参构造器。

不可变对象走构造器绑定：类只有一个带参构造器时直接绑定，record 天然适用，不需要额外注解；多个构造器时才需要用 `@ConstructorBinding` 指明。构造参数上可以用 `@DefaultValue` 给默认值，避免配置缺失时绑出 `null`。record 的写法更短：

```text
@ConfigurationProperties(prefix = "app.mail")
public record MailProperties(String host, @DefaultValue("25") int port, boolean ssl) {
}
```

### 4. 校验与嵌套

在 `@ConfigurationProperties` 类上标注 `@Validated`，字段上加 `jakarta.validation` 约束注解（如 `@NotNull`、`@Min`），Boot 会在绑定后触发校验。嵌套对象要让外部约束级联，字段上需要加 `@Valid`。校验失败在启动阶段抛异常，属于快速失败，比运行到业务代码才发现配置缺项要好。

### 5. 配置从哪里来、谁优先

配置绑定只解决「值怎么落到对象上」，不解决「值从哪来」。Boot 的属性来源有明确顺序：命令行参数、`SPRING_APPLICATION_JSON`、`ServletConfig`/`ServletContext` 参数、JNDI、系统属性、环境变量、`application-{profile}.properties`、`application.properties`、`@PropertySource` 等。前面的覆盖后面的；同一来源里 profile 文件覆盖默认文件。所以排查「配置没生效」时，先确认是不是被更高优先级的来源覆盖了，而不是怀疑绑定逻辑。

### 6. 注册方式与元数据

`@ConfigurationProperties` 类本身不是 bean，需要注册：标 `@Component`、用 `@EnableConfigurationProperties(MailProperties.class)`，或在启动类加 `@ConfigurationPropertiesScan` 批量扫描。自动配置里通常配合 `@EnableConfigurationProperties` 使用。

给项目加 `spring-boot-configuration-processor` 依赖（通常设为 optional），编译时会为 `@ConfigurationProperties` 生成元数据，IDE 在 `application.properties` / YAML 里就能补全属性名并显示说明。元数据只影响开发体验，不影响运行时绑定结果。

### 7. 和相邻模块的关系

配置绑定是自动配置的搭档：自动配置类用 `@EnableConfigurationProperties` 把配置对象拉进来，再据此决定装哪些 bean（见 `spring-boot-auto-config`）；配置来源优先级在启动流程里由 `Environment` 准备阶段完成（见 `spring-boot-startup`）；项目里的数据源配置就是典型例子（见 `project/project-database`）。

## 追问与加分点

- **`@Value` 能不能享受松散绑定**：占位符里写规范形式（kebab-case）时，Boot 会用统一的匹配逻辑从多种来源取值；写非规范形式时匹配范围会变小，环境变量尤其容易漏。
- **为什么构造器绑定更推荐**：配置对象天然适合不可变，构造器绑定让字段可以是 `final`，也避免了「先 new 再 set」的中间状态；record 把这件事变成语言特性。
- **绑定失败报错怎么读**：`BindException` 会带上属性名、期望类型和原始值，`@DefaultValue` 没生效、枚举值写错都在这里暴露。
- **集合怎么绑**：YAML 列表直接写，properties 用 `app.servers[0].host` 这类下标写法；列表整体被覆盖，不能用多个来源 splice 合并。
- **配置元数据为什么不是必需的**：它只是给 IDE 看的描述文件，缺失时绑定照样工作，但团队协作和排查拼写错误会麻烦很多。
- **能不能在配置对象里放敏感信息**：能放但不该明文放在仓库；用环境变量或密钥管理注入，并避免把 `toString` 打日志。

## 别踩的坑

- **把 `@ConfigurationProperties` 类当成普通 bean 随手 `new`**：现象是字段全是默认值、校验不触发；原因是绕过了 Binder；修法是让容器注入，测试用 `ApplicationContextRunner`。
- **嵌套对象只写了外层 `@Validated`、忘了字段上的 `@Valid`**：现象是外层校验生效、嵌套对象里的约束不报错；原因是校验没有级联；修法是给嵌套字段加 `@Valid`。
- **属性文件混用 `firstName`、`first_name`、`first-name`**：现象是大部分能绑上、个别环境变量失效；原因是名称写法不统一；修法是规范键统一 kebab-case。
- **以为 configuration-processor 会开启校验**：现象是有元数据但没有约束校验；原因是元数据处理器与校验是两件事；修法是加 `@Validated` 和约束注解，并确认 classpath 有 Bean Validation 实现。
- **配置对象同时有默认构造器和带参构造器却没标 `@ConstructorBinding`**：现象是绑定到空对象或报绑定错误；原因是 Binder 无法确定用哪个构造器；修法是明确标注或只保留一个构造器。