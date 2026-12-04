---
id: docker-compose
topic: docker
title: Docker Compose：多容器编排与启动顺序
level: 进阶
readingMinutes: 9
summary: 从 compose.yaml 的最小结构讲到 depends_on 与 healthcheck 的就绪判断，再覆盖环境变量、profiles 与常用子命令，写清一份 compose 怎么组织、怎么排启动顺序。
tags: [Compose, 编排, 启动顺序, 环境变量]
sources:
  - https://docs.docker.com/compose/how-tos/startup-order/
  - https://docs.docker.com/compose/compose-file/
related:
  - docker/dockerfile-instructions
  - docker/docker-storage
  - docker/docker-troubleshoot
---

## 一句话答案

Compose 就是用一个 `compose.yaml` 描述多个容器，再用 `docker compose up` 一次性拉起。服务的启动顺序用 `depends_on` 控制，但它只保证先后、不保证对方已经可用，真正的就绪判断要靠 `healthcheck` 加 `condition: service_healthy`。日常记住四个命令：`up` 起、`ps` 看、`logs` 查、`down` 停。

## 配置清单

一份 compose 文件从顶层键到服务键都在这里，写配置时对照查即可。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `docker compose up` | 无 | 创建并启动项目内所有服务 | `-d` 后台运行，`--build` 先重新构建 |
| `docker compose down` | 无 | 停止并删除容器与默认网络 | 加 `-v` 连具名卷一起删，慎用 |
| `docker compose ps` | 无 | 列出项目内服务的状态与端口 | `-a` 把已退出的也列出来 |
| `docker compose logs` | 无 | 查看服务日志 | `-f` 持续跟踪，`--tail` 控制行数 |
| `docker compose config` | 无 | 渲染并校验最终配置 | 排查变量替换与合并结果最直接 |
| `docker compose exec` | 无 | 进运行中的服务执行命令 | 先写服务名再写命令 |
| `services` | 无 | 顶层服务定义，每个服务一个键 | 没有 version 键，Compose Spec 已废弃 |
| `image` | 无 | 服务使用的镜像 | 与 build 二选一，两个都写则以 build 为准 |
| `build` | 无 | 用 Dockerfile 现场构建镜像 | 写上下文目录，可再指定 dockerfile |
| `environment` | 无 | 给容器注入环境变量 | 列表和键值对两种写法都支持 |
| `ports` | 无 | 把容器端口发布到宿主机 | `"8080:80"` 左边宿主、右边容器 |
| `volumes` | 无 | 挂载具名卷或宿主目录 | 顶层还要有同名卷定义 |
| `depends_on` | 无 | 声明服务的启动依赖顺序 | 只保证先启动，不保证对方就绪 |
| `healthcheck` | 无 | 定义容器健康检查 | 配合 `condition: service_healthy` 使用 |
| `restart` | no | 容器退出后的重启策略 | no/on-failure/always/unless-stopped |
| `profiles` | 无 | 给服务分组，按需启动 | 默认不启用的服务要 `--profile` 才拉起 |
| `COMPOSE_FILE` | 无 | 指定 compose 文件路径 | 不设则从当前目录向上找 compose.yaml/compose.yml/docker-compose.yml |
| `COMPOSE_PROJECT_NAME` | 无 | 指定项目名，影响容器名前缀 | 默认取所在目录名 |

## 用法与示例

### ① 最小 compose.yaml：一个服务怎么跑起来

Compose 文件顶层只有 `services`，每个服务一个键，下面写镜像、端口、挂载。保存成 `compose.yaml` 后在同目录执行 `up`，容器名会自动带项目名前缀。

```yaml
# 顶层只写 services，Compose Spec 里 version 键已经废弃、不要写
services:
  web:
    # image 指定镜像；端口映射左边是宿主机、右边是容器
    image: nginx:1.27-alpine
    ports:
      - "8080:80"
```

```bash
# 在 compose.yaml 所在目录后台启动，容器名会自动加上项目名前缀
docker compose up -d

# 看项目内服务状态与端口映射，STATUS 为 Up 才算启动成功
docker compose ps
```

### ② 用 build 从源码构建镜像

镜像不是只能从仓库拉，服务里写 `build` 就能让 Compose 现场构建。构建上下文决定哪些文件能被 `COPY` 进镜像，所以 `context` 要指向项目根目录而不是 Dockerfile 所在的小目录。

```yaml
services:
  app:
    # build.context 是构建上下文目录，只有这个目录里的文件能被 COPY 进镜像
    build:
      context: .
      # dockerfile 省略时默认找上下文根目录的 Dockerfile
      dockerfile: Dockerfile
    # 构建产物加上 image 名，之后可以直接用这个 tag 启动或推送
    image: demo/app:1.0
```

```dockerfile
# 基础镜像
FROM eclipse-temurin:21-jre
# 构建产物已由 Maven 放在 target 下，复制进镜像；路径相对 build.context
COPY target/app.jar /app/app.jar
# 容器入口，用 exec 形式让 java 直接成为 1 号进程，能收到停止信号
CMD ["java", "-jar", "/app/app.jar"]
```

```bash
# 只重建 app 服务，不动其他容器；改完代码先 build 再 up
docker compose build app

# 启动并强制重建，等价于 build + up -d
docker compose up -d --build
```

### ③ environment 与 env_file：配置怎么分层

同一份 compose 要在开发和线上复用，环境变量就得拆开：公共的放 `env_file`，差异和密码从宿主环境注入。两层同时存在时，`environment` 的优先级更高，会覆盖 `env_file` 里的同名键。

```yaml
services:
  app:
    image: demo/app:1.0
    # env_file 先加载公共变量，密码等敏感值放这个文件里并加进 .gitignore
    env_file:
      - .env.common
    environment:
      # environment 的优先级更高，同名键会覆盖 env_file 里的值
      SPRING_PROFILES_ACTIVE: prod
      # ${DB_PASSWORD} 从宿主环境变量替换，不把密码明文写进 compose
      DB_PASSWORD: ${DB_PASSWORD}
```

### ④ depends_on + healthcheck：等数据库真的就绪

`depends_on` 默认只保证启动顺序，数据库进程刚起来但还没接受连接时，应用照样会启动失败。加上 `healthcheck` 和 `condition: service_healthy` 之后，Compose 会等到探测通过再启动依赖它的服务。

```yaml
services:
  app:
    image: demo/app:1.0
    depends_on:
      db:
        # service_healthy 表示等 db 的健康检查通过再启动 app
        condition: service_healthy
  db:
    image: mysql:8.4
    environment:
      MYSQL_ROOT_PASSWORD: root
    healthcheck:
      # 容器内探测命令，退出码 0 才算健康；interval 控制探测间隔
      test: ["CMD", "mysqladmin", "ping", "-h", "127.0.0.1"]
      interval: 5s
      timeout: 3s
      retries: 10
```

### ⑤ 常用子命令：up、logs、config、down

日常操作基本就是这四条：起、看日志、核对渲染结果、停。`config` 特别值得养成习惯，它能把变量替换后的最终配置打印出来，很多「配置明明写了却不生效」就是渲染值和想象的不一样。

```bash
# 后台启动全部服务；有 build 的服务会先构建
docker compose up -d

# 跟踪 app 服务日志，--tail 100 只看最近一百行，排错先看这里
docker compose logs -f --tail 100 app

# 渲染出最终配置：变量替换、profiles 合并后的值都能在这里核对
docker compose config

# 停止并删除容器与默认网络；加 -v 会连具名卷一起删，谨慎使用
docker compose down
```

### ⑥ profiles：按需启动调试服务

数据库管理工具、mock 服务这类只在开发时用的容器，用 `profiles` 分组后默认不启动，需要时再带 `--profile` 拉起来，避免线上多跑一个端口。

```yaml
services:
  app:
    image: demo/app:1.0
  # 调试工具默认不启动，up 时带 --profile debug 才会被拉起
  adminer:
    image: adminer:4
    profiles:
      # profiles 写在服务里，名字和命令行的 --profile 参数对应
      - debug
    ports:
      - "8081:8080"
```

```bash
# 只启动默认服务，adminer 不会出现，宿主机 8081 不会被占用
docker compose up -d

# 需要调试工具时带上 profile，只有 adminer 被额外拉起
docker compose --profile debug up -d
```

## 底层它是干嘛的

Compose 本身不是运行时，它是一个「把 YAML 翻译成 Docker API 调用」的客户端：读文件、做变量替换和配置合并，然后按依赖顺序调 Docker 创建网络、卷和容器。`depends_on` 是它自己在客户端侧排的启动顺序，而 `healthcheck` 是 dockerd 周期性在容器里执行探测并记录状态，Compose 只是去查询这个状态决定要不要等。服务发现靠的是 Compose 自动创建的默认网络和容器名 DNS，所以同一个项目内可以直接用服务名当主机名访问。

## 追问与加分点

- **depends_on 能保证数据库就绪吗？** 不能，它只保证容器先启动；就绪要靠 healthcheck 加 condition，或者应用侧加重试。
- **compose 文件不写 version 会报错吗？** 不会，version 键在 Compose Spec 已废弃，写了反而会有告警，全新项目直接删掉。
- **`docker compose down` 会删数据吗？** 默认不删具名卷，只删容器和网络；加 `-v` 才会连卷一起删，线上操作前先确认。
- **`environment` 和 `env_file` 同时写，谁生效？** `environment` 优先级更高，同名键覆盖 `env_file` 的值。
- **profiles 的服务怎么被别的服务依赖？** 显式启动该 profile 时依赖才成立，否则 Compose 会提示依赖的服务未启用。

## 别踩的坑

- **现象**：应用容器启动时连不上数据库，日志报 `Connection refused`，但 `docker compose ps` 里 db 显示 Up。**原因**：`depends_on` 只保证 db 容器先启动，MySQL 初始化要几秒，应用抢先连接就失败。**修法**：给 db 配 `healthcheck`，app 的 `depends_on` 写 `condition: service_healthy`。
- **现象**：`docker compose up` 一直提示找不到 compose 文件。**原因**：Compose 会从当前目录向上查找 `compose.yaml`/`compose.yml`/`docker-compose.yml`，文件不在这些路径或文件名不在约定范围内就找不到。**修法**：进到文件所在目录再执行，把文件改成约定文件名，或用 `COMPOSE_FILE` 指定路径。
- **现象**：`docker compose down` 之后数据全没了。**原因**：执行时带了 `-v`，具名卷被一起删除。**修法**：日常 `down` 不要加 `-v`，需要清理时先 `docker volume ls` 确认卷名。
- **现象**：改完 `compose.yaml` 再 `up`，行为还是旧的。**原因**：Compose 只在配置变化时重建容器，但镜像不会自动重建，改的是代码而不是配置时就容易漏。**修法**：涉及构建的服务用 `up -d --build`，或先 `build` 再 `up`。