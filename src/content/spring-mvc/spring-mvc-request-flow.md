---
id: spring-mvc-request-flow
topic: spring-mvc
title: '一个请求的旅程：DispatcherServlet 做了什么'
level: 入门
readingMinutes: 8
summary: 顺着一次请求走完 DispatcherServlet 的主干：映射、适配、拦截器、返回值处理与视图渲染。
tags: [DispatcherServlet, 请求流程, HandlerMapping]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/sequence.html
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/special-bean-types.html
  - https://docs.spring.io/spring-framework/docs/6.2.x/javadoc-api/org/springframework/web/servlet/AsyncHandlerInterceptor.html
related:
  - project/project-controller
  - interview/interview-mvc-request-flow
  - spring-mvc/spring-mvc-message-converter
---

## 一句话答案

请求进入容器后先过 Filter 链，再交给 `DispatcherServlet`。它不自己处理业务，而是「问映射要 handler、问适配器要执行方式、按拦截器包一层、把结果交给视图或消息转换器」：`HandlerMapping` 找出哪个方法能处理，`HandlerAdapter` 负责真正调用（含参数解析、返回值处理），`ViewResolver` 或 `HttpMessageConverter` 负责把结果写出去，`HandlerExceptionResolver` 兜异常。理解这条主干，就能定位大部分「接口没进、参数为空、返回值不对」的问题出在哪一环。

## 展开讲

以下机制以 Spring Framework 6.2 为基线核对；官方参考文档当前展示 latest 版本，语义与 6.2 一致。

### 九大组件各管什么

`DispatcherServlet` 初始化时会从容器里取九个策略组件（`initStrategies`）：

- `HandlerMapping`：路径/请求 → handler，`RequestMappingHandlerMapping` 处理 `@RequestMapping`，`SimpleUrlHandlerMapping` 处理 URL 到 bean 的映射，静态资源走 `ResourceHttpRequestHandler`。
- `HandlerAdapter`：怎么调用 handler，`RequestMappingHandlerAdapter` 负责注解方法（最常用），`HttpRequestHandlerAdapter`、`SimpleControllerHandlerAdapter` 分别对应 `HttpRequestHandler` 与 `Controller` 接口。
- `HandlerExceptionResolver`：handler 抛异常后怎么转成响应。
- `ViewResolver`：`ModelAndView` 里的视图名 → 具体 `View`。
- `LocaleResolver`、`ThemeResolver`：本地化与主题。
- `MultipartResolver`：是否解析 multipart 请求。
- `FlashMapManager`：重定向时跨请求传 flash 属性。
- `RequestToViewNameTranslator`：没有返回视图名时按请求路径推导。

### doDispatch 的主干五步

`DispatcherServlet#doDispatch` 的逻辑可以压成五步：

1. `getHandler(request)`：遍历所有 `HandlerMapping`（`RequestMappingHandlerMapping` 的 order 是 0，`SimpleUrlHandlerMapping` 是 Integer.MAX_VALUE），第一个返回非 null 的就是结果，包装成 `HandlerExecutionChain`（handler + 匹配到的拦截器）。
2. `getHandlerAdapter(handler)`：遍历 `HandlerAdapter`，调用 `supports(handler)` 找到能处理该 handler 的适配器。找不到就抛 `ServletException`，这就是「handler 有但适配器没有」的典型 500。
3. `applyPreHandle`：按顺序执行拦截器 `preHandle`，任一返回 false 立即结束本次请求。
4. `handle`：交给 `HandlerAdapter#handle` 真正调用，参数由 `HandlerMethodArgumentResolverComposite` 逐个解析，返回值由 `HandlerMethodReturnValueHandlerComposite` 处理。
5. `processDispatchResult`：有异常先走 `processHandlerException`（依次问 `HandlerExceptionResolver`），否则渲染视图或直接结束（`@ResponseBody` 已写响应）；最后 `triggerAfterCompletion`。

### 参数与返回值是怎么被处理的

`RequestMappingHandlerAdapter#invokeHandlerMethod` 会创建 `ServletInvocableHandlerMethod`，它持有两套组合器：参数解析器按「注解 + 参数类型 + 参数名」顺序匹配，`@RequestParam`、`@PathVariable`、`@RequestBody`、`@ModelAttribute` 各对应一个解析器；返回值处理器按返回类型匹配，`@ResponseBody`/`ResponseEntity` 走 `RequestResponseBodyMethodProcessor`，`ModelAndView` 走 `ViewNameMethodReturnValueHandler`，`void` 方法则看有没有直接写响应。

一个容易忽略的细节：参数解析器是「谁先匹配谁生效」，`@RequestBody` 解析器只有参数上有该注解时才支持；而普通 POJO 参数默认走 `@ModelAttribute` 路径，会尝试把请求参数绑定到对象属性上。这就是「没写注解的 DTO 参数也拿到了值」的原因。

### 视图渲染与 @ResponseBody 的分叉

返回 `ModelAndView` 时，`processDispatchResult` 调 `render`，通过 `ViewResolver` 解析视图名（Boot 默认 `InternalResourceViewResolver` 指向 JSP 或 Thymeleaf），把 model 合并进请求域再转发。返回 `@ResponseBody` 时，响应通常在 `HandlerAdapter#handle` 内部就写完并 flush 了，`processDispatchResult` 只做收尾——这也解释了为什么 `postHandle` 里改响应头对 JSON 接口无效。

### 异常与异步

异常解析器顺序是 `ExceptionHandlerExceptionResolver`（`@ExceptionHandler`）→ `ResponseStatusExceptionResolver`（`@ResponseStatus`）→ `DefaultHandlerExceptionResolver`（把常见 MVC 异常映射成 4xx/5xx）。三者都没处理，异常才会抛给容器错误页。

异步请求（`Callable`、`DeferredResult`、`WebAsyncTask`）会先结束首轮 dispatch，把 `AsyncContext` 交出去；结果就绪后容器重新 dispatch 一次，这一轮才真正走参数/返回值/视图流程。因此异步接口的拦截器 `preHandle`、`afterCompletion` 会被调用两次，`postHandle` 在首轮不会执行，相关状态要按「两轮」设计。

```java
import java.util.ArrayList;
import java.util.List;

/**
 * 用纯 JDK 模拟 DispatcherServlet 的主干：映射 → 适配 → 拦截器 → handler → 结果处理。
 * Spring 里对应 HandlerMapping、HandlerAdapter、HandlerExecutionChain 与 ViewResolver。
 */
public class DispatchDemo {

    interface HandlerAdapter {
        boolean supports(Object handler);

        String handle(Object handler);
    }

    static class UserController {
        String detail(String id) {
            return "user:" + id;
        }
    }

    static String dispatch(String path, List<String> events) {
        // 1. HandlerMapping：这里用最简规则代替 RequestMappingHandlerMapping
        Object handler = path.startsWith("/users/") ? new UserController() : null;
        if (handler == null) {
            return "404 No mapping";
        }
        events.add("mapping 命中 " + handler.getClass().getSimpleName());

        // 2. HandlerAdapter：supports 判断能不能调用这个 handler
        HandlerAdapter adapter = new HandlerAdapter() {
            @Override
            public boolean supports(Object candidate) {
                return candidate instanceof UserController;
            }

            @Override
            public String handle(Object candidate) {
                return ((UserController) candidate).detail(path.substring("/users/".length()));
            }
        };
        if (!adapter.supports(handler)) {
            return "500 No adapter";
        }

        // 3. 拦截器 preHandle → 4. handler → 5. afterCompletion
        events.add("preHandle");
        try {
            return adapter.handle(handler);
        } finally {
            events.add("afterCompletion");
        }
    }

    public static void main(String[] args) {
        List<String> events = new ArrayList<>();
        System.out.println(dispatch("/users/42", events));
        events.forEach(System.out::println);
        System.out.println(dispatch("/orders/1", events));
    }
}
```

### 项目里的落点

`project/project-controller` 里的接口就是「handler + 参数解析 + 返回值处理」的最小组合：路径映射决定能否命中，DTO 参数靠参数解析器绑定，`ResponseEntity`/DTO 返回值靠消息转换器写出。排查接口 404 先看映射与 `@RequestMapping` 路径，排查 400/415 看参数解析，排查 406/500 看返回值处理与转换器。

### 和 WebFlux 的差异

Spring MVC 是「一个请求一个线程」的同步模型，阻塞点是业务代码；WebFlux 走的是事件循环 + 响应式流，`DispatcherHandler` 取代 `DispatcherServlet`，`HandlerFunction`/`RouterFunction` 取代注解映射。把 MVC 的阻塞调用直接搬进 WebFlux，会把事件循环线程堵死，这是选型时最常被忽略的一点。

## 追问与加分点

- **HandlerMapping 和 HandlerAdapter 为什么要分开**：映射只负责「找」，适配器只负责「调」，新增一种 handler 类型（比如 `HttpRequestHandler`）只需要加适配器，不影响映射逻辑，这是典型的开闭扩展点。
- **拦截器里能拿到 handler，为什么拿不到参数**：`preHandle` 只给 `HandlerMethod`，参数解析发生在 `HandlerAdapter` 内部、`preHandle` 之后；要在解析后做统一处理，用 `RequestBodyAdvice`/`ResponseBodyAdvice`。
- **为什么 `@ResponseBody` 接口的 `postHandle` 加不了响应头**：响应已在 `HandlerAdapter` 内提交，`postHandle` 拿到的 response 已 committed；要么提前加，要么用 advice。
- **同一个请求为什么进了两次 DispatcherServlet**：异步请求的第二轮 dispatch，或者 `forward`/`error` 派发，都会再进一次；排查重复执行时先看 `DispatcherType`。
- **404 和 405 分别在哪里产生**：找不到 handler 是 404（`NoHandlerFoundException` 或容器默认页），找到映射但 HTTP 方法不支持是 405，由 `RequestMappingHandlerMapping` 抛 `HttpRequestMethodNotSupportedException`。

## 别踩的坑

- 接口 404 先怀疑 Controller 没被扫描：现象是访问路径始终 404、日志里没有映射记录，原因是启动类包路径不在 `@SpringBootApplication` 扫描范围或类上缺 `@RestController`，修法是确认组件扫描路径与注解。
- 所有接口都 500 且提示缺少适配器：现象是 handler 找到了但 `getHandlerAdapter` 返回 null，原因多是自定义了 `Controller` 接口实现却漏了对应的 adapter 注册，修法是改用注解式控制器或补齐 `HandlerAdapter`。
- 参数对象字段全是 null：现象是 POST JSON 接口拿到空对象，原因是参数上忘了 `@RequestBody`，走了 `@ModelAttribute` 的数据绑定路径，修法是补注解并确认 `Content-Type`。
- 异步接口拦截器执行两次、状态被清空：现象是 ThreadLocal 在第二段丢失或清理早了，原因是异步请求有两轮 dispatch，修法是把清理放到 `afterConcurrentHandlingStarted` 或 `AsyncHandlerInterceptor` 的异步回调里。
- 想用 `@ExceptionHandler` 接住 Filter 里抛的异常，结果接不到：现象是错误页是容器默认页，原因是异常发生在 DispatcherServlet 之前，修法是把校验前移或在 Filter 内自己写响应。