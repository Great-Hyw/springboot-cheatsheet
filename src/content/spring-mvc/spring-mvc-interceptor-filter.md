---
id: spring-mvc-interceptor-filter
topic: spring-mvc
title: 拦截器与 Filter：顺序和边界
level: 进阶
readingMinutes: 9
summary: 同一个请求里 Filter 包着拦截器，讲清两者顺序、各自能改什么，以及该把逻辑放在哪一边。
tags: [Filter, HandlerInterceptor, 请求链路]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/filters.html
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/handlermapping-interceptor.html
  - https://docs.spring.io/spring-boot/3.5/appendix/application-properties/index.html
related:
  - interview/interview-filter-interceptor
  - spring-mvc/spring-mvc-request-flow
  - project/project-auth
---

## 一句话答案

Filter 属于 Servlet 容器，包在整个 `DispatcherServlet` 外面，能改请求和响应但不知道要执行哪个 Controller 方法；拦截器由 `HandlerMapping` 挂载，在 MVC 内部，能拿到即将执行的方法和它的注解。所以鉴权、编码、跨域这类容器级事情放 Filter，和 Controller 强相关的登录态、耗时统计、线程变量清理放拦截器。

## 配置清单

两者都是代码组件，真正需要调的是自动注册的 Filter、路径规则和编码开关。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `@Order` | 无 | 决定多个 Filter 的执行顺序 | 数值小的先执行，但响应回写方向正好相反 |
| `spring.mvc.hiddenmethod.filter.enabled` | `false` | 是否启用隐藏方法改写 Filter | 开启后表单可用 `_method` 发 `DELETE`，顺序上要早于参数解析 |
| `spring.mvc.formcontent.filter.enabled` | `true` | 是否注册表单内容 Filter | 让 `PUT`、`PATCH` 的表单也能被读成参数，是 Boot 自动注册的 Filter |
| `spring.web.resources.chain.compressed` | `false` | 是否解析已压缩的静态资源 | 开启后请求会优先命中 `.gz` 等压缩版本，调试时容易对不上文件 |
| `spring.web.resources.chain.cache` | `true` | 资源链是否缓存解析结果 | 开发期关掉更容易看到改动 |
| `server.servlet.encoding.force` | 无默认 | 是否强制请求和响应都用配置的字符集 | 设成 `true` 省掉分别配 force-request 和 force-response |
| `server.servlet.context-path` | 无默认 | 应用上下文路径 | Filter 的映射按这个前缀截断后匹配，配错会出现拦截器生效而 Filter 不生效 |
| `spring.mvc.servlet.path` | `/` | DispatcherServlet 的映射路径 | 拦截器只在这个前缀下生效，Filter 完全不受影响 |
| `spring.mvc.dispatch-options-request` | `true` | OPTIONS 请求是否进入 MVC | 关掉后预检请求由容器回应，但 Filter 依然看得到它 |
| `server.error.path` | `/error` | 错误分发路径 | 异常转发到错误页会再走一遍 Filter 链 |
| `spring.mvc.log-request-details` | `false` | 是否允许打印请求细节 | 排查顺序问题时对照日志时间戳很有用 |

## 用法与示例

### Filter：容器层的入口，靠 @Order 排队

Filter 是 Servlet 规范组件，由容器串成链，拿到的是原始请求。它适合做粗粒度拦截，因为此时还不知道哪个 Controller 会处理请求，也只应该做和业务方法无关的事。

```java
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
@Order(1)                                     // 数值小的先执行：跨域和日志要更早，鉴权放在它们之后就要调大这个值
public class AuthFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String token = request.getHeader("Authorization");
        if (token == null) {
            // 这里能直接写响应，但不知道哪个 Controller 会处理请求，所以只适合做粗粒度拦截
            response.sendError(HttpServletResponse.SC_UNAUTHORIZED);
            // 不调用 chain 就等于短路后面所有 Filter 和整个 DispatcherServlet
            return;
        }
        chain.doFilter(request, response);
    }
}
```

### 拦截器：注册到 MVC 的执行链上

拦截器通过 `WebMvcConfigurer` 注册，可以精确指定路径模式和顺序。它的价值在于 `handler` 参数就是即将执行的 `HandlerMethod`，能读到方法上的注解，因此适合做细粒度判断。

```java
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final TraceInterceptor traceInterceptor;

    public WebConfig(TraceInterceptor traceInterceptor) {
        this.traceInterceptor = traceInterceptor;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        // addPathPatterns 决定拦截范围，excludePathPatterns 用来放行登录和健康检查
        registry.addInterceptor(traceInterceptor)
                .addPathPatterns("/api/**")
                .excludePathPatterns("/api/health", "/api/login")
                .order(10);                   // 多个拦截器时 order 小的先进入 preHandle
    }
}
```

### 顺序：一次请求里谁先谁后

一次请求先经过所有匹配的 Filter，再进入 `DispatcherServlet`，然后按顺序走拦截器的 `preHandle`；方法执行完逆序走 `postHandle`，最后逆序走 `afterCompletion`。响应回写时 Filter 的方向也是反的，所以「谁最后改响应头谁生效」要看清楚。

```bash
# 观察响应头里各组件写进去的标记，按出现顺序能反推执行链
curl -i http://localhost:8080/api/orders/1 | grep -Ei 'x-(trace|auth|cost)-'

# 打开 MVC 的 DEBUG 日志，拦截器进入和退出都会打印 handler 和耗时
java -jar app.jar --logging.level.org.springframework.web.servlet=DEBUG

# 对比只打 Filter 与只打拦截器的日志时间戳，确认 Filter 一定更早
grep -E 'AuthFilter|TraceInterceptor' logs/app.log | head -20
```

### 编码与静态资源：几个 Filter 相关的开关

字符集、表单方法改写、资源压缩背后都是 Filter 在工作，它们由自动配置注册，顺序也由 Boot 安排。要覆盖行为只能通过配置，而不是再写一个同名 Filter 抢执行权。

```yaml
server:
  servlet:
    encoding:
      charset: UTF-8            # 请求和响应都按这个字符集解析，中文乱码先看这里
      force: true               # 强制覆盖请求头声明，避免前端声明和实际字节不一致
spring:
  mvc:
    hiddenmethod:
      filter:
        enabled: true           # 表单伪装 DELETE/PUT 靠这个 Filter，关掉后 _method 字段完全无效
  web:
    resources:
      chain:
        compressed: true        # 解析预压缩的静态资源，请求会优先命中 .gz 版本，排查 404 时注意
        cache: false            # 开发环境关掉资源链缓存，改文件后立刻能看到效果
```

### 排障：Filter 拦到了、拦截器却没拦到

两边看到的路径不一定一样：Filter 的 URL 映射、拦截器的路径模式、以及 `context-path` 三层叠加后，同一个请求在两个组件眼里可能是不同字符串。排查时先把这三处配置和实际 URI 并排对照。

```bash
# 打印完整的请求行和请求头，确认 context-path 是否被拼进了路径
curl -sv http://localhost:8080/demo/api/orders/1 2>&1 | grep -E '^(>|<) '

# 打开 Boot 的 Servlet 注册日志，能看到自动注册的 Filter 顺序和匹配路径
java -jar app.jar --logging.level.org.springframework.boot.web.servlet=DEBUG

# 把拦截器的匹配规则全部打印出来，和实际请求路径逐字对比
grep -rn 'addPathPatterns' src/main/java
```

## 底层它是干嘛的

Filter 是 Servlet 规范的组件，容器在创建 `DispatcherServlet` 之前就按 `@Order` 把它们串成链，此时拿到的还是原始请求，Spring MVC 的映射结果一概不知。`DispatcherServlet` 收到请求后向 `HandlerMapping` 要一个 `HandlerExecutionChain`，这个对象里既有 `HandlerMethod`，也有匹配到的拦截器数组，所以拦截器才知道「即将执行哪个方法」。响应阶段 `postHandle` 在方法返回后、视图渲染前执行，`afterCompletion` 在渲染完成后执行；而 Filter 的 `chain.doFilter` 返回时，整个 `DispatcherServlet` 已经跑完。这也解释了为什么改响应头要在 Filter 里做：拦截器的后置阶段开始得太晚。

## 追问与加分点

- **拦截器能读请求体吗？** 能读 `InputStream`，但流只能读一次，读完 Controller 就拿不到；要重复读必须用 `ContentCachingRequestWrapper` 包裹，而这正是 Filter 擅长的事。
- **`preHandle` 返回 false 后还会执行 `afterCompletion` 吗？** 本拦截器不会，只有 `preHandle` 返回 true 的拦截器才会进 `afterCompletion`，并且是逆序执行。
- **拦截器会拦静态资源吗？** 会，静态资源同样走 `HandlerMapping`，配 `/**` 就会连静态文件一起拦，通常要排除掉。
- **为什么官方不建议用拦截器做安全层？** 它只覆盖进入 MVC 的请求，异步派发、错误派发等路径可能绕过；安全逻辑应该放在 Filter 或 Spring Security 里。
- **`HandlerInterceptor` 和 `WebRequestInterceptor` 区别？** 后者面向更抽象的 `WebRequest`，能在后置阶段参与视图渲染前的处理，接口开发里几乎用不到，知道存在即可。

## 别踩的坑

- **Filter 里读请求体导致 Controller 收不到**：现象是加了日志 Filter 之后接口报请求体为空。原因是 `getInputStream` 只能读一次，被 Filter 消费完了。修法是用 `ContentCachingRequestWrapper` 包裹后再读，且不关闭原流。
- **拦截器改了响应头但前端没收到**：现象是 `postHandle` 里 `setHeader` 前端看不到。原因是 `@ResponseBody` 的响应在 `HandlerAdapter` 内就已经提交，后置阶段太晚。修法是改用 `ResponseBodyAdvice` 或 Filter 在提交前改。
- **两个 Filter 顺序反了导致鉴权失效**：现象是跨域 Filter 先返回了 401，浏览器的预检直接失败。原因是 `@Order` 数值配反了，跨域必须早于鉴权。修法是显式标注 `@Order` 并让跨域那个数值更小。
- **`excludePathPatterns` 写了却仍被拦**：现象是登录接口依然要求 token。原因是路径没带 `context-path` 前缀，或者结尾多写了斜杠导致匹配不上。修法是打印实际请求 URI 后逐字核对模式。
- **异步接口的 Filter 不生效**：现象是 `Callable`/`DeferredResult` 接口在异步阶段绕过了鉴权 Filter。原因是 `OncePerRequestFilter` 默认跳过 ASYNC dispatch（`shouldNotFilterAsyncDispatch()` 返回 true），异步分发时不再执行。修法是在该 Filter 里重写 `shouldNotFilterAsyncDispatch()` 返回 false，确认二次执行逻辑幂等。