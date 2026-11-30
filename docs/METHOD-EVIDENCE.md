# Spring 常用类与方法 —— 签名与编译证据

本文件记录 `src/data/methods.json` 中 24 条数据的真实性证据：每个类都来自 Spring Boot 3.5.16 依赖树里的真实 class 文件，方法签名用 `javap` 从 jar 中直接导出，示例代码在独立 Maven 工程中真实编译通过。

## 1. 环境与工具

| 项 | 值 |
| --- | --- |
| 采集时间 | 2026/11/30 01:03:03（Asia/Shanghai） |
| JDK | OpenJDK 25.0.2 (Temurin-25.0.2+10-LTS)，`java -version` 实测 |
| Maven | Apache Maven 3.9.15 |
| Spring Boot | 3.5.16（`spring-boot-3.5.16.jar` MANIFEST `Implementation-Version: 3.5.16`） |
| 编译目标 | Java 17（`pom.xml` 的 `<java.version>17</java.version>`，示例用 `javac --release 17`） |
| 依赖工程 | `tools/methods-audit/pom.xml`（parent `spring-boot-starter-parent:3.5.16`） |
| classpath 来源 | `mvn -q -B dependency:build-classpath -Dmdep.outputFile=target/cp.txt`，共 115 个 jar |
| methods.json sha256 | `a3c38bc2834d253bd9e3a1dec3641e5807dc7e7fe1fbd6c4d81fb4ae101bc18e`（68840 bytes，24 条） |

`javap` 调用方式（classpath 与编译探针完全一致）：

```bash
cd tools/methods-audit
mvn -q -B dependency:build-classpath -Dmdep.outputFile=target/cp.txt
javap -classpath "$(cat target/cp.txt)" org.springframework.http.ResponseEntity
```

## 2. 编译证据

- 探针工程：`tools/methods-audit/src/main/java/audit/MethodsProbe.java`，对 24 个类逐类写入至少 2 处真实调用/引用，
  在 `tools/methods-audit` 下执行 `mvn -B -DskipTests compile`，退出码 **0**。实际输出关键行：

```text
[INFO] Compiling 1 source file with javac [debug parameters release 17] to target\classes
[INFO] BUILD SUCCESS
[INFO] Total time:  4.878 s
```

- 示例代码：`src/data/methods.json` 中 24 段 ```java 示例由 `tools/methods-audit/scripts/compile-examples.mjs` 抽出，
  套上公共 import 与最小 fixture 后逐个 `javac --release 17 -cp <cp.txt>` 编译（明细见 `tools/methods-audit/target/example-compile.txt`）。实际输出末尾：

```text
OK   Ex23 assert
OK   Ex24 string-utils
```

## 3. 依赖版本（classpath 关键 jar）

| 组件 | jar |
| --- | --- |
| Spring Boot | `spring-boot-3.5.16.jar` |
| Spring Framework | `spring-web-6.2.19.jar`<br>`spring-beans-6.2.19.jar`<br>`spring-webmvc-6.2.19.jar`<br>`spring-context-6.2.19.jar`<br>`spring-tx-6.2.19.jar`<br>`spring-webflux-6.2.19.jar`<br>`spring-jdbc-6.2.19.jar`<br>`spring-core-6.2.19.jar`<br>`spring-test-6.2.19.jar` |
| Spring Data JPA | `spring-data-jpa-3.5.13.jar` |
| Spring Data Commons | `spring-data-commons-3.5.13.jar` |
| H2 | `h2-2.3.232.jar` |
| Jakarta Validation | `jakarta.validation-api-3.0.2.jar` |
| Reactor | `reactor-core-3.7.19.jar` |

## 4. 24 个类的 javap 签名摘录

以下摘录均直接用上面的 `javap -classpath target/cp.txt <fqcn>` 生成；每个类至少保留 5 行关键签名，继承来的方法会补充其声明类型的 javap 结果（如 `JpaSpecificationExecutor`、`ListCrudRepository`、`Slice`/`Page`、`TransactionOperations`、`PropertyResolver` 等）。

### 01. response-entity — `org.springframework.http.ResponseEntity`

```text
Compiled from "ResponseEntity.java"
public class org.springframework.http.ResponseEntity<T> extends org.springframework.http.HttpEntity<T> {
  public static org.springframework.http.ResponseEntity$BodyBuilder status(org.springframework.http.HttpStatusCode);
  public static org.springframework.http.ResponseEntity$BodyBuilder status(int);
  public static org.springframework.http.ResponseEntity$BodyBuilder ok();
  public static <T> org.springframework.http.ResponseEntity<T> ok(T);
  public static <T> org.springframework.http.ResponseEntity<T> of(java.util.Optional<T>);
  public static org.springframework.http.ResponseEntity$HeadersBuilder<?> of(org.springframework.http.ProblemDetail);
  public static org.springframework.http.ResponseEntity$BodyBuilder created(java.net.URI);
  public static org.springframework.http.ResponseEntity$HeadersBuilder<?> noContent();
  public static org.springframework.http.ResponseEntity$BodyBuilder badRequest();

Compiled from "ResponseEntity.java"
public interface org.springframework.http.ResponseEntity$BodyBuilder extends org.springframework.http.ResponseEntity$HeadersBuilder<org.springframework.http.ResponseEntity$BodyBuilder> {
  public abstract <T> org.springframework.http.ResponseEntity<T> body(T);
  public abstract org.springframework.http.ResponseEntity$BodyBuilder contentLength(long);
  public abstract org.springframework.http.ResponseEntity$BodyBuilder contentType(org.springframework.http.MediaType);
}

Compiled from "ResponseEntity.java"
public interface org.springframework.http.ResponseEntity$HeadersBuilder<B extends org.springframework.http.ResponseEntity$HeadersBuilder<B>> {
  public abstract B headers(org.springframework.http.HttpHeaders);
  public abstract B headers(java.util.function.Consumer<org.springframework.http.HttpHeaders>);
  public abstract B location(java.net.URI);
  public abstract <T> org.springframework.http.ResponseEntity<T> build();
  public abstract B header(java.lang.String, java.lang.String...);
  public abstract B allow(org.springframework.http.HttpMethod...);

```

`methods.json` 中对应的方法数：8

### 02. http-headers — `org.springframework.http.HttpHeaders`

```text
Compiled from "HttpHeaders.java"
public class org.springframework.http.HttpHeaders implements org.springframework.util.MultiValueMap<java.lang.String, java.lang.String>, java.io.Serializable {
  public static final java.lang.String IF_NONE_MATCH;
  public void setAcceptCharset(java.util.List<java.nio.charset.Charset>);
  public java.util.List<java.nio.charset.Charset> getAcceptCharset();
  public void setBearerAuth(java.lang.String);
  public void setContentType(org.springframework.http.MediaType);
  public void setETag(java.lang.String);
  public void setIfNoneMatch(java.lang.String);
  public void setIfNoneMatch(java.util.List<java.lang.String>);
  public java.util.List<java.lang.String> getIfNoneMatch();
  public void add(java.lang.String, java.lang.String);
  public void set(java.lang.String, java.lang.String);
  public void set(java.lang.Object, java.lang.Object);
  public void add(java.lang.Object, java.lang.Object);

```

`methods.json` 中对应的方法数：8

### 03. http-status — `org.springframework.http.HttpStatus`

```text
Compiled from "HttpStatus.java"
public final class org.springframework.http.HttpStatus extends java.lang.Enum<org.springframework.http.HttpStatus> implements org.springframework.http.HttpStatusCode {
  public static final org.springframework.http.HttpStatus OK;
  public static final org.springframework.http.HttpStatus CREATED;
  public static final org.springframework.http.HttpStatus NO_CONTENT;
  public static final org.springframework.http.HttpStatus BAD_REQUEST;
  public static final org.springframework.http.HttpStatus NOT_FOUND;
  public static final org.springframework.http.HttpStatus CONFLICT;
  public static org.springframework.http.HttpStatus valueOf(java.lang.String);
  public int value();
  public boolean is2xxSuccessful();
  public boolean is4xxClientError();
  public boolean is5xxServerError();
  public static org.springframework.http.HttpStatus valueOf(int);

```

`methods.json` 中对应的方法数：6

### 04. media-type — `org.springframework.http.MediaType`

```text
Compiled from "MediaType.java"
public class org.springframework.http.MediaType extends org.springframework.util.MimeType implements java.io.Serializable {
  public static final org.springframework.http.MediaType APPLICATION_JSON;
  public static final java.lang.String APPLICATION_JSON_VALUE;
  public static final org.springframework.http.MediaType APPLICATION_JSON_UTF8;
  public static final java.lang.String APPLICATION_JSON_UTF8_VALUE;
  public static final org.springframework.http.MediaType MULTIPART_FORM_DATA;
  public static final java.lang.String MULTIPART_FORM_DATA_VALUE;
  public static final org.springframework.http.MediaType TEXT_PLAIN;
  public static final java.lang.String TEXT_PLAIN_VALUE;
  public double getQualityValue();
  public boolean includes(org.springframework.http.MediaType);
  public boolean isCompatibleWith(org.springframework.http.MediaType);
  public static org.springframework.http.MediaType parseMediaType(java.lang.String);
  public static java.util.List<org.springframework.http.MediaType> parseMediaTypes(java.lang.String);
  public static java.util.List<org.springframework.http.MediaType> parseMediaTypes(java.util.List<java.lang.String>);

```

`methods.json` 中对应的方法数：7

### 05. problem-detail — `org.springframework.http.ProblemDetail`

```text
Compiled from "ProblemDetail.java"
public class org.springframework.http.ProblemDetail implements java.io.Serializable {
  public void setType(java.net.URI);
  public java.net.URI getType();
  public void setTitle(java.lang.String);
  public void setDetail(java.lang.String);
  public java.lang.String getDetail();
  public void setInstance(java.net.URI);
  public java.net.URI getInstance();
  public void setProperty(java.lang.String, java.lang.Object);
  public static org.springframework.http.ProblemDetail forStatus(org.springframework.http.HttpStatusCode);
  public static org.springframework.http.ProblemDetail forStatus(int);
  public static org.springframework.http.ProblemDetail forStatusAndDetail(org.springframework.http.HttpStatusCode, java.lang.String);

```

`methods.json` 中对应的方法数：7

### 06. response-entity-exception-handler — `org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler`

```text
Compiled from "ResponseEntityExceptionHandler.java"
public abstract class org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler implements org.springframework.context.MessageSourceAware {
  public org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler();
  public final org.springframework.http.ResponseEntity<java.lang.Object> handleException(java.lang.Exception, org.springframework.web.context.request.WebRequest) throws java.lang.Exception;
  protected org.springframework.http.ResponseEntity<java.lang.Object> handleMethodArgumentNotValid(org.springframework.web.bind.MethodArgumentNotValidException, org.springframework.http.HttpHeaders, org.springframework.http.HttpStatusCode, org.springframework.web.context.request.WebRequest);
  protected org.springframework.http.ProblemDetail createProblemDetail(java.lang.Exception, org.springframework.http.HttpStatusCode, java.lang.String, java.lang.String, java.lang.Object[], org.springframework.web.context.request.WebRequest);
  protected org.springframework.http.ResponseEntity<java.lang.Object> handleExceptionInternal(java.lang.Exception, java.lang.Object, org.springframework.http.HttpHeaders, org.springframework.http.HttpStatusCode, org.springframework.web.context.request.WebRequest);
  protected org.springframework.http.ResponseEntity<java.lang.Object> createResponseEntity(java.lang.Object, org.springframework.http.HttpHeaders, org.springframework.http.HttpStatusCode, org.springframework.web.context.request.WebRequest);

```

`methods.json` 中对应的方法数：6

### 07. uri-components-builder — `org.springframework.web.util.UriComponentsBuilder`

```text
Compiled from "UriComponentsBuilder.java"
public class org.springframework.web.util.UriComponentsBuilder implements org.springframework.web.util.UriBuilder,java.lang.Cloneable {
  public static org.springframework.web.util.UriComponentsBuilder fromPath(java.lang.String);
  public static org.springframework.web.util.UriComponentsBuilder fromUriString(java.lang.String) throws org.springframework.web.util.InvalidUrlException;
  public static org.springframework.web.util.UriComponentsBuilder fromUriString(java.lang.String, org.springframework.web.util.UriComponentsBuilder$ParserType) throws org.springframework.web.util.InvalidUrlException;
  public final org.springframework.web.util.UriComponentsBuilder encode();
  public org.springframework.web.util.UriComponentsBuilder encode(java.nio.charset.Charset);
  public org.springframework.web.util.UriComponents build();
  public org.springframework.web.util.UriComponents build(boolean);
  public java.net.URI build(java.lang.Object...);
  public java.net.URI build(java.util.Map<java.lang.String, ?>);
  public java.lang.String toUriString();
  public org.springframework.web.util.UriComponentsBuilder path(java.lang.String);
  public org.springframework.web.util.UriComponentsBuilder queryParam(java.lang.String, java.lang.Object...);
  public org.springframework.web.util.UriComponentsBuilder queryParam(java.lang.String, java.util.Collection<?>);
  public org.springframework.web.util.UriBuilder queryParam(java.lang.String, java.util.Collection);
  public org.springframework.web.util.UriBuilder queryParam(java.lang.String, java.lang.Object[]);
  public org.springframework.web.util.UriBuilder path(java.lang.String);

```

`methods.json` 中对应的方法数：8

### 08. rest-client — `org.springframework.web.client.RestClient`

```text
Compiled from "RestClient.java"
public interface org.springframework.web.client.RestClient {
  public abstract org.springframework.web.client.RestClient$RequestHeadersUriSpec<?> get();
  public abstract org.springframework.web.client.RestClient$RequestBodyUriSpec post();
  public static org.springframework.web.client.RestClient create();
  public static org.springframework.web.client.RestClient create(java.lang.String);
  public static org.springframework.web.client.RestClient create(java.net.URI);
  public static org.springframework.web.client.RestClient create(org.springframework.web.client.RestTemplate);
  public static org.springframework.web.client.RestClient$Builder builder();
  public static org.springframework.web.client.RestClient$Builder builder(org.springframework.web.client.RestTemplate);

Compiled from "RestClient.java"
public interface org.springframework.web.client.RestClient$Builder {
  public abstract org.springframework.web.client.RestClient$Builder baseUrl(java.lang.String);
  public abstract org.springframework.web.client.RestClient$Builder baseUrl(java.net.URI);
  public abstract org.springframework.web.client.RestClient$Builder defaultHeader(java.lang.String, java.lang.String...);
  public abstract org.springframework.web.client.RestClient$Builder defaultUriVariables(java.util.Map<java.lang.String, ?>);
  public abstract org.springframework.web.client.RestClient$Builder uriBuilderFactory(org.springframework.web.util.UriBuilderFactory);
  public abstract org.springframework.web.client.RestClient$Builder defaultHeaders(java.util.function.Consumer<org.springframework.http.HttpHeaders>);

Compiled from "RestClient.java"
public interface org.springframework.web.client.RestClient$RequestHeadersSpec<S extends org.springframework.web.client.RestClient$RequestHeadersSpec<S>> {
  public abstract org.springframework.web.client.RestClient$ResponseSpec retrieve();
  public default <T> T exchange(org.springframework.web.client.RestClient$RequestHeadersSpec$ExchangeFunction<T>);
  public abstract <T> T exchange(org.springframework.web.client.RestClient$RequestHeadersSpec$ExchangeFunction<T>, boolean);
  public abstract S accept(org.springframework.http.MediaType...);
  public abstract S acceptCharset(java.nio.charset.Charset...);
  public abstract S cookie(java.lang.String, java.lang.String);

Compiled from "RestClient.java"
public interface org.springframework.web.client.RestClient$ResponseSpec {
  public abstract org.springframework.web.client.RestClient$ResponseSpec onStatus(java.util.function.Predicate<org.springframework.http.HttpStatusCode>, org.springframework.web.client.RestClient$ResponseSpec$ErrorHandler);
  public abstract org.springframework.web.client.RestClient$ResponseSpec onStatus(org.springframework.web.client.ResponseErrorHandler);
  public abstract <T> T body(java.lang.Class<T>);
  public abstract <T> T body(org.springframework.core.ParameterizedTypeReference<T>);
  public abstract <T> org.springframework.http.ResponseEntity<T> toEntity(java.lang.Class<T>);
  public abstract <T> org.springframework.http.ResponseEntity<T> toEntity(org.springframework.core.ParameterizedTypeReference<T>);

Compiled from "RestClient.java"
public interface org.springframework.web.client.RestClient$RequestBodySpec extends org.springframework.web.client.RestClient$RequestHeadersSpec<org.springframework.web.client.RestClient$RequestBodySpec> {
  public abstract org.springframework.web.client.RestClient$RequestBodySpec body(java.lang.Object);
  public abstract <T> org.springframework.web.client.RestClient$RequestBodySpec body(T, org.springframework.core.ParameterizedTypeReference<T>);
  public abstract org.springframework.web.client.RestClient$RequestBodySpec body(org.springframework.http.StreamingHttpOutputMessage$Body);
  public abstract org.springframework.web.client.RestClient$RequestBodySpec contentLength(long);
  public abstract org.springframework.web.client.RestClient$RequestBodySpec contentType(org.springframework.http.MediaType);
}

```

`methods.json` 中对应的方法数：8

### 09. rest-template — `org.springframework.web.client.RestTemplate`

```text
Compiled from "RestTemplate.java"
public class org.springframework.web.client.RestTemplate extends org.springframework.http.client.support.InterceptingHttpAccessor implements org.springframework.web.client.RestOperations {
  public void setErrorHandler(org.springframework.web.client.ResponseErrorHandler);
  public <T> T getForObject(java.lang.String, java.lang.Class<T>, java.lang.Object...) throws org.springframework.web.client.RestClientException;
  public <T> T getForObject(java.lang.String, java.lang.Class<T>, java.util.Map<java.lang.String, ?>) throws org.springframework.web.client.RestClientException;
  public <T> T getForObject(java.net.URI, java.lang.Class<T>) throws org.springframework.web.client.RestClientException;
  public <T> org.springframework.http.ResponseEntity<T> getForEntity(java.lang.String, java.lang.Class<T>, java.lang.Object...) throws org.springframework.web.client.RestClientException;
  public <T> org.springframework.http.ResponseEntity<T> getForEntity(java.lang.String, java.lang.Class<T>, java.util.Map<java.lang.String, ?>) throws org.springframework.web.client.RestClientException;
  public <T> org.springframework.http.ResponseEntity<T> getForEntity(java.net.URI, java.lang.Class<T>) throws org.springframework.web.client.RestClientException;
  public <T> T postForObject(java.lang.String, java.lang.Object, java.lang.Class<T>, java.lang.Object...) throws org.springframework.web.client.RestClientException;
  public <T> T postForObject(java.lang.String, java.lang.Object, java.lang.Class<T>, java.util.Map<java.lang.String, ?>) throws org.springframework.web.client.RestClientException;
  public <T> T postForObject(java.net.URI, java.lang.Object, java.lang.Class<T>) throws org.springframework.web.client.RestClientException;
  public <T> org.springframework.http.ResponseEntity<T> postForEntity(java.lang.String, java.lang.Object, java.lang.Class<T>, java.lang.Object...) throws org.springframework.web.client.RestClientException;
  public <T> org.springframework.http.ResponseEntity<T> postForEntity(java.lang.String, java.lang.Object, java.lang.Class<T>, java.util.Map<java.lang.String, ?>) throws org.springframework.web.client.RestClientException;
  public <T> org.springframework.http.ResponseEntity<T> postForEntity(java.net.URI, java.lang.Object, java.lang.Class<T>) throws org.springframework.web.client.RestClientException;
  public void put(java.lang.String, java.lang.Object, java.lang.Object...) throws org.springframework.web.client.RestClientException;
  public void put(java.lang.String, java.lang.Object, java.util.Map<java.lang.String, ?>) throws org.springframework.web.client.RestClientException;
  public void put(java.net.URI, java.lang.Object) throws org.springframework.web.client.RestClientException;
  public void delete(java.lang.String, java.lang.Object...) throws org.springframework.web.client.RestClientException;
  public void delete(java.lang.String, java.util.Map<java.lang.String, ?>) throws org.springframework.web.client.RestClientException;
  public void delete(java.net.URI) throws org.springframework.web.client.RestClientException;
  public <T> org.springframework.http.ResponseEntity<T> exchange(java.lang.String, org.springframework.http.HttpMethod, org.springframework.http.HttpEntity<?>, java.lang.Class<T>, java.lang.Object...) throws org.springframework.web.client.RestClientException;
  public <T> org.springframework.http.ResponseEntity<T> exchange(java.lang.String, org.springframework.http.HttpMethod, org.springframework.http.HttpEntity<?>, java.lang.Class<T>, java.util.Map<java.lang.String, ?>) throws org.springframework.web.client.RestClientException;
  public <T> org.springframework.http.ResponseEntity<T> exchange(java.net.URI, org.springframework.http.HttpMethod, org.springframework.http.HttpEntity<?>, java.lang.Class<T>) throws org.springframework.web.client.RestClientException;
  public <T> org.springframework.http.ResponseEntity<T> exchange(java.lang.String, org.springframework.http.HttpMethod, org.springframework.http.HttpEntity<?>, org.springframework.core.ParameterizedTypeReference<T>, java.lang.Object...) throws org.springframework.web.client.RestClientException;
  public <T> org.springframework.http.ResponseEntity<T> exchange(java.lang.String, org.springframework.http.HttpMethod, org.springframework.http.HttpEntity<?>, org.springframework.core.ParameterizedTypeReference<T>, java.util.Map<java.lang.String, ?>) throws org.springframework.web.client.RestClientException;
  public <T> org.springframework.http.ResponseEntity<T> exchange(java.net.URI, org.springframework.http.HttpMethod, org.springframework.http.HttpEntity<?>, org.springframework.core.ParameterizedTypeReference<T>) throws org.springframework.web.client.RestClientException;
  public <T> org.springframework.http.ResponseEntity<T> exchange(org.springframework.http.RequestEntity<?>, java.lang.Class<T>) throws org.springframework.web.client.RestClientException;

```

`methods.json` 中对应的方法数：8

### 10. web-client — `org.springframework.web.reactive.function.client.WebClient`

```text
Compiled from "WebClient.java"
public interface org.springframework.web.reactive.function.client.WebClient {
  public abstract org.springframework.web.reactive.function.client.WebClient$RequestHeadersUriSpec<?> get();
  public abstract org.springframework.web.reactive.function.client.WebClient$RequestBodyUriSpec post();
  public static org.springframework.web.reactive.function.client.WebClient create();
  public static org.springframework.web.reactive.function.client.WebClient create(java.lang.String);
  public static org.springframework.web.reactive.function.client.WebClient$Builder builder();
  public abstract org.springframework.web.reactive.function.client.WebClient$RequestHeadersUriSpec<?> head();

Compiled from "WebClient.java"
public interface org.springframework.web.reactive.function.client.WebClient$Builder {
  public abstract org.springframework.web.reactive.function.client.WebClient$Builder baseUrl(java.lang.String);
  public abstract org.springframework.web.reactive.function.client.WebClient$Builder defaultUriVariables(java.util.Map<java.lang.String, ?>);
  public abstract org.springframework.web.reactive.function.client.WebClient$Builder uriBuilderFactory(org.springframework.web.util.UriBuilderFactory);
  public abstract org.springframework.web.reactive.function.client.WebClient$Builder defaultHeader(java.lang.String, java.lang.String...);
  public abstract org.springframework.web.reactive.function.client.WebClient$Builder defaultHeaders(java.util.function.Consumer<org.springframework.http.HttpHeaders>);
  public abstract org.springframework.web.reactive.function.client.WebClient$Builder defaultCookie(java.lang.String, java.lang.String...);

Compiled from "WebClient.java"
public interface org.springframework.web.reactive.function.client.WebClient$RequestHeadersSpec<S extends org.springframework.web.reactive.function.client.WebClient$RequestHeadersSpec<S>> {
  public abstract org.springframework.web.reactive.function.client.WebClient$ResponseSpec retrieve();
  public abstract <V> reactor.core.publisher.Mono<V> exchangeToMono(java.util.function.Function<org.springframework.web.reactive.function.client.ClientResponse, ? extends reactor.core.publisher.Mono<V>>);
  public abstract S accept(org.springframework.http.MediaType...);
  public abstract S acceptCharset(java.nio.charset.Charset...);
  public abstract S cookie(java.lang.String, java.lang.String);
  public abstract S cookies(java.util.function.Consumer<org.springframework.util.MultiValueMap<java.lang.String, java.lang.String>>);

Compiled from "WebClient.java"
public interface org.springframework.web.reactive.function.client.WebClient$ResponseSpec {
  public abstract org.springframework.web.reactive.function.client.WebClient$ResponseSpec onStatus(java.util.function.Predicate<org.springframework.http.HttpStatusCode>, java.util.function.Function<org.springframework.web.reactive.function.client.ClientResponse, reactor.core.publisher.Mono<? extends java.lang.Throwable>>);
  public abstract <T> reactor.core.publisher.Mono<T> bodyToMono(java.lang.Class<T>);
  public abstract <T> reactor.core.publisher.Mono<T> bodyToMono(org.springframework.core.ParameterizedTypeReference<T>);
  public abstract <T> reactor.core.publisher.Flux<T> bodyToFlux(java.lang.Class<T>);
  public abstract <T> reactor.core.publisher.Flux<T> bodyToFlux(org.springframework.core.ParameterizedTypeReference<T>);
  public abstract org.springframework.web.reactive.function.client.WebClient$ResponseSpec onRawStatus(java.util.function.IntPredicate, java.util.function.Function<org.springframework.web.reactive.function.client.ClientResponse, reactor.core.publisher.Mono<? extends java.lang.Throwable>>);

Compiled from "WebClient.java"
public interface org.springframework.web.reactive.function.client.WebClient$RequestBodySpec extends org.springframework.web.reactive.function.client.WebClient$RequestHeadersSpec<org.springframework.web.reactive.function.client.WebClient$RequestBodySpec> {
  public abstract org.springframework.web.reactive.function.client.WebClient$RequestBodySpec contentLength(long);
  public abstract org.springframework.web.reactive.function.client.WebClient$RequestBodySpec contentType(org.springframework.http.MediaType);
  public abstract org.springframework.web.reactive.function.client.WebClient$RequestHeadersSpec<?> bodyValue(java.lang.Object);
  public abstract <T> org.springframework.web.reactive.function.client.WebClient$RequestHeadersSpec<?> bodyValue(T, org.springframework.core.ParameterizedTypeReference<T>);
  public abstract <T, P extends org.reactivestreams.Publisher<T>> org.springframework.web.reactive.function.client.WebClient$RequestHeadersSpec<?> body(P, java.lang.Class<T>);
  public abstract <T, P extends org.reactivestreams.Publisher<T>> org.springframework.web.reactive.function.client.WebClient$RequestHeadersSpec<?> body(P, org.springframework.core.ParameterizedTypeReference<T>);

```

`methods.json` 中对应的方法数：8

### 11. jdbc-template — `org.springframework.jdbc.core.JdbcTemplate`

```text
Compiled from "JdbcTemplate.java"
public class org.springframework.jdbc.core.JdbcTemplate extends org.springframework.jdbc.support.JdbcAccessor implements org.springframework.jdbc.core.JdbcOperations {
  public <T> T execute(org.springframework.jdbc.core.ConnectionCallback<T>) throws org.springframework.dao.DataAccessException;
  public <T> T execute(org.springframework.jdbc.core.StatementCallback<T>) throws org.springframework.dao.DataAccessException;
  public void execute(java.lang.String) throws org.springframework.dao.DataAccessException;
  public <T> T query(java.lang.String, org.springframework.jdbc.core.ResultSetExtractor<T>) throws org.springframework.dao.DataAccessException;
  public void query(java.lang.String, org.springframework.jdbc.core.RowCallbackHandler) throws org.springframework.dao.DataAccessException;
  public <T> java.util.List<T> query(java.lang.String, org.springframework.jdbc.core.RowMapper<T>) throws org.springframework.dao.DataAccessException;
  public <T> T queryForObject(java.lang.String, org.springframework.jdbc.core.RowMapper<T>) throws org.springframework.dao.DataAccessException;
  public <T> T queryForObject(java.lang.String, java.lang.Class<T>) throws org.springframework.dao.DataAccessException;
  public <T> java.util.List<T> queryForList(java.lang.String, java.lang.Class<T>) throws org.springframework.dao.DataAccessException;
  public java.util.List<java.util.Map<java.lang.String, java.lang.Object>> queryForList(java.lang.String) throws org.springframework.dao.DataAccessException;
  public int update(java.lang.String) throws org.springframework.dao.DataAccessException;
  public int[] batchUpdate(java.lang.String...) throws org.springframework.dao.DataAccessException;
  public <T> T execute(org.springframework.jdbc.core.PreparedStatementCreator, org.springframework.jdbc.core.PreparedStatementCallback<T>) throws org.springframework.dao.DataAccessException;
  public <T> T execute(java.lang.String, org.springframework.jdbc.core.PreparedStatementCallback<T>) throws org.springframework.dao.DataAccessException;
  public <T> T query(org.springframework.jdbc.core.PreparedStatementCreator, org.springframework.jdbc.core.PreparedStatementSetter, org.springframework.jdbc.core.ResultSetExtractor<T>) throws org.springframework.dao.DataAccessException;
  public <T> T query(org.springframework.jdbc.core.PreparedStatementCreator, org.springframework.jdbc.core.ResultSetExtractor<T>) throws org.springframework.dao.DataAccessException;
  public <T> T query(java.lang.String, org.springframework.jdbc.core.PreparedStatementSetter, org.springframework.jdbc.core.ResultSetExtractor<T>) throws org.springframework.dao.DataAccessException;
  public <T> T query(java.lang.String, java.lang.Object[], int[], org.springframework.jdbc.core.ResultSetExtractor<T>) throws org.springframework.dao.DataAccessException;
  public <T> T query(java.lang.String, java.lang.Object[], org.springframework.jdbc.core.ResultSetExtractor<T>) throws org.springframework.dao.DataAccessException;
  public <T> T query(java.lang.String, org.springframework.jdbc.core.ResultSetExtractor<T>, java.lang.Object...) throws org.springframework.dao.DataAccessException;
  public void query(org.springframework.jdbc.core.PreparedStatementCreator, org.springframework.jdbc.core.RowCallbackHandler) throws org.springframework.dao.DataAccessException;
  public void query(java.lang.String, org.springframework.jdbc.core.PreparedStatementSetter, org.springframework.jdbc.core.RowCallbackHandler) throws org.springframework.dao.DataAccessException;
  public void query(java.lang.String, java.lang.Object[], int[], org.springframework.jdbc.core.RowCallbackHandler) throws org.springframework.dao.DataAccessException;
  public void query(java.lang.String, java.lang.Object[], org.springframework.jdbc.core.RowCallbackHandler) throws org.springframework.dao.DataAccessException;
  public void query(java.lang.String, org.springframework.jdbc.core.RowCallbackHandler, java.lang.Object...) throws org.springframework.dao.DataAccessException;
  public <T> java.util.List<T> query(org.springframework.jdbc.core.PreparedStatementCreator, org.springframework.jdbc.core.RowMapper<T>) throws org.springframework.dao.DataAccessException;

```

`methods.json` 中对应的方法数：6

### 12. jpa-repository — `org.springframework.data.jpa.repository.JpaRepository`

```text
Compiled from "JpaRepository.java"
public interface org.springframework.data.jpa.repository.JpaRepository<T, ID> extends org.springframework.data.repository.ListCrudRepository<T, ID>, org.springframework.data.repository.ListPagingAndSortingRepository<T, ID>, org.springframework.data.repository.query.QueryByExampleExecutor<T> {
  public abstract void deleteAllByIdInBatch(java.lang.Iterable<ID>);
  public abstract T getOne(ID);
  public abstract T getById(ID);
  public abstract T getReferenceById(ID);
  public abstract <S extends T> java.util.List<S> findAll(org.springframework.data.domain.Example<S>);
  public abstract <S extends T> java.util.List<S> findAll(org.springframework.data.domain.Example<S>, org.springframework.data.domain.Sort);
  public default java.lang.Iterable findAll(org.springframework.data.domain.Example, org.springframework.data.domain.Sort);
  public default java.lang.Iterable findAll(org.springframework.data.domain.Example);

Compiled from "ListCrudRepository.java"
public interface org.springframework.data.repository.ListCrudRepository<T, ID> extends org.springframework.data.repository.CrudRepository<T, ID> {
  public abstract <S extends T> java.util.List<S> saveAll(java.lang.Iterable<S>);
  public abstract java.util.List<T> findAll();
  public abstract java.util.List<T> findAllById(java.lang.Iterable<ID>);
  public default java.lang.Iterable findAll();
  public default java.lang.Iterable saveAll(java.lang.Iterable);
  public default java.lang.Iterable findAllById(java.lang.Iterable);

Compiled from "CrudRepository.java"
public interface org.springframework.data.repository.CrudRepository<T, ID> extends org.springframework.data.repository.Repository<T, ID> {
  public abstract <S extends T> S save(S);
  public abstract <S extends T> java.lang.Iterable<S> saveAll(java.lang.Iterable<S>);
  public abstract java.util.Optional<T> findById(ID);
  public abstract boolean existsById(ID);
  public abstract java.lang.Iterable<T> findAll();
  public abstract java.lang.Iterable<T> findAllById(java.lang.Iterable<ID>);
  public abstract long count();
  public abstract void deleteById(ID);
  public abstract void deleteAllById(java.lang.Iterable<? extends ID>);
  public abstract void deleteAll(java.lang.Iterable<? extends T>);
  public abstract void deleteAll();

```

`methods.json` 中对应的方法数：8

### 13. pageable-page — `org.springframework.data.domain.Pageable`

```text
Compiled from "Pageable.java"
public interface org.springframework.data.domain.Pageable {
  public static org.springframework.data.domain.Pageable unpaged();
  public static org.springframework.data.domain.Pageable unpaged(org.springframework.data.domain.Sort);
  public static org.springframework.data.domain.Pageable ofSize(int);
  public default boolean isPaged();
  public default boolean isUnpaged();
  public abstract int getPageNumber();

Compiled from "PageRequest.java"
public class org.springframework.data.domain.PageRequest extends org.springframework.data.domain.AbstractPageRequest {
  public static org.springframework.data.domain.PageRequest of(int, int);
  public static org.springframework.data.domain.PageRequest of(int, int, org.springframework.data.domain.Sort);
  public static org.springframework.data.domain.PageRequest of(int, int, org.springframework.data.domain.Sort$Direction, java.lang.String...);
  protected org.springframework.data.domain.PageRequest(int, int, org.springframework.data.domain.Sort);
  public static org.springframework.data.domain.PageRequest ofSize(int);
  public org.springframework.data.domain.Sort getSort();

Compiled from "Page.java"
public interface org.springframework.data.domain.Page<T> extends org.springframework.data.domain.Slice<T> {
  public abstract int getTotalPages();
  public abstract long getTotalElements();
  public static <T> org.springframework.data.domain.Page<T> empty();
  public static <T> org.springframework.data.domain.Page<T> empty(org.springframework.data.domain.Pageable);
  public abstract <U> org.springframework.data.domain.Page<U> map(java.util.function.Function<? super T, ? extends U>);
  public default org.springframework.data.domain.Slice map(java.util.function.Function);

Compiled from "Slice.java"
public interface org.springframework.data.domain.Slice<T> extends org.springframework.data.util.Streamable<T> {
  public abstract int getNumber();
  public abstract int getSize();
  public abstract java.util.List<T> getContent();
  public abstract int getNumberOfElements();
  public abstract boolean hasContent();
  public abstract org.springframework.data.domain.Sort getSort();

Compiled from "Sort.java"
public class org.springframework.data.domain.Sort implements org.springframework.data.util.Streamable<org.springframework.data.domain.Sort$Order>, java.io.Serializable {
  public static org.springframework.data.domain.Sort by(java.lang.String...);
  public static org.springframework.data.domain.Sort by(java.util.List<org.springframework.data.domain.Sort$Order>);
  public static org.springframework.data.domain.Sort by(org.springframework.data.domain.Sort$Order...);
  public static org.springframework.data.domain.Sort by(org.springframework.data.domain.Sort$Direction, java.lang.String...);
  public static org.springframework.data.domain.Sort unsorted();
  public static final org.springframework.data.domain.Sort$Direction DEFAULT_DIRECTION;

```

`methods.json` 中对应的方法数：8

### 14. jpa-specification — `org.springframework.data.jpa.domain.Specification`

```text
Compiled from "Specification.java"
public interface org.springframework.data.jpa.domain.Specification<T> extends java.io.Serializable {
  public static <T> org.springframework.data.jpa.domain.Specification<T> not(org.springframework.data.jpa.domain.Specification<T>);
  public static <T> org.springframework.data.jpa.domain.Specification<T> where(org.springframework.data.jpa.domain.Specification<T>);
  public default org.springframework.data.jpa.domain.Specification<T> and(org.springframework.data.jpa.domain.Specification<T>);
  public default org.springframework.data.jpa.domain.Specification<T> or(org.springframework.data.jpa.domain.Specification<T>);
  public static <T> org.springframework.data.jpa.domain.Specification<T> allOf(java.lang.Iterable<org.springframework.data.jpa.domain.Specification<T>>);
  public static <T> org.springframework.data.jpa.domain.Specification<T> allOf(org.springframework.data.jpa.domain.Specification<T>...);
  public static <T> org.springframework.data.jpa.domain.Specification<T> anyOf(java.lang.Iterable<org.springframework.data.jpa.domain.Specification<T>>);
  public static <T> org.springframework.data.jpa.domain.Specification<T> anyOf(org.springframework.data.jpa.domain.Specification<T>...);

Compiled from "JpaSpecificationExecutor.java"
public interface org.springframework.data.jpa.repository.JpaSpecificationExecutor<T> {
  public abstract java.util.List<T> findAll(org.springframework.data.jpa.domain.Specification<T>);
  public abstract org.springframework.data.domain.Page<T> findAll(org.springframework.data.jpa.domain.Specification<T>, org.springframework.data.domain.Pageable);
  public abstract org.springframework.data.domain.Page<T> findAll(org.springframework.data.jpa.domain.Specification<T>, org.springframework.data.jpa.domain.Specification<T>, org.springframework.data.domain.Pageable);
  public abstract java.util.List<T> findAll(org.springframework.data.jpa.domain.Specification<T>, org.springframework.data.domain.Sort);
  public abstract java.util.Optional<T> findOne(org.springframework.data.jpa.domain.Specification<T>);
  public abstract long count(org.springframework.data.jpa.domain.Specification<T>);

```

`methods.json` 中对应的方法数：7

### 15. transaction-template — `org.springframework.transaction.support.TransactionTemplate`

```text
Compiled from "TransactionTemplate.java"
public class org.springframework.transaction.support.TransactionTemplate extends org.springframework.transaction.support.DefaultTransactionDefinition implements org.springframework.transaction.support.TransactionOperations,org.springframework.beans.factory.InitializingBean {
  public <T> T execute(org.springframework.transaction.support.TransactionCallback<T>) throws org.springframework.transaction.TransactionException;
  protected final org.apache.commons.logging.Log logger;
  public org.springframework.transaction.support.TransactionTemplate();
  public org.springframework.transaction.support.TransactionTemplate(org.springframework.transaction.PlatformTransactionManager);
  public org.springframework.transaction.support.TransactionTemplate(org.springframework.transaction.PlatformTransactionManager, org.springframework.transaction.TransactionDefinition);
  public void setTransactionManager(org.springframework.transaction.PlatformTransactionManager);

Compiled from "DefaultTransactionDefinition.java"
public class org.springframework.transaction.support.DefaultTransactionDefinition implements org.springframework.transaction.TransactionDefinition,java.io.Serializable {
  public final void setPropagationBehavior(int);
  public final void setTimeout(int);
  public static final java.lang.String PREFIX_PROPAGATION;
  public static final java.lang.String PREFIX_ISOLATION;
  public static final java.lang.String PREFIX_TIMEOUT;
  public static final java.lang.String READ_ONLY_MARKER;

Compiled from "TransactionOperations.java"
public interface org.springframework.transaction.support.TransactionOperations {
  public abstract <T> T execute(org.springframework.transaction.support.TransactionCallback<T>) throws org.springframework.transaction.TransactionException;
  public default void executeWithoutResult(java.util.function.Consumer<org.springframework.transaction.TransactionStatus>) throws org.springframework.transaction.TransactionException;
  public static org.springframework.transaction.support.TransactionOperations withoutTransaction();
}

```

`methods.json` 中对应的方法数：4

### 16. application-event-publisher — `org.springframework.context.ApplicationEventPublisher`

```text
Compiled from "ApplicationEventPublisher.java"
public interface org.springframework.context.ApplicationEventPublisher {
  public default void publishEvent(org.springframework.context.ApplicationEvent);
  public abstract void publishEvent(java.lang.Object);
}

Compiled from "EventListener.java"
public interface org.springframework.context.event.EventListener extends java.lang.annotation.Annotation {
  public abstract java.lang.Class<?>[] value();
  public abstract java.lang.Class<?>[] classes();
  public abstract java.lang.String condition();
  public abstract boolean defaultExecution();
  public abstract java.lang.String id();
}

Compiled from "TransactionalEventListener.java"
public interface org.springframework.transaction.event.TransactionalEventListener extends java.lang.annotation.Annotation {
  public abstract org.springframework.transaction.event.TransactionPhase phase();
  public abstract java.lang.Class<?>[] value();
  public abstract java.lang.Class<?>[] classes();
  public abstract java.lang.String condition();
  public abstract boolean fallbackExecution();
  public abstract java.lang.String id();

Compiled from "ApplicationListener.java"
public interface org.springframework.context.ApplicationListener<E extends org.springframework.context.ApplicationEvent> extends java.util.EventListener {
  public abstract void onApplicationEvent(E);
  public default boolean supportsAsyncExecution();
  public static <T> org.springframework.context.ApplicationListener<org.springframework.context.PayloadApplicationEvent<T>> forPayload(java.util.function.Consumer<T>);
}

```

`methods.json` 中对应的方法数：5

### 17. environment — `org.springframework.core.env.Environment`

```text
Compiled from "Environment.java"
public interface org.springframework.core.env.Environment extends org.springframework.core.env.PropertyResolver {
  public abstract java.lang.String[] getActiveProfiles();
  public default boolean matchesProfiles(java.lang.String...);
  public abstract java.lang.String[] getDefaultProfiles();
  public abstract boolean acceptsProfiles(java.lang.String...);
  public abstract boolean acceptsProfiles(org.springframework.core.env.Profiles);
}

Compiled from "PropertyResolver.java"
public interface org.springframework.core.env.PropertyResolver {
  public abstract java.lang.String getProperty(java.lang.String);
  public abstract java.lang.String getProperty(java.lang.String, java.lang.String);
  public abstract <T> T getProperty(java.lang.String, java.lang.Class<T>);
  public abstract <T> T getProperty(java.lang.String, java.lang.Class<T>, T);
  public abstract java.lang.String getRequiredProperty(java.lang.String) throws java.lang.IllegalStateException;
  public abstract <T> T getRequiredProperty(java.lang.String, java.lang.Class<T>) throws java.lang.IllegalStateException;

```

`methods.json` 中对应的方法数：5

### 18. object-provider — `org.springframework.beans.factory.ObjectProvider`

```text
Compiled from "ObjectProvider.java"
public interface org.springframework.beans.factory.ObjectProvider<T> extends org.springframework.beans.factory.ObjectFactory<T>, java.lang.Iterable<T> {
  public default T getObject() throws org.springframework.beans.BeansException;
  public default T getObject(java.lang.Object...) throws org.springframework.beans.BeansException;
  public default T getIfAvailable() throws org.springframework.beans.BeansException;
  public default T getIfAvailable(java.util.function.Supplier<T>) throws org.springframework.beans.BeansException;
  public default T getIfUnique() throws org.springframework.beans.BeansException;
  public default T getIfUnique(java.util.function.Supplier<T>) throws org.springframework.beans.BeansException;
  public default java.util.stream.Stream<T> stream();
  public default java.util.stream.Stream<T> orderedStream();
  public default java.util.stream.Stream<T> stream(java.util.function.Predicate<java.lang.Class<?>>);
  public default java.util.stream.Stream<T> orderedStream(java.util.function.Predicate<java.lang.Class<?>>);
  public default java.util.stream.Stream<T> stream(java.util.function.Predicate<java.lang.Class<?>>, boolean);
  public default java.util.stream.Stream<T> orderedStream(java.util.function.Predicate<java.lang.Class<?>>, boolean);

```

`methods.json` 中对应的方法数：5

### 19. binding-result — `org.springframework.validation.BindingResult`

```text
Compiled from "BindingResult.java"
public interface org.springframework.validation.BindingResult extends org.springframework.validation.Errors {
  public static final java.lang.String MODEL_KEY_PREFIX;
  public abstract java.lang.Object getTarget();
  public abstract java.util.Map<java.lang.String, java.lang.Object> getModel();
  public abstract java.lang.Object getRawFieldValue(java.lang.String);
  public abstract java.beans.PropertyEditor findEditor(java.lang.String, java.lang.Class<?>);
  public abstract org.springframework.beans.PropertyEditorRegistry getPropertyEditorRegistry();

Compiled from "Errors.java"
public interface org.springframework.validation.Errors {
  public default void rejectValue(java.lang.String, java.lang.String);
  public default void rejectValue(java.lang.String, java.lang.String, java.lang.String);
  public abstract void rejectValue(java.lang.String, java.lang.String, java.lang.Object[], java.lang.String);
  public default boolean hasErrors();
  public default int getErrorCount();
  public default java.util.List<org.springframework.validation.ObjectError> getAllErrors();
  public abstract java.util.List<org.springframework.validation.ObjectError> getGlobalErrors();
  public abstract java.util.List<org.springframework.validation.FieldError> getFieldErrors();
  public default org.springframework.validation.FieldError getFieldError();
  public default java.util.List<org.springframework.validation.FieldError> getFieldErrors(java.lang.String);
  public default org.springframework.validation.FieldError getFieldError(java.lang.String);

```

`methods.json` 中对应的方法数：7

### 20. validator — `org.springframework.validation.Validator`

```text
Compiled from "Validator.java"
public interface org.springframework.validation.Validator {
  public abstract boolean supports(java.lang.Class<?>);
  public abstract void validate(java.lang.Object, org.springframework.validation.Errors);
  public default org.springframework.validation.Errors validateObject(java.lang.Object);
  public static <T> org.springframework.validation.Validator forInstanceOf(java.lang.Class<T>, java.util.function.BiConsumer<T, org.springframework.validation.Errors>);
  public static <T> org.springframework.validation.Validator forType(java.lang.Class<T>, java.util.function.BiConsumer<T, org.springframework.validation.Errors>);
}

Compiled from "Errors.java"
public interface org.springframework.validation.Errors {
  public static final java.lang.String NESTED_PATH_SEPARATOR;
  public abstract java.lang.String getObjectName();
  public default void setNestedPath(java.lang.String);
  public default java.lang.String getNestedPath();
  public default void pushNestedPath(java.lang.String);
  public default void popNestedPath() throws java.lang.IllegalStateException;

```

`methods.json` 中对应的方法数：4

### 21. mock-mvc — `org.springframework.test.web.servlet.MockMvc`

```text
Compiled from "MockMvc.java"
public final class org.springframework.test.web.servlet.MockMvc {
  public org.springframework.test.web.servlet.ResultActions perform(org.springframework.test.web.servlet.RequestBuilder) throws java.lang.Exception;
  static final java.lang.String MVC_RESULT_ATTRIBUTE;
  org.springframework.test.web.servlet.MockMvc(org.springframework.test.web.servlet.TestDispatcherServlet, jakarta.servlet.Filter...);
  void setDefaultRequest(org.springframework.test.web.servlet.RequestBuilder);
  void setDefaultResponseCharacterEncoding(java.nio.charset.Charset);
  void setGlobalResultMatchers(java.util.List<org.springframework.test.web.servlet.ResultMatcher>);

Compiled from "ResultActions.java"
public interface org.springframework.test.web.servlet.ResultActions {
  public abstract org.springframework.test.web.servlet.ResultActions andExpect(org.springframework.test.web.servlet.ResultMatcher) throws java.lang.Exception;
  public abstract org.springframework.test.web.servlet.ResultActions andDo(org.springframework.test.web.servlet.ResultHandler) throws java.lang.Exception;
  public abstract org.springframework.test.web.servlet.MvcResult andReturn();
  public default org.springframework.test.web.servlet.ResultActions andExpectAll(org.springframework.test.web.servlet.ResultMatcher...) throws java.lang.Exception;
}

Compiled from "MockMvcRequestBuilders.java"
public abstract class org.springframework.test.web.servlet.request.MockMvcRequestBuilders {
  public static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder get(java.lang.String, java.lang.Object...);
  public static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder get(java.net.URI);
  public static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder post(java.lang.String, java.lang.Object...);
  public static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder post(java.net.URI);
  public static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder put(java.lang.String, java.lang.Object...);
  public static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder put(java.net.URI);
  public static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder patch(java.lang.String, java.lang.Object...);
  public static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder patch(java.net.URI);
  public static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder delete(java.lang.String, java.lang.Object...);
  public static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder delete(java.net.URI);
  public static org.springframework.test.web.servlet.RequestBuilder asyncDispatch(org.springframework.test.web.servlet.MvcResult);

```

`methods.json` 中对应的方法数：8

### 22. test-rest-template — `org.springframework.boot.test.web.client.TestRestTemplate`

```text
Compiled from "TestRestTemplate.java"
public class org.springframework.boot.test.web.client.TestRestTemplate {
  public java.lang.String getRootUri();
  public <T> org.springframework.http.ResponseEntity<T> getForEntity(java.lang.String, java.lang.Class<T>, java.lang.Object...);
  public <T> org.springframework.http.ResponseEntity<T> getForEntity(java.lang.String, java.lang.Class<T>, java.util.Map<java.lang.String, ?>);
  public <T> org.springframework.http.ResponseEntity<T> getForEntity(java.net.URI, java.lang.Class<T>);
  public <T> T postForObject(java.lang.String, java.lang.Object, java.lang.Class<T>, java.lang.Object...);
  public <T> T postForObject(java.lang.String, java.lang.Object, java.lang.Class<T>, java.util.Map<java.lang.String, ?>);
  public <T> T postForObject(java.net.URI, java.lang.Object, java.lang.Class<T>);
  public <T> org.springframework.http.ResponseEntity<T> exchange(java.lang.String, org.springframework.http.HttpMethod, org.springframework.http.HttpEntity<?>, java.lang.Class<T>, java.lang.Object...);
  public <T> org.springframework.http.ResponseEntity<T> exchange(java.lang.String, org.springframework.http.HttpMethod, org.springframework.http.HttpEntity<?>, java.lang.Class<T>, java.util.Map<java.lang.String, ?>);
  public <T> org.springframework.http.ResponseEntity<T> exchange(java.net.URI, org.springframework.http.HttpMethod, org.springframework.http.HttpEntity<?>, java.lang.Class<T>);
  public <T> org.springframework.http.ResponseEntity<T> exchange(java.lang.String, org.springframework.http.HttpMethod, org.springframework.http.HttpEntity<?>, org.springframework.core.ParameterizedTypeReference<T>, java.lang.Object...);
  public <T> org.springframework.http.ResponseEntity<T> exchange(java.lang.String, org.springframework.http.HttpMethod, org.springframework.http.HttpEntity<?>, org.springframework.core.ParameterizedTypeReference<T>, java.util.Map<java.lang.String, ?>);
  public <T> org.springframework.http.ResponseEntity<T> exchange(java.net.URI, org.springframework.http.HttpMethod, org.springframework.http.HttpEntity<?>, org.springframework.core.ParameterizedTypeReference<T>);
  public <T> org.springframework.http.ResponseEntity<T> exchange(org.springframework.http.RequestEntity<?>, java.lang.Class<T>);
  public <T> org.springframework.http.ResponseEntity<T> exchange(org.springframework.http.RequestEntity<?>, org.springframework.core.ParameterizedTypeReference<T>);
  public org.springframework.web.client.RestTemplate getRestTemplate();

```

`methods.json` 中对应的方法数：5

### 23. assert — `org.springframework.util.Assert`

```text
Compiled from "Assert.java"
public abstract class org.springframework.util.Assert {
  public static void state(boolean, java.lang.String);
  public static void state(boolean, java.util.function.Supplier<java.lang.String>);
  public static void isTrue(boolean, java.lang.String);
  public static void isTrue(boolean, java.util.function.Supplier<java.lang.String>);
  public static void notNull(java.lang.Object, java.lang.String);
  public static void notNull(java.lang.Object, java.util.function.Supplier<java.lang.String>);
  public static void hasLength(java.lang.String, java.lang.String);
  public static void hasLength(java.lang.String, java.util.function.Supplier<java.lang.String>);
  public static void hasText(java.lang.String, java.lang.String);
  public static void hasText(java.lang.String, java.util.function.Supplier<java.lang.String>);
  public static void notEmpty(java.lang.Object[], java.lang.String);
  public static void notEmpty(java.lang.Object[], java.util.function.Supplier<java.lang.String>);
  public static void notEmpty(java.util.Collection<?>, java.lang.String);
  public static void notEmpty(java.util.Collection<?>, java.util.function.Supplier<java.lang.String>);
  public static void notEmpty(java.util.Map<?, ?>, java.lang.String);
  public static void notEmpty(java.util.Map<?, ?>, java.util.function.Supplier<java.lang.String>);

```

`methods.json` 中对应的方法数：6

### 24. string-utils — `org.springframework.util.StringUtils`

```text
Compiled from "StringUtils.java"
public abstract class org.springframework.util.StringUtils {
  public static boolean hasLength(java.lang.CharSequence);
  public static boolean hasLength(java.lang.String);
  public static boolean hasText(java.lang.CharSequence);
  public static boolean hasText(java.lang.String);
  public static java.lang.String[] tokenizeToStringArray(java.lang.String, java.lang.String);
  public static java.lang.String[] tokenizeToStringArray(java.lang.String, java.lang.String, boolean, boolean);
  public static java.lang.String collectionToDelimitedString(java.util.Collection<?>, java.lang.String, java.lang.String, java.lang.String);
  public static java.lang.String collectionToDelimitedString(java.util.Collection<?>, java.lang.String);

```

`methods.json` 中对应的方法数：5

## 5. 弃用与声明归属证据（javap -v）

下面用 `javap -v` 直接摘录 `@Deprecated` / `@Nullable` 注记与所属声明，证明 methods.json 中对弃用、归属的标注来自真实 class 文件，而不是凭记忆。

```text
// StringUtils.trimWhitespace 自 6.0 起 @Deprecated，字节码已改用 String.strip()
// javap -v org.springframework.util.StringUtils
public abstract class org.springframework.util.StringUtils {
  public static java.lang.String trimWhitespace(java.lang.String);
    descriptor: (Ljava/lang/String;)Ljava/lang/String;
    flags: (0x0009) ACC_PUBLIC, ACC_STATIC
        10: invokevirtual #51                 // Method java/lang/String.strip:()Ljava/lang/String;
      Name                           Flags
    Deprecated: true
    RuntimeVisibleAnnotations:
        java.lang.Deprecated(
          since="6.0"
    descriptor: (Ljava/lang/CharSequence;)Ljava/lang/CharSequence;
    flags: (0x0009) ACC_PUBLIC, ACC_STATIC
      Name                           Flags
```

```text
// Environment.acceptsProfiles(String...) 为 @Deprecated，同类提供 matchesProfiles(String...)
// javap -v org.springframework.core.env.Environment
public interface org.springframework.core.env.Environment extends org.springframework.core.env.PropertyResolver {
  public abstract boolean acceptsProfiles(java.lang.String...);
    descriptor: ([Ljava/lang/String;)Z
    flags: (0x0481) ACC_PUBLIC, ACC_VARARGS, ACC_ABSTRACT
      Name                           Flags
      profiles
    Deprecated: true
    RuntimeVisibleAnnotations:
        java.lang.Deprecated
    descriptor: (Lorg/springframework/core/env/Profiles;)Z
    flags: (0x0401) ACC_PUBLIC, ACC_ABSTRACT
      Name                           Flags
      profiles
```

```text
// Specification.where 为 @Deprecated(since=3.5.0, forRemoval=true)
// javap -v org.springframework.data.jpa.domain.Specification
public interface org.springframework.data.jpa.domain.Specification<T> extends java.io.Serializable {
  public static <T extends java.lang.Object> org.springframework.data.jpa.domain.Specification<T> where(org.springframework.data.jpa.domain.Specification<T>);
    descriptor: (Lorg/springframework/data/jpa/domain/Specification;)Lorg/springframework/data/jpa/domain/Specification;
    flags: (0x0009) ACC_PUBLIC, ACC_STATIC
    Deprecated: true
    Signature: #15                          // <T:Ljava/lang/Object;>(Lorg/springframework/data/jpa/domain/Specification<TT;>;)Lorg/springframework/data/jpa/domain/Specification<TT;>;
    RuntimeVisibleAnnotations:
        java.lang.Deprecated(
          since="3.5.0"
          forRemoval=true
    RuntimeVisibleParameterAnnotations:
          org.springframework.lang.Nullable
      Name                           Flags
```

```text
// Specification.and 的参数标了 @Nullable（3.5 接受 null，4.0 计划移除）
// javap -v org.springframework.data.jpa.domain.Specification
public interface org.springframework.data.jpa.domain.Specification<T> extends java.io.Serializable {
  public default org.springframework.data.jpa.domain.Specification<T> and(org.springframework.data.jpa.domain.Specification<T>);
    descriptor: (Lorg/springframework/data/jpa/domain/Specification;)Lorg/springframework/data/jpa/domain/Specification;
    flags: (0x0001) ACC_PUBLIC
    Signature: #48                          // (Lorg/springframework/data/jpa/domain/Specification<TT;>;)Lorg/springframework/data/jpa/domain/Specification<TT;>;
    RuntimeVisibleParameterAnnotations:
          org.springframework.lang.Nullable
      Name                           Flags
    descriptor: (Lorg/springframework/data/jpa/domain/Specification;)Lorg/springframework/data/jpa/domain/Specification;
    flags: (0x0001) ACC_PUBLIC
    Signature: #48                          // (Lorg/springframework/data/jpa/domain/Specification<TT;>;)Lorg/springframework/data/jpa/domain/Specification<TT;>;
    RuntimeVisibleParameterAnnotations:
          org.springframework.lang.Nullable
```

```text
// UriComponents.expand 声明在 org.springframework.web.util.UriComponents（不是 core 包）
// javap -v org.springframework.web.util.UriComponents
public abstract class org.springframework.web.util.UriComponents implements java.io.Serializable {
  public final org.springframework.web.util.UriComponents expand(java.lang.Object...);
    descriptor: ([Ljava/lang/Object;)Lorg/springframework/web/util/UriComponents;
    flags: (0x0091) ACC_PUBLIC, ACC_FINAL, ACC_VARARGS
      Name                           Flags
    descriptor: (Lorg/springframework/web/util/UriComponents$UriTemplateVariables;)Lorg/springframework/web/util/UriComponents;
    flags: (0x0011) ACC_PUBLIC, ACC_FINAL
      Name                           Flags
    descriptor: (Lorg/springframework/web/util/UriComponents$UriTemplateVariables;)Lorg/springframework/web/util/UriComponents;
    flags: (0x0400) ACC_ABSTRACT
      Name                           Flags
    descriptor: ()Lorg/springframework/web/util/UriComponents;
    flags: (0x0401) ACC_PUBLIC, ACC_ABSTRACT
```

```text
// JpaSpecificationExecutor.findAll(Specification, Pageable) 返回 Page<T>
// javap -v org.springframework.data.jpa.repository.JpaSpecificationExecutor
public interface org.springframework.data.jpa.repository.JpaSpecificationExecutor<T> {
  public abstract org.springframework.data.domain.Page<T> findAll(org.springframework.data.jpa.domain.Specification<T>, org.springframework.data.domain.Pageable);
    descriptor: (Lorg/springframework/data/jpa/domain/Specification;Lorg/springframework/data/domain/Pageable;)Lorg/springframework/data/domain/Page;
    flags: (0x0401) ACC_PUBLIC, ACC_ABSTRACT
    Signature: #18                          // (Lorg/springframework/data/jpa/domain/Specification<TT;>;Lorg/springframework/data/domain/Pageable;)Lorg/springframework/data/domain/Page<TT;>;
    RuntimeVisibleParameterAnnotations:
          org.springframework.lang.Nullable
      Name                           Flags
    descriptor: (Lorg/springframework/data/jpa/domain/Specification;Lorg/springframework/data/jpa/domain/Specification;Lorg/springframework/data/domain/Pageable;)Lorg/springframework/data/domain/Page;
    flags: (0x0401) ACC_PUBLIC, ACC_ABSTRACT
    Signature: #21                          // (Lorg/springframework/data/jpa/domain/Specification<TT;>;Lorg/springframework/data/jpa/domain/Specification<TT;>;Lorg/springframework/data/domain/Pageable;)Lorg/springframework/data/domain/Page<TT;>;
    RuntimeVisibleParameterAnnotations:
          org.springframework.lang.Nullable
```

