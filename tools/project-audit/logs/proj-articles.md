

===== project-entity | 实体建模：Task 表、枚举与审计字段 | 入门 | 9min | tags=JPA,实体映射,枚举
SUMMARY: 把任务表映射成实体：显式列名与长度、枚举存字符串、生命周期回调维护时间、索引对应查询。
SOURCES: https://hibernate.org/orm/documentation/ , https://docs.spring.io/spring-boot/reference/data/sql.html
---
实体是数据库与 Java 对象之间的唯一契约：列名、类型、长度、索引和审计时间都在这里定死。这一章把 Task 表映射讲清，并解释为什么状态流转规则不放在实体里。

## 这一章做什么

先对齐字段与列：`id` 主键自增；`title` 非空、长度 80；`description` 可空、长度 500；`status` 与 `priority` 用字符串存枚举，长度分别 16 和 8；`dueDate` 是 `LocalDate`；`createdAt` 与 `updatedAt` 是 `Instant`，前者不可更新。映射写在 `src/main/java/com/example/taskboard/task/Task.java`，两个枚举分别是 `src/main/java/com/example/taskboard/task/TaskStatus.java` 与 `src/main/java/com/example/taskboard/task/TaskPriority.java`。

两个关键设计：
- 枚举一律 `@Enumerated(EnumType.STRING)`。默认的 ORDINAL 把枚举存成 0、1、2，一旦调整枚举顺序或插入新值，历史数据的含义就变了，迁移时也无法从数字还原语义。
- 审计时间用 JPA 生命周期回调：`@PrePersist` 同时写 `createdAt` 与 `updatedAt`，`@PreUpdate` 只刷新 `updatedAt`；不引入 Spring Data Auditing，少一层配置与注解。

`@Table` 里声明两个索引：`idx_task_status` 对应按状态筛选与统计，`idx_task_due_date` 对应逾期统计里的 `due_date` 比较。

状态流转不放进实体：实体只负责映射，流转规则要读当前状态、要抛业务异常、要包在事务里，放在 `TaskServiceImpl` 更合适，也方便单测覆盖。

## 代码怎么写

字段顺序与注解保持和表结构一一对应，先看映射部分：

```java
@Entity
@Table(name = "task", indexes = {
        @Index(name = "idx_task_status", columnList = "status"),
        @Index(name = "idx_task_due_date", columnList = "due_date")
})
public class Task {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "title", nullable = false, length = 80)
    private String title;

    @Column(name = "description", length = 500)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 16)
    private TaskStatus status = TaskStatus.TODO;

    @Enumerated(EnumType.STRING)
    @Column(name = "priority", nullable = false, length = 8)
    private TaskPriority priority;

    @Column(name = "due_date")
    private LocalDate dueDate;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
```

审计回调只做时间维护与默认值兜底，不写业务判断：

```java
    @PrePersist
    void prePersist() {
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
        if (this.status == null) {
            this.status = TaskStatus.TODO;
        }
    }

    @PreUpdate
    void preUpdate() {
        this.updatedAt = Instant.now();
    }
```

两个枚举的值就是状态机的节点，定义在独立文件里：

```java
package com.example.taskboard.task;

/**
 * 任务状态。存库用字符串（{@link jakarta.persistence.EnumType#STRING}）。
 */
public enum TaskStatus {
    TODO,
    DOING,
    DONE
}
```

## 怎么验证

用仓储测试验证保存后时间字段非空、状态默认 `TODO`：

```bash
cd examples/task-board
mvn -q clean test        # 12 个用例：10 个接口集成 + 2 个仓储
```

预期汇总行 `Tests run: 12, Failures: 0, Errors: 0, Skipped: 0`。想直接看表结构，启动后打开 `http://127.0.0.1:8080/h2-console`，JDBC URL 填 `jdbc:h2:mem:taskboard;MODE=MySQL;DB_CLOSE_DELAY=-1`，执行 `SHOW COLUMNS FROM task`，能看到 `due_date`、`created_at`、`updated_at` 等列名。

## 常见坑

- **现象**：更新任务后 `created_at` 变了，或 `updated_at` 一直不变。→ **原因**：`updatable = false` 写错列，或漏在 `createdAt` 上。→ **怎么改**：对照 `src/main/java/com/example/taskboard/task/Task.java`，`createdAt` 带 `updatable = false`，`updatedAt` 可更新。
- **现象**：接口返回的时间与本地时间差 8 小时，测试断言时间戳不稳定。→ **原因**：`Instant` 与 `LocalDateTime` 混用。→ **怎么改**：时间戳统一用 `Instant`（按 UTC 序列化为 ISO-8601），只有纯日期用 `LocalDate`。
- **现象**：换命名策略或连 MySQL 后报表不存在列。→ **原因**：省略 `@Column(name = ...)`，依赖默认命名策略。→ **怎么改**：全部显式写列名，本项目已逐列声明。
- **现象**：给枚举新增一个值后，历史任务的状态全乱了。→ **原因**：用了默认的 `EnumType.ORDINAL`。→ **怎么改**：必须 `@Enumerated(EnumType.STRING)`，不要删掉这个注解。
- **现象**：直接 `save` 新任务时报 `status` 不能为空。→ **原因**：构造时没赋状态，又没兜底。→ **怎么改**：字段初始化 `TaskStatus.TODO`，`@PrePersist` 里再判空兜底。



===== project-repository | 数据访问：派生查询、分页与动态筛选 | 进阶 | 10min | tags=Spring Data,分页,动态查询
SUMMARY: 派生查询算固定条件，Specification 拼任意组合，分页排序固定写法，并守住 keyword 与分页边界。
SOURCES: https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html , https://hibernate.org/orm/documentation/
---
仓储层决定查询写得干不干净：派生查询覆盖固定条件的计数，Specification 处理任意组合的筛选，分页排序交给 Pageable。这一章解释为什么这样分工，以及边界怎么守。接口定义在 `src/main/java/com/example/taskboard/task/TaskRepository.java`，分页入口在 `src/main/java/com/example/taskboard/task/TaskController.java`。

## 这一章做什么

两类查询分开写：
- 固定条件、只关心数量的统计用派生方法：`countByStatus`、`countByDueDateBeforeAndStatusNot`，方法名就是查询，不需要写 JPQL。
- 任意组合的筛选用 `JpaSpecificationExecutor`：status、priority、keyword 都可能为空，用 `Predicate` 列表按非 null 逐个追加，最后 `and` 起来。

为什么不用一条 `@Query` 写 `:status is null or t.status = :status`？Hibernate 6 收紧了参数类型推断，`:status is null` 在部分数据库上会报无法确定参数类型；而且动态拼接在 SQL 层更难读。Specification 用 Criteria API 在类型层面拼条件，空值直接不加入。

分页排序固定为 `PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"))`，排序字段写死而不接收请求参数，避免把任意列名塞进排序。keyword 先 trim、空串转 null，再对 `%`、`_` 与反斜杠转义，配合 `CriteriaBuilder.like(..., '\')` 使用，防止用户输入的通配符扩大匹配范围。

## 代码怎么写

仓储接口只有两个派生计数方法，其余动态条件交给 Specification：

```java
package com.example.taskboard.task;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.time.LocalDate;

public interface TaskRepository extends JpaRepository<Task, Long>, JpaSpecificationExecutor<Task> {

    long countByStatus(TaskStatus status);

    long countByDueDateBeforeAndStatusNot(LocalDate date, TaskStatus status);
}
```

筛选参数从查询串进入 Controller；条件拼装在 `src/main/java/com/example/taskboard/task/TaskServiceImpl.java` 的 `buildSpecification` 里，keyword 先规范化再转义。分页参数在入口先校验，越界直接 400：

```java
    @GetMapping
    public PageResponse<TaskResponse> list(
            @RequestParam(required = false) TaskStatus status,
            @RequestParam(required = false) TaskPriority priority,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        validatePaging(page, size);
        return taskService.list(status, priority, keyword, page, size);
    }
```

排序固定、校验集中，两个分页边界都能拦住：

```java
    private void validatePaging(int page, int size) {
        if (page < 0) {
            throw new InvalidRequestException("page 不能小于 0");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new InvalidRequestException("size 必须在 1 到 " + MAX_PAGE_SIZE + " 之间");
        }
    }
```

## 怎么验证

先用仓储测试盯住两个计数方法：

```bash
cd examples/task-board
mvn -q clean test        # 12 个用例：10 个接口集成 + 2 个仓储
```

预期 `Tests run: 12, Failures: 0, Errors: 0, Skipped: 0`，其中 `TaskRepositoryTest` 覆盖 `countByStatus` 与 `countByDueDateBeforeAndStatusNot`。再用 curl 验证组合筛选与分页边界：`curl -s "http://127.0.0.1:18080/api/tasks?status=TODO&priority=HIGH&page=0&size=5"`；把 `size` 换成 101 应返回 400（提示 `size 必须在 1 到 100 之间`），`page=-1` 同样返回 400。

## 常见坑

- **现象**：搜索 `%` 时列表返回全部任务。→ **原因**：用户输入的 `%`、`_` 被当成 like 通配符。→ **怎么改**：先 `escapeLike` 转义再拼模式串，like 调用传转义字符 `'\'`。
- **现象**：请求带 `sort=xxx` 直接 500，或被拼进 SQL。→ **原因**：把请求参数原样交给 `Sort.by`。→ **怎么改**：排序字段写死（本项目固定 `createdAt` 倒序），要做可配置排序就加字段白名单。
- **现象**：`size=10000` 一次拉全表，内存和响应时间都失控。→ **原因**：分页入口没有上限。→ **怎么改**：`TaskController` 里校验 1–100，越界抛 `InvalidRequestException` 返回 400。
- **现象**：列表接口返回了全部数据，分页没生效。→ **原因**：用了不带 `Pageable` 的 `findAll(spec)` 重载。→ **怎么改**：用 `findAll(spec, pageable)`。
- **现象**：今天到期的任务被算成逾期。→ **原因**：边界用了小于等于。→ **怎么改**：用 `dueDateBefore(今天)` 严格小于，且排除 `DONE`。
- **现象**：启动报 `No property found for type`。→ **原因**：派生方法的属性名与实体字段不一致。→ **怎么改**：方法名里的字段与 `Task` 对齐（`dueDate`、`status`）。



===== project-service | 业务层：事务、状态机与业务异常 | 进阶 | 10min | tags=事务,状态机,业务异常
SUMMARY: 把事务边界、状态流转和业务异常收进 Service 层，写方法显式开事务，非法流转统一返回 409。
SOURCES: https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html
---
## 这一章做什么

业务规则写在哪，决定了项目后期好不好改。这一章把「事务边界、状态流转、业务异常」集中到 Service 层：`TaskServiceImpl` 用一张流转表拦住非法状态，用 `@Transactional` 划清读写边界。读完你能解释为什么类上标 `readOnly`、写方法要再标一次，以及非法流转为什么返回 409。

## 代码怎么写

Service 接口只声明行为，实现类负责事务和规则，代码在 `src/main/java/com/example/taskboard/task/TaskServiceImpl.java`。类级注解是默认值：所有方法先按只读事务跑，查询方法不用逐个标注。

```java
    private static final Map<TaskStatus, List<TaskStatus>> ALLOWED_TRANSITIONS = Map.of(
            TaskStatus.TODO, List.of(TaskStatus.DOING),
            TaskStatus.DOING, List.of(TaskStatus.TODO, TaskStatus.DONE),
            TaskStatus.DONE, List.of(TaskStatus.DOING)
    );
```

`ALLOWED_TRANSITIONS` 把状态机写成一张常量表：每个状态对应它能去往的状态。查表时用 `getOrDefault(current, List.of())`，未知状态自然没有出路；同状态重复流转（如 `TODO -> TODO`）也不在列表里，所以同样会被拦住。

真正执行流转的方法重新标注 `@Transactional`，覆盖类级的只读设置：

```java
    @Override
    @Transactional
    public TaskResponse updateStatus(Long id, TaskStatusUpdateRequest request) {
        Task task = findTask(id);
        TaskStatus current = task.getStatus();
        TaskStatus next = request.status();
        if (!ALLOWED_TRANSITIONS.getOrDefault(current, List.of()).contains(next)) {
            throw new InvalidStatusTransitionException(current, next);
        }
        task.setStatus(next);
        return TaskResponse.from(taskRepository.saveAndFlush(task));
    }
```

`findTask` 找不到记录时抛 `TaskNotFoundException`，由全局异常处理转成 404；流转非法抛 `InvalidStatusTransitionException`，转成 409。`saveAndFlush` 让 `updatedAt` 在返回前就写回，响应里的时间不会滞后。

统计方法没有额外加锁：先 `count()` 拿总数，再遍历 `TaskStatus.values()` 调 `countByStatus`，保证 `byStatus` 三个 key 齐全；逾期数来自 `countByDueDateBeforeAndStatusNot(LocalDate.now(), TaskStatus.DONE)`。筛选关键字先 `trim()`，空串归一成 null，再对 `%`、`_`、`\` 转义后做 `like`，避免用户输入的通配符把查询放大。

## 怎么验证

先跑测试：`cd examples/task-board && mvn -q clean test`，12 个用例应当全绿。再启动 jar，用 curl 造一次非法流转：`curl -i -X PATCH http://127.0.0.1:18080/api/tasks/1/status -H 'Content-Type: application/json' -d '{"status":"DONE"}'`。如果任务当前是 `TODO`，预期 `409` 且响应为 `application/problem+json`，detail 是「不允许的状态流转: TODO -> DONE」；把请求体换成 `{"status":"DOING"}` 则返回 `200` 和 `status=DOING`。

想观察事务边界，可以在启动时临时加 `--logging.level.org.springframework.transaction=debug`，日志会打印每个业务方法的开启与提交。

## 常见坑

- **现象**：更新接口返回 200，但重新查询数据没变。**原因**：类上 `readOnly = true` 被写方法继承，Hibernate 不会把脏数据刷回数据库。**怎么改**：写方法显式标 `@Transactional`，本项目的 create、update、updateStatus、delete 都这么写。
- **现象**：抛了异常但事务没有回滚。**原因**：异常在方法里被 catch 后没有继续抛，或者抛的是受检异常，而默认只对 `RuntimeException` 和 `Error` 回滚。**怎么改**：让业务异常继承 `RuntimeException` 并向上抛，交给 `src/main/java/com/example/taskboard/common/GlobalExceptionHandler.java` 统一处理。
- **现象**：事务注解时灵时不灵。**原因**：同类内部 `this.xxx()` 调用不经过 Spring 代理。**怎么改**：把方法拆到另一个 bean，或注入自身代理；本项目是 controller 调 service，天然走代理。
- **现象**：PATCH 传了不存在的状态枚举值，客户端收到 500。**原因**：JSON 反序列化失败抛 `HttpMessageNotReadableException`，如果没接住就会变成 500。**怎么改**：沿用全局异常处理器，它已把这类错误映射成 400。


===== project-error | 统一错误：ProblemDetail 与全局异常处理 | 进阶 | 10min | tags=错误响应,异常处理,RFC 9457
SUMMARY: 用 ProblemDetail 统一错误响应：异常映射状态码，校验失败带 errors 数组，500 只打日志不透传堆栈。
SOURCES: https://www.rfc-editor.org/rfc/rfc9457 , https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html
---
## 这一章做什么

接口出错时，客户端最怕拿到一段 HTML 或一坨堆栈。这个项目把所有异常收敛成 RFC 9457 的 `ProblemDetail`：固定的 `title`、`status`、`detail`、`instance`，校验失败再加 `errors` 数组。读完你能读懂错误响应，也能照着写一个全局异常处理器。

## 代码怎么写

入口是 `src/main/java/com/example/taskboard/common/GlobalExceptionHandler.java` 里类上的 `@RestControllerAdvice`，它让所有 controller 抛出的异常都先进这里：

```java
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ProblemDetail> handleValidation(MethodArgumentNotValidException ex,
                                                          HttpServletRequest request) {
        List<Map<String, String>> errors = new ArrayList<>();
        for (FieldError fieldError : ex.getBindingResult().getFieldErrors()) {
            Map<String, String> item = new LinkedHashMap<>();
            item.put("field", fieldError.getField());
            item.put("message", fieldError.getDefaultMessage() == null
                    ? "参数不合法" : fieldError.getDefaultMessage());
            errors.add(item);
        }
        ProblemDetail problem = problem(HttpStatus.BAD_REQUEST, "参数校验失败", "请求参数校验失败", request);
        problem.setProperty("errors", errors);
        return respond(problem);
    }
```

校验失败时遍历 `getBindingResult().getFieldErrors()`，把字段名和提示语放进 `errors`，再挂到 `ProblemDetail` 上。`instance` 用 `request.getRequestURI()` 填当前路径，同一个错误码在不同接口下也能区分。

统一出口只有两个方法：`problem(...)` 负责构造，`respond(...)` 负责设置 HTTP 状态和 Content-Type：

```java
    private ProblemDetail problem(HttpStatus status, String title, String detail,
                                  HttpServletRequest request) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(title);
        problem.setInstance(URI.create(request.getRequestURI()));
        return problem;
    }

    private ResponseEntity<ProblemDetail> respond(ProblemDetail problem) {
        return ResponseEntity.status(problem.getStatus())
                .contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .body(problem);
    }
```

关键在 `ResponseEntity.status(problem.getStatus())`：HTTP 状态永远跟 `ProblemDetail` 里的 status 对齐，客户端看头和看体得到同一个答案。`APPLICATION_PROBLEM_JSON` 对应 `application/problem+json`，Spring 6.x 原生支持这套结构。

异常到状态码的映射是固定契约：

| 异常 | 状态码 | title |
| --- | --- | --- |
| `MethodArgumentNotValidException` | 400 | 参数校验失败 |
| `HttpMessageNotReadableException` | 400 | 请求体无法解析 |
| `MethodArgumentTypeMismatchException` | 400 | 请求参数类型错误 |
| `InvalidRequestException` | 400 | 请求参数不合法 |
| `TaskNotFoundException`（`src/main/java/com/example/taskboard/common/TaskNotFoundException.java`） | 404 | 任务不存在 |
| `InvalidStatusTransitionException` | 409 | 状态流转不合法 |
| 其它 `Exception` | 500 | 服务器内部错误 |

500 那条只记录日志（`log.error` 带堆栈），响应体固定写「服务器内部错误」，不把 SQL、类名、堆栈带出去。

## 怎么验证

启动后逐个触发：空标题 `curl -i -X POST http://127.0.0.1:18080/api/tasks -H 'Content-Type: application/json' -d '{"title":"   ","priority":"HIGH"}'`，预期 `400`、`Content-Type: application/problem+json`、`errors[0].field=title`；查不存在 `curl -i http://127.0.0.1:18080/api/tasks/999999`，预期 `404`；非法流转 `curl -i -X PATCH http://127.0.0.1:18080/api/tasks/1/status -H 'Content-Type: application/json' -d '{"status":"DONE"}'`（任务当前为 TODO），预期 `409`。坏 JSON 用 `-d '{"title":'` 预期 `400`。

## 常见坑

- **现象**：响应体里 status 是 400，HTTP 状态却是 200。**原因**：用 `ResponseEntity.ok(problem)` 包了一层，头没跟着体走。**怎么改**：统一走 `respond(problem)`，用 `problem.getStatus()` 设状态码。
- **现象**：访问不存在的路径返回 500 而不是 404。**原因**：`@ExceptionHandler(Exception.class)` 范围最大，容易把框架自己的路由异常也接住。**怎么改**：给 `NoResourceFoundException` 这类异常单独映射 404，或把兜底范围收窄。
- **现象**：客户端在 detail 里看到表名、SQL 片段。**原因**：把 `ex.getMessage()` 原样塞进 500 响应。**怎么改**：500 用固定文案，详细信息只进日志。
- **现象**：前端无法把错误标到具体输入框。**原因**：校验失败只返回一句话，没带 errors 数组。**怎么改**：像本项目一样 `problem.setProperty("errors", errors)`，每个元素给 field 和 message。


===== project-test | 集成测试：用 MockMvc 把行为钉死 | 进阶 | 10min | tags=MockMvc,集成测试,事务回滚
SUMMARY: 用 12 个回滚用例钉住接口行为：MockMvc 断言状态码与字段，@DataJpaTest 验证派生查询。
SOURCES: https://docs.spring.io/spring-boot/3.5/reference/testing/spring-boot-applications.html
---
## 这一章做什么

接口改坏了没人知道，是项目最常见的退化方式。这个工程用 12 个用例把行为钉死：10 个接口集成用例走完整 MVC 链路，2 个仓储用例验证派生查询。读完你能写出「每例回滚」的测试，并知道哪些断言最容易写错。

## 代码怎么写

接口测试的三件套是 `@SpringBootTest`、`@AutoConfigureMockMvc`、`@Transactional`，文件在 `src/test/java/com/example/taskboard/task/TaskApiIntegrationTest.java`：

```java
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class TaskApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TaskRepository taskRepository;

    @Test
    void createTask_returns201WithLocationAndTodoStatus() throws Exception {
        mockMvc.perform(post("/api/tasks")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"write weekly report","description":"draft the report","priority":"HIGH","dueDate":"2099-12-01"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", containsString("/api/tasks/")))
                .andExpect(jsonPath("$.id").value(notNullValue()))
                .andExpect(jsonPath("$.status").value("TODO"))
                .andExpect(jsonPath("$.createdAt").value(notNullValue()));
    }
```

`@SpringBootTest` 启动完整上下文，`MockMvc` 不占端口就能模拟 HTTP 请求；`@Transactional` 让每个用例结束时回滚，用例之间互不影响。断言用 `status()`、`header()`、`jsonPath()` 三组：创建用例同时验证 201、`Location`、status=TODO 和 createdAt 非空。

仓储测试只加载 JPA 相关组件，跑得更快：

```java
@DataJpaTest
class TaskRepositoryTest {

    @Autowired
    private TaskRepository taskRepository;

    @Test
    void countByStatus_countsOnlyMatchingStatus() {
        saveTask("todo one", TaskStatus.TODO, TaskPriority.HIGH, null);
        saveTask("todo two", TaskStatus.TODO, TaskPriority.LOW, null);
        saveTask("doing", TaskStatus.DOING, TaskPriority.MEDIUM, null);
        saveTask("done", TaskStatus.DONE, TaskPriority.HIGH, null);

        assertThat(taskRepository.countByStatus(TaskStatus.TODO)).isEqualTo(2);
        assertThat(taskRepository.countByStatus(TaskStatus.DOING)).isEqualTo(1);
        assertThat(taskRepository.countByStatus(TaskStatus.DONE)).isEqualTo(1);
    }
```

`@DataJpaTest` 默认也会回滚；`src/test/java/com/example/taskboard/task/TaskRepositoryTest.java` 里的两个统计查询 `countByStatus` 和 `countByDueDateBeforeAndStatusNot` 各写一个用例，断言数量而不是断言 SQL。

测试矩阵覆盖十个行为：创建 201、空标题 400、查询 404、更新保状态、合法流转、非法流转 409、删除 204 后再查 404、筛选分页、统计、size=101 的 400。构造数据的 helper 放在测试类底部，逾期数据用 `LocalDate.now().minusDays(1)` 而不是写死日期，跨天、跨时区都不会突然变红。

## 怎么验证

在工程目录执行 `cd examples/task-board && mvn clean test`，结束时看汇总行 `Tests run: 12, Failures: 0, Errors: 0, Skipped: 0`。只跑接口测试可以加 `-Dtest=TaskApiIntegrationTest`；加 `-q` 时主要看退出码和失败信息。改了接口行为先让测试红，再改实现，最后跑全绿，这是这个工程推荐的节奏。

## 常见坑

- **现象**：测试偶发失败，提示时间对不上。**原因**：断言了 `Instant.now()` 这种精确值，或者写死了某一天。**怎么改**：时间用 `notNullValue()`，日期用相对今天计算。
- **现象**：`@Transactional` 加了但测试数据没回滚，或者请求看不到测试数据。**原因**：换成 `webEnvironment = RANDOM_PORT` 真实端口后，请求在另一个线程和连接里执行，不在测试事务内。**怎么改**：保持 MockMvc 同线程模式；必须用真实端口时，测试后手动清理数据。
- **现象**：两个用例单独跑都过，一起跑就挂。**原因**：数据没清理，或断言依赖了全局数量。**怎么改**：每例自己造数据、断言相对数量；本项目的 `@Transactional` 回滚就是为这个准备的。
- **现象**：接口改坏了测试还是绿的。**原因**：只断言了 HTTP 200。**怎么改**：关键字段用 `jsonPath` 断言，错误场景连 Content-Type 一起断言。
