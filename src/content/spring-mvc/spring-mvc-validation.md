---
id: spring-mvc-validation
topic: spring-mvc
title: '参数校验：@Valid、分组校验与全局错误处理'
level: 入门
readingMinutes: 5
summary: 分清对象校验与方法参数校验两条路径，讲清 @Valid 和 @Validated 的分工、分组嵌套与统一错误处理。
tags: [参数校验, Valid, Bean Validation]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-validation.html
  - https://docs.spring.io/spring-boot/3.5/reference/io/validation.html
---

## 一句话答案

Spring MVC 的校验分两层：`@RequestBody`、`@ModelAttribute` 这类对象参数用 `@Valid` 触发 Bean Validation，失败抛 `MethodArgumentNotValidException`；直接写在方法参数上的约束属于方法校验，失败抛 `HandlerMethodValidationException`。分组要用 Spring 的 `@Validated` 指定，嵌套对象要在字段上加 `@Valid` 才会级联。全局错误处理最好两个异常都接住。

## 展开讲

以下机制以 Spring Framework 6.2 为基线核对；官方参考文档当前展示 latest 版本，语义与 6.2 一致。

### 先确认校验真的在生效

校验注解来自 `jakarta.validation`，但光有注解不够，classpath 上要有 JSR-303 实现，Boot 项目通常引入 `spring-boot-starter-validation`（内含 Hibernate Validator）。缺了这个 starter，注解不会报错，只是静默不校验，这是排查「为什么非法参数能进业务」时的第一检查项。

### @Valid 与 @Validated

`@Valid` 是 Bean Validation 标准注解，放在参数、字段或方法返回值上，作用是触发校验并级联到嵌套对象。`@Validated` 是 Spring 的注解，多了一个 `groups` 属性，可以按分组校验；它标在类上时还会让该类的方法参与 Spring 的方法校验。

对象参数上用哪个：不分组就用 `@Valid`，要分组就把 `@Validated(UpdateGroup.class)` 标在参数上代替 `@Valid`。两者别混着标，语义重复且容易让人误判实际生效的分组。

### 对象校验与方法校验

对象校验针对一个命令对象：`@RequestBody @Valid UserForm form`，校验的是 `UserForm` 内部字段。方法校验针对方法参数本身：`@RequestParam @Min(1) int page`，约束写在参数上。Spring Framework 6.1 起 MVC 对控制器方法有内建的方法校验支持，不需要在类上标 `@Validated`；如果控制器类上仍然标了 `@Validated`，会退回 AOP 代理的方法校验路径，抛出的异常类型也不一样。要用内建支持，就把类级 `@Validated` 去掉。

```java
import java.util.ArrayList;
import java.util.List;

/**
 * 演示校验的三件事：字段约束、嵌套级联、按分组决定是否校验。
 * Spring 用 Bean Validation 完成同样的判断，并把错误包装成 FieldError。
 */
public class ValidationDemo {

    interface Create {
    }

    interface Update {
    }

    record Order(String id, int amount, Address address) {
    }

    record Address(String city) {
    }

    static List<String> validate(Order order, Class<?> group) {
        List<String> errors = new ArrayList<>();
        if (group == Create.class && (order.id() == null || order.id().isBlank())) {
            errors.add("id: 创建时必须提供");
        }
        if (order.amount() <= 0) {
            errors.add("amount: 必须大于 0");
        }
        if (order.address() == null || order.address().city() == null
                || order.address().city().isBlank()) {
            errors.add("address.city: 不能为空");
        }
        return errors;
    }

    public static void main(String[] args) {
        Order order = new Order("", 0, new Address(""));
        System.out.println(validate(order, Create.class));
        System.out.println(validate(order, Update.class));
    }
}
```

### 分组与嵌套

分组用标记接口：定义 `Create`、`Update` 两个空接口，约束上写 `groups = Create.class`，参数上写 `@Validated(Create.class)`，没有声明的约束在该分组下不校验。更新场景常要求「id 必填、其他字段可选」，分组比维护两套 DTO 轻。

嵌套对象默认不会级联：`UserForm` 里有一个 `Address address` 字段，光校验 `UserForm` 不会校验 `Address` 的字段，必须在 `address` 上标 `@Valid`。集合元素同理，`List<@Valid Item>` 或者字段上加 `@Valid` 才会逐个校验。

### 全局错误处理

对象校验失败抛 `MethodArgumentNotValidException`，方法校验失败抛 `HandlerMethodValidationException`。官方建议两个都处理，因为抛哪个取决于方法签名。前者可以 `getBindingResult().getFieldErrors()` 拿到字段名和消息，后者通过 `getAllValidationResults()` 或 visitor 按参数类型取错误。返回结构建议统一成错误码加字段级消息的列表，或者直接用 `ProblemDetail` 承载，别把整个异常对象序列化出去。

服务层方法校验是另一条路：类上标 `@Validated`，方法参数上写约束，由 AOP 代理在调用时校验，失败抛 `ConstraintViolationException`。它依赖代理，自调用不会触发。

## 追问与加分点

- **`@Valid` 和 `@Validated` 最本质的区别**：前者是标准，只负责触发和级联；后者是 Spring 扩展，带分组能力，还能开启类级方法校验。分组场景绕不开 `@Validated`。
- **为什么控制器类上标了 `@Validated` 反而拿不到内建方法校验**：类级 `@Validated` 会让方法走 AOP 代理校验，而 MVC 6.1 的内建校验只对没被代理拦截的方法生效；两者只能选一条路。
- **嵌套校验为什么总漏**：Bean Validation 不会自动递归普通对象字段，级联是显式契约，字段上必须标 `@Valid`，这一点和 JSON 反序列化是否成功无关。
- **校验消息怎么国际化**：约束的 `message` 支持 `{key}` 占位，配合 `MessageSource` 和 `messages.properties` 就能按 locale 输出，不用在注解里写死中文。

## 别踩的坑

- 没引 `spring-boot-starter-validation`：注解全都不生效且没有报错，接口看起来「校验没起作用」，先查依赖树。
- 嵌套对象字段忘加 `@Valid`：外层对象校验通过，内层非法值照样进业务，尤其是多层 DTO 组合时最容易漏。
- 只处理 `MethodArgumentNotValidException`：参数上直接写约束的接口会抛 `HandlerMethodValidationException`，错误直接落到默认 500 或空白响应。
- 在 Service 方法参数上直接写约束却不标类级 `@Validated`：没有代理就没有校验，注解纯装饰。
- 把校验异常原样返回：消息里可能带内部字段名、类名甚至 SQL 片段，应该映射成稳定的错误码和面向用户的提示。