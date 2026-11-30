# task-board 全栈示例工程验证证据（PROJECT-EVIDENCE · v2）

- 工程目录：`examples/task-board/`（`backend/` + `frontend/` + `docker-compose.yml` + `.env.example` + `README.md`）
- 契约来源：`docs/PROJECT-SPEC.md`（v2 全栈契约）
- 记录时间：2026-11-30（Asia/Shanghai）
- 结论：**构建、测试与本地实跑全部通过**——后端 `mvn clean test` 42/42 全绿；H2 与 MySQL 8.0.46 两套环境各 66 项 curl 断言 0 FAIL；`node tools/project-example/verify.mjs` 47 PASS / 0 FAIL / 1 SKIP、退出码 0；前端 `npm run build` 成功且真实 Chrome UI E2E 21/21；compose 配置静态校验 15/15（本机无 Docker，`docker compose up` 未实跑，已如实标注）。

> 本文件是**汇总入口**，只写汇总数字与复现方式；每个数字都能在下面对应的证据文档里找到真实命令与原始输出：
>
> - 后端：[`docs/PROJECT-BACKEND-EVIDENCE.md`](PROJECT-BACKEND-EVIDENCE.md)（测试矩阵、jar、H2/MySQL curl 矩阵、偏差与未验证项）
> - 前端：[`docs/PROJECT-FRONTEND-EVIDENCE.md`](PROJECT-FRONTEND-EVIDENCE.md)（依赖版本、页面/路由清单、build 输出、浏览器 E2E）
> - 部署：[`docs/PROJECT-DEPLOY-EVIDENCE.md`](PROJECT-DEPLOY-EVIDENCE.md)（compose/env/verify 实测、静态校验、Docker 缺失说明）
>
> 所有命令都在本机真实执行过；未执行项（Docker 镜像构建/容器启动、JRE 17 实际启动、并发压测）在各文档「未验证项」里明确列出，正文不作「已验证」表述。

---

## 1. 版本口径（实跑）

| 组件 | 版本 / 说明 |
| --- | --- |
| Spring Boot | 3.5.16（parent） |
| Spring Framework / Security | 6.2.19 / 6.5.11 |
| Java 编译目标 | 17（`maven.compiler.release=17`，class major 61） |
| 运行时 JDK | Temurin 25.0.2（本机唯一 JDK；未在真实 JRE 17 启动） |
| Maven | 3.9.15 |
| Node.js / npm | 20.19.0 / 10.8.2 |
| 前端 | vue 3.5.46、vue-router 4.6.5、vite 7.3.8、@vitejs/plugin-vue 6.0.11（无 UI 库） |
| 数据库 | H2 2.3.232（内存，默认 profile）；MySQL 8.0.46（`127.0.0.1:3307`，mysql profile） |
| 迁移/文档 | Flyway 11.7.2、springdoc 2.8.13 |
| 容器 | 本机无 Docker，仅交付 Dockerfile 与 compose 文件 |

## 2. 工程拓扑

```text
examples/task-board/
├── backend/            Spring Boot 3.5.16（Java 17）：Security + JWT、Flyway、四域 API、42 个测试
├── frontend/           Vue 3 + Vite：登录/看板/详情/评论/附件，纯手写 CSS
├── docker-compose.yml  mysql:8.0 + backend + frontend 三服务（含 healthcheck / 卷 / .env 变量）
├── .env.example        复制为 .env 后 compose 使用（9 个变量一一对应）
└── README.md           目录树、两种跑法、账号、端口、API 一览、排障
```

请求链路：浏览器 →（开发）Vite 5175 代理 /api → backend 18080；生产 → nginx 静态资源 + `/api` 反代 `backend:8080` → MySQL 8.0。

## 3. 验证结果汇总（真实执行）

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 后端测试 | `cd backend && mvn clean test` | `Tests run: 42, Failures: 0, Errors: 0, Skipped: 0`，BUILD SUCCESS（6 个测试类，SPEC 要求 ≥22） |
| 可执行 jar | `mvn -DskipTests package` | `target/task-board-1.0.0.jar` = 69,692,449 字节，manifest `Spring-Boot-Version: 3.5.16`、`Start-Class: TaskBoardApplication` |
| H2 实跑 | `java -jar ...`（18080）+ `bash scripts/curl-matrix.sh` | 66 项断言 66 PASS / 0 FAIL（认证、四域 CRUD、筛选分页、状态机 409、ProblemDetail、上传下载字节一致、403/404） |
| MySQL 实跑 | `--spring.profiles.active=mysql`（3307/taskboard）+ 同一矩阵 | Flyway V1+V2 迁移成功，66/66 PASS；库内 5 表、种子账号可登录；磁盘文件随删除级联清理 |
| 一键验收 | `node tools/project-example/verify.mjs` | **47 PASS / 0 FAIL / 1 SKIP（无 Docker 跳过 compose config）**，退出码 0，耗时 54.7s，自动停掉自己启动的 jar |
| 前端构建 | `cd frontend && npm ci && npm run build` | 成功：dist/index.html 0.56 kB、CSS 21.23 kB、JS 140.44 kB（gzip 52.01 kB），1.5s 左右 |
| 前端 E2E | 真实 Chrome（headless CDP） | 21/21 PASS：登录 → 看板三列/统计 → 新建 → 开始 → 详情编辑 → 评论增删 → 附件上传/下载/删除 → 完成 → 移动宽度 → 401 跳登录 |
| compose 静态校验 | 零依赖 YAML 解析脚本 | 15/15 PASS：三服务、镜像、端口映射、healthcheck、卷、9 个 `${VAR}` 与 `.env.example` 一一对应 |
| Docker 实跑 | `docker compose up -d --build` | **未执行**（本机无 Docker）；仅在 README/证据中声明，不宣称已验证 |

## 4. 复现命令

```bash
# 后端测试（H2）
cd examples/task-board/backend
mvn clean test

# 一键验收：构建 → 启动 jar（18080，H2）→ 47 条 HTTP 断言 → 停止
cd ../..
node tools/project-example/verify.mjs

# 只跑前端
cd examples/task-board/frontend
npm ci
npm run build

# 本机无 Docker 时的完整 compose 流程（未实跑，供有 Docker 的环境复现）
cd examples/task-board
cp .env.example .env
docker compose up -d --build
```

## 5. 已知限制与未验证项（如实声明）

1. **本机无 Docker**：`docker compose up`、镜像构建、nginx 反代与 MySQL 容器链路均未实跑；compose 只做了 YAML 结构与变量静态校验，MySQL 等价性由 backend 的 3307 实跑证据支撑。
2. **运行时 JDK 为 25**：编译目标 17（class major 61）已在 jar 上核对，但没有真实 JRE 17 进程启动记录；Boot 3.5 最低要求 Java 17。
3. **未做并发/压力测试**：只验证功能与错误分支。
4. Windows 下服务运行时会锁定 jar，导致同目录 `mvn clean` 删除失败；复跑测试请先停进程，或使用 `mvn test`（非 clean）。
5. `AttachmentResponse` 暂无 `uploader` 字段（SPEC 未列）：前端对普通用户也显示删除入口，越权由后端 403 兜底；作为已知契约缺口记录在此。

## 6. 反「瞎写」核对方式

- 文章里的类名、方法签名、接口路径、状态码、配置项、文件路径，均以 `examples/task-board/` 真实源码为准；`scripts/check-project-draft.mjs` 会核对行内引用路径存在性，并对代码围栏与源码做逐字比对（不一致给 warning，QA 再人工抽查）。
- 本文件的每个数字都来自真实命令输出；对应原始日志/摘录在 `docs/PROJECT-BACKEND-EVIDENCE.md`、`docs/PROJECT-FRONTEND-EVIDENCE.md`、`docs/PROJECT-DEPLOY-EVIDENCE.md`。