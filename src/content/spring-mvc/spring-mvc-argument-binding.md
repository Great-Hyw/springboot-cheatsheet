---
id: spring-mvc-argument-binding
topic: spring-mvc
title: 参数绑定：注解怎么对应到实参
level: 进阶
readingMinutes: 9
summary: 把查询参数、路径变量、请求体和模型属性各自对应到哪个注解讲清楚，顺带说明 400 的来源。
tags: [参数绑定, RequestParam, RequestBody]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/arguments.html
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestbody.html
  - https://docs.spring.io/spring-boot/3.5/appendix/application-properties/index.html
related:
  - spring-mvc/spring-mvc-validation
  - spring-mvc/spring-mvc-message-converter
  - layers/layers-controller
---

## 一句话答案

参数绑定只有三条规则：有注解就按注解语义取值，没注解的简单类型当查询参数，没注解的复杂类型当模型属性。请求体只认 `@RequestBody`，它把整段内容交给消息转换器反序列化；路径变量必须先在 URI 模板里占位。这三条搞混，最常见的结果就是 400、415，或者参数永远拿到 null。

## 配置清单

绑定行为本身是注解决定的，能调的是配套的解析开关、编码和上传限制。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `@RequestParam(required)` | `required=true` | 把查询参数或表单字段绑定到方法参数 | 标成 `false` 后缺省为 null，基本类型会抛 IllegalStateException（500），可选参数要用包装类型或 defaultValue |
| `@RequestBody(required)` | `required=true` | 把请求体交给消息转换器反序列化成对象 | 只对带体的请求有意义，`GET` 上用它等于写了个必失败接口 |
| `@ModelAttribute` | 无 | 把同名请求参数写进模型对象 | 表单提交场景用它，配合 `BindingResult` 接收绑定错误 |
| `@PathVariable` | 无 | 从 URI 模板变量里取值绑定 | 模板里的名字必须和方法参数名一致，或显式写 value |
| `@RequestHeader` / `@CookieValue` | `required=true` | 把请求头或 Cookie 绑定成实参 | 取不到抛 400，可选的头要显式写 required=false |
| `spring.mvc.pathmatch.matching-strategy` | `path-pattern-parser` | 决定路径模板的匹配语义 | 6.0 起默认新解析器，旧 Ant 语义的写法可能匹配不上 |
| `spring.mvc.formcontent.filter.enabled` | `true` | 是否注册表单内容 Filter | 关闭后浏览器表单只能发 `POST`，`PUT` 读不到 `@RequestParam` |
| `spring.mvc.hiddenmethod.filter.enabled` | `false` | 是否支持 `_method` 字段改写 HTTP 方法 | HTML 表单发不了 `DELETE` 时开启它 |
| `spring.servlet.multipart.max-file-size` | `1MB` | 单个上传文件的大小上限 | 超限抛 `MaxUploadSizeExceededException`，要配合全局异常处理 |
| `spring.servlet.multipart.max-request-size` | `10MB` | 整个上传请求的大小上限 | 多文件上传时按文件数放大，别只调单文件限制 |
| `spring.servlet.multipart.resolve-lazily` | `false` | 是否延迟解析上传内容 | 开启后解析错误推迟到访问参数时才抛出，适合先过鉴权的场景 |
| `spring.mvc.log-request-details` | `false` | 是否允许 DEBUG 日志打印请求参数 | 排查绑定问题时临时打开，生产环境别常开 |

## 用法与示例

### 查询参数与路径变量：名字对不上就绑不上

简单类型不带注解时，框架会用参数名去请求里找同名字段，这依赖编译时保留参数名。路径变量只能从 URI 模板里取，模板名和参数名不一致时必须显式写 `value`，否则启动就报错或运行期取到空值。

```java
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class SearchController {

    @GetMapping("/orders/{id}")
    public OrderView one(
            @PathVariable("id") Long orderId,                                  // 显式写 value，不依赖编译期参数名
            @RequestParam(name = "withItems", required = false, defaultValue = "false") boolean withItems) {
        // 可选参数配 defaultValue 或改用包装类型，否则缺省时直接抛 400
        return orderService.view(orderId, withItems);
    }
}
```

### 请求体：@RequestBody 把整段内容交给转换器

带 `@RequestBody` 的参数不看参数名，整个请求体都交给 `HttpMessageConverter` 反序列化。所以它要求 `Content-Type` 是转换器支持的媒体类型，漏掉这个头或者发 `text/plain` 都会先得到 415。

```java
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class OrderCommandController {

    @PostMapping("/orders")
    @ResponseStatus(HttpStatus.CREATED)        // 创建成功返回 201，前端按状态码判断比解析响应体更可靠
    public OrderView create(@RequestBody CreateOrderRequest request) {
        // 请求体由 Jackson 反序列化，字段名要和 DTO 对齐，缺少 Content-Type 会先被转换器拒绝
        return orderService.create(request);
    }
}
```

### 表单与模型属性：@ModelAttribute 加 BindingResult

表单字段散落在请求参数里，用 `@ModelAttribute` 按名字灌进对象，校验或转换的错误会攒进 `BindingResult`。`BindingResult` 必须紧跟模型参数，中间隔了别的参数框架就找不到接收位置。

```java
import jakarta.validation.Valid;
import org.springframework.stereotype.Controller;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PostMapping;

@Controller
public class RegisterController {

    @PostMapping("/register")
    public String register(@Valid @ModelAttribute RegisterForm form, BindingResult bindingResult) {
        // BindingResult 必须紧跟模型参数，否则校验失败会直接抛异常，进不到这个方法体
        if (bindingResult.hasErrors()) {
            // 有错误就回填视图，让模板把字段错误渲染在对应输入框旁边
            return "register";
        }
        userService.register(form);
        return "redirect:/welcome";           // 成功后重定向，避免刷新页面重复提交表单
    }
}
```

### 上传与表单方法：multipart 和隐藏字段的配置

上传走 `MultipartResolver`，`MultipartFile` 参数和请求参数可以同时存在，但大小限制在配置里，超限异常需要自己兜。HTML 表单发不了 `PUT`、`DELETE`，要靠隐藏字段过滤器改写方法。

```yaml
spring:
  mvc:
    formcontent:
      filter:
        enabled: true                 # 让 PUT/PATCH 的表单也能被读成请求参数，否则只有 POST 生效
    hiddenmethod:
      filter:
        enabled: true                 # 表单加 _method 字段伪装成 DELETE，关闭后这个字段完全无效
  servlet:
    multipart:
      max-file-size: 5MB              # 单文件上限，超限抛异常，要在全局处理器里转成友好提示
      max-request-size: 20MB          # 整个请求上限，多文件时按个数放大，别只盯单文件
      resolve-lazily: true            # 延迟解析，让鉴权先跑完再碰上传内容，避免白白解析大文件
```

### 排障：参数为什么是 null 或者直接 400

绑定失败的信息不会自己冒出来，要主动从请求侧和日志侧对一遍。用 `curl -G` 确认参数确实发出去了，用请求细节日志确认框架解析到了什么。

```bash
# 用 -G 把参数拼到 URL 上，确认服务端真的收到了这个查询参数
curl -G 'http://localhost:8080/api/orders' --data-urlencode 'withItems=true' -i

# 请求体必须带 Content-Type，缺了它 @RequestBody 会直接 415
curl -X POST 'http://localhost:8080/api/orders' -H 'Content-Type: application/json' -d '{"sku":"A-1"}'

# 打开请求细节日志，看框架实际解析到的参数名和值
java -jar app.jar --spring.mvc.log-request-details=true --logging.level.org.springframework.web=DEBUG
```

## 底层它是干嘛的

绑定发生在 `HandlerAdapter` 内部。`InvocableHandlerMethod` 拿到方法的 `MethodParameters` 后，逐个问 `HandlerMethodArgumentResolver` 列表：`@RequestBody` 由 `RequestResponseBodyMethodProcessor` 接走，转交给消息转换器；`@PathVariable` 由 `PathVariableMapMethodArgumentResolver` 从 URI 模板变量里取；`@ModelAttribute` 由 `ModelAttributeMethodProcessor` 反射建对象，再交给 `WebDataBinder` 逐字段灌值。`WebDataBinder` 同时负责类型转换和校验，转换失败不会立刻抛，而是攒进 `BindingResult`，所以紧跟其后的 `BindingResult` 参数才能收到这些错误。没注解的简单类型被当成查询参数，复杂类型落到模型属性，整条规则的优先级就是这个 resolver 列表的排列顺序。

## 追问与加分点

- **参数名没写 `value` 也能绑上？** 依赖编译时保留 `-parameters`，Boot 的构建插件默认会加；一旦经过混淆或动态代理导致参数名丢失，就会静默绑成 null，所以对外接口建议显式写 `value`。
- **`@RequestBody` 和 `@RequestParam` 能同时标在同一个参数上吗？** 不能，一个参数只会被一个解析器认领；要同时拿 body 之外的查询参数，就声明成两个独立参数。
- **`BindingResult` 为什么必须紧挨着模型参数？** 解析器在解析完模型参数后，把绑定结果写到下一个参数位置上；中间插了别的参数，错误对象没人接，绑定失败就直接抛 `BindException`。
- **数组或列表参数怎么收？** 同名查询参数重复即可，`?ids=1&ids=2` 和 `?ids=1,2` 两种写法都能被转换器接住。
- **`MultipartFile` 和 `@RequestBody` 会冲突吗？** 会，multipart 请求的请求体已经被 `MultipartResolver` 解析成 part，再让 `@RequestBody` 去读同一段内容没有意义。

## 别踩的坑

- **参数永远是 null**：现象是日志里 URL 明明带了参数，方法实参却是 null。原因是名字不一致，或者 `required=false` 配了基本类型、缺省时抛 IllegalStateException 被吞掉。修法是显式写 `@RequestParam(name=...)`，可选参数用包装类型或 defaultValue。
- **POST 表单直接 415**：现象是表单提交返回 415 Unsupported Media Type。原因是用了 `@RequestBody` 接收表单，而表单的 `Content-Type` 是 `application/x-www-form-urlencoded`，Jackson 不认。修法是改成 `@ModelAttribute` 或逐字段 `@RequestParam`。
- **`@Valid` 校验失败却进了方法体**：现象是 `bindingResult.hasErrors()` 永远为 false。原因是没声明 `BindingResult` 参数，或声明了但不在模型参数之后。修法是把 `BindingResult` 紧跟 `@Valid @ModelAttribute` 参数。
- **上传稍大一点就 500**：现象是小文件正常，稍大的服务端报 500 且没有友好提示。原因是超过 `spring.servlet.multipart.max-file-size`，抛出 `MaxUploadSizeExceededException` 没人接。修法是在全局异常处理器里捕获它返回 413，并按业务调整上限。
- **路径变量类型不对返回 400**：现象是 `/orders/abc` 这种请求返回 400，控制台堆栈是 `MethodArgumentTypeMismatchException: Failed to convert value of type 'java.lang.String' to required type 'long'`。原因是 `@PathVariable Long id` 收到了非数字；修法是路径参数统一用字符串接收后在业务层校验，或全局处理该异常返回统一错误体，别把堆栈暴露给前端。