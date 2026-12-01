---
id: spring-mvc-message-converter
topic: spring-mvc
title: 'HttpMessageConverter 与内容协商'
level: 进阶
readingMinutes: 9
summary: 讲清 @ResponseBody 的返回值如何按 Accept 与 produces 选转换器，以及自定义 Converter 的注册、排序与常见错位。
tags: [消息转换, 内容协商, ResponseBody]
sources:
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-config/message-converters.html
  - https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-config/content-negotiation.html
related:
  - spring-mvc/spring-mvc-request-flow
  - project/project-controller
  - knowledge/mvc-request-flow
---

## 一句话答案

`@ResponseBody` 的返回值不会直接写进响应流，而是先经过 `HttpMessageConverter`：框架根据请求的 `Accept`、方法上的 `produces` 和返回值类型，按注册顺序挑出第一个 `canWrite` 为真的转换器，由它把对象序列化成字节并设置 `Content-Type`。选错转换器的典型症状是 406（响应类型不可接受）、415（请求体类型不支持），或者「明明返回对象却变成了一段纯文本」。

## 展开讲

以下机制以 Spring Framework 6.2 为基线核对；官方参考文档当前展示 latest 版本，语义与 6.2 一致。

### 转换器在请求链路里的位置

`@ResponseBody` 和 `ResponseEntity` 的返回值由 `RequestResponseBodyMethodProcessor` 处理，它同时是一个 `HandlerMethodReturnValueHandler` 和一个参数解析器：返回时调 `writeWithMessageConverters`，入参时调 `readWithMessageConverters`。真正的读写工作交给 `HandlerMethodReturnValueHandler` 内部的 `HttpMessageConverter` 列表，这个列表由 `WebMvcConfigurationSupport` 的 `addDefaultHttpMessageConverters` 装好，默认包含 `ByteArrayHttpMessageConverter`、`StringHttpMessageConverter`、`ResourceHttpMessageConverter`、`MappingJackson2HttpMessageConverter` 等。

### 一次响应写出要经过哪几步

1. 框架先确定「可接受的媒体类型」：读取请求头 `Accept`（缺失或 `*/*` 视为不限制），得到客户端能接受的类型集合。
2. 和方法、类上的 `produces` 取交集。`produces` 是服务端承诺，交集为空时不再尝试写出，直接抛 `HttpMediaTypeNotAcceptableException`，最终变成 406。
3. 依次遍历转换器，调用 `canWrite(returnType, mediaType)`：先看转换器声明的 `supportedMediaTypes` 是否包含该媒体类型，再看 `canWrite(clazz, mediaType)` 的类判断。
4. 第一个命中的转换器执行 `write`，序列化对象并设置响应头 `Content-Type`。
5. 如果没有转换器能写，同样是 406；如果是入参读不出来（请求的 `Content-Type` 没有对应 `canRead`），则是 415 `HttpMediaTypeNotSupportedException`。

`MappingJackson2HttpMessageConverter` 默认支持 `application/json` 和 `application/*+json`，所以「JSON 接口返回对象」看起来是默认行为，但它其实是「`Accept` 匹配 + Jackson 排在能写的转换器里比较靠前」共同作用的结果，不是框架无条件保证的。

### canWrite 与 canRead 的对称性

请求侧是同一套逻辑的另一半：`@RequestBody` 由参数解析器按请求的 `Content-Type` 找 `canRead` 为真的转换器。前端发的是 `application/x-www-form-urlencoded`，却用一个 `@RequestBody` 的 DTO 去接，就会 415——因为表单没有对应的 `canRead` 转换器；反过来 JSON 请求体用 `@RequestParam` 取，永远取不到，因为参数解析走的是 `ServletRequest#getParameter`，不是转换器。

### 内容协商还可以怎么配

默认策略是 `HeaderContentNegotiationStrategy`，只看 `Accept` 头。`WebMvcConfigurer#configureContentNegotiation` 可以打开 `favorParameter(true)`（用 `?format=json` 指定）、`ignoreAcceptHeader(true)`（忽略 `Accept`，全看扩展名或参数），也可以注册自定义的 `ContentNegotiationStrategy`。生产上更常见的是反过来：显式写 `produces = MediaType.APPLICATION_JSON_VALUE`，把「这个接口只出 JSON」写进契约，而不是依赖客户端的 `Accept` 猜。

### 自定义转换器怎么注册

实现 `HttpMessageConverter<T>`，或更省事地继承 `AbstractHttpMessageConverter<T>` 并实现 `supports`、`readInternal`、`writeInternal`。注册有两个入口：

- `WebMvcConfigurer#extendMessageConverters`：在默认列表基础上追加或调整，这是常规做法。
- `WebMvcConfigurer#configureMessageConverters`：完全接管默认列表，一旦使用，忘了手动加 Jackson 就会让全部 JSON 接口失常。

顺序决定优先级：自定义转换器要命中自己的类型，通常要插到 Jackson 之前；只要它的 `canWrite` 对其他类型返回 `false`，就不会抢走 JSON。把自定义转换器直接 `add` 到列表末尾，往往永远轮不到它，因为前面的转换器已经命中。

### 与相邻模块的关系

参数绑定层管的是「字符串 → 参数对象」，消息转换层管的是「字节流 ↔ 对象」，异常处理层写错误体时复用的还是这同一批转换器。所以 `@RestControllerAdvice` 返回 `ProblemDetail` 时，同样会受到 `Accept` 和转换器注册顺序的影响；排查「错误响应没有按 JSON 返回」时，不要只盯着异常处理器。

```java
import java.util.List;
import java.util.Map;

/**
 * 用纯 JDK 模拟一次内容协商：按 Accept 与 produces 的交集，
 * 从转换器列表里挑出第一个 canWrite 命中的实现。
 * Spring 里对应的类是 RequestResponseBodyMethodProcessor 与 AbstractMessageConverterMethodProcessor。
 */
public class MessageConverterDemo {

    record Converter(String name, List<String> mediaTypes) {
        boolean canWrite(String mediaType) {
            return mediaTypes.stream().anyMatch(t -> t.equals(mediaType) || t.equals("*/*"));
        }
    }

    static String choose(List<Converter> converters, List<String> accepts, String produces) {
        List<String> candidates = produces == null ? accepts : accepts.stream()
                .filter(a -> a.equals(produces) || a.equals("*/*") || produces.endsWith("+json") && a.endsWith("+json"))
                .toList();
        if (candidates.isEmpty()) {
            return "406 Not Acceptable（produces 与 Accept 无交集）";
        }
        for (Converter converter : converters) {
            for (String mediaType : candidates) {
                if (converter.canWrite(mediaType)) {
                    return converter.name() + " 写 " + mediaType;
                }
            }
        }
        return "406 Not Acceptable（没有 canWrite 命中的转换器）";
    }

    public static void main(String[] args) {
        List<Converter> converters = List.of(
                new Converter("StringHttpMessageConverter", List.of("text/plain")),
                new Converter("MappingJackson2HttpMessageConverter", List.of("application/json")),
                new Converter("ByteArrayHttpMessageConverter", List.of("application/octet-stream")));

        System.out.println(choose(converters, List.of("application/json"), null));
        System.out.println(choose(converters, List.of("*/*"), "text/plain"));
        System.out.println(choose(converters, List.of("application/xml"), null));
        System.out.println(choose(converters, List.of("application/json"), "text/plain"));
        System.out.println(Map.of("提示", "415 是请求体 Content-Type 没有 canRead，406 是响应类型谈不拢"));
    }
}
```

项目里的落点很具体：`project/project-controller` 的 REST 接口统一在类级别标 `produces = MediaType.APPLICATION_JSON_VALUE`，上传接口单独用 `multipart/form-data`，下载接口返回 `ResponseEntity<Resource>` 让 `ResourceHttpMessageConverter` 去写。把这些当成接口契约的一部分，比在联调时猜「为什么返回了字符串」省事得多。

## 追问与加分点

- **方法返回 `String` 为什么有时是纯文本、有时是 JSON**：`StringHttpMessageConverter` 支持 `text/plain`，排在 Jackson 之前；`Accept: */*` 时它会先命中。要 JSON 字符串就写 `produces = application/json`，让协商先收敛到 JSON。
- **`produces` 和 `Accept` 冲突谁说话**：两边都要满足，交集为空就是 406。`produces` 不是「忽略客户端」的开关，而是服务端把可选集合收窄。
- **415 和 406 怎么快速区分**：415 看请求头 `Content-Type` 与 `@RequestBody` 目标类型是否匹配；406 看响应侧 `Accept` 与 `produces`、返回值类型是否谈得拢，再看转换器列表里有没有能写的。
- **自定义转换器如何不抢 Jackson**：`canWrite` 里只对目标类型返回 `true`，其余一律 `false`；注册时插在 Jackson 之前即可，不必替换默认列表。
- **换掉 Jackson 用 FastJSON/Gson 要注意什么**：注册顺序、默认 `Content-Type`、以及 `ResponseEntity` 里泛型类型能不能被正确推导；替换后最好加一条「返回对象序列化」的契约测试，而不是只测 200。

## 别踩的坑

- 返回 DTO 却在前端拿到一段字符串：多数是方法或类上写了 `produces = text/plain`，或者返回值声明成 `String` 且没约束媒体类型；现象是 `JSON.parse` 报错，原因是协商命中了 `StringHttpMessageConverter`，修法是加 `produces = application/json` 或改返回类型。
- 表单接口报 415，却去查参数名：`@RequestBody` 只认有 `canRead` 的媒体类型，`application/x-www-form-urlencoded` 不在 Jackson 的读取范围内；换 `@ModelAttribute`/`@RequestParam` 才是修法。
- 自定义转换器「写了但没生效」：注册到了列表尾部，前面的 Jackson 已经命中；现象是断点进不去 `writeInternal`，原因是顺序，修法是 `extendMessageConverters` 里 `add(0, converter)` 并确认 `canWrite` 精确。
- 用了 `configureMessageConverters` 后所有 JSON 接口异常：它覆盖默认列表，忘记手动加 Jackson 就没有能写 JSON 的转换器；现象是 406/500 混着来，原因是被当成「完全接管」用了，修法是改用 `extendMessageConverters`。
- `Accept: application/xml` 访问只出 JSON 的接口返回 406，被误判为服务故障：这是协商的正常结果，客户端该带 `Accept: application/json`；服务端若想放宽，可注册 XML 转换器或忽略 `Accept`，但要先确认契约允许。