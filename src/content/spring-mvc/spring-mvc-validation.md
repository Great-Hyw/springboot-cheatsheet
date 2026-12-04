---
id: spring-mvc-validation
topic: spring-mvc
title: 参数校验：@Valid 之后发生了什么
level: 进阶
readingMinutes: 8
summary: 从 @Valid 触发校验，到异常交给全局处理器，逐步拆开参数校验这条链。
tags: [Valid, 校验, BindingResult]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-validation.html
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html
  - https://docs.spring.io/spring-boot/3.5/appendix/application-properties/index.html
related:
  - spring-mvc/spring-mvc-argument-binding
  - spring-mvc/spring-mvc-exception
  - conventions/conventions-dto-validation
---

## 一句话答案

`@Valid` 只负责触发：让参数解析器在拿到对象后调用 `Validator`，把违反约束的字段收集成 `BindingResult`。方法参数里紧跟的 `BindingResult` 会收到这些错误，没有它就直接抛 `MethodArgumentNotValidException`，由 `@ControllerAdvice` 转成 400。所以「校验」和「报错」是两个独立环节，接错了地方就会看到 500。

## 配置清单

约束注解决定规则，这里的配置决定错误怎么表达、日期怎么解析、失败信息给多少。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `@Valid` | 无 | 触发对方法参数或字段的约束校验 | 放在请求体参数上校验 body，放在字段上让嵌套对象也参与 |
| `@Validated` | 无 | Spring 自己的校验注解，支持指定分组 | 分组校验只能用它，`@Valid` 不支持 group |
| `@NotNull` / `@NotBlank` | 无 | 声明字段不能为空或不能是空白串 | `@NotBlank` 只对字符串有效，`@NotNull` 允许空串 |
| `@ControllerAdvice` | 无 | 统一把校验异常转成业务错误码 | 不写它就只能拿到 Boot 默认错误页 |
| `spring.mvc.format.date` | 无默认 | 全局日期格式 | 同时作用于 `java.util.Date` 与 `java.time.LocalDate` |
| `spring.mvc.format.date-time` | 无默认 | 全局日期时间格式 | 只影响 `LocalDateTime` 这类类型 |
| `spring.mvc.format.time` | 无默认 | 全局时间格式 | 只影响 `LocalTime` |
| `spring.mvc.message-codes-resolver-format` | 无默认 | 校验错误的 code 拼接格式 | 设成 `prefix_error_code` 后前端更容易按字段映射 |
| `server.error.include-binding-errors` | `never` | 错误响应是否包含字段错误详情 | 调试绑定失败时临时打开 |
| `spring.mvc.log-request-details` | `false` | 是否允许打印请求细节 | 校验失败时用来对照实际收到的值 |
| `spring.mvc.problemdetails.enabled` | `false` | 框架异常是否输出 ProblemDetail | 开启后校验失败的结构和其他错误保持一致 |

## 用法与示例

### @Valid 加在哪：方法参数还是字段

加在方法参数上，校验的是整个对象；加在字段上，校验的是这个字段指向的嵌套对象。两个位置语义不同，只在字段上加而参数上没有注解，等于什么都没做。

```java
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class SignupController {

    @PostMapping("/signup")
    @ResponseStatus(HttpStatus.CREATED)      // 能执行到这里说明校验已通过，状态码按成功语义固定
    public UserView signup(@Valid @RequestBody SignupRequest request) {
        // @Valid 触发校验，没写 BindingResult 时失败会抛 MethodArgumentNotValidException
        return userService.signup(request);
    }
}
```

### 嵌套与集合：@Valid 的传播规则

Bean Validation 不会自动递归进嵌套对象，字段上要再标一次 `@Valid`。集合里的元素同理，`@NotEmpty` 只管集合非空，元素内部的约束需要 `@Valid` 才会执行。

```java
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import org.springframework.format.annotation.DateTimeFormat;

import java.time.LocalDate;
import java.util.List;

public class OrderRequest {

    @NotBlank(message = "收货人不能为空")          // 字符串用 @NotBlank，空串和纯空格都算违规
    private String receiver;

    @Valid
    @NotEmpty(message = "至少选择一个商品")         // 集合非空是一层，元素内部约束要再标 @Valid 才会跑
    private List<OrderItem> items;

    @DateTimeFormat(pattern = "yyyy-MM-dd")      // 查询参数或表单绑定日期时按这个格式解析
    private LocalDate expectedDate;
}
```

### 分组校验：@Validated 指定 group

同一个 DTO 在创建和草稿两个场景的必填项不同，用分组把约束分到不同标签下，接口按需选择。约束默认属于 `Default` 组，不写 `groups` 的字段永远不会被分组校验覆盖。

```java
import jakarta.validation.groups.Default;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class DraftController {

    @PostMapping("/drafts")
    public DraftView save(@Validated({Draft.class, Default.class}) @RequestBody DraftRequest request) {
        // 只跑草稿组和默认组的约束，创建场景才必填的字段在这里可以先放过
        return draftService.save(request);
    }

    public interface Draft { }                 // 空接口只作分组标记，不承载任何逻辑
}
```

### 日期与消息码：几个全局格式开关

方法级注解只影响单个参数，跨接口统一格式要靠全局配置。`message-codes-resolver-format` 决定错误 code 长什么样，前端按 code 映射文案时它比 message 更可靠。

```yaml
spring:
  mvc:
    format:
      date: yyyy-MM-dd                  # 全局日期格式，绑定 LocalDate 时没写注解就走这里
      date-time: yyyy-MM-dd HH:mm:ss    # 日期时间单独配，避免和纯日期共用一个模式
      time: HH:mm:ss                    # 只影响 LocalTime，配好之后方法上就不必重复写注解
    message-codes-resolver-format: prefix_error_code   # 错误 code 带字段前缀，前端映射更稳定
    problemdetails:
      enabled: true                     # 框架异常输出统一结构，校验失败和业务错误的形状一致
```

### 排障：校验失败为什么变成 500

校验本身很少出错，出错的是异常没人接。先确认抛的是哪个异常类型，再确认全局处理器有没有覆盖它。

```bash
# 故意发一个字段为空的请求，确认返回 400 且带字段名，而不是 500
curl -i -X POST http://localhost:8080/signup -H 'Content-Type: application/json' -d '{"receiver":""}'

# 打开请求细节日志，看绑定进来的值是否和你以为的一致
java -jar app.jar --spring.mvc.log-request-details=true

# 看校验失败时实际抛的是哪个异常，全局处理器就照着它写
java -jar app.jar --logging.level.org.springframework.web=DEBUG 2>&1 | grep -i valid
```

## 底层它是干嘛的

MVC 在校验这件事上只做接线。请求进来后 `HandlerAdapter` 把参数交给对应的 `HandlerMethodArgumentResolver`；请求体解析器反序列化完对象，发现参数上有 `@Valid` 或 `@Validated`，就用 `SmartValidator` 跑一遍 Bean Validation。违规项以 `ObjectError`、`FieldError` 的形式存进 `BindingResult`，紧跟其后的 `BindingResult` 参数会收到它，否则解析器把结果包装成 `MethodArgumentNotValidException` 抛出。`@ModelAttribute` 那条路更早：`WebDataBinder` 在绑定每个字段时就边转换边校验，错误同样攒进 `BindingResult`，只是最终抛出的类型是 `BindException`。两条路的分水岭，就在参数有没有 `@RequestBody`。

## 追问与加分点

- **`MethodArgumentNotValidException` 和 `BindException` 什么关系？** 前者继承后者，区别只在触发路径：`@RequestBody` 抛前者，`@ModelAttribute` 抛后者，全局处理器可以统一按父类接。
- **直接标在方法参数上的约束谁校验？** Spring 6.1 起交给 `HandlerMethodValidationException`，需要类上有 `@Validated` 才生效，处理器要单独写一个。
- **`@Valid` 能校验私有字段吗？** 能，Bean Validation 通过反射读取字段，不要求提供 getter。
- **自定义约束怎么写？** 实现 `ConstraintValidator` 接口，注解上标 `@Constraint(validatedBy = ...)`，注册后用法和内置注解完全一致。
- **同一字段挂多个约束会怎样？** 全部通过才算有效，报错顺序不做保证，所以 message 要写清楚是哪条规则失败。

## 别踩的坑

- **校验失败直接 500**：现象是字段为空时返回的是 500 而不是 400。原因是 `MethodArgumentNotValidException` 没被任何处理器接住，落到了兜底。修法是写 `@ExceptionHandler(MethodArgumentNotValidException.class)` 并返回 400。
- **`@Valid` 加了却不生效**：现象是字段违规也照常进入方法体。原因是注解加在了类或字段以外的位置，或者嵌套对象缺了 `@Valid` 导致不传播。修法是确认注解在参数上，嵌套字段再标一次。
- **分组校验把默认约束也跑了**：现象是草稿接口仍然要求创建时必填的字段。原因是约束没写 `groups` 就属于 `Default` 组，而接口把默认组也一起校验了。修法是给约束显式指定 `groups`，需要都校验时再列出多个组。
- **日期格式配了仍然解析失败**：现象是全局格式配了，查询参数还是 400。原因是配置只是默认值，方法上若写了 `@DateTimeFormat` 会以方法注解为准。修法是统一到一处，别两边配不同格式。
- **方法参数校验失败返回 500**：现象是 `@RequestParam @Min(1) int page` 传 0 时没有走 400，而是 500 或错误体不符预期。原因是 Framework 6.1 起方法级校验失败抛 `HandlerMethodValidationException`，和 `MethodArgumentNotValidException` 不是同一类型，处理器只接了后者。修法是单独处理该异常（6.1+），或统一改用 `ProblemDetail` 输出。