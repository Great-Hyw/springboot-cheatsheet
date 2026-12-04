# 项目实例契约 v2（全栈完整项目）

> 发布前同时遵守[全站内容发布门槛（§1.1）](./CONTENT-SPEC.md#publication-gate)；本文规定本模块的数据格式、示例结构和专项校验。

本文件是「Spring Boot Web 项目实例」第五分块与示例工程 `examples/task-board/` 的唯一契约。任何人（builder / writer / QA）先读本文件再动手。上一版单后端 API 契约已废弃，v2 是**可运行的全栈项目**：Spring Boot 后端 + Vue 3 前端 + JWT 鉴权 + Flyway 迁移 + Docker Compose 一键启动。

## 1. 交付物与目录

```
examples/task-board/
├── docker-compose.yml          # mysql + backend + frontend，一条命令拉起
├── .env.example                # 所有可配置环境变量与默认值
├── README.md                   # 5 分钟跑起来 + 目录说明 + 常见问题
├── backend/
│   ├── pom.xml
│   ├── Dockerfile              # 多阶段：maven 构建 → eclipse-temurin:17-jre
│   ├── src/main/java/com/example/taskboard/
│   │   ├── TaskBoardApplication.java
│   │   ├── config/SecurityConfig.java
│   │   ├── config/OpenApiConfig.java
│   │   ├── security/JwtTokenService.java
│   │   ├── auth/{AuthController,AuthService}.java
│   │   ├── auth/dto/{RegisterRequest,LoginRequest,LoginResponse,UserResponse}.java
│   │   ├── user/{User,UserRole,UserRepository}.java
│   │   ├── task/{Task,TaskStatus,TaskPriority,TaskRepository,TaskService,TaskServiceImpl,TaskController}.java
│   │   ├── task/dto/{TaskCreateRequest,TaskUpdateRequest,TaskStatusUpdateRequest,TaskResponse,TaskStatsResponse}.java
│   │   ├── comment/{Comment,CommentRepository,CommentService,CommentController}.java
│   │   ├── comment/dto/{CommentCreateRequest,CommentResponse}.java
│   │   ├── attachment/{Attachment,AttachmentRepository,AttachmentService,AttachmentController}.java
│   │   ├── attachment/dto/AttachmentResponse.java
│   │   └── common/{PageResponse,ApiException,NotFoundException,ConflictException,ForbiddenException,CurrentUser,GlobalExceptionHandler}.java
│   ├── src/main/resources/
│   │   ├── application.yml            # 默认 dev：H2 + Flyway + H2 console
│   │   ├── application-mysql.yml      # MySQL profile（本机 3307 或 compose 环境变量）
│   │   └── db/migration/{V1__init.sql,V2__seed.sql}
│   └── src/test/java/com/example/taskboard/
│       ├── auth/AuthApiIntegrationTest.java
│       ├── task/{TaskApiIntegrationTest,TaskRepositoryTest}.java
│       ├── comment/CommentApiIntegrationTest.java
│       ├── attachment/AttachmentApiIntegrationTest.java
│       └── security/SecurityRulesTest.java
└── frontend/
    ├── package.json · vite.config.js · index.html · .gitignore
    ├── Dockerfile              # node:20-alpine build → nginx:alpine
    ├── nginx.conf              # SPA fallback + /api 反代 backend:8080
    └── src/{main.js,App.vue,router.js,api.js,auth.js,styles.css}
        src/views/{LoginView,BoardView,TaskDetailView,NotFoundView}.vue
        src/components/{AppHeader,TaskColumn,TaskFormModal,CommentSection,AttachmentSection}.vue
```

- 旧的根级后端（`examples/task-board/pom.xml`、`src/`、`target/`）整体迁入 `backend/`，根级旧文件删除；`examples/task-board/.gitignore` 保留并补充 `backend/target/`、`frontend/node_modules/`、`frontend/dist/`、`uploads/`。
- 不提交 `target/`、`node_modules/`、`dist/`、`uploads/`、数据库数据目录。
- 站点 `src/` 与 `scripts/` 由 Lead 改，builder 不要碰。

## 2. 技术栈与版本

- 后端：Spring Boot **3.5.16**（parent），Java **17**（`maven.compiler.release=17`），Maven 3.9.15；JDK 25 只用于运行 Maven，编译目标保持 17。
- 依赖：`spring-boot-starter-web`、`spring-boot-starter-validation`、`spring-boot-starter-data-jpa`、`spring-boot-starter-security`、`spring-boot-starter-oauth2-resource-server`（JWT 资源服务器，Nimbus）、`spring-boot-starter-actuator`、`flyway-core` + `flyway-mysql`、`springdoc-openapi-starter-webmvc-ui:2.8.13`；runtime：`h2`、`mysql-connector-j`；test：`spring-boot-starter-test`、`spring-security-test`。全部由 Boot BOM 管版本（springdoc 显式版本）。
- 不用 Lombok（JDK 25 兼容性风险），实体手写 getter/setter；DTO 用 Java record。
- 前端：Vue 3.5.x + Vue Router 4 + Vite 7（`vue`、`vue-router` 两个运行时依赖，无 UI 库）；Node 20。
- 容器：MySQL 8.0、后端 `eclipse-temurin:17-jre`、前端 `nginx:alpine`。

## 3. 后端契约

### 3.1 运行与端口

- 本地默认 H2 内存库，端口 **18080**（8080 被本机其它进程占用）；`mvn -q clean test` 必须全绿。
- MySQL profile：`SPRING_PROFILES_ACTIVE=mysql`，连接 `jdbc:mysql://127.0.0.1:3307/taskboard?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=Asia/Shanghai&characterEncoding=utf8`，用户 `root` 空密码（本机演示）。库名 `taskboard`。

### 3.2 数据模型（Flyway V1）

| 表 | 关键列 |
| --- | --- |
| `users` | `id BIGINT AUTO_INCREMENT PK`、`username VARCHAR(50) UNIQUE NOT NULL`、`password_hash VARCHAR(100) NOT NULL`、`display_name VARCHAR(80) NOT NULL`、`role VARCHAR(20) NOT NULL`(USER/ADMIN)、`enabled BOOLEAN NOT NULL`、`created_at TIMESTAMP NOT NULL` |
| `tasks` | `id BIGINT AUTO_INCREMENT PK`、`title VARCHAR(120) NOT NULL`、`description VARCHAR(2000)`、`status VARCHAR(20) NOT NULL`、`priority VARCHAR(20) NOT NULL`、`due_date DATE`、`owner_id BIGINT NOT NULL FK→users`、`created_at TIMESTAMP NOT NULL`、`updated_at TIMESTAMP NOT NULL`、`version BIGINT NOT NULL DEFAULT 0`；索引 `(owner_id,status)`、`(status,priority)` |
| `comments` | `id`、`task_id FK→tasks ON DELETE CASCADE`、`author_id FK→users`、`content VARCHAR(1000) NOT NULL`、`created_at`；索引 `(task_id,created_at)` |
| `attachments` | `id`、`task_id FK→tasks ON DELETE CASCADE`、`uploader_id FK→users`、`original_name VARCHAR(255) NOT NULL`、`content_type VARCHAR(100)`、`size_bytes BIGINT NOT NULL`、`storage_key VARCHAR(255) NOT NULL`、`uploaded_at TIMESTAMP NOT NULL`；索引 `(task_id)` |

- 状态机：`TODO→DOING→DONE`，`DOING→TODO`，`DONE→DOING`；`TODO→DONE` 等其它流转返回 409。DELETE 任务级联删评论/附件（含磁盘文件）。
- 种子数据 V2：`admin`（ADMIN，密码 `Admin@123`）、`demo`（USER，密码 `Demo@123`），各带 2–3 条任务；BCrypt 哈希必须真实验证（测试里用这两个密码登录通过）。

### 3.3 API（全部 JSON，`Authorization: Bearer <token>`，除登录/注册）

| 方法 | 路径 | 权限 | 说明 / 状态码 |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | 公开 | 注册 USER；201；用户名冲突 409；校验失败 400 |
| POST | `/api/auth/login` | 公开 | 返回 `{accessToken,tokenType:"Bearer",expiresIn:7200,user}`；错误 401（ProblemDetail） |
| GET | `/api/auth/me` | 登录 | 当前用户 |
| GET | `/api/tasks` | 登录 | `status`(可选)、`priority`(可选)、`keyword`(标题/描述模糊)、`page`(0 起)、`size`(默认 10，上限 50)、`sort`(默认 `createdAt,desc`)；返回 PageResponse |
| POST | `/api/tasks` | 登录 | 201 + TaskResponse；title 必填 ≤120 |
| GET | `/api/tasks/{id}` | 任务可见者 | 404 不存在；403 不可见 |
| PUT | `/api/tasks/{id}` | 任务可见者 | 更新标题/描述/优先级/截止日；200 |
| DELETE | `/api/tasks/{id}` | 任务可见者 | 204 |
| PATCH | `/api/tasks/{id}/status` | 任务可见者 | body `{status}`；非法流转 409 |
| GET | `/api/tasks/stats` | 登录 | `{total,todo,doing,done,overdue,byPriority:{LOW,MEDIUM,HIGH}}`；USER 只统计自己的，ADMIN 全部 |
| GET | `/api/tasks/{id}/comments?page&size` | 任务可见者 | PageResponse |
| POST | `/api/tasks/{id}/comments` | 任务可见者 | 201；content ≤1000 |
| DELETE | `/api/comments/{id}` | 作者或 ADMIN | 204 |
| POST | `/api/tasks/{id}/attachments` | 任务可见者 | multipart `file`；≤5MB；201 |
| GET | `/api/tasks/{id}/attachments` | 任务可见者 | 列表（无分页） |
| GET | `/api/attachments/{id}/content` | 任务可见者 | 文件流 + `Content-Disposition: attachment` |
| DELETE | `/api/attachments/{id}` | 上传者或 ADMIN | 204（同时删磁盘文件） |
| GET | `/actuator/health` | 公开 | `{"status":"UP"}` |
| GET | `/v3/api-docs`、`/swagger-ui.html` | 公开 | OpenAPI 文档 |

- PageResponse 字段：`content,page,size,totalElements,totalPages,first,last`。
- TaskResponse：`id,title,description,status,priority,dueDate,createdAt,updatedAt,version,owner{id,username,displayName}`。
- 可见性：USER 只能看到/操作自己 owner 的任务；ADMIN 全部。403 用 ProblemDetail。

### 3.4 错误契约（ProblemDetail，RFC 9457）

- 统一 `application/problem+json`：`type`（如 `about:blank`）、`title`、`status`、`detail`、`instance`；校验错误额外 `errors: {字段: 消息}`。
- 401/403 由 Security 的 AuthenticationEntryPoint / AccessDeniedHandler 输出同结构 JSON；未知路径返回 ProblemDetail 而非白页。
- 用 `@RestControllerAdvice` 实现；业务异常基类 `ApiException` 携带 HttpStatus 与 detail。

### 3.5 安全

- 无状态（`SessionCreationPolicy.STATELESS`），关闭 CSRF；`/api/auth/**`、`/actuator/health`、`/v3/api-docs/**`、`/swagger-ui/**`、`/h2-console/**` 公开，其余认证。
- JWT：HS256，secret 取 `APP_JWT_SECRET`（≥32 字符，默认 dev 值），issuer `taskboard`，有效期 7200s；claims：`sub`=username、`uid`、`name`、`role`。
- 密码 BCrypt(strength 10)。角色映射 `ROLE_USER`/`ROLE_ADMIN`。
- CORS：允许 `APP_CORS_ORIGINS`（默认 `http://localhost:5175,http://127.0.0.1:5175`）访问 `/api/**`。
- 文件上传：存 `APP_STORAGE_DIR`（默认 `./uploads`），storage_key 用 UUID；文件名取原始名做响应展示，落盘名无关；下载做路径穿越防护。

### 3.6 测试矩阵（至少 22 个测试方法）

1. 注册成功/重复用户名 409/弱密码 400；
2. 登录成功返回 token、错密码 401；
3. 无 token 访问 /api/tasks 401（ProblemDetail 结构）；
4. USER 建任务、查列表、分页/筛选/关键字；
5. USER 访问他人任务 403、ADMIN 可见；
6. 更新/删除任务与 404；
7. 状态机合法流转 200、非法流转 409；
8. stats 数字正确（USER 只算自己、ADMIN 全部、overdue 判定）；
9. 评论创建/列表/删除（作者 204、他人 403）；
10. 附件上传→列表→下载内容一致→删除 204；
11. 附件超 5MB 400；非 UTF 文件名不炸；
12. 校验错误返回 errors map；
13. 仓储层 @DataJpaTest：派生查询与 @Query 分页。

测试里用 H2 + Flyway 初始化，MockMvc 登录拿真实 token 再带 header。

### 3.7 配置

- `application.yml`：`server.port: 18080`；H2 `jdbc:h2:mem:taskboard;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1`；`jpa.hibernate.ddl-auto: validate`；`open-in-view: false`；flyway enabled；h2 console path `/h2-console`；`springdoc.swagger-ui.path: /swagger-ui.html`；multipart 5MB；actuator 暴露 health/info/metrics。
- `application-mysql.yml`：数据源用 `${SPRING_DATASOURCE_URL:jdbc:mysql://127.0.0.1:3307/taskboard?...}` 等环境变量兜底；`ddl-auto: validate`；flyway 同上。
- Docker profile 复用 `mysql` profile + 环境变量，不写死密码。

## 4. 前端契约

- 路由：`/login`（登录/注册双 tab）、`/`（看板，需登录）、`/tasks/:id`（详情，需登录）、`/:pathMatch(.*)*`（404）。
- 看板：三列（待办/进行中/已完成），卡片显示标题、优先级、截止日、owner；顶部统计卡（total/todo/doing/done/overdue）来自 `/api/tasks/stats`；筛选：关键字、优先级；新建任务弹窗；卡片上「开始/完成/退回」按状态机调用 PATCH；无拖拽（按钮操作，简单可靠）。
- 详情页：字段编辑保存（PUT）、状态按钮、评论列表+新增+删除自己的、附件上传（`<input type=file>`）+下载+删除。
- 鉴权：`localStorage` 键 `taskboard.token` / `taskboard.user`；`api.js` 统一加 Authorization；任何 401 清 token 跳 `/login`；ProblemDetail 的 `detail`/`errors` 展示给用户。
- 错误与加载态齐全（空列表、请求失败重试、按钮 busy 禁用）。
- `vite.config.js`：dev server 端口 5175，`server.proxy['/api'] → http://127.0.0.1:18080`；生产由 nginx 反代。
- `npm run build` 必须成功；`npm run preview -- --port 5176` 可本地预览。
- 样式：手写 CSS（深色系与站点无关，独立风格即可），响应式（≥1024 三列，<1024 单列堆叠）。

## 5. Docker Compose

- `docker-compose.yml` 三个服务：`mysql`（image mysql:8.0，env 来自 .env，volume `mysql-data`，healthcheck `mysqladmin ping`）、`backend`（build ./backend，`SPRING_PROFILES_ACTIVE=mysql`，环境变量拼 JDBC，`depends_on: mysql: condition: service_healthy`，卷 `attachments`，healthcheck `/actuator/health`）、`frontend`（build ./frontend，`ports: "${FRONTEND_PORT:-18081}:80"`，`depends_on: backend`）。backend 暴露 `${BACKEND_PORT:-18080}:8080` 便于 curl。
- `.env.example`：`MYSQL_ROOT_PASSWORD`、`MYSQL_DATABASE=taskboard`、`MYSQL_USER=taskboard`、`MYSQL_PASSWORD=taskboard`、`APP_JWT_SECRET`（≥32 字符示例）、`BACKEND_PORT=18080`、`FRONTEND_PORT=18081`。
- 本环境没有 Docker，无法实跑 compose；因此**必须同时支持「不用 Docker 的本地跑法」**：`mvn spring-boot:run`（H2）+ `npm run dev`，README 写清两条路径。compose 配置属静态交付，QA 用 YAML 解析 + 路径/变量核对，不得声称已实跑（除非环境里有 docker）。

## 6. 验证脚本 `tools/project-example/verify.mjs`

零依赖 Node 脚本，参数 `--backend-only` 可选；步骤：
1. `mvn -q -DskipTests package`（backend 下）与 `mvn -q test`；
2. `node --version` 等环境打印；
3. 启动 jar（18080，H2），轮询 `/actuator/health`；
4. 断言链：注册→登录→建任务→列表筛选→改状态（合法/非法 409）→统计→评论增删→附件上传/下载/删除→401/403/404 ProblemDetail→未认证访问 401；每条 PASS/FAIL 汇总，全 PASS 退出 0；
5. 前端：`npm install`（若 node_modules 缺）→ `npm run build`，检查 dist/index.html 存在；
6. 若 PATH 有 `docker`，追加 `docker compose config` 校验并打印「skipped: docker not installed」否则跳过；
7. 结束时杀进程、清理临时文件。

## 7. 文章契约（第五分块 project）

- 数据文件：`src/data/topics-project-a.json`（1–6 章，6 条）与 `src/data/topics-project-b.json`（7–13 章，7 条），顺序固定（v4 起新增第 13 章 Spring 生命周期）：

| # | id | 主题 | 文件 |
| --- | --- | --- | --- |
| 1 | project-overview | 项目全景：需求、架构、技术栈、目录树、请求链路 | a |
| 2 | project-skeleton | 工程骨架：pom、前端 package、本地启动、compose 拓扑 | a |
| 3 | project-database | 数据模型与 Flyway：4 张表、索引、种子、H2/MySQL 差异 | a |
| 4 | project-auth | 认证与授权：Security 过滤链、JWT 签发/校验、密码哈希、角色 | a |
| 5 | project-entity | 实体与 DTO：JPA 映射、record、Bean Validation、防泄露 | a |
| 6 | project-repository | 仓储与查询：派生查询、@Query 分页筛选、PageResponse | a |
| 7 | project-service | 服务层与事务：状态机、乐观锁、事务边界、附件落盘 | b |
| 8 | project-controller | 接口与错误：REST 设计、ProblemDetail、上传下载、OpenAPI | b |
| 9 | project-frontend | 前端工程：Vite、路由、api 封装、登录态、401 处理 | b |
| 10 | project-board | 看板页与联调：状态列、筛选、评论、附件、错误提示 | b |
| 11 | project-test | 测试矩阵：MockMvc+JWT、DataJpaTest、上传测试、前端 build | b |
| 12 | project-deploy | 部署上线：Dockerfile、compose、环境变量、健康检查、生产注意 | b |
| 13 | project-lifecycle | Spring 生命周期全景：启动→Bean→请求→关闭，全部落到本项目真实文件与真实链路 | b |

- 每篇固定 4 个二级小节，顺序不变：`## 这一章做什么`、`## 代码怎么写`、`## 怎么验证`、`## 常见坑`；首个 `##` 之前必须有 2–4 句导语（≥20 汉字）。
- **写法（2026-11-30 起，代码优先）**：少叙述、多代码。`## 代码怎么写` 至少 4 段代码围栏（java/yml/text/bash），每段前最多 1 行说明；每段 java 代码的关键注解、方法、配置项上方用中文 `//` 注释说明**它是什么、为什么这么写**（例：`@RestController // 组合 @Controller + @ResponseBody：返回对象直接写成 JSON`）。`## 这一章做什么` 用 ≤4 条短行，`## 常见坑` 每条 ≤1 行。禁止连续超过 3 句的纯叙述段落；全文代码围栏内行数占比 ≥35%。
- JSON 字段：`id,title,level("入门"/"进阶"),readingMinutes(2–15 整数),summary(8–60 汉字),tags(2–5 个,每个≤12 字),sources(1–3 条 https 白名单),related(0–4 条关联链接),content`。
- content 正文汉字 500–2600（v4 扩写上限放宽）；`related` 格式 `topic/articleId`（如 `spring-core/spring-bean-lifecycle`），目标必须真实存在、不能引用自己，用来串「项目 ↔ 原理」，不合并内容；至少 2 个行内代码形式的真实工程文件路径（如 `backend/src/main/java/com/example/taskboard/task/TaskService.java`），必须真实存在；至少 1 段代码围栏；命令必须可复制执行；代码片段必须与工程源码一致（逐字引用关键行即可，不要求整文件）。
- 白名单域名：`docs.spring.io`、`spring.io`、`github.com/spring-projects`、`rfc-editor.org`、`docs.docker.com`、`vuejs.org`、`vite.dev`、`nodejs.org`、`flywaydb.org`、`jakarta.ee`、`hibernate.org`、`maven.apache.org`。
- 禁止编造：不存在的类/接口/字段/端点/配置项；不确定的命令不写；不把「应该」写成「实测」。凡写「实测/验证过」必须有证据文件对应。
- 生成器署名 `generatedBy` 用 `project-writer-a` / `project-writer-b`，`topic` 均为 `project`。

## 8. 证据与验收

- 后端 builder 产出：`docs/PROJECT-BACKEND-EVIDENCE.md`（mvn test 输出摘要、测试数、jar 体积、H2 curl 断言清单、MySQL 3307 实跑矩阵、版本口径、真实命令与关键输出）。
- 前端 builder 产出：`docs/PROJECT-FRONTEND-EVIDENCE.md`（npm build 输出、页面清单、与后端联调记录、截图路径）。
- ops builder 产出：`docs/PROJECT-DEPLOY-EVIDENCE.md`（compose 静态校验方法、环境变量表、本地无 Docker 的限制声明、替代验证步骤）。
- QA 产出：`docs/PROJECT-QA-REPORT.md`（结论、逐项表格、缺陷清单 P0/P1/P2 + 文件:行 + 复现命令、遗留风险）。
- 验收命令（全绿才算过）：`node scripts/validate-topics.mjs` 0 错误；`node scripts/check-project-draft.mjs src/data/topics-project-a.json` 与 `-b.json` 0 错误；`mvn -q clean test` 全绿；`node tools/project-example/verify.mjs` 退出 0；`npm run build`（站点与前端）成功；`node scripts/render-check.mjs --all` 0 问题；compose 配置静态检查通过（注明未实跑）。
- 不 git commit；不改本契约；遇到契约无法实现先报告 Lead，不要自行降级。

## 9. 环境事实（本机验证环境）

- JDK 25.0.2（Temurin，JAVA_HOME 已设）、Maven 3.9.15、Node 20.19.0、npm 10.8.2，Maven Central 与 npm registry 可访问；**没有 Docker**。
- 临时 MySQL 8.0.46：`127.0.0.1:3307`，root 空密码（由 Lead 启动，datadir `tmp/mysql3307/`）；库 `taskboard` 由 builder 创建/使用。
- 8080 被本机其它 Java 进程占用，后端固定 18080；站点预览 4173。