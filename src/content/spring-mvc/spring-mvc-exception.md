---
id: spring-mvc-exception
topic: spring-mvc
title: '统一异常处理与 ProblemDetail'
level: 进阶
readingMinutes: 6
summary: 讲清 @ExceptionHandler 的匹配优先级、@RestControllerAdvice 的边界，以及用 RFC 9457 统一错误响应。
tags: [ExceptionHandler, ControllerAdvice, ProblemDetail]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-exceptionhandler.html
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html
---

## 一句话答案

统一异常处理的主线是：方法上抛出的异常先找当前 Controller 里的 `@ExceptionHandler`，再找 `@ControllerAdvice` 里注册的全局处理器，都没接住才落到容器错误页。多个 handler 都能匹配时，选异常继承链上最近的那一个；全局处理器之间按 `@Order` 排序。响应格式建议用 RFC 9457 的 `ProblemDetail`，日志在服务端留全量，响应体只给客户端该看的信息。

## 展开讲

以下机制以 Spring Framework 6.2 为基线核对；官方参考文档当前展示 latest 版本，语义与 6.2 一致。

### 两种注册位置

`@ExceptionHandler` 可以写在 `@Controller` 里，只对当前控制器生效；更常见的是写在 `@ControllerAdvice` 类里全局生效，`@RestControllerAdvice` 等于 `@ControllerAdvice` 加 `@ResponseBody`，方法返回值直接序列化成响应体。Advice 可以用 `basePackages`、`annotations`、`assignableTypes` 限定作用范围，大型项目按业务域拆多个 advice 比堆一个大类好维护。

匹配时，当前 Controller 自己的 handler 优先；没有再去 advice 里找，advice 之间的顺序由 `@Order` 或 `Ordered` 决定。异常匹配支持包装异常的 cause，所以业务异常被包在别的异常里也能被对应 handler 接住。

### 优先级细节

官方文档强调两点：一是「根异常匹配优先于 cause 匹配」，但这个比较只在同一个 Controller 或同一个 advice 内部成立；二是优先级更高的 advice 里的 cause 匹配，会优先于优先级更低的 advice 里的根异常匹配。这解释了为什么在多个 advice 共存时，给主异常映射的那个 advice 配一个明确的顺序非常重要。

```java
import java.util.List;

/**
 * 演示异常处理方法的匹配：优先选异常继承链上最近的那一个。
 * Spring MVC 在同一个 Controller 或 advice 内按同样的规则挑 @ExceptionHandler。
 */
public class ExceptionMatchDemo {

    static class BizException extends RuntimeException {
    }

    static class NotFoundException extends BizException {
    }

    record Rule(Class<? extends Throwable> type, String handler) {
        boolean matches(Throwable error) {
            return type.isInstance(error);
        }
    }

    static String resolve(List<Rule> rules, Throwable error) {
        Rule best = null;
        int bestDistance = Integer.MAX_VALUE;
        for (Rule rule : rules) {
            if (rule.matches(error)) {
                int distance = distance(rule.type(), error.getClass());
                if (distance < bestDistance) {
                    best = rule;
                    bestDistance = distance;
                }
            }
        }
        return best == null ? "无匹配，交给默认错误处理" : best.handler();
    }

    static int distance(Class<?> type, Class<?> actual) {
        int d = 0;
        for (Class<?> c = actual; c != null; c = c.getSuperclass()) {
            if (c == type) {
                return d;
            }
            d++;
        }
        return Integer.MAX_VALUE;
    }

    public static void main(String[] args) {
        List<Rule> rules = List.of(
                new Rule(BizException.class, "handleBiz"),
                new Rule(NotFoundException.class, "handleNotFound"));
        System.out.println(resolve(rules, new NotFoundException()));
    }
}
```

### 用 ProblemDetail 统一格式

`ProblemDetail` 是 RFC 9457 的载体，标准字段有 `type`、`title`、`status`、`detail`、`instance`，自定义字段放进 `properties`，Jackson 会把它们平铺到顶层 JSON。`@ExceptionHandler` 直接返回 `ProblemDetail`，或者返回 `ResponseEntity<ProblemDetail>`，Spring 会按 `application/problem+json` 渲染。`status` 字段决定 HTTP 状态码，不需要再额外设。

要统一处理框架内置异常（参数绑定失败、405 等），可以继承 `ResponseEntityExceptionHandler` 并注册为 advice；Spring Boot 里更方便的方式是打开 `spring.mvc.problemdetails.enabled`，它会自动配置一个处理内置异常的 advice，你再补自己的业务异常 handler 即可。

### 日志与脱敏

错误响应的原则是「服务端可追溯，客户端看不懂内部实现」。日志里记录异常堆栈、请求标识、关键业务参数；响应体里只放稳定的错误码、可读消息和必要的字段级提示，不要把堆栈、SQL、文件路径、内部服务名返回出去。4xx 通常按 warn 记录且不打完整堆栈，5xx 才按 error 记录堆栈，避免日志被无效信息淹没。

## 追问与加分点

- **`@ExceptionHandler` 能接住 Filter 里的异常吗**：不能。它工作在 `DispatcherServlet` 内部，而 Filter 在 Servlet 之外；Filter 抛出的异常要由 Filter 自己处理或交给容器错误页，这是两套机制。
- **为什么不要用 `Exception.class` 一把兜底**：兜底会把 404、405、参数错误这些本该是 4xx 的异常也变成 500，客户端无法区分是自己的问题还是服务端的问题。让内置异常走默认处理，只兜业务未预期异常。
- **`@ResponseStatus` 和 `@ExceptionHandler` 怎么配合**：自定义异常上标 `@ResponseStatus` 可以省掉 handler；但想统一响应体格式时，还是 handler 更灵活，状态码通过 `ProblemDetail.status` 或 `ResponseEntity` 指定。
- **返回自定义错误对象可以吗**：可以，任何返回值都能被消息转换器序列化；用 `ProblemDetail` 的好处是字段语义有标准、跨服务错误格式一致，网关和前端不用为每个服务写适配。

## 别踩的坑

- `@ExceptionHandler` 返回错误体却没设置状态码：默认会按 200 返回，客户端以为请求成功；要么返回 `ResponseEntity`，要么用 `ProblemDetail.status` 明确状态。
- 全局兜底 `Exception` 把参数校验失败也吞成 500：`MethodArgumentNotValidException` 这类内置异常有自己的 400 语义，兜底之前先让它们走默认解析器。
- 把 `ex.getMessage()`、堆栈直接返回前端：既泄露内部实现，也可能把 SQL、路径、类名暴给攻击者，日志和响应必须分开处理。
- 在 Filter 里抛业务异常指望 advice 接住：请求还没进 DispatcherServlet，注解处理器根本不会执行，要么在 Filter 内写响应，要么把校验逻辑挪进拦截器或控制器。
- 多个 advice 不排顺序：同类型异常被哪个 advice 接住变得不确定，跨团队排查时非常耗时，主异常映射的 advice 应显式指定顺序。