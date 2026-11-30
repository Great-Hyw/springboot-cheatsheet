# Task Board 全栈示例（Spring Boot 3 + Vue 3）

一个可直接运行的任务看板示例：后端 Spring Boot 3 + JPA + Flyway + JWT（H2 内存库 / MySQL 8 双模式），前端 Vue 3 + Vite，nginx 反代后端 API；附带 `docker-compose.yml` 一键拉起 MySQL 8 + backend + frontend。

> **关于 Docker 的如实说明**：编写本文档的环境**没有安装 Docker**，`docker-compose.yml` **未经实跑**，只做了 YAML 结构、端口、依赖、healthcheck 与变量对应关系的静态校验；本地 H2 等价链路已由 `tools/project-example/verify.mjs` 完成全量接口验收。详见 [docs/PROJECT-DEPLOY-EVIDENCE.md](../../docs/PROJECT-DEPLOY-EVIDENCE.md)。

## 目录结构

```text
examples/task-board/
├── docker-compose.yml          # mysql:8.0 + backend + frontend 三服务
├── .env.example                # compose 环境变量模板（cp 成 .env 使用）
├── README.md
├── backend/                    # Spring Boot 后端（Dockerfile 多阶段构建）
│   ├── Dockerfile
│   ├── pom.xml
│   └── src/
│       ├── main/java/com/example/taskboard/
│       │   ├── TaskBoardApplication.java
│       │   ├── auth/           # 注册 / 登录 / 当前用户（JWT 签发）
│       │   ├── security/       # JwtTokenService
│       │   ├── config/         # SecurityConfig、OpenApiConfig
│       │   ├── task/           # 任务 CRUD / 筛选分页 / 状态机 / 统计
│       │   ├── comment/        # 任务评论
│       │   ├── attachment/     # 附件上传下载删除
│       │   ├── user/           # 用户实体与仓储
│       │   └── common/         # ProblemDetail 异常处理、分页封装
│       ├── main/resources/
│       │   ├── application.yml         # 默认 H2 配置，server.port=18080
│       │   ├── application-mysql.yml   # mysql profile（容器内使用）
│       │   └── db/migration/           # Flyway V1 建表、V2 种子数据
│       └── test/java/com/example/taskboard/   # 6 个测试类，共 42 个测试
└── frontend/                   # Vue 3 + Vite 前端（Dockerfile → nginx:alpine）
    ├── Dockerfile
    ├── nginx.conf              # SPA fallback + /api 反代 backend:8080
    ├── package.json
    ├── vite.config.js          # dev 5175，/api 代理 127.0.0.1:18080
    └── src/                    # views/ 看板·详情·登录，components/ 任务卡片等
tools/project-example/verify.mjs   # 零依赖全栈验收脚本
docs/PROJECT-DEPLOY-EVIDENCE.md    # 本次交付的部署验证证据
```

## 技术栈

| 层 | 技术 | 版本（实测口径） |
| --- | --- | --- |
| 后端语言/构建 | Java + Maven | Java 17（release 17，class major 61）；JDK 25.0.2 Temurin 运行 Maven；Maven 3.9.15 |
| 后端框架 | Spring Boot / Security / Data JPA | Spring Boot 3.5.16；Spring Security 6.5.11 |
| 数据库 | H2（本地）/ MySQL（compose） | H2 2.3.232；MySQL 8.0（镜像 `mysql:8.0`） |
| 迁移/文档 | Flyway / springdoc-openapi | Flyway 11.7.2；springdoc 2.8.13（Swagger UI） |
| 前端 | Vue 3 + Vue Router + Vite | Vue 3.5.46；vue-router 4.6.5；Vite 7.3.8 |
| 前端构建/运行 | Node + npm + nginx | Node 20.19.0；npm 10.8.2；nginx:alpine |
| 验收脚本 | Node 内置模块 | Node ≥ 18，零第三方依赖 |

## 快速开始

### 方式一：本地跑（H2 内存库，无需 Docker / MySQL）

终端 1，启动后端（默认 18080，Flyway 自动建表并写入种子数据）：

```bash
cd examples/task-board/backend
mvn spring-boot:run
# 就绪检查：curl http://127.0.0.1:18080/actuator/health  → {"status":"UP"}
```

终端 2，启动前端（dev server 5175，`/api` 自动代理到 18080）：

```bash
cd examples/task-board/frontend
npm install
npm run dev
# 打开 http://127.0.0.1:5175
```

- 后端端口固定 `18080`（`backend/src/main/resources/application.yml`）。
- H2 为内存库，重启即恢复种子数据（种子：2 个用户 + 6 个任务）。
- H2 控制台（仅开发）：<http://127.0.0.1:18080/h2-console>，JDBC URL `jdbc:h2:mem:taskboard`，用户 `sa`，密码为空。

### 方式二：Docker Compose（MySQL 8 + backend + nginx 前端）

```bash
cd examples/task-board
cp .env.example .env      # 务必修改口令与 APP_JWT_SECRET（≥32 字符）
docker compose up -d --build
```

- 前端：<http://127.0.0.1:18081>（nginx 把 `/api/` 反代到 `backend:8080`，同源无 CORS 问题）
- 后端健康：<http://127.0.0.1:18080/actuator/health>
- 宿主端口可用 `.env` 中 `BACKEND_PORT` / `FRONTEND_PORT` 覆盖；MySQL 只暴露在 compose 内部网络。
- 首次启动 MySQL 初始化约 30–60 秒，backend 通过 `depends_on.condition: service_healthy` 等待其健康。

> ⚠️ 本机没有 Docker，以上 compose 路径**未实跑**，仅通过 YAML 静态校验（脚本与结果见证据文档）。本地等价链路（H2 + 真实 HTTP 断言）已全部通过。

## 默认账号与种子数据

| 用户名 | 密码 | 角色 | 说明 |
| --- | --- | --- | --- |
| `admin` | `Admin@123` | ADMIN | 管理员，可见全部用户任务 |
| `demo` | `Demo@123` | USER | 普通用户，只能访问自己的任务 |

另含 6 个种子任务（admin 与 demo 各 3 个），覆盖 TODO / DOING / DONE 三种状态与过期日期。

## API 一览

统一前缀 `/api`；除标注“公开”外均需 `Authorization: Bearer <token>`。

| 方法 | 路径 | 说明 | 认证 |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | 注册（201，用户名 3–50、密码 8–72 且含字母+数字） | 公开 |
| POST | `/api/auth/login` | 登录，返回 `accessToken`（有效期 7200s） | 公开 |
| GET | `/api/auth/me` | 当前登录用户 | Bearer |
| GET | `/api/tasks` | 任务列表，支持 `status` `priority` `keyword` `page` `size`(1–50) `sort` | Bearer |
| POST | `/api/tasks` | 创建任务（201） | Bearer |
| GET | `/api/tasks/stats` | 统计：total/todo/doing/done/overdue/byPriority | Bearer |
| GET | `/api/tasks/{id}` | 任务详情 | Bearer |
| PUT | `/api/tasks/{id}` | 更新任务（可带 `version` 做乐观锁，冲突 409） | Bearer |
| DELETE | `/api/tasks/{id}` | 删除任务（204） | Bearer |
| PATCH | `/api/tasks/{id}/status` | 状态流转，body `{"status":"DOING"}` | Bearer |
| GET | `/api/tasks/{taskId}/comments` | 评论列表（分页） | Bearer |
| POST | `/api/tasks/{taskId}/comments` | 新增评论（201） | Bearer |
| DELETE | `/api/comments/{id}` | 删除评论（作者或 ADMIN，204） | Bearer |
| POST | `/api/tasks/{taskId}/attachments` | 上传附件（multipart 字段 `file`，≤5MB，201） | Bearer |
| GET | `/api/tasks/{taskId}/attachments` | 附件列表 | Bearer |
| GET | `/api/attachments/{id}/content` | 下载附件（`Content-Disposition`，支持中文名） | Bearer |
| DELETE | `/api/attachments/{id}` | 删除附件（上传者或 ADMIN，204） | Bearer |
| GET | `/actuator/health` | 健康检查 | 公开 |
| GET | `/swagger-ui.html` | Swagger UI（OpenAPI JSON 在 `/v3/api-docs`） | 公开 |

约定：

- 错误统一为 `application/problem+json`（RFC 7807 `ProblemDetail`）：`status` + 英文 `title` + 中文 `detail`；参数校验失败时 `detail` 为“请求参数校验失败”，并附 `errors: {字段: 原因}`。
- 状态机单向规则：`TODO → DOING`、`DOING → TODO/DONE`、`DONE → DOING`；跨级如 `TODO → DONE` 返回 **409**，`detail` 为 `非法状态流转: TODO → DONE`。
- 任务/评论/附件的越权访问返回 403，不存在返回 404，均带 ProblemDetail。

## 测试与验证

后端单元/集成测试（42 个，6 个测试类）：

```bash
cd examples/task-board/backend
mvn test
```

全栈验收脚本（零第三方依赖，自动构建、启动 jar、跑 40+ 条 HTTP 断言、检查前端产物与 compose 静态结构）：

```bash
# 在仓库根目录执行
node tools/project-example/verify.mjs
node tools/project-example/verify.mjs --skip-tests    # 跳过 Maven 测试，只打包
node tools/project-example/verify.mjs --skip-build    # 复用已有 jar
node tools/project-example/verify.mjs --port 18090    # 换端口（默认 18080，端口需空闲）
```

脚本结束会停掉自己启动的后端进程；Windows 下占用端口的旧进程会打印 PID 及 `taskkill` 命令。

前端构建：

```bash
cd examples/task-board/frontend
npm run build      # 产物在 dist/，verify.mjs 会检查 dist/index.html
```

### 本次实测结果（详见证据文档）

- `mvn clean package`：BUILD SUCCESS，42 个测试全部通过，产出 `backend/target/task-board-1.0.0.jar`（69,692,449 字节）。
- `node tools/project-example/verify.mjs`：**PASS 47 / FAIL 0 / SKIP 1**，退出码 0；SKIP 为 `docker compose config`（本机无 Docker）。
- compose 静态校验：15 条断言全部通过（三服务、`mysql:8.0`、端口 `${BACKEND_PORT:-18080}:8080` / `${FRONTEND_PORT:-18081}:80`、`service_healthy` 依赖、双 healthcheck、卷、`.env` 变量一一对应）。

## 故障排查（FAQ）

| 现象 | 原因 / 处理 |
| --- | --- |
| 18080 端口被占用，verify 报端口占用 | 旧后端进程未退出。脚本会打印 PID：Windows `taskkill //PID <pid> //F`，Git Bash `kill <pid>`；或改用 `--port 18090`。 |
| `mvn clean` 报“无法删除 target” | jar 正被运行中的 java 进程占用（Windows）。先停掉 18080 的 java 进程再构建。 |
| 前端页面能开但接口 404 | 后端未启动或不在 18080；vite 代理固定指向 `http://127.0.0.1:18080`。 |
| 浏览器控制台 CORS 报错 | 默认只允许 `http://localhost:5175` 与 `http://127.0.0.1:5175`；用其他端口起 dev 时，以 `APP_CORS_ORIGINS=http://localhost:<port>` 重启后端。 |
| compose 卡在 mysql 不健康 | 首次初始化需 30–60s；`docker compose logs mysql` 查看；`.env` 缺失变量会导致 compose 解析失败。 |
| 附件上传 400/413 | 限制为单文件 5MB（multipart），nginx 侧 6MB，后端双保险返回 400“文件大小超过 5MB 限制”。 |
| 重启后数据消失 | 本地默认 H2 内存库；需要持久化请用 mysql profile / compose。 |
| 中文附件名下载乱码 | 后端按 RFC 5987 输出 `filename*=UTF-8''...`；用支持该头部的客户端（浏览器/curl -OJ）保存。 |