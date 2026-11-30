# 部署与验证证据（task-13：docker-compose / .env.example / README / verify.mjs）

## 0. 结论（TL;DR）

| 项目 | 结果 |
| --- | --- |
| `node tools/project-example/verify.mjs`（完整构建 + 启动 jar + HTTP 断言） | **exit 0**；**PASS 47 / FAIL 0 / SKIP 1**；总耗时 **54.7s** |
| `mvn clean package`（含 42 个测试） | **BUILD SUCCESS**；`Tests run: 42, Failures: 0, Errors: 0, Skipped: 0`；构建 39.6s |
| 后端 jar | `examples/task-board/backend/target/task-board-1.0.0.jar`，**69,692,449 字节** |
| 前端生产构建（复跑） | `vite build` 成功，**958ms**；`dist/index.html` 0.56 kB + `assets/index-RVX00mWk.css` 21.23 kB + `assets/index-COjmt-c2.js` 140.44 kB |
| compose 静态结构校验（零依赖 YAML 解析） | **PASS 15 / FAIL 0**，三服务/端口/依赖/healthcheck/卷/变量对应全部符合 SPEC §5 |
| `docker compose config` | **SKIP：本机未安装 Docker**，compose **未实跑**（如实声明） |

> 本环境（D:\windowsisland）**没有安装 Docker**，因此 `docker-compose.yml` 属于静态交付：做了 YAML 结构解析与变量/端口/依赖核对，**没有执行过 `docker compose up`**。本地等价链路（H2 + 真实 HTTP 全链路断言）已由 `verify.mjs` 全量验证。下文第 6 节列出未实跑项与替代验证。

## 1. 时间、环境与命令

- 执行时间：**2026-11-30 09:43–09:49（本地，Asia/Shanghai，UTC+8）**；verify 日志内时间戳为 UTC `2026-11-30T01:47:48.393Z`（= 本地 09:47:48）。
- 工作目录：`D:\windowsisland\springboot-cheatsheet`（Git Bash：`/d/windowsisland/springboot-cheatsheet`）。
- 平台：`win32/x64`（Git for Windows / MSYS）。
- 工具链（verify.mjs 第 0 节实测打印）：

```text
node v20.19.0 | npm 10.8.2 | "25.0.2" 2026-01-20 LTS | Apache Maven 3.9.15 (98b2cdbfdb5f1ac8781f537ea9acccaed7922349)
docker 未安装
platform=win32/x64 cwd=D:\windowsisland\springboot-cheatsheet
```

- 执行命令：

```bash
# 1) 全栈验收（完整：mvn clean package → 启动 jar → 47 条 HTTP/静态断言 → 停进程）
node tools/project-example/verify.mjs

# 2) compose 静态结构校验（临时脚本，零依赖，位于 gitignore 的 tmp/ 下，不入库）
node tmp/check-compose.mjs

# 3) 前端生产构建复跑
cd examples/task-board/frontend && npm run build
```

## 2. 交付物清单

| 文件 | 大小 | 说明 |
| --- | --- | --- |
| `examples/task-board/docker-compose.yml` | 2,305 B / 72 行 | mysql:8.0 + backend + frontend 三服务 |
| `examples/task-board/.env.example` | 739 B / 9 个变量 | compose 环境变量模板，含 `cp .env.example .env` 提示 |
| `examples/task-board/README.md` | 10,496 B | 全栈 README（两种跑法、API 一览、验证与排障） |
| `tools/project-example/verify.mjs` | 57,614 B | 零第三方依赖全栈验收脚本（仅 `node:` 内置模块） |
| `docs/PROJECT-DEPLOY-EVIDENCE.md` | 本文件 | 部署验证证据 |

`verify.mjs` 的 import 仅为：`node:child_process`、`node:fs`（第 27–35 行的多行 import）、`node:path`、`node:process`、`node:timers/promises`、`node:url` —— 无任何 npm 依赖。

## 3. compose 静态校验（本机无 Docker，未实跑）

### 3.1 方法

使用临时零依赖脚本 `tmp/check-compose.mjs`：自带最小 YAML 子集解析器（block map/seq、flow seq、单双引号标量、YAML 双引号转义），完整解析 `docker-compose.yml`（共 72 行，全部被消费，无剩余行），再按 SPEC §5 对结构做 15 条断言；同时解析 `.env.example` 做变量对应核对。脚本位于 `tmp/`（仓库 gitignore 内），仅用于本次校验，不作为交付物。

### 3.2 结果

```text
PASS  docker-compose.yml 可被 YAML 子集解析器完整解析 — 3 个服务，72 行
PASS  服务集合 = {mysql, backend, frontend}
PASS  mysql: image mysql:8.0 + 环境变量全部来自 .env — mysql:8.0，env 4 项，volume mysql-data:/var/lib/mysql
PASS  mysql healthcheck 使用 mysqladmin ping 且密码转义 $$ — interval=10s retries=12
PASS  backend: build ./backend + mysql profile + 容器内 8080 — ./backend，SPRING_PROFILES_ACTIVE=mysql，SERVER_PORT=8080
PASS  backend: JDBC 指向 mysql:3306 + 凭据来自 .env — jdbc:mysql://mysql:3306/${MYSQL_DATABASE:-taskboard}?...allowPublicKeyRetrieval=true
PASS  backend: depends_on mysql condition=service_healthy — mysql: service_healthy
PASS  backend: 端口 ${BACKEND_PORT:-18080}:8080 + attachments 卷 + healthcheck — 15s 间隔，脚本 126 字符
PASS  frontend: build ./frontend + 端口 ${FRONTEND_PORT:-18081}:80 + depends_on backend
PASS  三服务都声明 restart: unless-stopped
PASS  顶层 volumes 声明 mysql-data 与 attachments
PASS  顶层 networks 声明 taskboard bridge
PASS  .env.example：7 个必需变量 + JWT 密钥 ≥32 字符 — 9 个变量，JWT 密钥 48 字符
PASS  compose 中所有 ${VAR} 占位符都在 .env.example 有定义 — APP_CORS_ORIGINS, APP_JWT_SECRET, APP_JWT_TTL_SECONDS, BACKEND_PORT, FRONTEND_PORT, MYSQL_DATABASE, MYSQL_PASSWORD, MYSQL_ROOT_PASSWORD, MYSQL_USER
PASS  宿主端口只映射 backend/frontend，MySQL 不暴露 — mysql 仅容器网络内 3306；backend 18080；frontend 18081

YAML 解析：成功（完整消费 72 行）
静态断言：PASS 15 / FAIL 0
EXIT=0
```

### 3.3 结构要点（与 backend/frontend 已冻结实现一致）

- **mysql**：`image: "mysql:8.0"`，`MYSQL_ROOT_PASSWORD`/`MYSQL_DATABASE`/`MYSQL_USER`/`MYSQL_PASSWORD` 全部来自 `.env`，`TZ=Asia/Shanghai`；数据卷 `mysql-data:/var/lib/mysql`；healthcheck 为 `mysqladmin ping`（`$$MYSQL_ROOT_PASSWORD` 交给容器内 shell 展开）；**不向宿主暴露 3306**。
- **backend**：`build.context: ./backend`；`SPRING_PROFILES_ACTIVE=mysql`；`SERVER_PORT=8080`（与 `backend/Dockerfile` 中 `ENV SERVER_PORT=8080` 一致）；`SPRING_DATASOURCE_URL=jdbc:mysql://mysql:3306/${MYSQL_DATABASE:-taskboard}?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=Asia/Shanghai&characterEncoding=utf8`；用户名/密码取 `MYSQL_USER`/`MYSQL_PASSWORD`；`APP_JWT_SECRET`、`APP_JWT_TTL_SECONDS`、`APP_CORS_ORIGINS`、`APP_STORAGE_DIR=/app/uploads`；`depends_on: mysql: {condition: service_healthy}`；宿主端口 `"${BACKEND_PORT:-18080}:8080"`；附件卷 `attachments:/app/uploads`；healthcheck 用镜像内 `bash` 的 `/dev/tcp/127.0.0.1/8080` 发 `GET /actuator/health` 并 `grep '"status":"UP"'`（不依赖 wget/curl，eclipse-temurin:17-jre 基础镜像均可用）。
- **frontend**：`build.context: ./frontend`；宿主端口 `"${FRONTEND_PORT:-18081}:80"`；`depends_on: [backend]`；镜像内 nginx 把 `/api/` 反代到 `backend:8080`（同源，避免 CORS）。
- 三服务 `restart: unless-stopped`；顶层 `volumes: mysql-data / attachments`，`networks: taskboard (bridge)`。

### 3.4 `.env.example` 变量表（与 compose 一一对应）

| 变量 | 示例值 | 消费方 |
| --- | --- | --- |
| `MYSQL_ROOT_PASSWORD` | `taskboard-root-change-me` | mysql 容器 root 密码 |
| `MYSQL_DATABASE` | `taskboard` | mysql 初始化库名；backend JDBC URL |
| `MYSQL_USER` | `taskboard` | mysql 业务账号；backend 数据源用户名 |
| `MYSQL_PASSWORD` | `taskboard-change-me` | mysql 业务账号密码；backend 数据源密码 |
| `APP_JWT_SECRET` | `taskboard-dev-secret-please-change-me-0123456789`（48 字符） | backend JWT HS256 密钥（≥32 字符） |
| `APP_JWT_TTL_SECONDS` | `7200` | backend token 有效期（relaxed binding → `app.jwt.ttl-seconds`） |
| `APP_CORS_ORIGINS` | `http://localhost:18081,http://127.0.0.1:18081` | backend CORS 白名单（compose 前端端口） |
| `BACKEND_PORT` | `18080` | backend 宿主端口映射 |
| `FRONTEND_PORT` | `18081` | frontend 宿主端口映射 |

文件首行注释给出 `cp .env.example .env` 的使用方式，并提示 `.env` 含真实口令、不要提交（注：仓库 `.gitignore` 目前未忽略 `.env`，故文档只写“不要提交”，未声称已忽略）。

## 4. 本地等价链路验收（verify.mjs 实测）

### 4.1 执行记录

- 命令：`node tools/project-example/verify.mjs`（默认端口 18080；运行前已停掉 backend-builder 遗留的 jar 进程 PID 15352，脚本第 0 节确认端口空闲）。
- 结束：**exit code 0**，`耗时：54.7s`，`断言：PASS 47 / FAIL 0 / SKIP 1`，`结果：全部通过`。
- 关键输出摘录（原始日志）：

```text
Task Board 全栈验收（verify.mjs）
时间：2026-11-30T01:47:48.393Z
仓库：D:\windowsisland\springboot-cheatsheet
后端：http://127.0.0.1:18080（H2 内存库，不依赖 MySQL / Docker）

PASS  运行环境（node / java / mvn / docker） — node v20.19.0 / "25.0.2" ... / Apache Maven 3.9.15 ... / docker 未安装（2.1s）
PASS  端口 18080 空闲（没有残留的 jar 进程）
PASS  mvn clean package（含单元测试） — BUILD SUCCESS，测试 42 个全部通过（跳过 0，39.6s）
PASS  构建产物 jar 存在且体积正常 — examples\task-board\backend\target\task-board-1.0.0.jar（69,692,449 字节）
...
PASS  frontend/dist/index.html 存在且引用构建资源 — examples\task-board\frontend\dist\index.html（0.5 kB），assets 2 个文件
SKIP  docker compose config 校验 — skipped: docker not installed（本机无 Docker，compose 未实跑）
> 停止后端进程 PID 32784
耗时：54.7s
断言：PASS 47 / FAIL 0 / SKIP 1
结果：全部通过（exit 0）
```

### 4.2 断言分布（按脚本 section）

| section | PASS 数 | 覆盖内容 |
| --- | --- | --- |
| 0. 运行环境与前置检查 | 2 | 工具链版本、18080 空闲 |
| 1. 后端构建 | 2 | `mvn clean package`、42 测试全绿、jar 体积 |
| 2. 启动后端（H2） | 1 | jar 启动并轮询 `/actuator/health` 到 UP |
| 3. 公开端点与 ProblemDetail 边界 | 6 | health UP、info 需认证、OpenAPI、Swagger UI、未认证 GET/POST 401 |
| 4. 认证 | 7 | admin/demo 登录、错误密码 401、注册 201、重复注册 409、弱密码 400+errors、新用户登录与 `/api/auth/me` |
| 5. 任务 CRUD、筛选分页与校验 | 13 | 创建/详情/更新/乐观锁 409、空 title/非法枚举/坏 JSON/非法 sort/size 越界/类型不匹配 400+ProblemDetail、列表筛选分页、删除 |
| 6. 状态机与统计 | 5 | `TODO→DONE` 409、合法流转链、`/stats` 普通用户与 ADMIN 口径 |
| 7. 权限隔离与 404 | 3 | demo 访问他人任务 403、admin 可见全部、不存在任务 404 |
| 8. 评论 | 2 | 增/列表/删、非作者 403、重复删除 404 |
| 9. 附件 | 2 | multipart 上传/列表/下载字节一致/删除、>5MB 400 |
| 10. 删除任务 | 1 | 204 → 404 → stats 收敛 → 重复删除 404 |
| 11. 前端构建产物 | 1 | `frontend/dist/index.html` 存在且引用 `assets/*` |
| 12. 部署文件静态检查 | 2（+1 SKIP） | compose 三服务/端口/依赖/healthcheck 结构；`.env.example` 与占位符对应；docker 缺失 → SKIP |
| **合计** | **47** | FAIL 0，SKIP 1 |

### 4.3 首次运行与修正说明（如实记录）

首次执行（09:47）为 `PASS 44 / FAIL 3 / SKIP 1`，3 条 FAIL 全部是**验收脚本的断言写错**，不是后端缺陷：`GlobalExceptionHandler` 对参数校验失败返回的 ProblemDetail 中，`title` 是英文 reason phrase `"Bad Request"`，中文“请求参数校验失败”位于 `detail`；脚本原先断言 `title` 等于中文。已把 3 处断言改为 `title: "Bad Request"` + `detailIncludes: "请求参数校验失败"`（弱密码、空 title、size=51），**未改动 backend/ 任何代码**，复跑即 47/0/1、exit 0。

## 5. 前端构建产物复跑

```text
> task-board-frontend@1.0.0 build
> vite build

vite v7.3.8 building client environment for production...
✓ 37 modules transformed.
dist/index.html                   0.56 kB │ gzip:  0.37 kB
dist/assets/index-RVX00mWk.css   21.23 kB │ gzip:  5.17 kB
dist/assets/index-COjmt-c2.js   140.44 kB │ gzip: 52.01 kB
✓ built in 958ms
EXIT=0
```

复跑产物与 frontend-builder 交付时的文件名/体积完全一致（`index-RVX00mWk.css` 21.23 kB、`index-COjmt-c2.js` 140.44 kB），说明 dist 与源码一致、可复现。

## 6. 未实跑项与替代验证（重要）

| 未实跑项 | 原因 | 已做的替代验证 |
| --- | --- | --- |
| `docker compose up -d --build` / `docker compose config` | 本机**没有 Docker**（`docker` 命令不存在，verify 打印 `skipped: docker not installed`） | 零依赖 YAML 解析 + 15 条结构断言（第 3 节）；compose 变量与 `.env.example` 对应核对；各服务 build context、端口、profile、healthcheck、卷与 Dockerfile/nginx.conf/application-mysql.yml 逐一比对 |
| MySQL 8 容器链路（compose 下的真实数据库） | 同上（无 Docker）；本机另有临时 MySQL 8.0.46 @ 127.0.0.1:3307，但本轮验收按 SPEC §6 使用 H2 | backend-builder 已用该 MySQL 8.0.46 完成 **66 项 curl 断言 66 PASS / 0 FAIL**（见 `docs/PROJECT-BACKEND-EVIDENCE.md`）；`application-mysql.yml` 的 `SPRING_DATASOURCE_*` 覆盖点已在 compose 中按同名变量注入 |
| nginx 容器反代 | 无 Docker，无法起 `frontend` 容器 | 静态核对 `frontend/nginx.conf`：`location /api/ { proxy_pass http://backend:8080; }`、SPA `try_files`、`client_max_body_size 6m`；前端 dev 5175 的真实联调已由 frontend-builder 完成（34/34 API + 21/21 Chrome UI，见 `docs/PROJECT-FRONTEND-EVIDENCE.md`） |
| backend 容器内 healthcheck 实跑 | 无 Docker | 依据 `backend/Dockerfile` 运行阶段为 Ubuntu 系 `eclipse-temurin:17-jre`（有 `bash`、`grep`），选用 `bash /dev/tcp` 方案；脚本已在本地 Git Bash 同构验证过对应逻辑（verify.mjs 用 HTTP 轮询 health） |

## 7. 端口、账号与版本口径

| 项 | 本地（H2） | Docker Compose |
| --- | --- | --- |
| 后端 | `http://127.0.0.1:18080`（固定，`application.yml`） | 宿主 `${BACKEND_PORT:-18080}` → 容器 8080 |
| 前端 | dev `http://127.0.0.1:5175`；preview 5176 | 宿主 `${FRONTEND_PORT:-18081}` → 容器 80 |
| 数据库 | H2 内存库（重启重置） | MySQL 8.0 容器 + `mysql-data` 卷 |
| 默认账号 | `admin/Admin@123`（ADMIN）、`demo/Demo@123`（USER） | 同左（Flyway V2 种子） |

版本口径：Spring Boot 3.5.16；Java release 17（运行 Maven 的 JDK 为 Temurin 25.0.2）；Maven 3.9.15；H2 2.3.232；Flyway 11.7.2；springdoc 2.8.13；Vue 3.5.46；vue-router 4.6.5；Vite 7.3.8；Node 20.19.0 / npm 10.8.2；`mysql:8.0` 镜像；前端运行镜像 `nginx:alpine`。

## 8. 复现与清理

```bash
cd /d/windowsisland/springboot-cheatsheet

# 全栈验收（会构建、启动 18080、跑 47 条断言、最后自动停进程）
node tools/project-example/verify.mjs

# 可选参数
node tools/project-example/verify.mjs --skip-tests   # 跳过 Maven 测试
node tools/project-example/verify.mjs --skip-build   # 复用已有 jar
node tools/project-example/verify.mjs --port 18090   # 换端口

# compose 静态结构校验（临时脚本，未入库）
node tmp/check-compose.mjs
```

清理：verify.mjs 结束时自动 `taskkill /PID <pid> /T /F` 停止自己启动的 Java 进程，并删除 `backend/target/verify-uploads` 临时附件目录、释放 `tmp/verify.lock`。本次实测结束后 18080 已释放（`> 停止后端进程 PID 32784`）。

## 9. 遗留项与风险

1. **Docker 实跑缺失**：compose 未在本机验证过容器启动、MySQL 初始化、服务健康依赖与 nginx 反代的端到端行为；建议在有 Docker 的环境执行 `cp .env.example .env && docker compose up -d --build` 后复核 `/actuator/health` 与前端 18081 页面。
2. **backend 容器 healthcheck 依赖镜像内 `bash`**：当前基于 `eclipse-temurin:17-jre`（Ubuntu）成立；若后续换 alpine 基础镜像需同步调整 healthcheck。
3. **`.env` 未被 `.gitignore` 忽略**：README/.env.example 已提示不要提交；是否需要加入 `.gitignore` 由仓库策略决定（本次未改 `.gitignore`）。
4. **前端 preview 5176 跨域**：默认 CORS 只允许 5175，属既有已知缺口，不在 task-13 范围；compose 下走同源 nginx 不受影响。
---

## 附：compose 静态校验脚本已入库（2026-11-30）

原先的临时静态校验脚本位于 `tmp/check-compose.mjs`（tmp/ 不入库，不可复跑）；QA v2 指出后已整理为 `tools/project-example/check-compose.mjs`（零依赖，覆盖三服务、镜像、端口映射、service_healthy、healthcheck、卷与 .env 变量对应），复跑结果 **PASS 15 / FAIL 0**，命令：

```bash
node tools/project-example/check-compose.mjs
```
