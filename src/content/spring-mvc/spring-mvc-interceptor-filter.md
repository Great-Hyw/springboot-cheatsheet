---
id: spring-mvc-interceptor-filter
topic: spring-mvc
title: '拦截器 vs Filter：顺序与典型用途'
level: 进阶
readingMinutes: 8
summary: 对比 Filter 与 HandlerInterceptor 的作用域、执行顺序，并说明鉴权、跨域、异步场景该放哪一层。
tags: [HandlerInterceptor, Filter, 执行顺序]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/handlermapping-interceptor.html
  - https://docs.spring.io/spring-framework/reference/web/webmvc/filters.html
  - https://docs.spring.io/spring-framework/docs/6.2.x/javadoc-api/org/springframework/web/filter/OncePerRequestFilter.html
related:
  - interview/interview-filter-interceptor
  - project/project-auth
  - spring-security/spring-security-filter-chain
---

## 一句话答案

Filter 属于 Servlet 规范，在 `DispatcherServlet` 之前执行，拿不到「哪个 Controller 方法要处理请求」；`HandlerInterceptor` 属于 Spring MVC，在 `DispatcherServlet` 内部、handler 调用前后执行，能拿到 `HandlerMethod`。一次请求的包围顺序是：Filter 链进入 → DispatcherServlet → 拦截器 `preHandle` → Controller → `postHandle` → 响应渲染 → `afterCompletion` → Filter 链返回。鉴权、跨域、请求包装放 Filter，基于 handler 的权限判断、操作日志放拦截器。

## 展开讲

以下机制以 Spring Framework 6.2 为基线核对；官方参考文档当前展示 latest 版本，语义与 6.2 一致。

### 作用域与能拿到什么

Filter 是 Servlet 容器级别的组件，对所有进入容器的请求生效，包括静态资源、不存在的路径，也可以包装 `HttpServletRequest` 和 `HttpServletResponse`。它不感知 Spring MVC 的 handler，除非自己额外查询映射。

HandlerInterceptor 由 MVC 配置注册，只对经过 `DispatcherServlet` 且命中 handler 的请求生效，`preHandle` 的参数里有 `HandlerMethod`，能读到方法上的注解、参数类型，适合做「这个方法需要什么权限」的判断。

| 维度 | Filter | HandlerInterceptor |
| --- | --- | --- |
| 规范归属 | Servlet（jakarta.servlet） | Spring MVC（org.springframework.web.servlet） |
| 生效范围 | 容器收到的一切请求 | 命中 handler 的 DispatcherServlet 请求 |
| 能否拿 HandlerMethod | 不能（要手动查映射） | 能，`preHandle` 参数直接给 |
| 注册方式 | `FilterRegistrationBean` / `@WebFilter` / `@Component` | `WebMvcConfigurer#addInterceptors` |
| 排序 | `@Order` / `FilterRegistrationBean#setOrder` | `registry.addInterceptor(...).order(n)` |
| 是否包住异常处理 | 是（异常处理器在它内部） | 否（异常会先经过 HandlerExceptionResolver） |

### 一次请求的完整时序

1. 容器把请求交给 Filter 链，按 order 从小到大依次进入；`OncePerRequestFilter` 在这里确定「本次派发是否该执行」。
2. 最后一个 Filter 调用 `FilterChain#doFilter`，请求进入 `DispatcherServlet#doDispatch`。
3. DispatcherServlet 通过 `HandlerMapping` 找到 handler，并组装 `HandlerExecutionChain`（handler + 拦截器列表）。
4. 取得 `HandlerAdapter` 后，`HandlerExecutionChain#applyPreHandle` 按顺序调用各拦截器的 `preHandle`；任何一个返回 false 都会直接结束，不再调用后续拦截器和 handler。
5. handler 执行业务逻辑，返回 `ModelAndView` 或已写好的响应。
6. `applyPostHandle` 逆序调用 `postHandle`（注意是逆序），此时视图还没渲染；对 `@ResponseBody` 接口响应通常已经写出。
7. 视图渲染或消息转换完成。
8. `triggerAfterCompletion` 逆序调用 `afterCompletion`，用于清理资源。
9. 回到 Filter 链，各 Filter 按进入的逆序执行 `doFilter` 之后的代码。

`afterCompletion` 只对成功执行过 `preHandle` 的拦截器回调，而且是在同一次派发内；异常也会触发它（参数里带异常），但前提是异常已经被 DispatcherServlet 捕获并走完异常解析。

### 执行顺序与洋葱结构

Filter 之间、拦截器之间都是「先进后出」的洋葱结构：进入顺序和退出顺序相反。区别在于 Filter 的 order 由容器/注册顺序决定，拦截器的 order 由 `addInterceptors` 注册顺序和 `.order(n)` 决定。两者混排时，Filter 永远在拦截器外层——这也是为什么「Filter 里拿不到 handler、拦截器里拿不到原始请求体」这类问题会反复出现。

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

### 放到项目里怎么分工

`project/project-auth` 的登录鉴权适合放在 Filter（或 Spring Security 过滤器链）里：它在进入 MVC 之前就要判断 token，并且要把用户上下文写进请求作用域。而「这个方法需要 ADMIN、那个方法允许访客」这类基于注解的细粒度判断，放在拦截器里读 `HandlerMethod` 的注解更自然。操作日志如果需要记录实际执行的方法名与耗时，拦截器的 `preHandle`/`afterCompletion` 正好覆盖；如果只需要记录原始 URL 和状态码，Filter 就够。

## 追问与加分点

- **鉴权到底放哪一层**：认证和基于 URL 的授权用 Filter（Spring Security 就是这么做的）；已经进入 MVC、需要读注解或方法参数的细粒度权限，用拦截器更自然。
- **Filter 能拿到当前 Controller 方法吗**：不能直接拿。请求进入 Filter 时还没做 handler 映射；真需要就在 Filter 里注入 `RequestMappingHandlerMapping` 手动查，但通常说明这个逻辑更适合放拦截器。
- **`preHandle` 返回 false 后 `afterCompletion` 还会执行吗**：只对已经成功执行过 `preHandle` 的拦截器回调，提前中断的那个自己不会收到 `afterCompletion`，所以资源释放不要依赖它。
- **拦截器里抛出的异常能被 `@ControllerAdvice` 处理吗**：`preHandle` 抛出的异常会进入 DispatcherServlet 的异常解析流程，能被 `@ExceptionHandler` 接住；但 `afterCompletion` 阶段响应往往已提交，再抛异常意义不大。
- **跨域为什么总出问题**：预检请求不带业务凭证且可能不进入 handler 链，把 CORS 处理放在拦截器或 Controller 里，很容易漏掉 OPTIONS 请求；用 `CorsFilter` 放在最前面最稳。

## 别踩的坑

- 在 `postHandle` 里给 `@ResponseBody` 接口加响应头：现象是响应头没出现、日志也没有异常，原因是 `HandlerAdapter` 内部已经写完并提交响应，改的是已发出的响应，修法是改用 `ResponseBodyAdvice` 或在 Filter 里包装 response。
- 在 Filter 里抛业务异常，指望 `@ControllerAdvice` 接住：现象是错误页是容器默认页、全局异常处理器没进断点，原因是请求还没进 DispatcherServlet，异常解析器不会执行，修法是把判断前移到 Controller 层或在 Filter 内自己写错误响应。
- 异步接口的 ThreadLocal 在异步线程里丢了：现象是异步线程里取不到用户上下文、NPE，原因是两段派发可能在不同线程，拦截器和 Filter 都不保证线程绑定延续，修法是显式传参或用 `RequestContextHolder` 的异步支持。
- 手动注册 Filter 只映射 REQUEST 派发：现象是异步请求第二段、错误派发时 MDC 没清理、请求缓存失效，原因是注册时的 DispatcherType 没包含 ASYNC/ERROR，修法是显式设置 `setDispatcherTypes` 或换 `OncePerRequestFilter` 并覆写对应钩子。
- 把 CORS 配在拦截器里：现象是预检请求 403 或响应缺 `Access-Control-Allow-Origin`，原因是 OPTIONS 可能根本不进 handler 链，修法是用 `CorsFilter` 并保证它在安全过滤器链之前。
- 依赖拦截器 order 决定鉴权先后：现象是「登录校验」偶尔跑在「权限校验」后面，原因是注册顺序与 order 值不一致、分散在多个 `WebMvcConfigurer` 里，修法是集中注册并显式写 `.order()`。