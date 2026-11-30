---
id: spring-mvc-interceptor-filter
topic: spring-mvc
title: '拦截器 vs Filter：顺序与典型用途'
level: 进阶
readingMinutes: 5
summary: 对比 Filter 与 HandlerInterceptor 的作用域、执行顺序，并说明鉴权、跨域、异步场景该放哪一层。
tags: [HandlerInterceptor, Filter, 执行顺序]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/handlermapping-interceptor.html
  - https://docs.spring.io/spring-framework/reference/web/webmvc/filters.html
  - https://docs.spring.io/spring-framework/docs/6.2.x/javadoc-api/org/springframework/web/filter/OncePerRequestFilter.html
---

## 一句话答案

Filter 属于 Servlet 规范，在 `DispatcherServlet` 之前执行，拿不到「哪个 Controller 方法要处理请求」；`HandlerInterceptor` 属于 Spring MVC，在 `DispatcherServlet` 内部、handler 调用前后执行，能拿到 `HandlerMethod`。一次请求的包围顺序是：Filter 链进入 → DispatcherServlet → 拦截器 `preHandle` → Controller → `postHandle` → 响应渲染 → `afterCompletion` → Filter 链返回。鉴权、跨域、请求包装放 Filter，基于 handler 的权限判断、操作日志放拦截器。

## 展开讲

以下机制以 Spring Framework 6.2 为基线核对；官方参考文档当前展示 latest 版本，语义与 6.2 一致。

### 作用域与能拿到什么

Filter 是 Servlet 容器级别的组件，对所有进入容器的请求生效，包括静态资源、不存在的路径，也可以包装 `HttpServletRequest` 和 `HttpServletResponse`。它不感知 Spring MVC 的 handler，除非自己额外查询映射。

HandlerInterceptor 由 MVC 配置注册，只对经过 `DispatcherServlet` 且命中 handler 的请求生效，`preHandle` 的参数里有 `HandlerMethod`，能读到方法上的注解、参数类型，适合做「这个方法需要什么权限」的判断。

### 执行顺序

Filter 之间按注册顺序组成链，order 越小越先执行；用 `@Order` 或 `FilterRegistrationBean` 的 order 控制。拦截器通过 `WebMvcConfigurer.addInterceptors` 注册，`registry.addInterceptor(...).order(n)` 同样是小值优先。两者都是「先进后出」的洋葱结构，进入顺序和退出顺序相反。

```java
import java.util.ArrayList;
import java.util.List;

/**
 * 演示 Filter 与 Interceptor 的包围关系：Filter 在最外层，Interceptor 在 DispatcherServlet 内部。
 * 真实框架里还有异常处理与异步派发，这里只保留调用顺序。
 */
public class LayerOrderDemo {

    interface Filter {
        void doFilter(Runnable next);
    }

    interface Interceptor {
        boolean preHandle();

        void afterCompletion();
    }

    static void run(List<Filter> filters, Interceptor interceptor, Runnable controller) {
        Runnable chain = () -> {
            if (!interceptor.preHandle()) {
                return;
            }
            try {
                controller.run();
            } finally {
                interceptor.afterCompletion();
            }
        };
        for (int i = filters.size() - 1; i >= 0; i--) {
            Filter filter = filters.get(i);
            Runnable next = chain;
            chain = () -> filter.doFilter(next);
        }
        chain.run();
    }

    public static void main(String[] args) {
        List<String> events = new ArrayList<>();
        List<Filter> filters = List.of(
                next -> {
                    events.add("filter-1 进入");
                    next.run();
                    events.add("filter-1 返回");
                },
                next -> {
                    events.add("filter-2 进入");
                    next.run();
                    events.add("filter-2 返回");
                });
        Interceptor interceptor = new Interceptor() {
            @Override
            public boolean preHandle() {
                events.add("preHandle");
                return true;
            }

            @Override
            public void afterCompletion() {
                events.add("afterCompletion");
            }
        };
        run(filters, interceptor, () -> events.add("controller"));
        events.forEach(System.out::println);
    }
}
```

### Filter 侧要点

`OncePerRequestFilter` 保证同一请求的一次派发（dispatch）内只执行一次；异步派发和错误派发默认跳过，可以分别用 `shouldNotFilterAsyncDispatch()`、`shouldNotFilterErrorDispatch()` 调整。它并不定义 FORWARD 语义：FORWARD 派发会不会又经过这个 Filter，由注册时给的 DispatcherType 决定（默认只有 REQUEST）。手动注册 Filter 时同理，做请求缓存、MDC 清理这类逻辑，要先按派发类型想清楚它会被执行几次。

跨域建议用框架提供的 `CorsFilter`，并且要排在 Spring Security 过滤器链之前，否则预检请求可能在鉴权阶段就被拒掉。请求体多次读取、XSS 转义、编码设置这些需要包装 request/response 的逻辑，也属于 Filter 层。

### 拦截器侧要点

`preHandle` 返回 false 会中断后续链路，此时要自己写响应，否则客户端拿到空响应。`postHandle` 在 handler 执行之后、视图渲染之前调用，但对于 `@ResponseBody` 的接口，响应已经在 `HandlerAdapter` 内部写入并提交，此时再想加响应头已经太晚，应该用 `ResponseBodyAdvice`。`afterCompletion` 在请求完成后回调，适合清理 ThreadLocal、记录耗时。

### 异步请求注意事项

异步请求的时序和同步不同：`preHandle` 照常执行，但 handler 启动异步处理后，首轮 dispatch 不会调用 `postHandle` 和 `afterCompletion`，而是回调 `AsyncHandlerInterceptor` 的 `afterConcurrentHandlingStarted`。异步结果就绪后，容器会把请求重新 dispatch 回 DispatcherServlet，这一轮才重新走 `preHandle`、`postHandle`、`afterCompletion`。如果异步超时或发生网络错误，请求不会再 dispatch，`postHandle`、`afterCompletion` 也就不会被调用，需要清理的状态要在 `afterConcurrentHandlingStarted` 或异步回调里处理。依赖 ThreadLocal 的逻辑（比如用户上下文）不能假设在异步线程里仍然存在，要么显式传递，要么在异步回调里重新设置。Filter 侧同理，只有注册了 ASYNC 派发类型才会覆盖异步阶段。

## 追问与加分点

- **鉴权到底放哪一层**：认证和基于 URL 的授权用 Filter（Spring Security 就是这么做的）；已经进入 MVC、需要读注解或方法参数的细粒度权限，用拦截器更自然。
- **Filter 能拿到当前 Controller 方法吗**：不能直接拿。请求进入 Filter 时还没做 handler 映射；真需要就在 Filter 里注入 `RequestMappingHandlerMapping` 手动查，但通常说明这个逻辑更适合放拦截器。
- **`preHandle` 返回 false 后 `afterCompletion` 还会执行吗**：只对已经成功执行过 `preHandle` 的拦截器回调，提前中断的那个自己不会收到 `afterCompletion`，所以资源释放不要依赖它。
- **跨域为什么总出问题**：预检请求不带业务凭证且可能不进入 handler 链，把 CORS 处理放在拦截器或 Controller 里，很容易漏掉 OPTIONS 请求；用 `CorsFilter` 放在最前面最稳。

## 别踩的坑

- 在 `postHandle` 里给 `@ResponseBody` 接口加响应头：响应已经提交，改动不会生效，应该用 `ResponseBodyAdvice` 或 Filter 包装 response。
- 在 Filter 里抛业务异常，指望 `@ControllerAdvice` 接住：请求还没进 DispatcherServlet，异常解析器不会执行。
- 异步接口的 ThreadLocal 在异步线程里丢了：拦截器和 Filter 都可能切换线程，上下文要显式传递，不要假设线程绑定一直有效。
- 手动注册 Filter 只映射 REQUEST 派发：异步请求的第二段、错误派发都不会再经过这个 Filter，MDC 清理、请求缓存会出现遗漏。
- 把 CORS 配在拦截器里：预检请求可能直接 403 或缺少响应头，跨域配置应该用 `CorsFilter` 并保证它在安全链之前。