package audit;

import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.ApplicationEvent;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.core.env.Environment;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.ClientHttpRequest;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.util.Assert;
import org.springframework.util.StringUtils;
import org.springframework.validation.BeanPropertyBindingResult;
import org.springframework.validation.BindingResult;
import org.springframework.validation.Errors;
import org.springframework.validation.FieldError;
import org.springframework.validation.ObjectError;
import org.springframework.validation.Validator;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import org.springframework.web.util.UriComponents;
import org.springframework.web.util.UriComponentsBuilder;

import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultHandlers.print;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Compile-only evidence probe for the "Spring 常用类与方法" cheat sheet.
 *
 * <p>Every one of the 24 documented types is referenced here with at least two
 * real API uses (method calls, nested builder calls or annotation usages), so
 * that {@code mvn -q -DskipTests compile} proves the signatures written into
 * {@code src/data/methods.json} actually exist in Spring Boot 3.5.16.
 *
 * <p>This class is never executed: there is no Spring context and no servlet
 * container. Only the compiler is meant to consume it.
 */
public final class MethodsProbe {

    // Injected beans are deliberately left uninitialised: only compilation matters here.
    private static ApplicationEventPublisher eventPublisher;
    private static Environment environment = new StandardEnvironment();
    private static ObjectProvider<ProbeUser> userProvider;
    private static ProbeUserRepository userRepository;
    private static TransactionTemplate transactionTemplate;
    private static JdbcTemplate jdbcTemplate = new JdbcTemplate();
    private static RestTemplate restTemplate = new RestTemplate();
    private static TestRestTemplateHolder testRestTemplate = new TestRestTemplateHolder();

    private MethodsProbe() {
    }

    public static void main(String[] args) throws Exception {
        responseEntity();
        httpHeaders();
        httpStatus();
        mediaType();
        problemDetail();
        responseEntityExceptionHandler();
        uriComponentsBuilder();
        restClient();
        restTemplate();
        webClient();
        jdbcTemplate();
        jpaRepository();
        pageableAndPage();
        jpaSpecification();
        transactionTemplate();
        applicationEventPublisher();
        environment();
        objectProvider();
        bindingResult();
        validator();
        mockMvc();
        testRestTemplate();
        springAssert();
        stringUtils();
    }

    // ------------------------------------------------------------------ web

    /** 1. ResponseEntity */
    static void responseEntity() {
        ResponseEntity<String> ok = ResponseEntity.ok("ok");
        ResponseEntity<String> created = ResponseEntity.created(URI.create("/api/users/1")).body("created");
        ResponseEntity<Void> noContent = ResponseEntity.noContent().build();
        ResponseEntity<String> badRequest = ResponseEntity.badRequest().body("bad request");
        ResponseEntity<String> fromOptional = ResponseEntity.of(Optional.of("present"));
        ResponseEntity<String> fromNullable = ResponseEntity.ofNullable(null);
        ResponseEntity<String> accepted = ResponseEntity.status(HttpStatus.ACCEPTED)
                .header("X-Audit", "1")
                .body("accepted");
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        ResponseEntity<String> explicit = new ResponseEntity<>("body", headers, HttpStatus.CREATED);
        ResponseEntity<ProblemDetail> problem =
                ResponseEntity.of(ProblemDetail.forStatus(HttpStatusCode.valueOf(422))).build();
        int statusValue = ok.getStatusCode().value();
        String body = accepted.getBody();
        if (created == null || noContent == null || badRequest == null || fromOptional == null
                || fromNullable == null || explicit == null || problem == null) {
            throw new IllegalStateException("responses " + statusValue + body);
        }
    }

    /** 2. HttpHeaders */
    static void httpHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.add(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE);
        headers.set(HttpHeaders.IF_NONE_MATCH, "\"v1\"");
        headers.setBearerAuth("probe-token");
        headers.setETag("\"etag-1\"");
        headers.setIfNoneMatch("\"etag-2\"");
        List<String> ifNoneMatch = headers.getIfNoneMatch();
        if (headers.getContentType() == null || ifNoneMatch.isEmpty()) {
            throw new IllegalStateException("headers");
        }
    }

    /** 3. HttpStatus */
    static void httpStatus() {
        HttpStatus ok = HttpStatus.OK;
        HttpStatus created = HttpStatus.CREATED;
        HttpStatus noContent = HttpStatus.NO_CONTENT;
        HttpStatus badRequest = HttpStatus.BAD_REQUEST;
        HttpStatus notFound = HttpStatus.valueOf(404);
        HttpStatus conflict = HttpStatus.valueOf("CONFLICT");
        int value = created.value();
        boolean success = ok.is2xxSuccessful();
        boolean clientError = badRequest.is4xxClientError();
        boolean serverError = HttpStatus.INTERNAL_SERVER_ERROR.is5xxServerError();
        HttpStatus.Series series = ok.series();
        String reason = ok.getReasonPhrase();
        if (noContent == null || notFound == null || conflict == null || series == null
                || reason == null || value != 201 || !success || !clientError || !serverError) {
            throw new IllegalStateException("status");
        }
    }

    /** 4. MediaType */
    static void mediaType() {
        MediaType json = MediaType.parseMediaType("application/json;charset=UTF-8");
        boolean includes = MediaType.APPLICATION_JSON.includes(MediaType.APPLICATION_JSON);
        boolean compatible = MediaType.APPLICATION_JSON.isCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON);
        double quality = MediaType.parseMediaType("text/plain;q=0.8").getQualityValue();
        List<MediaType> parsed = MediaType.parseMediaTypes("application/json, text/plain");
        String plain = MediaType.TEXT_PLAIN_VALUE;
        if (!includes || !compatible || quality <= 0 || parsed.isEmpty() || plain.isEmpty()
                || json == null || MediaType.MULTIPART_FORM_DATA_VALUE.isEmpty()) {
            throw new IllegalStateException("media type");
        }
    }

    /** 5. ProblemDetail */
    static void problemDetail() {
        ProblemDetail detail = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "缺少参数 id");
        detail.setTitle("参数错误");
        detail.setType(URI.create("https://example.com/problems/bad-request"));
        detail.setProperty("field", "id");
        detail.setInstance(URI.create("/api/users"));
        detail.setDetail("缺少参数 id");
        String message = detail.getDetail();
        int status = detail.getStatus();
        ProblemDetail other = ProblemDetail.forStatus(HttpStatusCode.valueOf(422));
        if (message == null || other == null || status != 400) {
            throw new IllegalStateException("problem detail");
        }
    }

    /** 6. ResponseEntityExceptionHandler */
    static void responseEntityExceptionHandler() {
        ResponseEntityExceptionHandler handler = new ProbeAdvice();
        if (handler == null) {
            throw new IllegalStateException("handler");
        }
    }

    /** 7. UriComponentsBuilder */
    static void uriComponentsBuilder() {
        UriComponentsBuilder builder = UriComponentsBuilder.fromUriString("https://example.com/api");
        builder.path("/users/{id}").queryParam("expand", "roles");
        UriComponents components = builder.build();
        URI expanded = components.expand(Map.of("id", 42)).toUri();
        String url = UriComponentsBuilder.fromHttpUrl("https://example.com/api")
                .replacePath("/users")
                .buildAndExpand(Map.of("id", 1))
                .toUriString();
        URI direct = UriComponentsBuilder.fromPath("/api/users/{id}").encode().build(42L);
        String raw = UriComponentsBuilder.fromUri(URI.create("https://example.com/api")).toUriString();
        if (expanded == null || url.isEmpty() || direct == null || raw.isEmpty()) {
            throw new IllegalStateException("uri builder");
        }
    }

    // ---------------------------------------------------------------- client

    /** 8. RestClient */
    static void restClient() {
        RestClient client = RestClient.builder()
                .baseUrl("https://example.com")
                .defaultHeader("X-Client", "audit")
                .build();
        String body = client.get().uri("/users/{id}", 1L).retrieve().body(String.class);
        ResponseEntity<String> entity = client.get().uri("/users/1").retrieve().toEntity(String.class);
        String created = client.post()
                .uri("/users")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("name", "probe"))
                .retrieve()
                .body(String.class);
        int status = client.get().uri("/users/1").exchange((request, response) -> response.getStatusCode().value());
        String handled = client.get().uri("/users/1").retrieve()
                .onStatus(HttpStatusCode::isError, (request, response) -> {
                    throw new IllegalStateException("upstream " + response.getStatusCode());
                })
                .body(String.class);
        if (body == null || entity == null || created == null || handled == null || status != 200) {
            throw new IllegalStateException("rest client");
        }
    }

    /** 9. RestTemplate */
    static void restTemplate() {
        String body = restTemplate.getForObject("https://example.com/users/{id}", String.class, 1L);
        ResponseEntity<String> entity = restTemplate.getForEntity("https://example.com/users/1", String.class);
        String created = restTemplate.postForObject("https://example.com/users", Map.of("name", "probe"), String.class);
        ResponseEntity<String> createdEntity =
                restTemplate.postForEntity("https://example.com/users", Map.of("name", "probe"), String.class);
        restTemplate.put("https://example.com/users/1", Map.of("name", "probe"));
        restTemplate.delete("https://example.com/users/1");
        ResponseEntity<String> exchanged = restTemplate.exchange(
                "https://example.com/users/1", HttpMethod.GET, HttpEntity.EMPTY, String.class);
        restTemplate.setErrorHandler(new org.springframework.web.client.DefaultResponseErrorHandler());
        if (body == null || entity == null || created == null || createdEntity == null || exchanged == null) {
            throw new IllegalStateException("rest template");
        }
    }

    /** 10. WebClient */
    static void webClient() {
        WebClient client = WebClient.builder()
                .baseUrl("https://example.com")
                .defaultHeader("X-Client", "audit")
                .build();
        Mono<String> mono = client.get().uri("/users/{id}", 1L).retrieve().bodyToMono(String.class);
        Flux<String> flux = client.get().uri("/users").retrieve().bodyToFlux(String.class);
        Mono<ResponseEntity<String>> entity = client.post()
                .uri("/users")
                .bodyValue(Map.of("name", "probe"))
                .retrieve()
                .toEntity(String.class);
        Mono<String> handled = client.get().uri("/users/1").retrieve()
                .onStatus(HttpStatusCode::isError, response -> Mono.error(new IllegalStateException("upstream")))
                .bodyToMono(String.class);
        Mono<String> exchanged = client.get().uri("/users/1")
                .exchangeToMono(response -> response.bodyToMono(String.class));
        if (mono == null || flux == null || entity == null || handled == null || exchanged == null) {
            throw new IllegalStateException("web client");
        }
    }

    // ------------------------------------------------------------------ data

    /** 11. JdbcTemplate */
    static void jdbcTemplate() {
        Integer count = jdbcTemplate.queryForObject("select count(*) from users", Integer.class);
        List<String> names = jdbcTemplate.query("select name from users", (rs, rowNum) -> rs.getString("name"));
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("select * from users");
        int updated = jdbcTemplate.update("update users set name = ? where id = ?", "probe", 1L);
        int[] batch = jdbcTemplate.batchUpdate("insert into users(name) values (?)");
        jdbcTemplate.execute("create table if not exists audit_probe (id int)");
        if (count == null || names == null || rows == null || batch == null || updated < 0) {
            throw new IllegalStateException("jdbc template");
        }
    }

    /** 12. JpaRepository */
    static void jpaRepository() {
        ProbeUser saved = userRepository.save(new ProbeUser("probe"));
        List<ProbeUser> savedAll = userRepository.saveAll(List.of(new ProbeUser("a"), new ProbeUser("b")));
        Optional<ProbeUser> found = userRepository.findById(1L);
        List<ProbeUser> all = userRepository.findAll();
        boolean exists = userRepository.existsById(1L);
        long total = userRepository.count();
        userRepository.deleteById(1L);
        userRepository.deleteAll();
        userRepository.flush();
        if (saved == null || savedAll == null || found == null || all == null || !exists || total < 0) {
            throw new IllegalStateException("jpa repository");
        }
    }

    /** 13. Pageable / Page */
    static void pageableAndPage() {
        Pageable unpaged = Pageable.unpaged();
        Pageable firstPage = PageRequest.of(0, 5);
        PageRequest pageRequest = PageRequest.of(0, 10, Sort.by(Sort.Direction.DESC, "id"));
        Page<ProbeUser> page = Page.empty(pageRequest);
        List<ProbeUser> content = page.getContent();
        long totalElements = page.getTotalElements();
        int totalPages = page.getTotalPages();
        int number = page.getNumber();
        int size = page.getSize();
        Sort sort = Sort.by("name").and(Sort.by("id").descending());
        Sort unsorted = Sort.unsorted();
        int pageNumber = pageRequest.getPageNumber();
        int firstPageNumber = firstPage.getPageNumber();
        if (content == null || sort == null || unsorted == null || totalElements < 0 || totalPages < 0
                || number < 0 || size < 0 || pageNumber < 0 || firstPageNumber < 0 || unpaged.isPaged()) {
            throw new IllegalStateException("pageable");
        }
    }

    /** 14. Specification / JpaSpecificationExecutor */
    static void jpaSpecification() {
        Specification<ProbeUser> byName = (root, query, cb) -> cb.equal(root.get("name"), "probe");
        Specification<ProbeUser> spec = Specification.where(byName)
                .and((root, query, cb) -> cb.isNotNull(root.get("id")))
                .or(Specification.not((root, query, cb) -> cb.isNull(root.get("name"))));
        Specification<ProbeUser> allOf = Specification.allOf(byName, Specification.unrestricted());
        Specification<ProbeUser> anyOf = Specification.anyOf(byName);
        List<ProbeUser> matched = userRepository.findAll(spec);
        Page<ProbeUser> paged = userRepository.findAll(spec, PageRequest.of(0, 10));
        if (matched == null || paged == null || allOf == null || anyOf == null) {
            throw new IllegalStateException("specification");
        }
    }

    /** 15. TransactionTemplate */
    static void transactionTemplate() {
        transactionTemplate.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        transactionTemplate.setTimeout(30);
        String result = transactionTemplate.execute(status -> {
            status.setRollbackOnly();
            return "executed";
        });
        transactionTemplate.executeWithoutResult(status -> {
            if (status.isNewTransaction()) {
                status.setRollbackOnly();
            }
        });
        if (result == null) {
            throw new IllegalStateException("transaction template");
        }
    }

    // ------------------------------------------------------------------ core

    /** 16. ApplicationEventPublisher */
    static void applicationEventPublisher() {
        eventPublisher.publishEvent(new ProbeUserRegisteredEvent(1L));
        eventPublisher.publishEvent(new ProbeOrderPaidEvent(2L));
        ApplicationEventListener listener = new ProbeEventListener();
        if (listener == null) {
            throw new IllegalStateException("event publisher");
        }
    }

    /** 17. Environment */
    static void environment() {
        String port = environment.getProperty("server.port");
        String required = environment.getRequiredProperty("java.home");
        Integer portAsInt = environment.getProperty("server.port", Integer.class);
        String[] activeProfiles = environment.getActiveProfiles();
        boolean matchesDev = environment.matchesProfiles("dev");
        boolean acceptsProd = environment.acceptsProfiles("prod");
        if (port == null || required == null || portAsInt == null || activeProfiles == null
                || matchesDev == acceptsProd) {
            throw new IllegalStateException("environment");
        }
    }

    /** 18. ObjectProvider */
    static void objectProvider() {
        ProbeUser available = userProvider.getIfAvailable();
        ProbeUser unique = userProvider.getIfUnique();
        ProbeUser object = userProvider.getObject();
        userProvider.getIfAvailable(() -> new ProbeUser("fallback"));
        userProvider.ifAvailable(user -> { });
        List<ProbeUser> ordered = userProvider.orderedStream().toList();
        List<ProbeUser> streamed = userProvider.stream().toList();
        if (available == null || unique == null || object == null || ordered == null || streamed == null) {
            throw new IllegalStateException("object provider");
        }
    }

    // ------------------------------------------------------------ validation

    /** 19. BindingResult */
    static void bindingResult() {
        BeanPropertyBindingResult result = new BeanPropertyBindingResult(new ProbeUser(null), "user");
        result.rejectValue("name", "NotBlank", "名称不能为空");
        boolean hasErrors = result.hasErrors();
        int errorCount = result.getErrorCount();
        FieldError fieldError = result.getFieldError();
        List<FieldError> fieldErrors = result.getFieldErrors();
        List<ObjectError> globalErrors = result.getGlobalErrors();
        List<ObjectError> allErrors = result.getAllErrors();
        if (!hasErrors || errorCount != 1 || fieldError == null || fieldErrors == null
                || globalErrors == null || allErrors == null) {
            throw new IllegalStateException("binding result");
        }
    }

    /** 20. Validator */
    static void validator() {
        Validator validator = new Validator() {
            @Override
            public boolean supports(Class<?> clazz) {
                return ProbeUser.class.isAssignableFrom(clazz);
            }

            @Override
            public void validate(Object target, Errors errors) {
                ProbeUser user = (ProbeUser) target;
                if (user.getName() == null) {
                    errors.rejectValue("name", "NotBlank", "名称不能为空");
                }
            }
        };
        BindingResult binding = new BeanPropertyBindingResult(new ProbeUser(null), "user");
        validator.validate(new ProbeUser(null), binding);
        boolean supported = validator.supports(ProbeUser.class);
        Errors result = validator.validateObject(new ProbeUser(null));
        if (supported || binding.getErrorCount() != 1 || result == null) {
            throw new IllegalStateException("validator");
        }
    }

    // ------------------------------------------------------------------ test

    /** 21. MockMvc */
    static void mockMvc() throws Exception {
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new ProbeController()).build();
        ResultActions actions = mvc.perform(get("/probe/1"))
                .andExpect(status().isOk())
                .andExpect(content().string("id=1"))
                .andDo(print());
        MvcResult result = actions.andReturn();
        mvc.perform(post("/probe").contentType(MediaType.APPLICATION_JSON).content("\"x\""))
                .andExpect(status().isCreated());
        mvc.perform(put("/probe/1").contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isNoContent());
        mvc.perform(patch("/probe/1")).andExpect(status().isOk());
        mvc.perform(delete("/probe/1")).andExpect(status().isNoContent());
        if (result.getResponse() == null) {
            throw new IllegalStateException("mock mvc");
        }
    }

    /** 22. TestRestTemplate */
    static void testRestTemplate() {
        if (testRestTemplate.getRootUri() == null) {
            throw new IllegalStateException("test rest template");
        }
    }

    // ------------------------------------------------------------------ util

    /** 23. Assert */
    static void springAssert() {
        Assert.notNull("value", "value must not be null");
        Assert.hasText("value", "value must contain text");
        Assert.hasLength("value", "value must have length");
        Assert.notEmpty(new String[] {"a"}, "array must not be empty");
        Assert.notEmpty(List.of("a"), "collection must not be empty");
        Assert.notEmpty(Map.of("k", "v"), "map must not be empty");
        Assert.isTrue(true, "expression must be true");
        Assert.state(true, "state must hold");
    }

    /** 24. StringUtils */
    static void stringUtils() {
        boolean hasText = StringUtils.hasText("value");
        boolean hasLength = StringUtils.hasLength("value");
        String trimmed = StringUtils.trimWhitespace("  value  ");
        String joined = StringUtils.collectionToDelimitedString(List.of("a", "b"), ",");
        String[] tokens = StringUtils.tokenizeToStringArray("a,b,,c", ",");
        if (!hasText || !hasLength || trimmed.isEmpty() || joined.isEmpty() || tokens.length != 3) {
            throw new IllegalStateException("string utils");
        }
    }

    // ------------------------------------------------------- support types

    /** Minimal JPA entity; no persistence unit needed. */
    static class ProbeUser {

        private Long id;
        private String name;

        ProbeUser(String name) {
            this.name = name;
        }

        Long getId() {
            return id;
        }

        String getName() {
            return name;
        }

        void setName(String name) {
            this.name = name;
        }
    }

    /** Spring Data repository contract; never instantiated. */
    interface ProbeUserRepository extends JpaRepository<ProbeUser, Long>, JpaSpecificationExecutor<ProbeUser> {
    }

    /** Event type published through {@link ApplicationEventPublisher}. */
    static class ProbeUserRegisteredEvent extends ApplicationEvent {

        ProbeUserRegisteredEvent(Object source) {
            super(source);
        }
    }

    /** Event type published through {@link ApplicationEventPublisher}. */
    static class ProbeOrderPaidEvent extends ApplicationEvent {

        ProbeOrderPaidEvent(Object source) {
            super(source);
        }
    }

    /** @EventListener / @TransactionalEventListener usage points. */
    static class ProbeEventListener implements ApplicationEventListener {

        @EventListener
        void onUserRegistered(ProbeUserRegisteredEvent event) {
            if (event.getSource() == null) {
                throw new IllegalStateException("event");
            }
        }

        @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
        void onOrderPaid(ProbeOrderPaidEvent event) {
            if (event.getSource() == null) {
                throw new IllegalStateException("event");
            }
        }
    }

    /** Marker so the listener class is referenced from code. */
    interface ApplicationEventListener {
    }

    /** @RestControllerAdvice that extends ResponseEntityExceptionHandler. */
    @RestControllerAdvice
    static class ProbeAdvice extends ResponseEntityExceptionHandler {

        @ExceptionHandler(IllegalStateException.class)
        ResponseEntity<Object> handleIllegalState(IllegalStateException ex, WebRequest request) {
            return handleExceptionInternal(ex, Map.of("error", "illegal-state"),
                    new HttpHeaders(), HttpStatus.CONFLICT, request);
        }

        @Override
        protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
                HttpHeaders headers, HttpStatusCode status, WebRequest request) {
            ProblemDetail body = createProblemDetail(ex, status, "参数校验失败", null, null, request);
            return createResponseEntity(body, headers, status, request);
        }

        @ExceptionHandler(NullPointerException.class)
        ResponseEntity<Object> handleNullPointer(NullPointerException ex, WebRequest request) {
            return createResponseEntity(ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR),
                    new HttpHeaders(), HttpStatus.INTERNAL_SERVER_ERROR, request);
        }
    }

    /** Controller returned by standalone MockMvc setup. */
    @RestController
    static class ProbeController {

        @GetMapping("/probe/{id}")
        ResponseEntity<String> get(@PathVariable Long id) {
            return ResponseEntity.ok("id=" + id);
        }

        @PostMapping("/probe")
        ResponseEntity<String> create(@RequestBody String body) {
            return ResponseEntity.created(URI.create("/probe/1")).body(body);
        }

        @PutMapping("/probe/{id}")
        ResponseEntity<Void> update(@PathVariable Long id) {
            return ResponseEntity.noContent().build();
        }

        @PatchMapping("/probe/{id}")
        ResponseEntity<String> patch(@PathVariable Long id) {
            return ResponseEntity.ok("patched");
        }

        @DeleteMapping("/probe/{id}")
        ResponseEntity<Void> delete(@PathVariable Long id) {
            return ResponseEntity.noContent().build();
        }
    }

    /** Wrapper so TestRestTemplate usage stays in one place. */
    static final class TestRestTemplateHolder extends org.springframework.boot.test.web.client.TestRestTemplate {

        TestRestTemplateHolder() {
            super();
        }

        @Override
        public String getRootUri() {
            return super.getRootUri();
        }
    }

    /** Unused reference so ClientHttpRequest/ClientHttpResponse imports stay hooked to real API. */
    static void httpClientTypes(ClientHttpRequest request, ClientHttpResponse response) throws java.io.IOException {
        if (request.getURI() == null || response.getStatusCode() == null) {
            throw new IllegalStateException("http client types");
        }
    }
}