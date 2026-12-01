---
id: spring-mvc-argument-binding
topic: spring-mvc
title: '参数绑定：三类参数来源怎么选'
level: 入门
readingMinutes: 8
summary: 区分 URI 模板、查询参数与请求体三类来源，讲清类型转换、表单差异和参数名丢失问题。
tags: [参数绑定, RequestBody, 类型转换]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/arguments.html
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestbody.html
related:
  - project/project-controller
  - interview/interview-mvc-request-flow
  - layers/layers-controller
---

## 一句话答案

Spring MVC 的方法参数按来源分三类：URI 模板里的变量用 `@PathVariable`，查询串和表单字段用 `@RequestParam`（对象用 `@ModelAttribute`），请求体用 `@RequestBody`。选错来源的典型症状是「参数一直是 null」或者「表单提交报 body 缺失」，先把来源对齐，再谈类型转换。

## 展开讲

以下机制以 Spring Framework 6.2 为基线核对；官方参考文档当前展示 latest 版本，语义与 6.2 一致。

### 三类来源与典型写法

`@PathVariable` 取 URI 模板变量，适合资源标识：`GET /users/{id}` 里 `id` 就是路径的一部分，写错路径直接 404，语义比查询参数更强。

`@RequestParam` 取 Servlet 请求参数，也就是查询串和 `application/x-www-form-urlencoded` 表单字段。它默认 `required=true`，缺参数会以 400 结束；允许可选就设 `required=false`、给 `defaultValue`，或者把参数声明成 `Optional`。多值参数可以接 `List<String>` 或 `Map<String, String>`。

`@RequestBody` 取请求体，由 `HttpMessageConverter` 按 `Content-Type` 选择转换器，JSON 通常交给 Jackson。它和前面两类不共享读取路径：body 是流，读一次就没了。

此外还有 `@RequestHeader`、`@CookieValue`、`@RequestPart`、`@MatrixVariable` 分别对应请求头、Cookie、multipart 分段和矩阵变量，用到的场景相对少。`@RequestPart` 和 `@RequestParam` 在 multipart 下的区别是前者能同时处理「字符串部分」和「文件部分」并按 part 的 `Content-Type` 做消息转换，后者主要接简单字段。

### 参数解析器是谁

`@RequestMapping` 方法的参数由 `HandlerMethodArgumentResolverComposite` 逐个解析，组合器里按顺序放着一串解析器：`RequestParamMethodArgumentResolver`、`PathVariableMethodArgumentResolver`、`RequestResponseBodyMethodProcessor`（`@RequestBody`）、`ModelAttributeMethodProcessor`（`@ModelAttribute` 与未加注解的 POJO）、`RequestHeaderMethodArgumentResolver` 等。每个解析器实现 `supportsParameter(parameter)`，第一个返回 true 的负责解析；都解析不了的参数直接抛 `IllegalStateException`，而不是给你 null。

这个顺序解释了不少现象：未加注解的简单类型参数默认被当成 `@RequestParam`，未加注解的 POJO 默认走 `@ModelAttribute`；所以「这个参数到底是从查询串还是 body 来的」取决于参数类型与注解，而不是方法签名长得像什么。

### 类型转换与格式化

目标类型不是 `String` 时，MVC 会用 `ConversionService` 自动转换，日期加 `@DateTimeFormat`、数字加 `@NumberFormat` 指定格式；枚举默认按名字匹配。转换失败会以 400 结束，而不是把异常抛进业务代码。请求体里的字段转换是另一套规则，由 Jackson 负责，日期用 `@JsonFormat`、字段名用 `@JsonProperty`，别把参数注解和 JSON 注解得混。

转换最底层的接口是 `Converter<S, T>`（源类型 → 目标类型）与 `Formatter<T>`（字符串 ↔ 对象，额外支持 `Locale` 和格式化显示）。自定义转换器实现 `Converter` 并注册到 `WebMvcConfigurer#addFormatters` 即可，Spring Boot 也会自动收集容器里的 `Converter`、`GenericConverter`、`Formatter` 类型的 Bean。

```java
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;

/**
 * 演示参数绑定中的类型转换：字符串按声明类型解析，失败给出明确错误。
 * Spring MVC 用 ConversionService / Formatter 做同样的事，JSON 请求体则交给 Jackson。
 */
public class BindingConvertDemo {

    enum Status {
        ACTIVE, DISABLED
    }

    static LocalDate parseDate(String raw, String pattern) {
        try {
            return LocalDate.parse(raw, DateTimeFormatter.ofPattern(pattern));
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException("日期格式应为 " + pattern + "，实际=" + raw, ex);
        }
    }

    static Status parseStatus(String raw) {
        try {
            return Status.valueOf(raw);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("未知状态 " + raw, ex);
        }
    }

    public static void main(String[] args) {
        System.out.println(parseDate("2024-01-05", "yyyy-MM-dd"));
        System.out.println(parseStatus("ACTIVE"));
    }
}
```

枚举想支持自定义编码（比如 `1` 表示 `ACTIVE`），注册一个 `Converter<String, Status>` 或 `Formatter<Status>` 就行，不用改控制器。数字、布尔、集合同理；但别指望转换器处理「业务校验」，类型转换只保证能转成目标类型，范围与业务规则归校验层。

### @ModelAttribute 的绑定流程

`@ModelAttribute` 走的是 `WebDataBinder`：创建对象（优先无参构造，`@ModelAttribute` 方法也可能提前放一个实例）、把请求参数按属性名逐个 `setProperty`（会经过类型转换与校验）、把结果放进 model。绑定失败的错误进 `BindingResult`，控制器方法里有 `BindingResult`/`Errors` 参数时不会抛异常，需要自己检查 `hasErrors()`。

构造器绑定是另一个入口：如果类只有一个有参构造且参数名可用（配合 `-parameters`），Spring 6 会在没有无参构造时用构造器绑定，参数名与请求参数名对齐；这条路对「不可变 DTO」友好，但参数名丢失时会直接失败。

### @RequestBody 与表单的区别

这是最容易踩的一条：表单数据应该用 `@RequestParam` 或 `@ModelAttribute` 读，不要用 `@RequestBody`。官方文档明确说，在 Servlet API 里访问请求参数会触发 body 解析，而 body 不能被读第二次，所以 `@RequestBody` 处理表单并不可靠。反过来，JSON 请求体只能用 `@RequestBody`，用 `@RequestParam` 取不到。判断依据是请求的 `Content-Type` 和前端实际提交方式，不是接口长得像不像。

### 参数名为什么会丢

`@RequestParam`、`@PathVariable` 省略 `name` 时，Spring 要从编译产物里拿方法参数名。编译时加了 `-parameters`（Spring Boot 的 Maven 父 POM 默认开启）才能拿到；拿不到就会报参数名未指定，而不是用 `arg0` 兜底。跨构建工具、跨模块时最稳的做法是显式写 `@RequestParam("id")`、`@PathVariable("id")`，别把正确性押在编译参数上。

### 项目里的落点

`project/project-controller` 的接口约定是：路径给资源标识（`/api/boards/{id}`），查询串给分页排序，表单提交用 `@ModelAttribute`，JSON 用 `@RequestBody`；DTO 上不放参数注解，绑定只发生在 Controller 层。这样 `layers/layers-controller` 的「Controller 只做参数接收与转发」才立得住，业务层不需要知道数据来自路径还是 body。

## 追问与加分点

- **`@RequestParam` 和 `@ModelAttribute` 怎么选**：单个或少量参数用前者；表单字段多、希望绑定成一个对象并顺带校验，用后者，它还能把对象放进 model 供视图使用。
- **`@RequestBody` 能不能读两次**：不能直接读两次。需要在 Filter 里用 `ContentCachingRequestWrapper` 缓存，或者干脆在业务里只解析一次，把结果传下去。
- **路径变量里有 `/` 或 `.` 怎么办**：路径变量默认不匹配斜杠，需要 `{path:.+}` 这类正则写法；带点的后缀还会涉及后缀模式匹配的历史行为，接口设计上尽量别把点放进路径末段。
- **转换失败为什么是 400 不是 500**：参数绑定和类型转换属于客户端输入问题，MVC 默认把它归为客户端错误；如果业务上想返回自定义错误体，就在 `@ExceptionHandler` 里接住对应的绑定异常，别让它落到默认错误页。
- **没有注解的 POJO 参数为什么也能绑定**：它被当成 `@ModelAttribute` 处理，走 `WebDataBinder` 按属性名绑定请求参数；如果前端发的是 JSON，绑定会得到空对象，此时必须显式加 `@RequestBody`。
- **`@RequestPart` 和 `@RequestParam` 在文件上传里怎么选**：文件用 `MultipartFile` 接，混合 JSON 与文件的 multipart 用 `@RequestPart` 才能按 part 的 `Content-Type` 走消息转换，普通表单字段两者都可以。

## 别踩的坑

- 表单接口写成 `@RequestBody`：现象是参数全空或直接 415，原因是表单没有能 `canRead` 的 JSON 转换器、读取路径选错了，修法是改用 `@ModelAttribute`/`@RequestParam` 并核对 `Content-Type`。
- 日期参数不加 `@DateTimeFormat` 就指望前端传任意格式：现象是格式一变就 400，原因是默认只认 ISO 风格，修法是在参数或 DTO 字段上把格式写死并写进接口文档。
- 依赖参数名自动发现：现象是本地正常、CI 上突然报「参数名未指定」，原因是某次构建没开 `-parameters`，修法是显式写 `@RequestParam("id")`/`@PathVariable("id")`。
- 用 `@RequestParam` 去接 JSON 请求体：现象是参数始终为 null、请求体没人读，原因是请求参数与请求体是两条通道，修法是换成 `@RequestBody`。
- 在 `@ModelAttribute` 的 DTO 上写 `@Valid` 却忘了接 `BindingResult`：现象是校验失败直接抛异常、拿不到字段级错误列表，原因是异常被当成未处理抛出，修法是在方法参数里加 `BindingResult` 或统一在 advice 处理。
- 以为 `@PathVariable` 能自动处理编码：现象是路径里带中文或空格时 404、参数乱码，原因是路径变量按原样匹配、容器解码时机不同，修法是前端正确编码、后端确认 `URIEncoding` 与代理配置。