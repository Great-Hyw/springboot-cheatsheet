---
id: spring-mvc-request-flow
topic: spring-mvc
title: '一个请求的旅程：DispatcherServlet 做了什么'
level: 入门
readingMinutes: 6
summary: 顺着一次请求走完 DispatcherServlet 的主干：映射、适配、拦截器、返回值处理与视图渲染。
tags: [DispatcherServlet, 请求流程, HandlerMapping]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/sequence.html
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/special-bean-types.html
  - https://docs.spring.io/spring-framework/docs/6.2.x/javadoc-api/org/springframework/web/servlet/AsyncHandlerInterceptor.html
---

## 一句话答案

`DispatcherServlet` 是前端控制器：它自己不处理业务，而是先通过 `HandlerMapping` 找到「哪个方法能接这个请求」，再用对应的 `HandlerAdapter` 调用它，最后把返回值交给视图解析器渲染页面，或者由消息转换器直接写回 JSON。所谓「一个请求的旅程」，就是这条固定主干加拦截器、异常解析器这些扩展点的组合。

## 展开讲

以下机制以 Spring Framework 6.2 为基线核对；官方参考文档当前展示 latest 版本，语义与 6.2 一致。

### 九大组件各管什么

官方文档把 DispatcherServlet 依赖的可替换组件叫 special bean types，一共九类，记住职责比背名字有用：

- `HandlerMapping`：请求路径到 handler 的映射，注解开发主要用 `RequestMappingHandlerMapping`。
- `HandlerAdapter`：负责真正调用 handler，屏蔽「注解方法、函数式端点」等不同调用方式。
- `HandlerExceptionResolver`：把处理过程中抛出的异常解析成响应，`@ExceptionHandler` 最终也走这条链。
- `ViewResolver`：把 handler 返回的逻辑视图名解析成具体的 `View`。
- `LocaleResolver`、`ThemeResolver`：解析国际化和主题，普通接口项目很少关心。
- `MultipartResolver`：发现 multipart 请求时把 request 包成 `MultipartHttpServletRequest`。
- `FlashMapManager`：跨重定向传递一次性属性。
- `RequestToViewNameTranslator`：handler 没返回视图名时，按请求路径推导一个默认视图名。

### 主流程

`doDispatch` 的主干可以概括成五步：

1. 用 `HandlerMapping` 拿到 handler，同时拿到 `HandlerExecutionChain`，里面已经挂好了匹配的拦截器。
2. 遍历 `HandlerAdapter`，找到支持该 handler 的适配器。
3. 依次执行拦截器的 `preHandle`，任何一个返回 false 就直接中断。
4. 调用 `HandlerAdapter.handle`：参数解析器把 request 转成方法参数，反射调用 handler，返回值交给返回值处理器。
5. 执行拦截器 `postHandle`，再进入 `processDispatchResult`：有异常先交给 `HandlerExceptionResolver`，没异常就渲染视图；最后统一回调 `afterCompletion`。

下面用纯 JDK 模拟「映射 → 适配 → 调用」这三段（真实实现还叠加拦截器、异常解析和视图渲染）：

```java
import java.util.List;
import java.util.Map;

/**
 * 模拟 DispatcherServlet 的主干：先找 HandlerMapping，再用对应 HandlerAdapter 调用。
 * 真实实现会再叠加拦截器、异常解析和视图渲染，这里只保留核心三段。
 */
public class DispatchDemo {

    interface Handler {
        String handle(String path);
    }

    interface HandlerAdapter {
        boolean supports(Handler handler);

        String invoke(Handler handler, String path);
    }

    public static void main(String[] args) {
        Map<String, Handler> mappings = Map.of(
                "/hello", path -> "hello, " + path,
                "/time", path -> "now=" + System.currentTimeMillis());
        List<HandlerAdapter> adapters = List.of(new HandlerAdapter() {
            @Override
            public boolean supports(Handler handler) {
                return true;
            }

            @Override
            public String invoke(Handler handler, String path) {
                return handler.handle(path);
            }
        });

        String path = "/hello";
        Handler handler = mappings.get(path);
        if (handler == null) {
            System.out.println("404 " + path);
            return;
        }
        for (HandlerAdapter adapter : adapters) {
            if (adapter.supports(handler)) {
                System.out.println(adapter.invoke(handler, path));
                break;
            }
        }
    }
}
```

### @ResponseBody 的返回值怎么处理

标了 `@ResponseBody` 的 handler 方法，返回值不再当成视图名，而是交给 `HttpMessageConverter` 写进响应体：`String` 直接用字符串转换器，对象按 `Accept` 协商选 Jackson 之类的转换器。`@RestController` 就是 `@Controller` 加 `@ResponseBody` 的组合，所以控制器里每个方法都走这条路径。响应写完后视图渲染阶段会被跳过，这也解释了为什么返回 `ResponseEntity` 时状态码和响应头能完全自定义。

### 视图渲染与异常

返回 `ModelAndView` 或字符串视图名时，`ViewResolver` 把逻辑名解析成具体视图，再结合 model 渲染。异常则先经过 `HandlerExceptionResolver` 链：`@ExceptionHandler` 由 `ExceptionHandlerExceptionResolver` 处理，`@ResponseStatus` 这类注解由 `ResponseStatusExceptionResolver` 处理，都没接住才落到容器的错误页。拦截器与异常解析器的执行顺序，是排查「异常被谁吃了」的关键线索。

## 追问与加分点

- **HandlerMapping 和 HandlerAdapter 为什么不合并**：映射和调用是两件独立的事。一个 handler 可以来自注解方法、函数式端点或远程调用，适配器负责屏蔽这些差异；分开后新增一种 handler 只需加适配器，不用改映射逻辑。
- **拦截器在哪个阶段能拿到 handler**：`preHandle` 的入参里就有 `HandlerMethod`，所以鉴权、日志记录当前方法都很方便；`postHandle` 在视图渲染前执行，`afterCompletion` 在请求彻底结束后执行，异常信息也能在后者拿到。
- **`@ResponseBody` 和返回视图能混用吗**：可以，同一个控制器里有的方法标 `@ResponseBody` 返回数据，有的返回视图名，取决于方法级注解；但一个方法只能走一种返回值处理路径。
- **异步请求会改变流程吗**：会。handler 返回 `Callable`、`DeferredResult` 后，首轮 dispatch 不调用 `postHandle` 与 `afterCompletion`，改回调 `afterConcurrentHandlingStarted`；异步结果就绪后容器重新 dispatch，这一轮才走 `preHandle`、`postHandle`、`afterCompletion`，视图渲染也随之后移；异步超时或网络错误不会再 dispatch，后两个回调不会发生。

## 别踩的坑

- 以为请求一进来就进 Controller：在它之前还有 Filter、DispatcherServlet 的组件查找和拦截器 `preHandle`，鉴权失败、跨域预检都可能根本到不了 handler。
- 在 `preHandle` 里返回 false 却不写响应：请求会被静默中断，客户端拿到空响应，排查时容易误以为是网络问题。
- 把 `@ResponseBody` 方法的返回值当成视图名：写了视图名却返回 JSON，通常是漏了注解或用了 `@Controller` 而不是 `@RestController`。
- 忽略异常解析链的顺序：自定义 `@ExceptionHandler` 没生效，往往是被更靠前的解析器或父类 advice 先接住了，先看异常类型匹配的优先级。