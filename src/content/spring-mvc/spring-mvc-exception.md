---
id: spring-mvc-exception
topic: spring-mvc
title: 异常处理：@ControllerAdvice 的边界
level: 进阶
readingMinutes: 9
summary: 讲清 @ExceptionHandler 的匹配顺序、和 Boot 错误页的关系，以及业务错误码该落在哪一层。
tags: [ControllerAdvice, ExceptionHandler, ProblemDetail]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-exceptionhandler.html
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html
  - https://docs.spring.io/spring-boot/3.5/appendix/application-properties/index.html
related:
  - spring-mvc/spring-mvc-validation
  - layers/layers-exception-errorcode
  - conventions/conventions-exception
---

## 一句话答案

`@ExceptionHandler` 是 MVC 内部唯一的异常出口：Controller 抛出异常后，框架按异常类型的精确度匹配处理器，找不到就交给 `HandlerExceptionResolver` 链，最后才落到容器的 `/error`。全局收口用 `@ControllerAdvice`，响应长什么样由处理方法的返回值决定，返回 `ProblemDetail` 就是 RFC 9457 结构，返回自定义 DTO 就是自己的错误码格式。

## 配置清单

异常处理的代码是注解，但最终响应里能出现多少信息、兜底落到哪，全是配置说了算。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `@ExceptionHandler(Exception.class)` | 无 | 声明这个类要接住哪些异常类型 | 精确类型优先于父类型，兜底放最后一个方法 |
| `@ControllerAdvice(assignableTypes)` | 无 | 限定通知只作用于某些 Controller | 不限定就对所有 Controller 生效，容易互相覆盖 |
| `@ResponseStatus` | 无 | 给异常类或处理方法指定响应状态码 | 写在异常类上意味着所有抛出点共用同一个码 |
| `spring.mvc.problemdetails.enabled` | `false` | 框架内建异常是否输出 ProblemDetail | 开启后 400、404 等有标准字段，业务异常仍要自己转 |
| `spring.mvc.log-resolved-exception` | `false` | 被处理器接住的异常是否打日志 | 想保留排查线索就打开，否则异常悄无声息 |
| `server.error.include-message` | `never` | 错误响应是否包含异常 message | 设成 `always` 会把内部信息暴露给调用方 |
| `server.error.include-binding-errors` | `never` | 是否包含字段校验错误详情 | 表单类接口排障时临时打开，生产建议关掉 |
| `server.error.include-stacktrace` | `never` | 错误响应是否包含堆栈 | 打开等于公开代码结构，任何环境都不建议 |
| `server.error.include-exception` | `false` | 是否包含异常类名 | 类名同样泄露内部实现，按需开启 |
| `server.error.include-path` | `always` | 是否包含请求路径 | 追踪 404 很有用，一般保持默认 |
| `server.error.path` | `/error` | 未处理异常最终落在哪个路径 | 自定义错误输出时，它就是你要覆盖的入口 |
| `server.error.whitelabel.enabled` | `true` | 是否启用默认错误页 | 换成自定义错误页时把它设成 false |

## 用法与示例

### 全局兜底：@ControllerAdvice 按类型分派

`@RestControllerAdvice` 等于 `@ControllerAdvice` 加 `@ResponseBody`，处理器返回值直接序列化成 JSON。多个处理器之间按异常类型的精确度匹配，所以精确异常和兜底异常要放进同一个类，靠声明顺序保证可读性。

```java
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice                        // 返回值直接写 JSON，不经过视图解析
public class OrderExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(OrderExceptionHandler.class);

    @ExceptionHandler(OrderNotFoundException.class)
    public ErrorBody notFound(OrderNotFoundException ex) {
        // 精确类型只接订单不存在，别的异常不会被这个处理器误伤
        return new ErrorBody("ORDER_NOT_FOUND", "订单不存在");
    }

    @ExceptionHandler(Exception.class)      // 兜底方法必须留日志，否则真正的缺陷会被一个 500 盖住
    public ErrorBody fallback(Exception ex) {
        log.error("unhandled request failure", ex);
        return new ErrorBody("INTERNAL_ERROR", "服务器处理失败");
    }
}
```

### 业务异常：用 ProblemDetail 输出标准结构

需要统一错误结构时，返回 `ProblemDetail` 最省事，它自带 `type`、`title`、`detail`、`status` 四个标准字段。业务自定义字段放进 `properties`，将来扩展也不会和标准字段冲突。

```java
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class PaymentExceptionHandler {

    @ExceptionHandler(PaymentFailedException.class)
    public ProblemDetail paymentFailed(PaymentFailedException ex) {
        // ProblemDetail 是 RFC 9457 的标准结构，前端按 type 和 title 统一解析
        ProblemDetail detail = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, ex.getMessage());
        // 业务码放 properties，避免污染标准字段，后续加字段也不用改前端解析逻辑
        detail.setProperty("code", "PAYMENT_FAILED");
        return detail;
    }
}
```

### 校验失败：把字段错误摊成可读列表

`@Valid` 校验失败抛的是 `MethodArgumentNotValidException`，默认信息把字段错误都塞在一句话里。全局处理器要做的就是把 `BindingResult` 里的 `FieldError` 取出来，变成前端能按字段定位的结构。

```java
import org.springframework.http.HttpStatus;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.List;

@RestControllerAdvice
public class ValidationExceptionHandler {

    @ExceptionHandler(MethodArgumentNotValidException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)        // 校验失败的语义固定是 400，不用在方法体里再拼状态码
    public ErrorBody onInvalid(MethodArgumentNotValidException ex) {
        // 逐条取字段错误，前端就能把提示渲染在对应输入框上
        List<FieldError> errors = ex.getBindingResult().getFieldErrors();
        return new ErrorBody("INVALID_ARGUMENT", errors.stream().map(FieldError::getDefaultMessage).toList());
    }
}
```

### 错误响应字段：include 系列开关怎么配

没被处理器接住的异常会落到 Boot 的错误端点，这里返回什么字段由 `server.error.include-*` 决定。排障阶段可以把信息放开，但面向外部调用方必须收紧。

```properties
# 错误信息按需带出，对外接口别设成 always，会把内部实现暴露出去
server.error.include-message=on_param
# 字段校验错误同样按需输出，表单调试时打开最方便
server.error.include-binding-errors=on_param
# 堆栈永远不要返回给客户端，日志里留一份足够定位问题
server.error.include-stacktrace=never
# 被 @ExceptionHandler 接住的异常默认不打日志，出问题时打开它才有线索
spring.mvc.log-resolved-exception=true
```

### 排障：全局处理器为什么没生效

处理器不生效通常不是注解写错，而是异常根本没走到 MVC 的解析链，或者被更宽的兜底处理器抢走。先确认异常落点，再看匹配。

```bash
# 确认兜底路径：自定义 error 路径后，这个 URL 才是未处理异常的入口
curl -sS -o /dev/null -w '%{http_code}\n' http://localhost:8080/error

# 打开 MVC 的异常日志，能看到请求最终交给了哪个解析器
java -jar app.jar --spring.mvc.log-resolved-exception=true --logging.level.org.springframework.web=DEBUG

# 用一个不存在的 id 触发业务异常，确认状态码和业务码都符合约定
curl -i http://localhost:8080/api/orders/999999
```

## 底层它是干嘛的

异常处理是一条从内到外的链。Controller 方法抛出异常后，`DispatcherServlet` 交给 `HandlerExceptionResolver` 组合器：先由 `ExceptionHandlerExceptionResolver` 在 `@ControllerAdvice` 和当前 Controller 里找 `@ExceptionHandler`，按类型精确度选最合适的方法；找不到就给 `ResponseStatusExceptionResolver`，它只看 `@ResponseStatus` 和 `ResponseStatusException`；再不行交给 `DefaultHandlerExceptionResolver`，把框架标准异常翻译成对应的 4xx 状态码。三关都没接手，异常才冒到容器，由 Boot 的 `BasicErrorController` 在 `/error` 上生成响应。所以「没被捕获」不等于异常消失，只是换了个人处理。

## 追问与加分点

- **`@ControllerAdvice` 和 `@RestControllerAdvice` 差在哪？** 后者多带 `@ResponseBody`，处理器返回值序列化成 JSON；纯页面项目用前者，返回值会被当成视图名。
- **多个通知类谁先执行？** 用 `@Order` 指定，数值小的优先；类型匹配更精确的方法优先于范围更宽的，冲突时以精确度为准而不是声明顺序。
- **`@ExceptionHandler` 能接 `Throwable` 吗？** 能，但不要拿它接 `Error`，`Exception.class` 已经够兜住业务侧的意外。
- **Filter 里抛的异常会进 `@ControllerAdvice` 吗？** 不会，Filter 在 `DispatcherServlet` 之外，异常到不了 MVC 的解析器链，要在 Filter 自己内部处理或改为转发到错误页。
- **`@ResponseStatus` 写在异常类上有什么风险？** 同一个异常在不同业务场景可能需要不同状态码，写死在类上就丧失了区分能力，越到后层越容易滥用。

## 别踩的坑

- **全局处理器怎么都不生效**：现象是抛了自定义异常，返回的还是默认错误页。原因是通知类没被组件扫描到，或者异常在 Filter 里抛出、根本进不了 MVC。修法是确认包在扫描范围内，并单独兜住 Filter 内的异常。
- **多个通知互相覆盖**：现象是同一个异常有时返回 A 格式，有时返回 B 格式。原因是多个类都写了 `Exception.class` 兜底，顺序不确定。修法是把兜底集中到一个类，或用 `@Order` 把顺序固定下来。
- **错误信息泄露内部细节**：现象是响应里出现 SQL 片段或类名。原因是 `server.error.include-message` 被设成了 `always`。修法是改回 `never`，对外只给固定文案加业务码。
- **想统一处理 404 却收不到异常**：现象是写了 `NoHandlerFoundException` 的处理器但从不触发。原因是默认静态资源处理器会接住未命中的请求，改抛 `NoResourceFoundException`。修法是改为处理这个新异常，或直接给 `/error` 做统一输出。
- **路径拼对但方法用错，返回 405**：现象是接口明明存在，请求却返回 405。原因是映射方法不匹配，框架抛 `HttpRequestMethodNotSupportedException` 并在响应头给出 `Allow`。修法是核对 `@GetMapping`/`@PostMapping`，或检查网关、前端是否改写了 HTTP 方法。