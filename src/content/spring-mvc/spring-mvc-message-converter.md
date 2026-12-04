---
id: spring-mvc-message-converter
topic: spring-mvc
title: 消息转换器：JSON 怎么进出
level: 进阶
readingMinutes: 9
summary: 请求体进来、响应体出去都过同一套转换器，讲清它的选择规则、415 与 406 的来源和配置点。
tags: [HttpMessageConverter, Jackson, ContentNegotiation]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-config/message-converters.html
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-config/content-negotiation.html
  - https://docs.spring.io/spring-boot/3.5/appendix/application-properties/index.html
related:
  - spring-mvc/spring-mvc-argument-binding
  - spring-mvc/spring-mvc-exception
  - conventions/conventions-rest-api
---

## 一句话答案

消息转换器负责两件事：把请求体读成对象，把返回值写成字节。`@RequestBody` 和 `@ResponseBody` 只是标记，真正干活的是 `HttpMessageConverter` 列表，按 `Content-Type` 和 `Accept` 挑第一个能读写的转换器。所以 415 和 406 通常不是业务代码的问题，而是这个媒体类型没有任何转换器认领。

## 配置清单

转换器顺序由框架和 Boot 决定，能调的是内容协商策略和 Jackson 的行为。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `spring.mvc.contentnegotiation.favor-parameter` | `false` | 是否允许用查询参数指定响应格式 | 开启后 `?format=json` 可用，也会被用来绕过 Accept 协商 |
| `spring.mvc.contentnegotiation.parameter-name` | 无默认 | 格式参数的参数名 | 不配时框架语义是 format，显式写出来更好维护 |
| `spring.mvc.contentnegotiation.media-types.*` | 无默认 | 给扩展名注册自定义媒体类型 | 把 `yml` 这类后缀映射到具体媒体类型时用 |
| `spring.mvc.contentnegotiation.default-content-types` | 无默认 | Accept 缺失时按顺序取第一个可用类型 | 不配时按转换器注册顺序推断，容易和预期不符 |
| `spring.jackson.date-format` | 无默认 | JSON 里日期的格式化模式 | 只影响序列化，不改变参数绑定的格式 |
| `spring.jackson.time-zone` | 无默认 | JSON 日期使用的时区 | 不配就用 UTC，跨时区业务必须显式指定 |
| `spring.jackson.default-property-inclusion` | 无默认 | 序列化时哪些属性参与输出 | 设成 `non_null` 可以少传空字段 |
| `spring.jackson.property-naming-strategy` | 无默认 | 属性命名策略 | 前后端约定下划线时用它，别在 DTO 上逐字段加注解 |
| `spring.jackson.serialization.*` | 无默认 | 透传 Jackson 序列化开关 | 例如关闭空 Bean 失败，按需开启 |
| `spring.jackson.deserialization.*` | 无默认 | 透传 Jackson 反序列化开关 | 未知字段是否报错就在这一组里控制 |
| `spring.jackson.locale` | 无默认 | JSON 本地化使用的地区设置 | 日期、数字的格式化会参考它 |
| `@RestControllerAdvice` | 无 | 统一处理转换失败等异常 | 415、406 这类异常可以在通知里转成业务错误码 |

## 用法与示例

### @RequestBody 与 @ResponseBody：转换器在哪一步被调用

一个接口的入参和出参走的是同一套转换器列表，只是方向不同：读的时候按请求的 `Content-Type` 选，写的时候按请求的 `Accept` 选。所以 `consumes` 和 `produces` 写清楚，能提前把不匹配的请求挡在映射阶段。

```java
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(value = "/api/reports", produces = MediaType.APPLICATION_JSON_VALUE)
public class ReportController {

    private final ReportService reportService;

    public ReportController(ReportService reportService) {
        this.reportService = reportService;
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)   // consumes 限死入参类型，不匹配直接 415
    public ReportView generate(@RequestBody GenerateReportRequest request) {
        // 入参由 Jackson 反序列化，出参再由它序列化，两侧共用同一套转换器
        return reportService.generate(request);
    }
}
```

### 自定义转换器：给非标准格式写一个

接口要收 CSV 这类格式时，继承 `AbstractHttpMessageConverter` 比在 Controller 里手动解析干净。关键是 `supports` 方法限定类型，别让它把 JSON 的活也抢走。

```java
import org.springframework.http.HttpInputMessage;
import org.springframework.http.HttpOutputMessage;
import org.springframework.http.MediaType;
import org.springframework.http.converter.AbstractHttpMessageConverter;
import org.springframework.util.StreamUtils;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

public class CsvConverter extends AbstractHttpMessageConverter<CsvRow> {

    public CsvConverter() {
        // 构造器里声明支持的媒体类型，只会认领 text/csv，不抢 Jackson 的 JSON
        super(new MediaType("text", "csv", StandardCharsets.UTF_8));
    }

    @Override
    protected boolean supports(Class<?> clazz) {
        // 目标类型限定为 CsvRow，注册后不会影响其他类型的读写
        return CsvRow.class.isAssignableFrom(clazz);
    }

    @Override
    protected CsvRow readInternal(Class<? extends CsvRow> clazz, HttpInputMessage inputMessage) throws IOException {
        // 请求体自己解析，这里把整段文本交给 CsvRow 处理
        return CsvRow.parse(StreamUtils.copyToString(inputMessage.getBody(), StandardCharsets.UTF_8));
    }

    @Override
    protected void writeInternal(CsvRow row, HttpOutputMessage outputMessage) throws IOException {
        // 响应体也自己写，绕过 Jackson，格式完全由业务决定
        StreamUtils.copy(row.toCsv(), StandardCharsets.UTF_8, outputMessage.getBody());
    }
}
```

### 内容协商：415 和 406 从哪来

415 是请求体的媒体类型没人能读，406 是响应的媒体类型没人能写，方向正好相反。内容协商的开关会影响框架怎么决定响应格式，默认只认 `Accept` 头。

```yaml
spring:
  mvc:
    contentnegotiation:
      favor-parameter: false                         # 默认不让 ?format= 决定响应格式，避免缓存被绕过
      parameter-name: format                         # 显式取名，即使将来开启参数协商也知道用哪个键
      media-types:
        yml: application/yaml                        # 扩展名映射到媒体类型，客户端可用后缀参与协商
      default-content-types:
        - application/json                           # Accept 缺失时优先给 JSON，而不是第一个注册的转换器
  jackson:
    date-format: yyyy-MM-dd HH:mm:ss                  # JSON 日期格式，只影响序列化输出
    time-zone: Asia/Shanghai                          # 时区不配默认 UTC，跨时区业务务必显式指定
```

### Jackson 行为：空值、命名和未知字段

前端最常抱怨的三件事，都能用一条配置解决，不必在每个 DTO 上堆注解。改的是全局行为，接口一旦对外契约稳定，最好用注解局部覆盖而不是动全局。

```properties
# 序列化时跳过 null 字段，响应体更小，前端也不会误判字段存在
spring.jackson.default-property-inclusion=non_null
# 前后端约定下划线命名时用它，比在 DTO 上逐字段写 @JsonProperty 好维护
spring.jackson.property-naming-strategy=SNAKE_CASE
# 未知字段默认会报错，联调期临时放开，稳定后建议收紧
spring.jackson.deserialization.fail-on-unknown-properties=false
# 日期和数字的本地化按这个地区走，和 date-format 配合使用
spring.jackson.locale=zh_CN
```

### 排障：415 和 406 到底是谁的问题

这两类错误不会出现在业务日志里，只能从响应头和内容协商日志里看。先确认接口的 `consumes`、`produces`，再确认客户端实际发的头。

```bash
# 看接口实际返回的 Content-Type，406 往往是它和 Accept 对不上
curl -i -H 'Accept: application/xml' http://localhost:8080/api/reports/1

# 明确声明请求体类型，缺 Content-Type 时 @RequestBody 直接 415
curl -i -X POST http://localhost:8080/api/reports -H 'Content-Type: application/json' -d '{}'

# 打开参数解析器的 DEBUG 日志，能看到最终选了哪个转换器
java -jar app.jar --logging.level.org.springframework.web.servlet.mvc.method.annotation=DEBUG
```

## 底层它是干嘛的

转换器挂在 `RequestResponseBodyMethodProcessor` 上，这个类同时是参数解析器和返回值处理器：读参数时按 `Content-Type` 在转换器列表里找第一个 `canRead` 为真的实现，写响应时按 `Accept` 找第一个 `canWrite` 为真的实现，两者都只取第一命中项。挑不到就分别抛 `HttpMediaTypeNotSupportedException` 和 `HttpMediaTypeNotAcceptableException`，再由 `DefaultHandlerExceptionResolver` 翻译成 415 和 406。Boot 注册的默认列表里 Jackson 排得靠前，所以 JSON 优先；自定义转换器插到列表前面，就能抢在默认实现之前生效。

## 追问与加分点

- **怎么调整转换器顺序？** 实现 `WebMvcConfigurer#extendMessageConverters` 在现有列表上插入，或用 `configureMessageConverters` 整体替换；只加自定义实现时前者更安全。
- **返回 `String` 为什么没有 JSON 引号？** `StringHttpMessageConverter` 按文本处理字符串，只有接口显式要求 JSON 且没有别的转换器认领时才可能走 Jackson。
- **`@ResponseBody` 和 `ResponseEntity` 谁决定状态码？** 后者能同时指定状态码、响应头和响应体，前者只决定响应体，状态码得靠 `@ResponseStatus` 或异常。
- **415 和 406 容易混吗？** 记住方向就行：415 是进来的格式没人能读，406 是出去的格式没人能写。
- **可以自己 new 一个 Jackson 转换器吗？** 可以，但要自己带上 `ObjectMapper` 和日期模块，否则序列化行为和 Boot 默认的不一致，日期尤其容易出问题。

## 别踩的坑

- **接口返回 406 但 Postman 正常**：现象是浏览器或网关拿到 406，Postman 却没事。原因是请求带的是 `Accept: text/html` 这类窄类型，没有转换器能写。修法是把 `produces` 写明确，或让前端 Accept 和接口对齐。
- **POST 表单报 415**：现象是表单提交后直接 415。原因是 `@RequestBody` 只认有转换器的类型，表单的 `application/x-www-form-urlencoded` 不在其中。修法是把参数改成 `@ModelAttribute` 或 `@RequestParam`。
- **返回的日期多了或少了几小时**：现象是 JSON 时间和数据库对不上。原因是 Jackson 默认按 UTC 输出且没配时区。修法是配 `spring.jackson.time-zone`，并确认数据库连接的时区一致。
- **多传一个字段就 400**：现象是前端多带一个字段接口就报错。原因是 Jackson 的未知字段检查被打开了。修法是配 `spring.jackson.deserialization.fail-on-unknown-properties=false`，或在 DTO 上做局部忽略。
- **返回 500 且日志是 `HttpMessageNotWritableException`**：现象是接口指定了 `produces` 或设置了 `Content-Type`，响应却写不出去，消息形如 `No converter for [class ...] with preset Content-Type 'application/xml'`。原因是该类型没有对应转换器（如没引 XML 依赖），或自定义 converter 没注册进 MVC。修法是让 `produces` 与已注册的转换器一致，自定义转换器通过 `WebMvcConfigurer#configureMessageConverters` 注册。