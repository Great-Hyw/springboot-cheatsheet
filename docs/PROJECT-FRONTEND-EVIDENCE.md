# 任务看板前端证据（examples/task-board/frontend）

> 记录人：frontend-builder ｜ 依据：`docs/PROJECT-SPEC.md` §3.3、§3.4、§4 ｜ 状态：构建、静态渲染、真实后端 API 联调（34/34）与真实 Chrome UI 端到端（21/21）均已完成，详见 §5–§7。

## 1. 技术栈与依赖版本（实测）

| 项 | 值 | 说明 |
| --- | --- | --- |
| Node.js | v20.19.0 | 本机实测 |
| npm | 10.8.2 | 本机实测 |
| vue | 3.5.46 | 运行时依赖，唯一 UI 框架 |
| vue-router | 4.6.5 | 运行时依赖，HTML5 history 模式 |
| vite | 7.3.8 | 构建工具 |
| @vitejs/plugin-vue | 6.0.11 | 仅 devDependency |

- 运行时依赖只有 `vue`、`vue-router`；**未引入任何 UI 组件库**，全部样式为手写 CSS（`src/styles.css`，约 1.6k 行，含设计变量、深色主题与响应式断点）。
- `npm install` 结果：新增 37 个包，无 npm audit 阻断（`audited 38 packages`）。

## 2. 文件清单

```
examples/task-board/frontend/
├── .dockerignore
├── .gitignore
├── Dockerfile              # node:20-alpine 构建 → nginx:alpine 托管
├── index.html
├── nginx.conf              # SPA fallback + /api 反代 backend:8080
├── package.json
├── package-lock.json
├── vite.config.js          # dev 5175 / preview 5176，/api → 127.0.0.1:18080
└── src/
    ├── main.js             # 挂载 app，注入 api 的 401 跳转回调
    ├── App.vue             # 登录后显示 AppHeader，<RouterView/>
    ├── router.js           # 路由表 + 登录守卫 + 标题
    ├── api.js              # 统一 fetch 封装：Bearer/ProblemDetail/401/blob 下载
    ├── auth.js             # localStorage 会话管理
    ├── styles.css          # 手写 CSS（无 UI 库）
    ├── components/
    │   ├── AppHeader.vue        # 品牌、看板导航、当前用户/角色、退出
    │   ├── TaskColumn.vue       # 单列看板 + 状态按钮 + 空/骨架/超期样式
    │   ├── TaskFormModal.vue    # 新建任务弹窗（Esc 关闭、锁滚动、校验）
    │   ├── CommentSection.vue   # 评论分页加载/新增/删除
    │   └── AttachmentSection.vue# 附件上传（multipart）/下载/删除
    └── views/
        ├── LoginView.vue        # /login：登录/注册双 tab + 演示账号快填
        ├── BoardView.vue        # /：统计卡 + 三列看板 + 筛选 + 新建
        ├── TaskDetailView.vue   # /tasks/:id：编辑、状态、评论、附件
        └── NotFoundView.vue     # 404
```

## 3. 路由与页面清单

| 路径 | 页面 | 路由守卫 | 覆盖的 SPEC §4 要求 |
| --- | --- | --- | --- |
| `/login` | 登录 + 注册（双 tab 切换） | `guestOnly`：已登录访问自动回 `/` | 登录/注册 |
| `/` | 看板：统计卡（total/todo/doing/done/overdue）+ 三列（待办/进行中/已完成）+ 关键字/优先级筛选 + 新建任务弹窗 | `requiresAuth` | 三列看板、统计卡、筛选、新建弹窗、状态按钮 |
| `/tasks/:id` | 任务详情：字段编辑、状态按钮、评论列表/新增/删除、附件上传/下载/删除 | `requiresAuth` | 任务详情四类交互 |
| `/:pathMatch(.*)*` | 404 页面 | 无（未登录也可看到） | 404 |

- 未登录访问受保护路由：`router.beforeEach` 重定向到 `/login?redirect=<原完整路径>`；登录成功后回跳 `redirect`。
- `afterEach` 设置 `document.title`；浏览器前进/后退、刷新 SPA 子路由均由 history 模式 + 生产 nginx `try_files` 兜底。
- `/` 的看板数据：后端 `size` 上限 50（SPEC §3.3），前端对三列各自发起 `GET /api/tasks?status=...&size=50` 并行请求；若某列返回 `totalElements` 超过本页条数，在该列底部提示“已显示前 N 条”。

## 4. 关键实现说明

### 4.1 `api.js`（统一请求层）
- 统一拼接 `BASE_URL = '/api'`，自动带 `Authorization: Bearer <token>`。
- 401 统一处理：`clearSession()` 清 token/user，并跳转 `/login`（避免登录/注册接口自身的 401 触发跳转）；通过 `setUnauthorizedHandler` 由 `main.js` 注入路由跳转，避免 `api.js ↔ router.js` 循环依赖。
- `ApiError` 承载 HTTP 状态与 ProblemDetail：优先展示 `detail`；表单校验错误展示 `errors`（字段名: 消息）；网络异常给出中文提示“网络异常，请确认后端已启动”。
- `204 No Content` 返回 `null`；multipart 上传不手动设置 `Content-Type`。
- 附件下载通过 `fetch` 带 token 取 blob，再用 object URL 触发下载（`<a>` 直链无法携带 Bearer）。
- 封装分组：`authApi`（register/login/me）、`taskApi`（list/get/create/update/updateStatus/delete/stats）、`commentApi`、`attachmentApi`。

### 4.2 `auth.js`（会话）
- localStorage 键：`taskboard.token`、`taskboard.user`。
- 方法：`getToken`、`getUser`、`saveSession`、`clearSession`、`isLoggedIn`、`isAdmin`。
- 401 或手工退出都走 `clearSession()`，页面刷新后登录态从 localStorage 恢复。

### 4.3 状态机与按钮
- 卡片/详情页状态按钮严格按 SPEC：`TODO→DOING`（开始）、`DOING→DONE`（完成）、`DOING→TODO`（退回）、`DONE→DOING`（退回）；`TODO→DONE` 等非法流转不提供按钮，后端 409 时展示 ProblemDetail `detail`。
- 状态切换用 `PATCH /api/tasks/{id}/status`，请求期间对应卡片按钮 `busy` 禁用；成功后刷新该任务所在列与统计卡。

### 4.4 其他交互与状态
- 初始加载：骨架屏（shimmer）；空列：空态文案；接口失败：错误横幅 + “重试”。
- 新建任务弹窗：标题必填且 ≤120（与后端 `TaskCreateRequest` 一致）；描述 ≤2000、优先级、截止日；提交期间按钮 busy。
- 详情页编辑：`PUT /api/tasks/{id}`；读取时若任务带 `version` 则一并提交（后端乐观锁不匹配返回 409，前端展示 detail 并提示刷新）。
- 注册：`POST /api/auth/register`（201，返回 UserResponse）成功后自动用同一账号密码调用 `POST /api/auth/login` 获取 token（后端注册接口不返回 token）。
- 评论：每页 20 条 + “加载更多”；新增 ≤1000 字；删除按钮仅作者或 ADMIN 可见（评论响应含 `author`，可判定）。
- 附件：客户端先校验 ≤5MB，`POST /api/tasks/{id}/attachments`（multipart 字段名 `file`）上传；列表显示原始文件名/类型/大小/上传时间；下载走 `GET /api/attachments/{id}/content`；删除前二次确认。
- 响应式：`@media (max-width: 1023px)` 看板三列 → 单列，详情两栏 → 单栏；另设 1180/900/720px 断点微调。

## 5. 构建验证（实测）

命令：`cd examples/task-board/frontend && npm install && npm run build`

构建输出（成功，无告警）：

```
vite v7.3.8 building client environment for production...
✓ 37 modules transformed.
dist/index.html                   0.56 kB │ gzip:  0.37 kB
dist/assets/index-RVX00mWk.css   21.23 kB │ gzip:  5.17 kB
dist/assets/index-COjmt-c2.js   140.44 kB │ gzip: 52.01 kB
✓ built in 1.48s
```

- 构建产物 `dist/` 已生成；`npm run preview -- --port 5176` 可访问（Vite 默认监听 `[::1]`，用 `http://localhost:5176/` 访问；`127.0.0.1` 在本机 Node 下未监听，属 Vite 默认 host 行为，非前端缺陷）。
- 静态路由探测（preview，SPA fallback 生效）：

| 请求 | 状态码 |
| --- | --- |
| `GET /` | 200 |
| `GET /login` | 200 |
| `GET /tasks/1` | 200 |
| `GET /assets/index-COjmt-c2.js` | 200（`text/javascript`） |
| `GET /nonexistent-path` | 200（返回 index.html，由前端路由渲染 404） |

## 6. 浏览器渲染验证（headless Chrome，真实 DOM）

用本机 Chrome `--headless=new --dump-dom` 访问 preview 服务，验证 Vue 实际挂载后的 DOM（非仅 HTTP 200）：

| 场景 | 结果 |
| --- | --- |
| `GET /login` | 渲染出 `.auth-card`、登录/注册 tab、演示账号提示等节点（DOM 2.3KB） |
| `GET /`（未登录） | 守卫生效，实际渲染登录页（DOM 中出现 `.auth-card`） |
| `GET /some-missing-page` | 渲染 404 页面（“页面不存在”“404”） |

## 7. 与后端真实联调（backend-builder，127.0.0.1:18080）

联调环境：后端 `examples/task-board/backend` 的 final jar 以 H2 profile 运行于 `127.0.0.1:18080`（PID 15352，Flyway V2 种子：admin 3 任务 + demo 3 任务，部分逾期）；前端通过 Vite 同源 `/api` 代理访问。健康检查 `GET /actuator/health` → 200 `{"status":"UP"}`；demo/Demo@123、admin/Admin@123 登录均 200。本机无 Docker，故未在容器内跑 nginx 反代（见 §9）。

### 7.1 API 层（curl / Node fetch，经 `http://localhost:5176/api` 代理）

结果：**34/34 项 PASS**（联调脚本为临时文件，验证后已删除，不留在仓库；记录如下）。

| 类别 | 实测结果 |
| --- | --- |
| 认证 | demo/Demo@123 → 200，role=USER，expiresIn=7200；admin/Admin@123 → 200，role=ADMIN；错误密码 → 401 ProblemDetail（detail=用户名或密码错误）；`/auth/me` → 200 演示用户；伪造 token → 401 |
| 注册 | 201（id=3）；重复用户名 → 409（detail=用户名已存在: ...）；非法输入 → 400 且 `errors` 含 password/displayName/username 三条字段消息 |
| 列表/分页 | `GET /tasks?status=TODO&page=0&size=50` → PageResponse 含 content/page/size/totalElements/totalPages/first/last |
| 统计 | `GET /tasks/stats` → `{total:3,todo:1,doing:1,done:1,overdue:2,byPriority:{LOW:1,MEDIUM:1,HIGH:1}}`；admin 视角可见任务数更多（6） |
| CRUD/乐观锁 | POST → 201 id=7 version=0；PUT 带 version → 200；过期 version → 409（detail=任务已被他人修改，请刷新后重试） |
| 状态机 | PATCH TODO→DONE → 409（detail=非法状态流转: TODO → DONE）；TODO→DOING、DOING→DONE、DONE→DOING → 200 |
| 权限 | demo 读取 admin 的任务 → 403；不存在任务 → 404（detail=任务不存在: 999999） |
| 筛选 | 关键字筛选命中；priority=LOW 仅返回 LOW |
| 评论 | POST → 201 author=demo；列表含新评论；删除自己的评论 → 204 |
| 附件 | multipart 上传 → 201（originalName/sizeBytes 正确，sizeBytes=50）；列表；`GET /attachments/{id}/content` 内容与上传一致；DELETE → 204 |
| 清理 | 删除自己创建的测试任务 → 204（演示账号仅剩 seed 的 3 条任务，无联调残留） |

### 7.2 真实浏览器端到端（headless Chrome + puppeteer-core）

浏览器请求会携带 `Origin`，而后端默认 CORS 仅允许 `http://localhost:5175` / `http://127.0.0.1:5175`（SPEC §3.5 默认值）。首次用 **preview 5176** 跑 UI 时，`POST /api/auth/login` 返回 403 `Invalid CORS request`；因此 UI E2E 通过 **Vite dev server 5175** 执行（SPEC 默认允许来源，也是推荐的人工联调方式）。生产 nginx 同源反代已在 `nginx.conf` 用 `proxy_set_header Host $http_host` 保留 host:port，后端会视为同源，无需新增 CORS 来源（若将前端单独暴露在其它 origin，则需在 `APP_CORS_ORIGINS` 中追加，见 §8）。

结果：**21/21 项 PASS**（真实 Chrome 渲染 + 真实后端；已在 backend-builder 的 final jar 实例 PID 15352 上复验一次，仍 21/21，统计卡 3/1/1/1/2 与 demo seed 数据一致）：

| 场景 | 结果 |
| --- | --- |
| 登录页 → demo/Demo@123 登录 | 进入 `/`，localStorage 写入 `taskboard.token` |
| 看板 | 三列标题 待办/进行中/已完成；5 张统计卡数值来自 `/tasks/stats`；任务卡渲染 |
| 新建任务弹窗 | 创建成功并出现在待办列 |
| 状态按钮「开始」 | 卡片移入进行中列 |
| 任务卡 → `/tasks/:id` | 进入详情页 |
| 编辑标题保存（PUT） | 标题更新 + 「已保存」提示 |
| 评论 | 新增后出现在列表；删除后从列表移除 |
| 附件 | multipart 上传后出现；下载请求 `GET /attachments/{id}/content` → 200（24 bytes）；删除后移除 |
| 详情页「标记完成」 | 状态徽标 = 已完成；返回看板出现在已完成列 |
| 响应式 900px 视口 | 看板为单列（`<1024` 断点生效） |
| 无效 token | 401 清态并跳转 `/login` |
| 清理 | DELETE 测试任务 → 204 |

- 已知环境限制：headless Chrome 对 blob/anchor 自动下载不落盘（下载目录为空），故浏览器侧以下载接口 200 + 字节数断言；下载内容正确性已在 §7.1 用原始字节比对验证。

## 8. 与 SPEC 契约的对齐与已知缺口

1. **附件响应缺少上传者字段（契约缺口，需 Lead/后端确认）**：SPEC §3.3 规定 `DELETE /api/attachments/{id}` 权限为“上传者或 ADMIN”，但当前 `AttachmentResponse` 字段为 `id,taskId,originalName,contentType,sizeBytes,uploadedAt`，**没有 uploader**，前端无法判断当前用户是否为上传者。当前实现：ADMIN 直接显示删除；普通用户也显示删除按钮，越权时由后端 403 并展示 ProblemDetail detail。建议后端补充 `uploader` 字段（或前端仅 ADMIN 可见删除，二选一，需契约确认）。
2. **CORS 默认来源（已实测并规避）**：SPEC §3.5 默认允许 `http://localhost:5175,http://127.0.0.1:5175`；实测浏览器从 preview 端口 5176 调 `/api` 时，登录 POST 因 `Origin: http://localhost:5176` 被后端 CORS 拒绝（403 `Invalid CORS request`）。本项目统一走 Vite/nginx 同源代理，因此浏览器 UI 联调使用 5175（SPEC 允许来源）；生产 nginx 反代已保留 `Host $http_host`，后端判为同源、无需 CORS。若 compose/部署把前端暴露在其他 origin（如 `http://localhost:8080` 由独立前端直接跨域调 8080），需通过 `APP_CORS_ORIGINS` 追加该来源；此偏差建议由 Lead 在 compose 中确认。
3. **注册后自动登录**：后端注册只返回 UserResponse（无 token），前端按“注册成功 → 用同账号密码登录”实现，与契约一致。
4. **看板分页**：后端单页上限 50，看板按状态分三次拉取；超过 50 条时列内提示截断（简单可靠，符合 §4 “无拖拽”定位）。
5. 未引入 UI 库、未使用 CSS 框架、未使用 TS，均符合 SPEC §2/§4。

## 9. 未完成项 / 交给 QA 与 Lead

- [x] 真实后端联调：已完成（§7；API 34/34、真实 Chrome UI 端到端 21/21，测试数据已清理）。
- [ ] Docker 镜像构建与 nginx 运行验证：本机无 Docker，`Dockerfile`/`nginx.conf` 仅做静态编写与语法审阅，未实际 `docker build`（compose 整体验证由 Lead/QA 在具备 Docker 的环境执行）。
- [ ] 视觉/交互人工验收与截图：当前用 headless DOM + 真实 Chrome 行为断言验证，未做截图级视觉走查。
- [ ] 提示（交 QA）：浏览器联调请用 `npm run dev`（5175）或生产 nginx 同源反代；直接开 preview 5176 并用浏览器调真实后端会被后端默认 CORS 拦截（见 §8.2）。
---

## 附：QA 后补 favicon（2026-11-30）

QA v2 发现前端缺 favicon 导致每次加载 `/favicon.ico` 404，已在 `examples/task-board/frontend/index.html` 加 `<link rel="icon" type="image/svg+xml" href="/favicon.svg">` 并新增 `examples/task-board/frontend/public/favicon.svg`。重新 `npm run build` 后：dist/index.html 0.63 kB（原 0.56 kB），CSS 21.23 kB / JS 140.44 kB 不变，dist/favicon.svg 已生成。其余证据（21/21 E2E、依赖版本、页面清单）不受影响。
