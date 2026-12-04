---
id: dockerfile-instructions
topic: docker
title: Dockerfile 指令：从基础镜像到启动命令
level: 入门
readingMinutes: 8
summary: 按构建顺序把 FROM、RUN、COPY、CMD、ENTRYPOINT、EXPOSE、HEALTHCHECK 串一遍，讲清每条指令到底改了什么。
tags: [Dockerfile, 镜像构建, 启动命令, 健康检查]
sources:
  - https://docs.docker.com/reference/dockerfile/
  - https://docs.docker.com/reference/cli/docker/container/run/
  - https://docs.docker.com/reference/cli/docker/buildx/build/
related:
  - docker/docker-image-container
  - docker/docker-build-multistage
  - project/project-deploy
---

## 一句话答案

Dockerfile 是镜像的构建脚本：`FROM` 选基座，`RUN` 装依赖，`COPY` 放文件，`WORKDIR` 定目录，`CMD` 与 `ENTRYPOINT` 决定容器启动跑什么进程。这些指令其实分两类，改文件系统的会变成新的一层，改配置的只写进镜像元数据。`EXPOSE` 只声明端口不对外发布，真正发布端口靠 `docker run -p`。

## 配置清单

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `FROM` | 无（必须写） | 选基础镜像，镜像从这一层开始叠 | 支持 `AS 名字` 起阶段名、`--platform` 指定架构；`scratch` 是空白起点 |
| `RUN` | 无 | 构建时执行命令，结果固化成新的一层 | 尽量把安装与清理合并进同一条 |
| `COPY` | 无 | 把构建上下文里的文件复制进镜像 | 支持 `--chown`、`--chmod`，不能拷上下文以外的路径 |
| `ADD` | 无 | 比 COPY 多了解压本地 tar 和下载 URL | 只是复制就用 COPY，别图省事 |
| `CMD` | 无（不写则继承基础镜像） | 容器启动的默认命令，可被 run 末尾参数覆盖 | exec 形式推荐，shell 形式收不到 SIGTERM |
| `ENTRYPOINT` | 无（不写则继承基础镜像） | 固定入口，run 末尾参数成为它的参数 | 与 CMD 组合：ENTRYPOINT 定程序，CMD 定默认参数 |
| `ENV` | 无 | 构建期和运行期都存在的环境变量 | 会写进镜像元数据，别放密码 |
| `ARG` | 无 | 只在构建期存在的变量 | 用 `--build-arg` 传值，构建完即消失 |
| `WORKDIR` | `/` | 后续指令的工作目录 | 目录不存在会自动建，别用 `RUN cd` |
| `USER` | `root` | 之后指令和容器进程以该用户运行 | 运行阶段建议切非 root |
| `EXPOSE` | 无 | 声明容器内监听的端口 | 只是文档，不发布端口 |
| `HEALTHCHECK` | 继承基础镜像，没有则不检查 | 周期探测容器是否健康 | 默认 interval 30s、timeout 30s、start-period 0s、retries 3 |
| `STOPSIGNAL` | `SIGTERM` | docker stop 时发给 1 号进程的信号 | 应用要优雅停机就得监听它 |
| `LABEL` | 无 | 给镜像加描述性元数据 | 只读，不影响运行 |
| `VOLUME` | 无 | 声明匿名卷挂载点 | 该目录的数据不落容器可写层 |
| `docker build` | 不打 `-t` 则镜像无名字 | 按 Dockerfile 构建本地镜像 | `-f` 指定文件名，末尾的点是构建上下文 |

## 用法与示例

### ① FROM 与 WORKDIR：镜像是从哪一层开始叠的

每条 Dockerfile 都从 `FROM` 开始，它既决定镜像的基座，也决定后面所有层叠在谁之上。工作目录要用 `WORKDIR` 声明，而不是在 `RUN` 里 `cd`，因为那条 `cd` 只对当前命令有效，下一条命令又回到原来的目录。

```dockerfile
# 基础镜像：小版本固定，别用 latest，否则今天和明天构建出来的不是同一个东西
FROM eclipse-temurin:21-jre-alpine

# 工作目录：后面的 COPY 相对路径、容器启动时的默认路径都以它为准
WORKDIR /app

# 把构建好的 jar 放进工作目录，目标写相对路径即可
COPY app.jar .

# 声明容器内监听 8080：只是元数据，不等于把端口发布到宿主机
EXPOSE 8080
```

```bash
# 构建并打标签：-t 给镜像一个名字，最后那个点表示构建上下文是当前目录
docker build -t demo/app:1.0 .

# 确认镜像里的工作目录：输出 /app 才说明 WORKDIR 生效
docker image inspect --format '{{.Config.WorkingDir}}' demo/app:1.0
```

### ② RUN 的 shell 与 exec 形式，以及为什么要把命令合并

`RUN` 的 shell 形式会借用 `/bin/sh -c`，能直接写管道、变量和 `&&`；exec 形式不经过 shell，参数里带空格或特殊字符时更稳。多条安装命令尽量合成一条 `RUN`，并在同一层里清掉包缓存，否则删文件的动作发生在下一层，体积不会变小。

```dockerfile
FROM debian:12-slim

# 反例：update 和 install 分两条 RUN，包缓存被留在了上一层，后面删不掉
RUN apt-get update
RUN apt-get install -y curl

# 正解：合并成一条 RUN，装完立刻删缓存，只产生一层
RUN apt-get update && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

# exec 形式：不经过 /bin/sh，参数里的空格不会被二次拆分
RUN ["mkdir", "-p", "/app/data"]
```

### ③ COPY 与 ADD 的区别，以及 --chown 省一层

`COPY` 只做一件事：把构建上下文里的文件或目录复制进镜像；`ADD` 额外支持自动解压本地 tar 和下载 URL，但后两种行为不够透明，能不用就不用。复制时顺手改属主，比再写一条 `RUN chown` 少一层。

```dockerfile
FROM eclipse-temurin:21-jre-alpine

# 先建运行用户，后面 COPY 直接用 --chown 把文件属主交给它
RUN addgroup -S app && adduser -S -G app app

# --chown 让复制进来的文件直接属于 app，省掉一条 RUN chown 和它产生的层
COPY --chown=app:app app.jar /app/app.jar

# ADD 会顺手解开本地 tar，只有这种场景才需要它
ADD config.tar.gz /app/config/
```

### ④ CMD 与 ENTRYPOINT：谁定程序，谁定参数

`ENTRYPOINT` 决定这个镜像「就是什么程序」，`CMD` 只是默认参数：`docker run` 末尾追加的参数会替换 `CMD`，而不是替换 `ENTRYPOINT`。两者都用 exec 形式，容器 1 号进程才会是应用本身，`docker stop` 的 `SIGTERM` 才能直接送到它。注意 JVM 参数必须写在 `-jar` 之前，放在 `CMD` 里会被当成传给 main 的应用参数。

```dockerfile
FROM eclipse-temurin:21-jre-alpine

WORKDIR /app
COPY app.jar app.jar

# ENTRYPOINT 定程序：容器 1 号进程就是 java，不是 /bin/sh
ENTRYPOINT ["java", "-jar", "app.jar"]

# CMD 只定默认参数：不传参时 Spring Boot 监听 8080，这里给的是应用参数
CMD ["--server.port=8080"]
```

```bash
# 不带参数：ENTRYPOINT 加默认 CMD，等价于 java -jar app.jar --server.port=8080
docker run --rm demo/app:2.0

# 末尾追加参数会整体替换 CMD：这里把端口改成 9090
docker run --rm demo/app:2.0 --server.port=9090

# JVM 内存参数不能跟在 -jar 后面，要放在 ENTRYPOINT 的 -jar 之前，
# 或者用 JAVA_TOOL_OPTIONS 环境变量让 JVM 自己读取
docker run --rm -e JAVA_TOOL_OPTIONS=-Xmx512m demo/app:2.0

# 连 ENTRYPOINT 一起覆盖才用 --entrypoint，调试时进 sh
docker run --rm -it --entrypoint sh demo/app:2.0
```

### ⑤ ENV 与 ARG：构建期变量和运行期环境变量

`ARG` 只在构建阶段存在，适合放版本号、包源这类构建参数；`ENV` 会写进镜像，容器运行时也能读到。同一个名字可以先 `ARG` 再 `ENV`，把构建参数固化成运行期默认值，但别用 `ENV` 放密码，镜像元数据里能直接看到。

```dockerfile
FROM eclipse-temurin:21-jre-alpine

# ARG 是构建期变量：只在构建时存在，运行时 docker exec env 看不到
ARG JAR_FILE=target/app.jar

# ENV 会写进镜像元数据：容器运行时依然能读到，别在这里放密钥
ENV TZ=Asia/Shanghai

# ARG 可以直接在 COPY 的源路径里用，换 jar 名不用改 Dockerfile
COPY ${JAR_FILE} /app/app.jar
```

```bash
# --build-arg 覆盖 ARG 默认值，只对这一次构建生效
docker build --build-arg JAR_FILE=target/app-1.2.0.jar -t demo/app:1.2.0 .

# 进容器确认 ENV 生效：TZ 在运行期仍然是 Asia/Shanghai
docker run --rm demo/app:1.2.0 env
```

### ⑥ EXPOSE、USER、HEALTHCHECK：影响运行时行为的三条

`EXPOSE` 只是给镜像写一句「我会监听这个端口」，`docker run` 不会因此发布端口，真正对外靠 `-p`。`USER` 把进程从 root 换走；`HEALTHCHECK` 让 `docker ps` 的 STATUS 出现 healthy 或 unhealthy，但健康检查本身不会触发重启。

```dockerfile
FROM nginx:1.27-alpine

# 声明容器内监听 80：只是元数据，docker run 不会因此发布端口
EXPOSE 80

# 健康检查：默认 interval 30s、timeout 30s、start-period 0s、retries 3
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1/ || exit 1
```

```bash
# 构建后跑起来：-p 才是真的把宿主 8080 转发到容器 80
docker build -t demo/web:1.0 .
docker run -d --name web -p 8080:80 demo/web:1.0

# 等几秒看状态：STATUS 里出现 healthy 表示 HEALTHCHECK 通过
docker ps --filter name=web

# 探测失败时看健康检查日志，能看到探测命令的输出和退出码
docker inspect --format '{{json .State.Health}}' web
```

## 底层它是干嘛的

构建镜像时，Dockerfile 被逐条翻译成「执行一步、产出一层」的操作序列。`FROM` 决定从哪个 manifest 开始拉层；`RUN` 在临时容器里执行命令，把文件系统差异固化成新层；`COPY` 和 `ADD` 把上下文的文件写进层里；其余指令只修改镜像配置，不产生新层。`ENTRYPOINT`、`CMD`、`ENV`、`USER`、`EXPOSE`、`HEALTHCHECK` 最后都写进这份配置，容器启动时由 dockerd 交给 containerd、runc 创建进程，配置里的入口和参数就是容器 1 号进程的命令行。所以指令分两类：改文件系统的决定镜像大小，改配置的决定容器怎么跑。

## 追问与加分点

- **CMD 和 ENTRYPOINT 同时存在时，`docker run` 后面的参数会传给谁？** 只替换 `CMD`，`ENTRYPOINT` 不变，所以「ENTRYPOINT 定程序、CMD 定默认参数」是最稳的组合。
- **为什么推荐 exec 形式而不是 shell 形式？** shell 形式会被包成 `/bin/sh -c "..."`，1 号进程变成 sh，`SIGTERM` 送不到应用，容器停止会拖到超时。
- **`EXPOSE` 到底有什么用？** 它只是镜像元数据，也是 `-P` 随机映射时的依据；不写不影响 `-p`，写了也不会自动发布。
- **哪些指令会产生新层？** `RUN`、`COPY`、`ADD` 改文件系统，必然产生层；`LABEL`、`ENV`、`WORKDIR`、`USER` 只改配置，`docker history` 里显示 0B。
- **ARG 和 ENV 能不能同名？** 可以，先 `ARG` 再 `ENV` 能把构建参数固化成运行期默认值，但 `ENV` 的值会留在镜像里，不适合放密钥。

## 别踩的坑

- 现象：`docker run -p 8080:80` 之后宿主机访问不通，容器里 `curl 127.0.0.1` 却正常。原因：Dockerfile 只写了 `EXPOSE 80`，以为它能发布端口，或者服务只监听了 127.0.0.1。修法：确认启动命令里有 `-p 8080:80`，并让进程监听 0.0.0.0。
- 现象：`docker stop` 要等满 10 秒才停，日志里看不到优雅停机。原因：`CMD` 用了 shell 形式，1 号进程是 `/bin/sh -c`，`SIGTERM` 没送到 Java 进程。修法：改成 exec 形式 `CMD ["java", "-jar", "app.jar"]`，需要时再用 `STOPSIGNAL` 指定信号。
- 现象：改一次源码重新构建，镜像大了几十 MB，`docker history` 里有一层特别胖。原因：`apt-get update` 和 `install` 分成两条 `RUN`，包缓存留在上一层，后面再 `rm` 也删不掉。修法：合并成一条 `RUN`，装完立刻 `rm -rf /var/lib/apt/lists/*`。
- 现象：`docker run` 后容器立刻退出，日志只有一行 `exec: "xxx": executable file not found`。原因：`ENTRYPOINT` 或 `CMD` 的 exec 形式写了镜像里不存在的路径或二进制。修法：先 `docker run --rm --entrypoint sh 镜像` 进去确认路径，再改指令。
- 现象：`docker build` 直接失败，报 `Dockerfile parse error line 12: unknown instruction: RUNN` 或 `invalid reference format`。原因：指令拼写错误、把注释写在指令同一行、`FROM` 镜像名/tag 格式不合法。修法：按报错行号逐行核对指令拼写与 `FROM` 语法，注释单独成行，构建前用 `docker build --check .`（BuildKit）先做静态检查。