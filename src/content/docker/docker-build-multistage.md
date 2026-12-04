---
id: docker-build-multistage
topic: docker
title: 构建缓存与多阶段构建：镜像怎么瘦下来
level: 进阶
readingMinutes: 9
summary: 从构建上下文和 .dockerignore 讲起，说清缓存命中的条件，再用多阶段构建把构建工具挡在运行镜像之外。
tags: [构建缓存, 多阶段构建, BuildKit, 镜像瘦身]
sources:
  - https://docs.docker.com/build/building/context/
  - https://docs.docker.com/build/building/multi-stage/
  - https://docs.docker.com/build/cache/
related:
  - docker/dockerfile-instructions
  - docker/docker-image-container
  - docker/docker-springboot
  - docker/docker-registry-ci
---

## 一句话答案

镜像瘦不下来，往往是两件事叠加：把构建工具和源码一起塞进了运行镜像，以及缓存没命中导致每次构建都全量重来。多阶段构建在一个 Dockerfile 里用多个 `FROM` 把构建和运行分开，最终只 `COPY --from` 拿产物；缓存则靠指令顺序保证，不常变的内容先写、常变的源码后写。

## 配置清单

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `docker build` | 构建上下文为当前目录 | 按 Dockerfile 构建本地镜像 | `-f` 指定 Dockerfile，`-t` 打标签 |
| `--target` | 最后一个阶段 | 只构建到指定阶段 | 调试构建阶段、单独产出中间产物 |
| `--no-cache` | 关闭 | 本次构建不复用任何缓存层 | 排查「改了代码却没生效」时用 |
| `--pull` | 关闭 | 重新拉取基础镜像的最新 tag | 避免用到本地过期的 base |
| `--cache-from` | 无 | 从指定镜像或缓存源导入缓存 | CI 里和 `--cache-to` 成对出现 |
| `--cache-to` | 无 | 把本次构建缓存导出 | 常用 `type=registry`、`type=local` |
| `FROM ... AS` | 无 | 给阶段起名，供 `COPY --from` 引用 | 名字不区分大小写，习惯全小写 |
| `COPY --from` | 无 | 从别的阶段或别的镜像复制文件 | 跨阶段传产物的唯一方式 |
| `RUN --mount=type=cache` | 无 | 把包管理器缓存挂进构建，不进镜像层 | 需要 BuildKit，Docker 23+ 默认开启 |
| `docker buildx build` | 无 | BuildKit 前端，支持多平台和缓存导出 | 只构建本地镜像时和 `docker build` 等价 |
| `docker image prune` | 无 | 清理悬空镜像 | 加 `-a` 连没被容器引用的镜像一起清 |
| `docker builder prune` | 无 | 清理 BuildKit 构建缓存 | 缓存把磁盘吃满时用它 |
| `docker history` | 无 | 看每层大小，验证瘦身效果 | 加 `--no-trunc` 看完整命令 |
| `--progress` | `auto` | 控制构建输出形式 | `plain` 在 CI 日志里更好读 |

## 用法与示例

### ① 构建上下文与 .dockerignore：先给上传清单做减法

构建时客户端会把整个上下文目录打包发给构建器，上下文越大，打包、传输、扫描都越慢。在仓库根目录放一个 `.dockerignore`，先排除 `target/`、`.git/`、`node_modules/`，比优化任何指令都立竿见影。

```bash
# 上下文默认是当前目录：只看 Dockerfile 引用了什么是不够的，整包都会被发过去
docker build -t shop/api:1.0 .

# --progress=plain 会打出上下文大小，用它确认 .dockerignore 真的生效了
docker build --progress=plain -t shop/api:1.0 . 2>&1 | head -20
```

### ② 缓存命中规则：指令顺序决定复用

构建器逐条比对缓存键：指令文本、这次用到的文件内容、上一条的缓存结果，任何一项变了，这一条和它后面所有条都会失效。所以把变化少的放前面，先 `COPY` 依赖清单装依赖，最后才 `COPY` 源码。

```dockerfile
FROM node:20-alpine

WORKDIR /app

# 反例：先 COPY 整个项目，改一行代码就让 npm ci 的缓存全部失效
# COPY . .

# 正解：先只拷依赖清单，锁文件没变就能复用下面的安装层
COPY package.json package-lock.json ./

# 依赖层命中缓存时，这一条会显示 CACHED，秒过
RUN npm ci --omit=dev

# 最后才拷源码：源码变了只影响这一层和它之后的层
COPY src ./src

CMD ["node", "src/server.js"]
```

### ③ 多阶段构建：只把产物带进运行镜像

多阶段构建在一个 Dockerfile 里写多个 `FROM`，每个 `FROM` 开一个新阶段，阶段之间只能靠 `COPY --from` 传文件。构建工具、源码、测试依赖都留在前一个阶段，最后阶段只拿运行需要的 jar 或二进制。

```dockerfile
# 第一阶段：构建。带 Maven 的 JDK 镜像，构建工具只在第一阶段存在
FROM maven:3.9-eclipse-temurin-21 AS builder

WORKDIR /app

# 先只拷依赖清单，依赖不变时这一层缓存就能复用
COPY pom.xml .

# 下载依赖到本地仓库，后续改源码不会重新下载
RUN mvn -B dependency:go-offline

# 再拷源码并打包，源码变化只影响下面两层
COPY src ./src
RUN mvn -B package -DskipTests

# 第二阶段：运行。只保留 JRE，构建工具和源码都不进来
FROM eclipse-temurin:21-jre-alpine

WORKDIR /app

# 从 builder 阶段把 jar 拷过来，这是跨阶段传递产物的唯一方式
COPY --from=builder /app/target/app.jar app.jar

# exec 形式启动，1 号进程就是 java，能收到 SIGTERM
ENTRYPOINT ["java", "-jar", "app.jar"]
```

```bash
# 构建：两个阶段在同一个 Dockerfile 里，最终镜像只包含运行阶段
docker build -t shop/api:2.0 .

# 对比体积：多阶段改造前后的差距通常在一半以上
docker images shop/api

# 看最终镜像的层，确认构建工具和源码都不在了
docker history shop/api:2.0
```

### ④ --target：只构建到某个阶段

调试或者只要中间产物时，用 `--target` 让构建停在指定阶段，不会执行后面的阶段。比如只想验证编译能不能过，或者想把 jar 单独拷出来，就不必等运行镜像打完。

```bash
# 只构建到 builder 阶段，产物里不含运行阶段
docker build --target builder -t shop/api-build:2.0 .

# 从中间阶段起个容器，把打好的 jar 拷到宿主机看
docker create --name tmp-build shop/api-build:2.0
docker cp tmp-build:/app/target/app.jar ./app.jar

# 拷完删掉临时容器，中间镜像留着下次还能命中缓存
docker rm tmp-build
```

### ⑤ BuildKit 缓存挂载：依赖缓存不进镜像层

`RUN --mount=type=cache` 把包管理器的缓存目录挂进构建过程，构建结束缓存不写进镜像，下次构建同一个目录还能复用。Maven 的 `~/.m2`、npm 的 `~/.npm`、apt 的 `/var/cache/apt` 都是典型目标。注意缓存导出（`--cache-to`）和多平台构建要 docker-container 驱动的 builder，先 `docker buildx create --use --driver docker-container` 建一个。

```dockerfile
# syntax=docker/dockerfile:1

FROM maven:3.9-eclipse-temurin-21 AS builder
WORKDIR /app

COPY pom.xml .
COPY src ./src

# 把 Maven 本地仓库挂成缓存：下载的依赖不进镜像层，下次构建直接命中
RUN --mount=type=cache,target=/root/.m2 \
    mvn -B -q package -DskipTests

# 运行阶段只要 JRE，缓存挂载和构建工具都留在上一阶段
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=builder /app/target/app.jar app.jar
ENTRYPOINT ["java", "-jar", "app.jar"]
```

```bash
# 本地构建：把缓存导出到目录，换台机器也能带过去；--load 才会把镜像放进本地镜像列表
docker buildx build --load --cache-to type=local,dest=./.buildcache -t shop/api:2.1 .

# CI 更常用推到 registry，干净 runner 上也能命中缓存
docker buildx build --load --cache-from type=registry,ref=registry.example.com/shop/api:cache --cache-to type=registry,ref=registry.example.com/shop/api:cache,mode=max -t shop/api:2.1 .
```

### ⑥ 瘦身与验证：小基础镜像、合并 RUN、清理缓存

瘦身按收益排序：换 alpine 或 distroless 这类小基础镜像、去掉运行阶段用不到的工具、合并 `RUN` 并在同一层清缓存、只 `COPY` 真正要运行的产物。改完用 `docker history` 和 `docker images` 验证，别凭感觉。

```bash
# 看最终镜像每一层多大，找出最胖的那一层
docker history --no-trunc shop/api:2.1

# 对照镜像总大小，确认瘦身有没有效果
docker images shop/api

# 清理悬空镜像与构建缓存，避免历史层把磁盘塞满
docker image prune -f
docker builder prune -f
```

## 底层它是干嘛的

`docker build` 先按 `.dockerignore` 把上下文打包成 tar 交给构建器。BuildKit 把 Dockerfile 解析成一张有向图：每个阶段是一组节点，节点之间的边表示依赖，命中缓存时直接复用已有结果。每个节点的缓存键由指令文本、输入文件的内容摘要和父节点结果一起算出，所以顺序一变，后面全断。多阶段构建时，只有最后一个阶段的层和配置会成为最终镜像，前面的阶段只贡献文件和缓存。缓存挂载则是把缓存目录挂在层外面，生命周期跟随构建缓存而不是镜像。`--cache-to` 把这些结果导出到本地目录或 registry，让没有本地缓存的 CI runner 也能命中。

## 追问与加分点

- **为什么 `COPY package.json` 一定要写在 `COPY src` 前面？** 因为缓存键包含输入文件内容，源码天天变而锁文件很少变，写在后面会让安装层每次都失效。
- **多阶段的中间阶段会不会进本地镜像列表？** 不会成为最终镜像，但它的层会留在构建缓存里；要单独产出就用 `--target` 给它打 tag。
- **`--no-cache` 和 `--pull` 有什么区别？** `--no-cache` 是不复用任何构建缓存，`--pull` 只是重新拉基础镜像，两者解决的不是一件事。
- **BuildKit 的缓存挂载和普通层缓存差别在哪？** 缓存挂载的内容根本不写进镜像层，所以既不占最终体积，也不用担心把包缓存带进运行镜像。
- **CI 里为什么必须 `--cache-from`/`--cache-to`？** 每次都是干净的 runner，没有本地缓存，不导出导入就只能全量构建。

## 别踩的坑

- 现象：改成了多阶段构建，`docker images` 看最终镜像还是一点没小。原因：最后一个阶段又 `COPY . .` 把整个目录拷了进来，或者 `FROM` 的还是带构建工具的大镜像。修法：最终阶段只 `COPY --from=builder` 具体产物，并用 `docker history` 找出体积最大的那层。
- 现象：代码改了重新构建，几秒就「构建成功」，跑起来还是旧逻辑。原因：缓存命中了不该命中的层，或者复用了同名旧 tag 启动的容器。修法：加 `--no-cache` 重构建一次确认，再检查 `COPY` 顺序和启动时用的镜像 tag。
- 现象：构建特别慢，日志里上下文大小几百 MB。原因：没有 `.dockerignore`，`target/`、`.git/`、`node_modules/` 全被打包上传，`COPY . .` 还会把旧编译产物带进镜像。修法：补上 `.dockerignore`，并把 `COPY` 收窄到真正需要的目录。
- 现象：磁盘突然满了，`docker system df` 里 Build Cache 占了大头。原因：每次构建都产生新层，旧缓存没人清。修法：`docker builder prune -f` 清构建缓存，必要时 `docker image prune -a` 清没被引用的镜像。
- 现象：`docker buildx build` 报 `failed to solve: failed to compute cache key: "/target/app.jar" not found: not found`。原因：`COPY --from=builder /target/app.jar` 的路径与构建阶段实际产物不一致，或者构建上下文被 `.dockerignore` 排除了。修法：在 builder 阶段加一行 `RUN ls -l /target` 确认产物路径，核对阶段名（`--from=builder` 要和 `AS builder` 一致）后再写 COPY。