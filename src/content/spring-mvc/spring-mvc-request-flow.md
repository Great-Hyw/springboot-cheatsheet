---
id: spring-mvc-request-flow
topic: spring-mvc
title: 一个请求的旅程：DispatcherServlet 做了什么
level: 入门
readingMinutes: 8
summary: 顺着一次请求走完 DispatcherServlet 的主干，讲清九个组件各自管哪一段路。
tags: [DispatcherServlet, HandlerMapping, 请求流程]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/sequence.html
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/special-bean-types.html
  - https://docs.spring.io/spring-boot/3.5/appendix/application-properties/index.html
related:
  - spring-mvc/spring-mvc-argument-binding
  - interview/interview-mvc-request-flow
  - knowledge/mvc-request-flow
---

## 一句话答案

`DispatcherServlet` 是 Spring MVC 唯一的前端控制器：请求先到它这里，由 `HandlerMapping` 找到能处理的方法，交给 `HandlerAdapter` 调用，返回值要么由 `ViewResolver` 渲染成视图，要么由消息转换器直接写回 JSON。它自己不做业务，只负责调度九个可替换的组件。日常开发几乎不用改它，真正要动的是 `spring.mvc.*` 那几个开关和拦截器注册。

## 配置清单

这些配置决定 DispatcherServlet 接管哪些请求、静态资源怎么找、异常怎么输出。查请求链路相关的配置只看这一张表。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `spring.mvc.servlet.path` | `/` | DispatcherServlet 在应用内的映射路径 | 与 `server.servlet.context-path` 是两回事，前者是 Servlet 路径 |
| `spring.mvc.servlet.load-on-startup` | `-1` | Servlet 是否在应用启动时初始化 | 设成 `1` 能让映射错误在启动阶段暴露，而不是等首个请求 |
| `spring.mvc.static-path-pattern` | `/**` | 静态资源的 URL 匹配模式 | 改成 `/assets/**` 后只能从这个前缀访问静态文件 |
| `spring.web.resources.static-locations` | `classpath:/static/` 等 4 个位置 | 静态资源实际查找目录 | 显式指定会覆盖默认四个位置，要写就把它们写全 |
| `spring.web.resources.add-mappings` | `true` | 是否注册默认静态资源处理器 | 关掉后未命中的请求不再被资源处理器接住 |
| `spring.mvc.problemdetails.enabled` | `false` | 框架内建异常是否输出 RFC 9457 ProblemDetail | 只影响 MVC 自带异常，业务异常仍要自己转换 |
| `spring.mvc.contentnegotiation.favor-parameter` | `false` | 是否允许用请求参数指定响应格式 | 开启后可用 `?format=json`，同时放大内容协商攻击面 |
| `spring.mvc.dispatch-options-request` | `true` | OPTIONS 请求是否交给 DispatcherServlet | 关掉后由容器默认实现回应 Allow 头 |
| `spring.mvc.dispatch-trace-request` | `false` | TRACE 请求是否进入 DispatcherServlet | 默认交给容器处理，出于安全考虑一般保持关闭 |
| `spring.mvc.log-request-details` | `false` | 是否允许 DEBUG 日志打印请求头和参数 | 日志里会出现 token 等敏感信息，排障时临时开 |
| `spring.mvc.publish-request-handled-events` | `true` | 请求处理完是否发布 RequestHandledEvent | 想统计接口耗时又不想加拦截器时可以监听它 |

## 用法与示例

### 请求先被谁接住：映射表是怎么建起来的

启动时 `RequestMappingHandlerMapping` 会扫描所有带 `@RequestMapping` 的方法，把路径、HTTP 方法、请求条件编译成映射表；请求进来后先查表拿到 `HandlerMethod`，才进入调用阶段。所以路径和 HTTP 方法要写明确，别只写路径让读写接口共用。

```java
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController                    // 组合了 @Controller 和 @ResponseBody，返回值不再当视图名解析
@RequestMapping("/api/orders")     // 类级前缀，方法上只写剩余路径，映射表按两者拼接
public class OrderController {

    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping("/{id}")           // 限定 GET，避免和同路径的写接口抢同一个映射
    public OrderView detail(@PathVariable Long id) {
        // 返回对象后交给消息转换器写 JSON，不会经过 ViewResolver
        return orderService.findView(id);
    }
}
```

### 拦截器：在主流程的三个点上插逻辑

拦截器由 `HandlerMapping` 挂到执行链上，能拿到即将执行的 `HandlerMethod`，适合做登录态检查和接口耗时统计。`preHandle` 返回 `false` 会中断整条链，适合做鉴权；`afterCompletion` 无论成败都会执行，适合清理 `ThreadLocal`。

```java
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

@Component
public class TraceInterceptor implements HandlerInterceptor {

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        // handler 就是即将执行的 HandlerMethod，请求开始先记下时间
        request.setAttribute("startNanos", System.nanoTime());
        // 返回 false 会跳过后续拦截器和 handler，鉴权失败就在这里直接写响应
        return true;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
        // 正常返回或抛异常都会走到这里，适合清理线程变量并上报耗时
        long costMs = (System.nanoTime() - (long) request.getAttribute("startNanos")) / 1_000_000;
        response.setHeader("X-Cost-Ms", String.valueOf(costMs));
    }
}
```

### 返回值的分叉：视图名还是响应体

方法返回 `String` 时，类上没有 `@ResponseBody` 就把它当视图名交给 `ViewResolver`；加了 `@ResponseBody`（或整类用 `@RestController`）就直接写响应体，不再找视图。这个分叉决定了你要不要配 `spring.mvc.view.prefix` 和 `spring.mvc.view.suffix`。

```java
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ResponseBody;

import java.util.Map;

@Controller
public class PageController {

    @GetMapping("/orders/page")
    public String page(Model model) {
        // 没有 @ResponseBody，返回值会被 ViewResolver 拼成模板路径
        model.addAttribute("title", "订单列表");
        return "order-list";
    }

    @GetMapping("/orders/count")
    @ResponseBody                      // 只在这个方法上写回 JSON，返回的对象不会被当成视图名
    public Map<String, Integer> count() {
        return Map.of("total", 42);
    }
}
```

### 静态资源与错误响应：spring.mvc 的几个开关

静态资源默认由 `/**` 上的资源处理器接管，找不到文件时抛 `NoResourceFoundException`；想让框架异常输出统一结构，再打开 `problemdetails`。这几个开关直接影响「404 长什么样」。

```yaml
spring:
  mvc:
    static-path-pattern: /assets/**        # 静态资源只从 /assets 暴露，避免和接口路径打架
    problemdetails:
      enabled: true                        # 让框架内建异常输出 ProblemDetail，前端解析更稳定
    log-request-details: false             # 默认不打印请求参数，防止日志泄露 token
  web:
    resources:
      static-locations: classpath:/static/ # 显式写目录会覆盖默认四个位置，改动前先确认没有漏
      add-mappings: true                   # 保持默认映射，否则未命中的请求会直接落到 /error
```

### 排障开关：把问题提前到启动阶段暴露

本地能跑、上线才出问题的映射错误，多和懒初始化、日志级别有关。把 DispatcherServlet 的初始化提前，并在排障时打开请求细节日志，能省掉一轮猜测。

```properties
# 启动时就初始化 DispatcherServlet，映射写错会在启动阶段直接失败
spring.mvc.servlet.load-on-startup=1
# 排查参数绑定问题时临时打开，日志会打印请求参数和请求头，生产环境必须关掉
spring.mvc.log-request-details=true
# 请求处理结束发布事件，配合 ApplicationListener 统计耗时，不必额外写拦截器
spring.mvc.publish-request-handled-events=true
```

## 底层它是干嘛的

`DispatcherServlet` 在链路里是「前端控制器」：它继承 `HttpServlet`，只做调度不做业务。请求进来先问 `HandlerMapping` 要一个 `HandlerExecutionChain`，这一步同时确定了处理方法与拦截器顺序；再拿 `HandlerAdapter` 把请求参数适配成方法实参并真正调用。调用结束后有两条出口：返回视图名就交给 `ViewResolver` 渲染，带 `@ResponseBody` 就交给 `HttpMessageConverter` 写成字节。路上的异常交给 `HandlerExceptionResolver`，语言由 `LocaleResolver` 决定，上传由 `MultipartResolver` 解析，重定向传参由 `FlashMapManager` 保管，视图名缺失时由 `RequestToViewNameTranslator` 兜底。这九个组件都可通过实现接口替换，Boot 的自动配置只是填了默认实现。

## 追问与加分点

- **九个组件分别负责什么？** `HandlerMapping` 找处理器、`HandlerAdapter` 调方法、`HandlerExceptionResolver` 处理异常、`ViewResolver` 解析视图名、`RequestToViewNameTranslator` 补默认视图名、`LocaleResolver` 定语言、`ThemeResolver` 定主题、`MultipartResolver` 解析上传、`FlashMapManager` 管重定向传参。
- **`afterCompletion` 一定执行吗？** 只有请求真正进入执行链、且本拦截器的 `preHandle` 返回了 `true` 才会执行；更靠前的拦截器返回 `false` 时，后面的 `afterCompletion` 不会触发，所以清理逻辑要和 `preHandle` 的成功分支配对。
- **`@RestController` 和 `@Controller` 差在哪？** 前者等于 `@Controller` 加类级 `@ResponseBody`，所有返回值走消息转换器；后者默认把 `String` 当视图名，要写 JSON 得逐方法加 `@ResponseBody`。
- **为什么静态资源找不到不再抛 `NoHandlerFoundException`？** 默认的 `/**` 资源处理器会先接住请求，找不到文件时抛 `NoResourceFoundException`（Spring Framework 6.1 起），所以接管 404 要处理这个异常，而不是回去配 `throw-exception-if-no-handler-found`。
- **改 `spring.mvc.servlet.path` 有什么副作用？** DispatcherServlet 只接管该前缀下的请求，拦截器、静态资源、错误页都要按新前缀重新核对，一般只在多 Servlet 共存时才动它。

## 别踩的坑

- **接口 404 但映射明明写了**：现象是启动正常、访问返回 404，日志里出现 `NoResourceFoundException`。原因是类或方法上的路径拼错，或者改了 `spring.mvc.servlet.path`、`server.servlet.context-path` 却没把前缀带上。修法是用 `mappings` 端点看实际注册路径，或打开 `spring.mvc.log-request-details` 对照请求 URL。
- **拦截器里改响应头但前端没收到**：现象是 `afterCompletion` 里 `setHeader` 不生效。原因是 `@ResponseBody` 的响应在 `HandlerAdapter` 内就已提交，`postHandle` 之后再改头太晚。修法是改用 `ResponseBodyAdvice` 或 Filter，在响应提交前改。
- **配了静态资源目录后老资源全 404**：现象是新加的目录能访问，原来 `static/` 下的文件却没了。原因是 `spring.web.resources.static-locations` 一旦显式指定就替换默认四个位置。修法是把默认四个目录一起写进列表，或只改 `static-path-pattern` 不动目录。
- **本地正常、首个请求才 500**：现象是启动日志干净，上线后第一次访问才报映射或依赖问题。原因是 `spring.mvc.servlet.load-on-startup` 默认 `-1`，Servlet 懒初始化。修法是把它设成 `1`，让初始化失败发生在启动阶段。
- **handler 抛异常后 `postHandle` 没执行**：现象是拦截器里 `postHandle` 的逻辑时有时无，`afterCompletion` 却总会跑。原因是处理器抛异常时请求直接进入异常解析，跳过了 `postHandle`；`afterCompletion` 才是统一清理点。修法是把资源释放、MDC 清理等收尾逻辑放在 `afterCompletion`，不要在 `postHandle` 里做必须执行的事。