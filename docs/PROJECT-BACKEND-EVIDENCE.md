# 后端交付证据（Task Board Backend）

- 任务：`task-9`（owner: backend-builder）
- 契约：`docs/PROJECT-SPEC.md`（v2 全栈契约 §3）
- 代码目录：`examples/task-board/backend/`
- 执行时间：2026-11-30 09:14 – 09:42（Asia/Shanghai）
- 状态：**backend frozen**（代码不再变更；H2 实例保持在线在 `127.0.0.1:18080` 供前端联调，PID 15352）
- 本文件所有命令与输出均为本机真实执行结果（日志原文摘录）；未执行/未验证项在 §9 明确列出。

## 0. 结论速览

| 项 | 结果 |
| --- | --- |
| 测试 | `Tests run: 42, Failures: 0, Errors: 0, Skipped: 0`（6 个测试类，≥ SPEC 要求的 22） |
| 构建 | `BUILD SUCCESS`；可执行 jar `target/task-board-1.0.0.jar` = **69,692,449 字节**（≈66.5 MB） |
| 框架版本 | Spring Boot **3.5.16**、Spring Security 6.5.11、Flyway 11.7.2、springdoc 2.8.13、H2 2.3.232、mysql-connector-j 9.7.0 |
| Java 目标 | `maven.compiler.release=17`；class 文件 `major version: 61`（Java 17） |
| H2 实跑 curl 矩阵 | **66 项断言，66 PASS / 0 FAIL**（`target/curl-h2.log`） |
| MySQL 8.0.46（127.0.0.1:3307）实跑 | Flyway V1+V2 实跑建表/种子成功，**同一套 66 项断言 66 PASS / 0 FAIL**（`target/curl-mysql.log`） |
| API 面 | auth/user/task/comment/attachment 四域 + Security/JWT + 状态机 + 分页筛选统计 + ProblemDetail + OpenAPI + Actuator |
| Docker | Dockerfile 静态交付；本机无 Docker，**未实跑镜像构建/容器运行**（§9） |

## 1. 环境与版本（实跑口径）

| 组件 | 版本 / 说明 |
| --- | --- |
| OS | Windows 10，Git Bash (MSYS) |
| JDK（构建/运行） | `openjdk version "25.0.2" 2026-01-20 LTS`（Temurin 25.0.2+10），编译目标 release 17 |
| Maven | `Apache Maven 3.9.15`，local repo `D:\maven\repository` |
| Spring Boot | 3.5.16（parent） |
| MySQL Server | `Ver 8.0.46 for Win64`，`127.0.0.1:3307`，root 空密码 |
| Docker | 本机无 Docker（`docker` 不可用），未实跑 |
| 系统日期 | 2026-11-30（影响 overdue 断言的基准日） |

依赖下载均为 Maven Central 实拉取；构建产物内实际打包版本可在 jar 内 `BOOT-INF/lib/` 核对：

```text
BOOT-INF/lib/spring-boot-3.5.16.jar
BOOT-INF/lib/spring-security-core-6.5.11.jar
BOOT-INF/lib/spring-security-oauth2-resource-server-6.5.11.jar
BOOT-INF/lib/spring-security-oauth2-jose-6.5.11.jar
BOOT-INF/lib/flyway-core-11.7.2.jar
BOOT-INF/lib/flyway-mysql-11.7.2.jar
BOOT-INF/lib/springdoc-openapi-starter-webmvc-ui-2.8.13.jar
BOOT-INF/lib/h2-2.3.232.jar
BOOT-INF/lib/mysql-connector-j-9.7.0.jar
```

## 2. 交付文件清单（`examples/task-board/backend/`）

```text
backend/
├── Dockerfile                      # 多阶段：maven:3.9-eclipse-temurin-17 构建 → eclipse-temurin:17-jre 运行
├── pom.xml                         # Boot 3.5.16 parent，release 17，web/validation/data-jpa/security/
│                                   # oauth2-resource-server/actuator/flyway-core+flyway-mysql/h2+mysql/springdoc
├── scripts/curl-matrix.sh          # 验证辅助脚本（66 项 curl 断言，H2/MySQL 通用；不参与构建与镜像）
├── src/main/java/com/example/taskboard/
│   ├── TaskBoardApplication.java
│   ├── config/{SecurityConfig,OpenApiConfig}.java
│   ├── security/JwtTokenService.java
│   ├── auth/{AuthController,AuthService}.java + auth/dto/{RegisterRequest,LoginRequest,LoginResponse,UserResponse}.java
│   ├── user/{User,UserRole,UserRepository}.java
│   ├── task/{Task,TaskStatus,TaskPriority,TaskRepository,TaskService,TaskServiceImpl,TaskController}.java
│   │   └── task/dto/{TaskCreateRequest,TaskUpdateRequest,TaskStatusUpdateRequest,TaskResponse,TaskStatsResponse}.java
│   ├── comment/{Comment,CommentRepository,CommentService,CommentServiceImpl,CommentController}.java
│   │   └── comment/dto/{CommentCreateRequest,CommentResponse}.java
│   ├── attachment/{Attachment,AttachmentRepository,AttachmentService,AttachmentServiceImpl,AttachmentController}.java
│   │   └── attachment/dto/AttachmentResponse.java
│   └── common/{PageResponse,ApiException,NotFoundException,ConflictException,ForbiddenException,CurrentUser,GlobalExceptionHandler}.java
├── src/main/resources/
│   ├── application.yml             # H2(MODE=MySQL)+Flyway+validate+18080+springdoc+actuator+multipart 5MB
│   ├── application-mysql.yml       # mysql profile：3307/taskboard，root 空密码，ddl-auto validate
│   └── db/migration/{V1__init.sql,V2__seed.sql}
└── src/test/java/com/example/taskboard/
    ├── support/BaseApiTest.java
    ├── auth/AuthApiIntegrationTest.java
    ├── security/SecurityRulesTest.java
    ├── task/{TaskApiIntegrationTest,TaskRepositoryTest}.java
    ├── comment/CommentApiIntegrationTest.java
    └── attachment/AttachmentApiIntegrationTest.java
```

迁移说明：`examples/task-board` 根级旧后端（`pom.xml`、`src/`、`target/`）已迁入 `backend/`，根级旧文件已删除；根级 `.gitignore` 保留并补充 `target/`、`backend/target/`、`uploads/` 等规则。根级 `examples/task-board/` 现仅 `README.md`、`backend/`、`frontend/`（`docker-compose.yml` 由 ops 负责，非本任务范围）。

## 3. 构建与测试（真实输出）

### 3.1 编译与测试

```text
$ cd examples/task-board/backend
$ mvn -B clean test
...
[INFO] Tests run: 6, Failures: 0, Errors: 0, Skipped: 0   -- AttachmentApiIntegrationTest
[INFO] Tests run: 7, Failures: 0, Errors: 0, Skipped: 0   -- AuthApiIntegrationTest
[INFO] Tests run: 7, Failures: 0, Errors: 0, Skipped: 0   -- CommentApiIntegrationTest
[INFO] Tests run: 6, Failures: 0, Errors: 0, Skipped: 0   -- SecurityRulesTest
[INFO] Tests run: 12, Failures: 0, Errors: 0, Skipped: 0  -- TaskApiIntegrationTest
[INFO] Tests run: 4, Failures: 0, Errors: 0, Skipped: 0   -- TaskRepositoryTest
[INFO] Tests run: 42, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS
```

说明（不掩饰环境细节）：

1. 首次 `mvn -B clean test`（09:28，服务未启动）**真实全绿**：42/0/0/0、BUILD SUCCESS，日志 `target/mvn-test.log`（备份 `/tmp/evidence-backup/mvn-test.log`）。该次 Windows 控制台以 cp936 输出，中文 `@DisplayName` 在日志文件中显示为乱码，**计数行与类名不受影响**。
2. 为留下可读的 UTF-8 证据，在隔离副本 `/tmp/backend-cleancheck`（仅复制同一份 `pom.xml`+`src/`，代码零改动）重跑 `mvn -B clean test`：`Tests run: 42, Failures: 0, Errors: 0, Skipped: 0`、`BUILD SUCCESS`、`Total time: 38.440 s`，见 `target/mvn-clean-test.log`。
3. 未在服务运行期间再次原地 `mvn clean`：Windows 会锁定正在被 Java 进程占用的 `target/task-board-1.0.0.jar`，实测报错
   `Failed to delete ...\target\task-board-1.0.0.jar: 另一个程序正在使用此文件，进程无法访问`。
   这是 Windows 文件锁环境限制，非代码问题；为不中断前端联调（前端正在 18080 上做 E2E），原地复跑改用 `mvn -B test`（34.223 s，42/0/0/0，日志 `target/mvn-test.log`）。

### 3.2 测试与 SPEC §3.6 矩阵的对应

| 测试类 | 方法数 | 覆盖 SPEC §3.6 条目 |
| --- | --- | --- |
| `AuthApiIntegrationTest` | 7 | 1 注册成功/重复 409/弱密码 400；2 登录成功（token/expiresIn=7200/种子 demo、admin 真 BCrypt 可登录）/错密码 401；注册响应不泄露密码 |
| `SecurityRulesTest` | 6 | 3 无 token 401 ProblemDetail（title/instance/Content-Type）；非法 token 401；health/api-docs 公开；CORS 预检；未知路径 404 ProblemDetail |
| `TaskApiIntegrationTest` | 12 | 4 CRUD/分页/status+priority+keyword 筛选；5 他人任务 403、ADMIN 可见；6 PUT/DELETE/404；7 状态机合法 200（TODO→DOING→DONE→DOING→TODO）、非法 409（TODO→DONE）；8 stats（total/todo/doing/done/overdue/byPriority）；分页参数校验（page=-1、size=100 → 400） |
| `CommentApiIntegrationTest` | 7 | 9 评论创建 201/分页/作者删 204/非作者 403/ADMIN 删 204/不存在任务 404/空内容 400 errors |
| `AttachmentApiIntegrationTest` | 6 | 10 上传→列表→下载（`Content-Disposition: attachment` 与 `filename*=UTF-8''`、字节一致）→删除 204→再下载 404；11 >5MB 400、空文件 400；非上传者删除 403；他人任务 403；下载不存在 404 |
| `TaskRepositoryTest`（`@DataJpaTest`） | 4 | 13 派生查询 `findByOwnerIdAndStatus`、`@Query` 关键字分页、count 派生、分页排序 |

测试使用 H2(MODE=MySQL)+Flyway 初始化，MockMvc 走真实 `POST /api/auth/login` 取 JWT 再带 `Authorization: Bearer`，与实跑路径一致（非 mock 安全上下文）。

### 3.3 打包产物

```text
$ mvn -B -q -DskipTests package
$ ls -l target/task-board-1.0.0.jar
-rw-r--r-- 1 ... 69692449 Nov 30 09:29 target/task-board-1.0.0.jar

$ unzip -p target/task-board-1.0.0.jar META-INF/MANIFEST.MF
Manifest-Version: 1.0
Created-By: Maven JAR Plugin 3.4.2
Build-Jdk-Spec: 25
Implementation-Title: task-board
Implementation-Version: 1.0.0
Main-Class: org.springframework.boot.loader.launch.JarLauncher
Start-Class: com.example.taskboard.TaskBoardApplication
Spring-Boot-Version: 3.5.16
Spring-Boot-Classes: BOOT-INF/classes/
Spring-Boot-Lib: BOOT-INF/lib/

$ javap -v -p target/classes/com/example/taskboard/TaskBoardApplication.class | grep major
  major version: 61
```

`Build-Jdk-Spec: 25` 是因为本机只有 JDK 25 运行 Maven；业务 class 为 major 61（Java 17），由 `maven.compiler.release=17` 保证。

## 4. H2 默认 profile 实跑 + curl 矩阵

### 4.1 启动（final jar）

```text
$ java -jar target/task-board-1.0.0.jar > target/h2-run.log 2>&1 &
$ curl -s http://127.0.0.1:18080/actuator/health
{"status":"UP"}      # HTTP 200

$ grep -E 'Tomcat started|Started TaskBoard|Flyway|Migrating|Successfully applied' target/h2-run.log
... No active profile set, falling back to 1 default profile: "default"
... Database: jdbc:h2:mem:taskboard (H2 2.3)
... Migrating schema "public" to version "1 - init"
... Migrating schema "public" to version "2 - seed"
... Successfully applied 2 migrations to schema "public", now at version v2 (execution time 00:00.042s)
... Tomcat started on port 18080 (http) with context path '/'
... Started TaskBoardApplication in 10.372 seconds (process running for 11.273)
```

启动即完成 Flyway V1+V2（含种子 `admin/Admin@123`、`demo/Demo@123`），`ddl-auto: validate` 校验通过。

### 4.2 curl 断言矩阵

```text
$ bash scripts/curl-matrix.sh
...
PASS [GET /actuator/health 公开] expected=200 actual=200
PASS [GET /v3/api-docs 公开] expected=200 actual=200
PASS [未登录 GET /api/tasks] expected=401 actual=401
PASS [401 ProblemDetail title] title=未认证
PASS [POST /api/auth/register 新用户] expected=201 actual=201
PASS [POST /api/auth/register 重复用户名] expected=409 actual=409
PASS [POST /api/auth/register 弱密码] expected=400 actual=400
PASS [POST /api/auth/login 种子 demo] expected=200 actual=200
PASS [POST /api/auth/login 种子 admin] expected=200 actual=200
PASS [POST /api/auth/login 错误密码] expected=401 actual=401
PASS [POST /api/tasks 创建任务] expected=201 actual=201
PASS [PUT /api/tasks/{id}] expected=200 actual=200
PASS [GET /api/tasks 关键字筛选] expected=200 actual=200
PASS [PATCH status TODO→DOING 合法] expected=200 actual=200
PASS [PATCH status TODO→DONE 非法] expected=409 actual=409
PASS [GET /api/tasks/stats] expected=200 actual=200
PASS [GET /api/tasks/999999 不存在] expected=404 actual=404
PASS [GET 他人任务 USER] expected=403 actual=403
PASS [POST /comments 创建评论] expected=201 actual=201
PASS [DELETE /api/comments/{id}] expected=204 actual=204
PASS [POST 附件上传（UTF-8 文件名）] expected=201 actual=201
PASS [附件原文件名 UTF-8 无损] originalName=需求说明.txt
PASS [GET 附件下载] expected=200 actual=200
PASS [下载文件名 UTF-8 编码] contains: filename*=UTF-8''
PASS [下载内容与上传一致]
PASS [DELETE 附件] expected=204 actual=204
PASS [POST 附件 >5MB] expected=400 actual=400
PASS [POST /api/tasks 空标题校验] expected=400 actual=400
PASS [GET 未知路径] expected=404 actual=404
PASS [GET /actuator/metrics 未认证] expected=401 actual=401

TOTAL checks=66 fails=0
```

日志原文：`target/curl-h2.log`（66 行 PASS + `TOTAL checks=66 fails=0`）。断言覆盖面：

- 公开端点：health(200/UP)、`/v3/api-docs`(200，含 `/api/tasks`)、`/actuator/metrics` 需认证(401)
- 401：无 token ProblemDetail（`application/problem+json`、`title=未认证`、`instance`）
- 认证：注册 201（不返回密码、role=USER）、重复用户名 409、弱密码 400 + `errors.password`、demo/admin 种子登录 200 + `tokenType=Bearer` + `expiresIn=7200`、错误密码 401、`/api/auth/me` 200
- 任务：创建 201 默认 TODO/owner、GET 200、PUT 200（version 0→1）、keyword 筛选 + 分页字段 `totalElements`、status+priority+sort、合法流转 200×2、非法流转 409、stats（total/overdue/byPriority）、不存在的 id 404、他人任务 403
- 评论：创建 201、分页列表 200 含内容、删除 204
- 附件：UTF-8 文件名 multipart 上传 201 且 `originalName=需求说明.txt` 无损、列表含 id、下载 200 + `Content-Disposition: attachment` + `filename*=UTF-8''` + 下载字节与上传一致（`cmp`）、删除 204、删除后下载 404、>5MB 400（提示含 5MB）
- 校验/兜底：空标题 400 + `errors`、未知路径 404 ProblemDetail、actuator metrics 401

### 4.3 补充实跑（矩阵外，针对 SPEC §3.3「删除任务级联删评论/附件含磁盘文件」）

在 18080 实例上人工验证磁盘文件联动（真实执行）：

```text
# 附件删除：上传前 uploads 目录 1 个文件 → 上传后 2 个 → DELETE 附件 204 → 目录 1 个（文件被真实删除）
task=4 files_before=1
att=2 files_after_upload=2
delete_status=204
files_after_delete=1

# 任务删除级联：新建任务+评论+附件（目录 1 个）→ DELETE 任务 204 → 目录 0 个（附件文件随任务删除）
task=8 files_before=1
delete_task_status=204
files_after_task_delete=0

# demo 种子最终状态（联调后清理干净，仅剩 seed 任务 id 4/5/6）
$ curl -s /api/tasks/stats (demo token)
{"total":3,"todo":1,"doing":1,"done":1,"overdue":2,"byPriority":{"LOW":1,"MEDIUM":1,"HIGH":1}}
totalElements= 3 ids= [4, 5, 6]
```

## 5. MySQL profile 实跑（127.0.0.1:3307）

### 5.1 建库（干净库，验证 Flyway 首次迁移）

```text
$ mysql -h127.0.0.1 -P3307 -uroot -e "DROP DATABASE IF EXISTS taskboard; CREATE DATABASE taskboard CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
$ SPRING_PROFILES_ACTIVE=mysql java -jar target/task-board-1.0.0.jar > target/mysql-run.log 2>&1 &
$ curl -s http://127.0.0.1:18080/actuator/health
{"status":"UP"}
```

```text
$ grep -E 'profile is active|HikariPool-1 - Start|Database: jdbc|Migrating|Successfully applied|Tomcat started' target/mysql-run.log
... The following 1 profile is active: "mysql"
... HikariPool-1 - Start completed.
... Database: jdbc:mysql://127.0.0.1:3307/taskboard?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=Asia/Shanghai&characterEncoding=utf8 (MySQL 8.0)
... Migrating schema `taskboard` to version "1 - init"
... Migrating schema `taskboard` to version "2 - seed"
... Successfully applied 2 migrations to schema `taskboard`, now at version v2 (execution time 00:00.349s)
... Tomcat started on port 18080 (http) with context path '/'
... Started TaskBoardApplication in 10.223 seconds (process running for 11.046)
```

### 5.2 MySQL 上同一套 curl 矩阵

```text
$ LOG=target/curl-mysql.log bash scripts/curl-matrix.sh
...
TOTAL checks=66 fails=0
```

### 5.3 MySQL 库内实况（直连 mysql client 核对）

```text
$ mysql -h127.0.0.1 -P3307 -uroot taskboard -e "SHOW TABLES; SELECT version,description,success FROM flyway_schema_history; SELECT COUNT(*) users FROM users; ..."
Tables_in_taskboard
attachments
comments
flyway_schema_history
tasks
users
version  description  success
1        init         1
2        seed         1
users  4        # admin/demo 种子 + 矩阵注册 2 个
tasks  8        # 种子 6 + 矩阵新建 2
```

结论：H2 与 MySQL 双数据库、同一套 66 项断言全通过；`ddl-auto: validate` 在 MySQL 上对 V1 建表结果校验通过；Flyway 迁移与 BCrypt 种子在两库都可真实登录。

## 6. Docker（静态交付，未实跑）

`backend/Dockerfile` 为多阶段构建：

- build：`maven:3.9-eclipse-temurin-17` → `dependency:go-offline`、`clean package -DskipTests`
- runtime：`eclipse-temurin:17-jre`，非 root `app` 用户，`COPY --from=build .../task-board-1.0.0.jar /app/app.jar`
- `ENV SPRING_PROFILES_ACTIVE=mysql  SERVER_PORT=8080  APP_STORAGE_DIR=/app/uploads`，`EXPOSE 8080`
- compose 约定：backend 容器内 8080，宿主映射 `${BACKEND_PORT:-18080}:8080`（SPEC §5）

**未实跑**：本机无 Docker，无法 `docker build`/`docker run`/`docker compose up`；未声称已运行。compose 文件由 ops 提供，不在本任务写入范围。

## 7. 与 SPEC 的偏差 / 实现口径说明

1. **分页上限**：`size>50` 与 `page<0` 返回 400 + `errors`（而不是静默截断到 50）。SPEC 只写「size 默认 10 上限 50」，未规定超限策略；选择显式报错。
2. **排序**：`sort` 白名单 `id,title,status,priority,dueDate,createdAt,updatedAt,version`，非法字段/方向返回 400（SPEC 未定义非法排序行为）。
3. **Actuator 鉴权**：`/actuator/health` 公开；`/actuator/info`、`/actuator/metrics` 暴露但需认证（SPEC 要求 health 公开、三端点暴露，未要求 info/metrics 匿名）。
4. **附件响应字段**：`AttachmentResponse = {id,taskId,originalName,contentType,sizeBytes,uploadedAt}`，**无 uploader 字段**。SPEC §3.3 未列该 DTO 字段；前端曾提出希望增加 uploader 便于 UI 判断（越权仍由后端 403 兜底）。属可选增强，未擅自扩展契约，留给 lead 决策。
5. **上传限额双保险**：Spring multipart 5MB/6MB 容器层限制 + Service 手动 `>5*1024*1024` 校验（MockMvc 不经过容器限制），两者均输出 400 ProblemDetail。
6. **CORS**：默认值严格等于 SPEC（`http://localhost:5175,http://127.0.0.1:5175`，仅 `/api/**`），支持 `APP_CORS_ORIGINS` 覆盖。docker 里若前端走 nginx:8080 反代 `/api` 属同源，无需 CORS；如需直连再通过环境变量注入 8080。
7. **额外文件**：`backend/scripts/curl-matrix.sh` 为验证辅助脚本（不参与构建、不打入镜像、可删），SPEC 目录树未列。
8. **根级旧后端迁移**：根级 `pom.xml`/`src/`/`target/` 已迁入 `backend/` 并删除根级旧文件；根级 `.gitignore` 保留并补充 `target/`、`backend/target/`、`uploads/`、`frontend/node_modules` 等（lead 指派动作）。
9. **H2 console**：默认 profile 开启 `/h2-console`，mysql profile 关闭（SPEC 要求 dev console，生产 profile 关闭更安全）。
10. **乐观锁**：`PUT /api/tasks/{id}` 的 `version` 可选；提供则与当前版本比较，不一致 409（SPEC 只约定响应含 `version`，未规定 If-Match 头）。
11. **任务删除的文件处理**：先删磁盘附件再删 DB（评论/附件/任务），文件删除失败仅 `log.warn` 不阻断事务（避免磁盘异常导致任务无法删除）。
12. **附件下载头**：同时输出 `attachment; filename="..."` 与 `filename*=UTF-8''...`，兼容浏览器与 ASCII 客户端。

## 8. 联调交叉验证（来源：frontend-builder，非本人执行）

前端 teammate 在同一 final jar 实例（PID 15352，18080）上完成浏览器端到端 21/21 PASS，其中：统计卡 `3,1,1,1,2` 与 demo seed 一致；新建→开始→编辑→评论增删→附件上传/下载（24 bytes）/删除→标记完成→900px 单列→无效 token 401 跳登录；测试任务已 DELETE 清理。该结论来自 frontend-builder 的报告，作为前后端契约对齐的旁证，本文件不将其计为后端实跑证据。

## 9. 未验证项 / 已知风险（如实注明）

1. **Docker 未实跑**：本机无 Docker，Dockerfile 仅静态交付；compose 由 ops 编写，未验证。
2. **真实 JRE 17 运行未验证**：本机仅 JDK 25，所有运行验证在 25 上；Java 17 目标由 class `major version 61` 证明，Spring Boot 3.5 要求 17+，风险低但未在 17 JRE 实跑。
3. **浏览器 E2E 非本人执行**：见 §8 来源说明。
4. **MySQL 未做并发/压测**：仅功能矩阵；未验证高并发下的乐观锁竞争、连接池耗尽等。
5. **Windows 下 `mvn clean` 与服务运行冲突**：jar 被运行进程占用时 `mvn clean` 会失败（见 §3.1），README 建议先停服务再 clean；属环境限制。
6. **JWT 默认 secret 仅 dev**：`app.jwt.secret` 默认 `taskboard-dev-secret-please-change-me-0123456789`，生产/compose 必须用 `APP_JWT_SECRET`（≥32 字符）。
7. **H2 为内存库**：重启即重置为 Flyway 种子数据（本地开发预期行为）；持久化用 mysql profile。
8. **uploads 目录**：被 `.gitignore` 忽略；本机当前为空（联调/矩阵测试数据均已清理）。附件文件删除失败时可能残留孤儿文件（仅 warn），无自动清理任务。

## 10. 复现命令（本机可复跑）

```bash
cd examples/task-board/backend

# 1) 构建 + 测试（服务未启动时；服务运行中请先停，否则 Windows 锁定 jar）
mvn -B clean test

# 2) 打包
mvn -B -q -DskipTests package

# 3) H2 实跑（默认 profile，18080）
java -jar target/task-board-1.0.0.jar          # 前台；或 nohup ... > target/h2-run.log 2>&1 &
curl -s http://127.0.0.1:18080/actuator/health  # {"status":"UP"}
bash scripts/curl-matrix.sh                     # 66 项断言 → TOTAL checks=66 fails=0

# 4) MySQL profile 实跑（需本机 3307 与 root 空密码，库 taskboard）
mysql -h127.0.0.1 -P3307 -uroot -e "CREATE DATABASE IF NOT EXISTS taskboard CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
SPRING_PROFILES_ACTIVE=mysql java -jar target/task-board-1.0.0.jar > target/mysql-run.log 2>&1 &
LOG=target/curl-mysql.log bash scripts/curl-matrix.sh

# 5) 登录种子
curl -s -X POST http://127.0.0.1:18080/api/auth/login \
  -H 'Content-Type: application/json' -d '{"username":"demo","password":"Demo@123"}'
```

证据日志（均被 `.gitignore` 忽略，仅本机留存）：
`target/mvn-test.log`、`target/mvn-clean-test.log`、`target/curl-h2.log`、`target/curl-mysql.log`、`target/h2-run.log`、`target/mysql-run.log`。