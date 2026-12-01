---
id: spring-mvc-validation
topic: spring-mvc
title: '参数校验：@Valid、分组校验与全局错误处理'
level: 入门
readingMinutes: 8
summary: 分清对象校验与方法参数校验两条路径，讲清 @Valid 和 @Validated 的分工、分组嵌套与统一错误处理。
tags: [参数校验, Valid, Bean Validation]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-validation.html
  - https://docs.spring.io/spring-boot/3.5/reference/io/validation.html
related:
  - conventions/conventions-dto-validation
  - project/project-controller
  - knowledge/validation-in-practice
---

## 一句话答案

Spring MVC 的校验分两层：`@RequestBody`、`@ModelAttribute` 这类对象参数用 `@Valid` 触发 Bean Validation，失败抛 `MethodArgumentNotValidException`；直接写在方法参数上的约束属于方法校验，失败抛 `HandlerMethodValidationException`。分组要用 Spring 的 `@Validated` 指定，嵌套对象要在字段上加 `@Valid` 才会级联。全局错误处理最好两个异常都接住。

## 展开讲

以下机制以 Spring Framework 6.2 为基线核对；官方参考文档当前展示 latest 版本，语义与 6.2 一致。

### 先确认校验真的在生效

校验注解来自 `jakarta.validation`，但光有注解不够，classpath 上要有 JSR-303 实现，Boot 项目通常引入 `spring-boot-starter-validation`（内含 Hibernate Validator）。缺了这个 starter，注解不会报错，只是静默不校验，这是排查「为什么非法参数能进业务」时的第一检查项。

另一个隐性前提是参数来源：`@RequestBody` 由 `RequestResponseBodyMethodProcessor` 处理，`@ModelAttribute` 由 `ModelAttributeMethodProcessor` 处理，两者都会在绑定完成后调用校验；而 `@RequestParam` 上的约束走的是方法校验，是另一条路径。来源不同，异常类型和错误信息结构都不同。

### @Valid 与 @Validated

`@Valid` 是 Bean Validation 标准注解，放在参数、字段或方法返回值上，作用是触发校验并级联到嵌套对象。`@Validated` 是 Spring 的注解，多了一个 `groups` 属性，可以按分组校验；它标在类上时还会让该类的方法参与 Spring 的方法校验。

对象参数上用哪个：不分组就用 `@Valid`，要分组就把 `@Validated(UpdateGroup.class)` 标在参数上代替 `@Valid`。两者别混着标，语义重复且容易让人误判实际生效的分组。

### 对象校验与方法校验

对象校验针对一个命令对象：`@RequestBody @Valid UserForm form`，校验的是 `UserForm` 内部字段。方法校验针对方法参数本身：`@RequestParam @Min(1) int page`，约束写在参数上。Spring Framework 6.1 起 MVC 对控制器方法有内建的方法校验支持，不需要在类上标 `@Validated`；如果控制器类上仍然标了 `@Validated`，会退回 AOP 代理的方法校验路径，抛出的异常类型也不一样。要用内建支持，就把类级 `@Validated` 去掉。

### 校验在链路里的执行位置

以 `@RequestBody` 为例，一次请求的校验时序是：

1. 参数解析器读出请求体，反序列化成 DTO；反序列化失败（比如字段类型不符）直接抛 `HttpMessageNotReadableException`，此时还没进入校验。
2. 解析器检查参数上是否有校验注解（`@Valid`、`@Validated` 或自定义的 `@Constraint` 组合），有就调用 `WebDataBinder#validate`。
3. `DataBinder` 里的 `Validator` 通常是 `SpringValidatorAdapter`，它把 Bean Validation 的 `ConstraintViolation` 翻译成 `FieldError`/`ObjectError`，放进 `BindingResult`。
4. 解析器检查 `BindingResult#hasErrors`，有错误就抛 `MethodArgumentNotValidException`（这就是为什么控制器方法参数里出现 `BindingResult` 时不会抛异常：错误被交给你的参数处理了）。
5. DispatcherServlet 的异常解析器接管，交给 `@ExceptionHandler` 或默认处理器，转成 400 响应。

方法校验（参数上的 `@Min` 这类）发生在 handler 方法被调用的入口，由 `HandlerMethodValidator` 或 AOP 代理完成，所以它拿不到 `BindingResult`，只能以异常形式抛出。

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

分组不是越多越好：如果校验顺序有依赖（先校验「必填」，再校验「格式」），单靠分组做不到，需要用 `@GroupSequence` 声明顺序，而且 `@GroupSequence` 默认在当前分组上做短路——一旦前一组出错，后一组不再执行。跨字段约束（比如「开始时间早于结束时间」）要写自定义类级约束，注解放在类型上，`ConstraintValidator` 里拿整个对象比较。

嵌套对象默认不会级联：`UserForm` 里有一个 `Address address` 字段，光校验 `UserForm` 不会校验 `Address` 的字段，必须在 `address` 上标 `@Valid`。集合元素同理，`List<@Valid Item>` 或者字段上加 `@Valid` 才会逐个校验。

### 全局错误处理

对象校验失败抛 `MethodArgumentNotValidException`，方法校验失败抛 `HandlerMethodValidationException`。官方建议两个都处理，因为抛哪个取决于方法签名。前者可以 `getBindingResult().getFieldErrors()` 拿到字段名和消息，后者通过 `getAllValidationResults()` 或 visitor 按参数类型取错误。返回结构建议统一成错误码加字段级消息的列表，或者直接用 `ProblemDetail` 承载，别把整个异常对象序列化出去。

```text
// 只示意结构，不是完整编译单元；真实项目中放在 @RestControllerAdvice 里
// @ExceptionHandler(MethodArgumentNotValidException.class)
// ProblemDetail onInvalid(MethodArgumentNotValidException ex) {
//     ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
//     problem.setTitle("参数校验失败");
//     problem.setProperty("errors", ex.getBindingResult().getFieldErrors().stream()
//             .map(e -> Map.of("field", e.getField(), "message", e.getDefaultMessage()))
//             .toList());
//     return problem;
// }
```

服务层方法校验是另一条路：类上标 `@Validated`，方法参数上写约束，由 AOP 代理在调用时校验，失败抛 `ConstraintViolationException`。它依赖代理，自调用不会触发。

把错误信息映射成稳定结构时，有两件事必须做：字段名不要直接暴露数据库列名，消息不要拼接内部类名；错误列表按字段去重，同一个字段多个约束失败时只返回最具体的一条，前端才不用自己挑。

### 项目里的落点

`conventions/conventions-dto-validation` 约定的「DTO 上标验证注解、Controller 只做 `@Valid` 触发、错误统一在 `@RestControllerAdvice` 转换」正好对应上面的分层。`project/project-controller` 的创建/更新接口用分组区分校验规则，避免建两套几乎相同的 DTO。校验失败返回 400 而不是 500，是接口契约的一部分，别让默认异常页兜底。

## 追问与加分点

- **`@Valid` 和 `@Validated` 最本质的区别**：前者是标准，只负责触发和级联；后者是 Spring 扩展，带分组能力，还能开启类级方法校验。分组场景绕不开 `@Validated`。
- **为什么控制器类上标了 `@Validated` 反而拿不到内建方法校验**：类级 `@Validated` 会让方法走 AOP 代理校验，而 MVC 6.1 的内建校验只对没被代理拦截的方法生效；两者只能选一条路。
- **嵌套校验为什么总漏**：Bean Validation 不会自动递归普通对象字段，级联是显式契约，字段上必须标 `@Valid`，这一点和 JSON 反序列化是否成功无关。
- **校验消息怎么国际化**：约束的 `message` 支持 `{key}` 占位，配合 `MessageSource` 和 `messages.properties` 就能按 locale 输出，不用在注解里写死中文。
- **`@Valid` 和 `BindingResult` 同时出现时为什么不再抛异常**：参数解析器看到 `BindingResult`（或 `Errors`）参数就把错误交给它，由控制器自己决定怎么响应；这也意味着你必须显式检查 `hasErrors`，否则错误会被静默忽略。

## 别踩的坑

- 没引 `spring-boot-starter-validation`：现象是注解全都不生效且没有报错，接口看起来「校验没起作用」，原因是 classpath 里没有 JSR-303 实现、Spring 直接跳过校验，修法是查依赖树并补上 starter。
- 嵌套对象字段忘加 `@Valid`：现象是外层对象校验通过、内层非法值照样进业务，原因是 Bean Validation 不自动递归普通字段，修法是在嵌套字段或集合元素上显式标注。
- 只处理 `MethodArgumentNotValidException`：现象是参数上直接写约束的接口报 500 或空白响应，原因是方法校验抛的是 `HandlerMethodValidationException`，修法是两个异常都在 `@RestControllerAdvice` 里接住。
- 在 Service 方法参数上直接写约束却不标类级 `@Validated`：现象是非法参数照常执行，原因是没有代理就没有方法校验，修法是加类级 `@Validated` 或改在 Controller 层校验。
- 把校验异常原样返回：现象是响应里带内部字段名、类名甚至堆栈片段，原因是没有做错误映射，修法是转换成稳定的错误码 + 面向用户的消息，并统一在 advice 里脱敏。
- 用了 `@GroupSequence` 却期望所有分组都跑完再汇总错误：现象是只看到第一组错误，原因是序列组是短路语义，修法是拆成两次显式校验或改用自定义类级约束。