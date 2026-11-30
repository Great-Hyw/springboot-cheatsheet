---
id: spring-mvc-argument-binding
topic: spring-mvc
title: '参数绑定：三类参数来源怎么选'
level: 入门
readingMinutes: 6
summary: 区分 URI 模板、查询参数与请求体三类来源，讲清类型转换、表单差异和参数名丢失问题。
tags: [参数绑定, RequestBody, 类型转换]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/arguments.html
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestbody.html
---

## 一句话答案

Spring MVC 的方法参数按来源分三类：URI 模板里的变量用 `@PathVariable`，查询串和表单字段用 `@RequestParam`（对象用 `@ModelAttribute`），请求体用 `@RequestBody`。选错来源的典型症状是「参数一直是 null」或者「表单提交报 body 缺失」，先把来源对齐，再谈类型转换。

## 展开讲

以下机制以 Spring Framework 6.2 为基线核对；官方参考文档当前展示 latest 版本，语义与 6.2 一致。

### 三类来源与典型写法

`@PathVariable` 取 URI 模板变量，适合资源标识：`GET /users/{id}` 里 `id` 就是路径的一部分，写错路径直接 404，语义比查询参数更强。

`@RequestParam` 取 Servlet 请求参数，也就是查询串和 `application/x-www-form-urlencoded` 表单字段。它默认 `required=true`，缺参数会以 400 结束；允许可选就设 `required=false`、给 `defaultValue`，或者把参数声明成 `Optional`。多值参数可以接 `List<String>` 或 `Map<String, String>`。

`@RequestBody` 取请求体，由 `HttpMessageConverter` 按 `Content-Type` 选择转换器，JSON 通常交给 Jackson。它和前面两类不共享读取路径：body 是流，读一次就没了。

此外还有 `@RequestHeader`、`@CookieValue`、`@RequestPart`、`@MatrixVariable` 分别对应请求头、Cookie、multipart 分段和矩阵变量，用到的场景相对少。

### 类型转换与格式化

目标类型不是 `String` 时，MVC 会用 `ConversionService` 自动转换，日期加 `@DateTimeFormat`、数字加 `@NumberFormat` 指定格式；枚举默认按名字匹配。转换失败会以 400 结束，而不是把异常抛进业务代码。请求体里的字段转换是另一套规则，由 Jackson 负责，日期用 `@JsonFormat`、字段名用 `@JsonProperty`，别把参数注解和 JSON 注解得混。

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

枚举想支持自定义编码（比如 `1` 表示 `ACTIVE`），注册一个 `Converter<String, Status>` 或 `Formatter<Status>` 就行，不用改控制器。

### @RequestBody 与表单的区别

这是最容易踩的一条：表单数据应该用 `@RequestParam` 或 `@ModelAttribute` 读，不要用 `@RequestBody`。官方文档明确说，在 Servlet API 里访问请求参数会触发 body 解析，而 body 不能被读第二次，所以 `@RequestBody` 处理表单并不可靠。反过来，JSON 请求体只能用 `@RequestBody`，用 `@RequestParam` 取不到。判断依据是请求的 `Content-Type` 和前端实际提交方式，不是接口长得像不像。

### 参数名为什么会丢

`@RequestParam`、`@PathVariable` 省略 `name` 时，Spring 要从编译产物里拿方法参数名。编译时加了 `-parameters`（Spring Boot 的 Maven 父 POM 默认开启）才能拿到；拿不到就会报参数名未指定，而不是用 `arg0` 兜底。跨构建工具、跨模块时最稳的做法是显式写 `@RequestParam("id")`、`@PathVariable("id")`，别把正确性押在编译参数上。

## 追问与加分点

- **`@RequestParam` 和 `@ModelAttribute` 怎么选**：单个或少量参数用前者；表单字段多、希望绑定成一个对象并顺带校验，用后者，它还能把对象放进 model 供视图使用。
- **`@RequestBody` 能不能读两次**：不能直接读两次。需要在 Filter 里用 `ContentCachingRequestWrapper` 缓存，或者干脆在业务里只解析一次，把结果传下去。
- **路径变量里有 `/` 或 `.` 怎么办**：路径变量默认不匹配斜杠，需要 `{path:.+}` 这类正则写法；带点的后缀还会涉及后缀模式匹配的历史行为，接口设计上尽量别把点放进路径末段。
- **转换失败为什么是 400 不是 500**：参数绑定和类型转换属于客户端输入问题，MVC 默认把它归为客户端错误；如果业务上想返回自定义错误体，就在 `@ExceptionHandler` 里接住对应的绑定异常，别让它落到默认错误页。

## 别踩的坑

- 表单接口写成 `@RequestBody`：轻则参数全空，重则直接报 body 缺失或 415，前端改 `Content-Type` 也救不回来，因为读取路径选错了。
- 日期参数不加 `@DateTimeFormat` 就指望前端传任意格式：默认只认 ISO 风格，格式一变就 400，最好在 DTO 或参数上把格式写死并写进接口文档。
- 依赖参数名自动发现：本地 IDE 编译和 CI 的编译参数不一致时，省略 `name` 的写法会在某个环境突然报错，显式命名成本极低。
- 用 `@RequestParam` 去接 JSON 请求体：请求参数和请求体是两条通道，取不到值不是 Spring 的 bug，是来源用错了。