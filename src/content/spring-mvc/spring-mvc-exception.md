---
id: spring-mvc-exception
topic: spring-mvc
title: '统一异常处理与 ProblemDetail'
level: 进阶
readingMinutes: 8
summary: 讲清 @ExceptionHandler 的匹配优先级、@RestControllerAdvice 的边界，以及用 RFC 9457 统一错误响应。
tags: [ExceptionHandler, ControllerAdvice, ProblemDetail]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-exceptionhandler.html
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html
related:
  - layers/layers-exception-errorcode
  - project/project-controller
  - conventions/conventions-exception
---

## 一句话答案

异常先找当前 Controller 内的 `@ExceptionHandler`，再找 `@ControllerAdvice`/`@RestControllerAdvice` 里的全局处理器，都没有才落到容器错误页。同一层内按「最近的父类型」匹配：`NullPointerException` 会命中 `RuntimeException` 的处理器，而不是 `Exception` 的；多个 advice 之间按 `@Order` 决定谁先被问。想对外输出稳定结构，用 `ProblemDetail`（RFC 9457）或自定义错误体，别把异常 message 当响应。

## 展开讲

以下机制以 Spring Framework 6.2 为基线核对；官方参考文档当前展示 latest 版本，语义与 6.2 一致。

### 异常解析器的注册与查找

`DispatcherServlet` 初始化时把容器里的 `HandlerExceptionResolver` 收集起来，顺序是：`ExceptionHandlerExceptionResolver`（order 0，处理 `@ExceptionHandler`）→ `ResponseStatusExceptionResolver`（处理 `@ResponseStatus` 和 `ResponseStatusException`）→ `DefaultHandlerExceptionResolver`（把 `HttpRequestMethodNotSupportedException` 等映射成 4xx/5xx）。

`ExceptionHandlerExceptionResolver` 内部持有一个 `ExceptionHandlerMethodResolver` 缓存，key 是 handler 的类型，查找分两步：

1. 先用当前 handler 所属的 Controller 类找 `@ExceptionHandler` 方法；找到就直接调用。
2. 找不到再遍历 `@ControllerAdvice` 列表（按 `@Order`/`Ordered` 排序），对每个 advice 用它的 `ExceptionHandlerMethodResolver` 找匹配方法，第一个找到的胜出。

注意第二步不是「所有 advice 的方法一起比具体程度」，而是按 advice 顺序逐个问。所以高优先级 advice 里写一个 `Exception` 兜底方法，会挡住低优先级 advice 里更具体的 `BusinessException` 方法——优先级是 advice 级，不是方法级。

### 匹配优先级：最近的父类型

在同一个解析器内，`ExceptionHandlerMethodResolver#resolveMethod` 的规则是：先找与异常类型完全相等的映射，再沿异常的父类链逐级向上找，第一个命中的方法被选中。这意味着：

- `@ExceptionHandler(BusinessException.class)` 能接住所有子类，但 `@ExceptionHandler(OrderException.class)` 会优先命中更具体的那个。
- 如果异常被包装成 `ServletException`，而真正的业务异常在 `cause` 里，匹配的是外层类型；Spring 5.3 起支持在 `@ExceptionHandler` 里声明 `cause` 级别的匹配（通过 `ExceptionHandlerMethodResolver` 的两段查找：先按根异常，再按 cause），但顺序仍然是「同一层内根异常优先、cause 次之」。
- `@ExceptionHandler(Exception.class)` 当兜底不是不可以，但它会让所有未预料异常都变成 200/500 的固定结构，排查时看不到原始异常类型，至少要打日志。

### 一个 400 的完整链路

1. Controller 方法参数校验失败，抛 `MethodArgumentNotValidException`。
2. `DispatcherServlet#processHandlerException` 依次问解析器。
3. `ExceptionHandlerExceptionResolver` 先在当前 Controller 找 `@ExceptionHandler`，没有则查 advice 列表。
4. 命中 advice 中 `@ExceptionHandler(MethodArgumentNotValidException.class)` 的方法，把异常和 `HandlerMethod` 传进去。
5. 方法返回 `ProblemDetail` 或 `ResponseEntity`，由 `ServletInvocableHandlerMethod` 走返回值处理器与消息转换器写出。
6. 响应返回，`afterCompletion` 回调。

如果 handler 方法自己有 `@ExceptionHandler`，第 3 步就会短路，advice 不会参与——这是「全局处理不生效」的常见原因。

### ProblemDetail 怎么用

`ProblemDetail` 是 RFC 9457 的实现，字段固定：`type`（问题分类 URI）、`title`（简短描述）、`status`（HTTP 状态码）、`detail`（本次的具体说明）、`instance`（具体实例 URI）。扩展字段通过 `setProperty` 放进去，Spring 会把它们序列化到顶层。

两种常见用法：一是处理器直接返回 `ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "...")`；二是让异常继承 `ErrorResponseException`，Spring 自动把它转成 ProblemDetail。若想连框架异常也统一成 ProblemDetail，可以开启 `spring.mvc.problemdetails.enabled=true`，或让 advice 继承 `ResponseEntityExceptionHandler` 并覆写对应方法。注意这个开关只影响 MVC 内置异常，业务异常仍要自己处理。

### 日志与脱敏

统一异常处理的另一个职责是日志分层：4xx 是客户端输入问题，记 `warn` 且不打完整堆栈；5xx 是服务端问题，记 `error` 并打堆栈。响应里不要放 `exception.getMessage()` 原文——它可能带 SQL、文件路径、内部类名；用稳定的错误码 + 面向用户的文案，具体细节留在日志里，并给每个错误一个可检索的 traceId。

### 项目里的落点

`layers/layers-exception-errorcode` 约定「业务异常 → 错误码枚举 → advice 统一转换」；`conventions/conventions-exception` 约定「Controller 不写 try-catch，全部交给 advice」。`project/project-controller` 的接口因此只关心成功路径，失败统一返回 `{ code, message, traceId }` 或 ProblemDetail。

```java
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 用纯 JDK 模拟异常处理器的匹配：沿父类链找最近的处理器，advice 之间按顺序先问。
 * Spring 里对应 ExceptionHandlerExceptionResolver 与 ExceptionHandlerMethodResolver。
 */
public class ExceptionMatchDemo {

    static class BusinessException extends RuntimeException {
        BusinessException(String message) {
            super(message);
        }
    }

    static class OrderException extends BusinessException {
        OrderException(String message) {
            super(message);
        }
    }

    static Map<Class<? extends Throwable>, String> handlersOf(String scope) {
        Map<Class<? extends Throwable>, String> handlers = new LinkedHashMap<>();
        if ("controller".equals(scope)) {
            handlers.put(OrderException.class, "controller 处理 OrderException");
        }
        handlers.put(BusinessException.class, scope + " 处理 BusinessException");
        handlers.put(RuntimeException.class, scope + " 处理 RuntimeException");
        return handlers;
    }

    static String resolve(Map<Class<? extends Throwable>, String> handlers, Throwable error) {
        for (Class<?> type = error.getClass(); type != null; type = type.getSuperclass()) {
            String handler = handlers.get(type);
            if (handler != null) {
                return handler;
            }
        }
        return "落到容器错误页";
    }

    public static void main(String[] args) {
        Throwable error = new OrderException("订单不存在");
        System.out.println(resolve(handlersOf("controller"), error));
        System.out.println(resolve(handlersOf("advice"), error));
        System.out.println(resolve(handlersOf("advice"), new IllegalStateException("状态错误")));
    }
}
```

### 和 Filter、异步的边界

Filter 里抛出的异常发生在 `DispatcherServlet` 之前，`@ControllerAdvice` 接不到，只能由 Filter 自己写响应或交给容器错误页。异步请求的异常如果发生在异步线程里，会重新 dispatch 到 DispatcherServlet，这时能走异常解析器；但如果异步超时，走的是 `AsyncRequestTimeoutException` 路径，要单独处理。

## 追问与加分点

- **Controller 内和 advice 内的处理器谁先**：Controller 内的优先，同一层内按最近的父类型匹配；advice 之间按 `@Order` 顺序，先命中的胜出。
- **`@ExceptionHandler` 能接住 Filter 里的异常吗**：不能，Filter 在 DispatcherServlet 外层；要么在 Filter 内自己处理，要么把异常包装后转发到统一错误接口。
- **为什么不要用 `@ExceptionHandler(Exception.class)` 一把梭**：它会吞掉所有未预期异常，响应结构统一了但可观测性变差；至少要在里面记录原始异常类型与堆栈，并按 5xx 处理。
- **`@ResponseStatus` 和 `@ExceptionHandler` 怎么配合**：自定义异常上标 `@ResponseStatus`，没有 advice 时由 `ResponseStatusExceptionResolver` 处理；有 advice 时，advice 返回的 `ResponseEntity`/ProblemDetail 优先。
- **校验异常、绑定异常各是什么**：`MethodArgumentNotValidException`（`@Valid` 对象校验）、`HandlerMethodValidationException`（方法参数校验）、`BindException`（表单绑定）、`HttpMessageNotReadableException`（请求体反序列化失败），建议都在 advice 里显式接住并映射成 400。

## 别踩的坑

- 只写了 `@ControllerAdvice` 却仍在 Controller 里 try-catch：现象是全局处理器不生效、响应结构不统一，原因是 Controller 内的异常被自己吞掉了，修法是删掉重复的 try-catch，让异常冒泡到 advice。
- 高优先级 advice 写了 `Exception` 兜底：现象是低优先级 advice 里的具体异常处理器永远不执行，原因是 advice 之间按顺序问、先命中即返回，修法是调整 `@Order` 或把兜底方法放到最低优先级。
- 响应里直接返回 `e.getMessage()`：现象是前端看到 SQL 片段、类名或堆栈信息，原因是异常 message 不可控，修法是映射成错误码与固定文案，细节只进日志。
- 以为 `@ExceptionHandler` 能处理 404 静态资源异常：现象是访问不存在路径仍返回容器默认页，原因是没找到 handler 时不一定经过 DispatcherServlet 的异常流程，修法是开启 `spring.mvc.throw-exception-if-no-handler-found` 并处理 `NoHandlerFoundException`。
- 异步接口的异常在 advice 里接不到：现象是响应一直挂起或返回默认错误，原因是异常发生在异步线程、超时路径不同，修法是给 `DeferredResult`/`CompletableFuture` 设置异常回调，并单独处理超时异常。
- ProblemDetail 的扩展字段没出现：现象是 `setProperty` 的内容丢失，原因多是自己又包了一层 `ResponseEntity` 或用了自定义序列化器，修法是确认返回的是 `ProblemDetail` 本体、没被二次包装。