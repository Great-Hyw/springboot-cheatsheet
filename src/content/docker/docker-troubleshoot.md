---
id: docker-troubleshoot
topic: docker
title: Docker 排障：起不来、连不上、占满盘
level: 进阶
readingMinutes: 8
summary: 按起不来、连不上、占满盘三类故障给出排查顺序，附退出码对照和定位命令。
tags: [排障, 退出码, 日志, 磁盘]
sources:
  - https://docs.docker.com/reference/cli/docker/system/df/
  - https://docs.docker.com/engine/containers/
  - https://docs.docker.com/reference/cli/docker/container/logs/
related:
  - docker/docker-image-container
  - docker/docker-network
  - docker/docker-runtime-limits
  - docker/docker-storage
---

## 一句话答案

容器起不来先看 `docker ps -a` 的 STATUS 和退出码，再看 `docker logs --tail 200` 的最后几行，两样都拿不到原因时用 `docker inspect -f '{{.State.ExitCode}}'`；连不上先 `docker port` 确认映射，再进容器自己访问一次，最后看自定义网络里的 DNS；磁盘占满先 `docker system df -v` 定位是镜像层、构建缓存还是日志，再决定 prune 哪个。这三条线的共同点是：先定位在哪一层，再动手清或改，别一上来就重启和删容器。

## 配置清单

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `docker ps -a` | 无 | 列出全部容器，含已退出的 | 排障第一步，先看 STATUS 和 Exited 码 |
| `docker logs` | 无 | 查看容器标准输出和标准错误 | 配 `--tail 200`、`--since 10m`、`-f` 使用 |
| `docker inspect` | 无 | 查看容器或镜像的完整 JSON 元数据 | `-f '{{.State.ExitCode}}'` 直接取退出码 |
| `docker exec` | 无 | 进入运行中的容器执行命令 | `-it sh`；distroless 镜像里没有 shell |
| `docker stats` | 无 | 实时看 CPU、内存和 IO | `--no-stream` 只取一次，适合脚本 |
| `docker events` | 无 | 订阅 daemon 事件流 | 排查容器反复重启的最快方式 |
| `docker system df` | 无 | 统计镜像、容器、卷、构建缓存占用 | 加 `-v` 看每一项明细 |
| `docker system prune` | 无 | 清理停止的容器、悬空镜像、无用网络 | 加 `-a` 连没被引用的镜像一起清 |
| `docker builder prune` | 无 | 清理构建缓存 | 磁盘占满经常是构建缓存背锅 |
| `docker port` | 无 | 查看容器当前端口映射 | 确认 `-p` 到底有没有生效 |
| `docker network inspect` | 无 | 查看网络里有哪些容器、各自的 IP | 容器互连和 DNS 问题的入口 |
| `--tail` | 无 | 只输出最后 N 行日志 | 日志单文件几百 MB 时必备 |

## 用法与示例

### ① 起不来：先看状态和退出码

容器启动失败时日志往往只有几行，先确认它到底是没起来还是起来后退出了。`docker ps -a` 的 STATUS 会写明 `Exited (1)` 这类信息，再配合日志和退出码，基本能锁定方向。

```bash
# 第一步永远是 ps -a：STATUS 是 Exited 还是 Up，决定后面查什么
docker ps -a

# 日志先 tail 最近 200 行，别让几万行输出把真正的原因刷掉
docker logs --tail 200 myapp

# 日志没线索就看退出码，137、1、127 分别对应完全不同的排查方向
docker inspect -f '{{.State.ExitCode}}' myapp
```

### ② 退出码对照：137 是 OOM，127 是命令不存在

退出码是进程自己带出来的状态，比日志更稳定。137 说明进程被 SIGKILL 杀掉，容器场景里最常见的原因是内存超限；143 是 SIGTERM 后的正常退出路径；126 和 127 出在启动命令本身，跟应用代码无关。

```bash
# 137 且 OOMKilled=true：内存顶到 --memory 上限被内核杀，不是 JVM 自己抛的
docker inspect -f '{{.State.OOMKilled}}' myapp

# 143 是收到 SIGTERM 正常退出，137 是 SIGKILL；对照就知道是停机还是被杀
docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' myapp

# 126/127 说明启动命令不可执行或不存在，去看镜像的 ENTRYPOINT 而不是应用日志
docker inspect -f '{{.Config.Entrypoint}}' myapp
```

### ③ 镜像里的启动命令为什么找不到

127 几乎都是路径不对或命令不在镜像里：ENTRYPOINT 写成了相对路径、基础镜像换了导致 `sh` 或 `java` 不存在、挂了卷把 `/app` 覆盖成空目录。最快的办法是用 `--entrypoint` 临时覆盖进去看一眼。

```dockerfile
# 基础镜像决定有哪些命令：alpine 没有 bash，distroless 连 sh 都没有
FROM eclipse-temurin:21-jre

# 用绝对路径拷 jar，COPY 的源必须在构建上下文里，否则构建就失败
COPY target/myapp-1.0.0.jar /app/app.jar

# ENTRYPOINT 用 exec 形式写绝对路径，避免相对路径和 shell 解析带来的 127
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
```

```bash
# 覆盖 ENTRYPOINT 进去看文件在不在：127 通常是镜像里根本没有这个命令
docker run --rm --entrypoint sh myapp:1.0 -c 'ls -l /app'

# 直接指定 java 跑一次，确认基础镜像里有 java 且版本对得上
docker run --rm --entrypoint java myapp:1.0 -version

# 构建完先本地跑一次再推仓库，别把根本起不来的镜像发出去
docker build -t myapp:1.0 .
```

### ④ 连不上：端口、绑定地址、网络三查

宿主访问不通，先确认容器还在不在、端口映射有没有生效；容器内自己访问正常而宿主不通，通常是服务只监听了 127.0.0.1，或者 `-p` 写成了容器端口在前。两个容器互相访问不通，多半是用了默认 bridge 网络，那里没有服务名 DNS。

```bash
# 先看映射：没 -p、映射写反、或者端口被别的容器占了都在这里暴露
docker port myapp

# 容器内部自己访问一次：容器内通、宿主不通，问题就在映射或监听地址
docker exec -it myapp sh -c 'wget -qO- http://127.0.0.1:8080/actuator/health'

# 容器互访不通时看网络：默认 bridge 不做名字解析，自定义网络才有 DNS
docker network inspect myapp_default
```

### ⑤ 占满盘：先 df -v 定位，再按类型清

磁盘满最常见的是镜像层、构建缓存和容器日志三类。`docker system df -v` 会分别列出镜像、容器、卷和构建缓存的占用，先看哪一项最大再动手；直接 `docker system prune -a` 会把还要用的镜像一起删掉。

```bash
# 先看总量再决定清什么：镜像、容器、卷、构建缓存各占多少一目了然
docker system df -v

# 构建缓存经常是最大头：清掉不影响现有镜像，下次构建再慢慢攒
docker builder prune -f

# 再清停止的容器和没被引用的镜像；-a 连不用的镜像也删，确认后再执行
docker system prune -a -f
```

### ⑥ 反复重启：用事件流和 restart 策略兜底

容器自己不停重启时，日志会被冲掉，退出码也只剩最后一次。`docker events` 能看到 exit 和 start 的时间点，配合 `--filter` 锁定单个容器；restart 策略只负责把容器拉起来，不负责判断应用是否健康。

```bash
# 订阅最近 10 分钟的事件，只看这个容器：能看出是不是反复 exit 再 start
docker events --since 10m --filter container=app

# 持续跟日志：进程退出前最后几行通常就是原因
docker logs -f --tail 100 app

# 看退出那一刻的资源曲线，内存贴着上限就是 OOM 的信号
docker stats --no-stream app
```

```yaml
# restart 策略和健康检查是两件事：一个管拉起来，一个只管标状态
services:
  app:
    image: myapp:1.0
    ports:
      - "8080:8080"
    # unless-stopped 比 always 好排障：手动 stop 之后不会再被自动拉起
    restart: unless-stopped
    healthcheck:
      # 探针失败只会把容器标成 unhealthy，不会触发重启，别指望它兜底
      test: ["CMD-SHELL", "wget -qO- http://localhost:8080/actuator/health | grep UP"]
      interval: 15s
      timeout: 3s
      retries: 3
```

## 底层它是干嘛的

`docker` 命令本身只是客户端，它把请求发给 `dockerd`，`dockerd` 再通过 `containerd` 调 `runc` 创建容器进程，所以「命令报错」和「容器里应用报错」是两层完全不同的故障。退出码是容器里 1 号进程的退出状态，由内核回收进程时记录，`docker inspect` 直接读这份记录；`137` 是 128 加信号 9，说明进程没走正常退出路径。日志、状态、网络配置、卷挂载点都由 `dockerd` 维护在本地存储和元数据里，`docker ps`、`inspect`、`events` 只是在读这些记录。磁盘占用的三层来源也在这：镜像层在存储驱动目录，构建缓存在 builder 的缓存目录，容器日志按日志驱动写文件，`system df` 就是把这三块汇总给你看。排障的本质是先判断故障落在客户端命令、daemon、容器进程还是应用自身，再选对应的命令。

## 追问与加分点

- **容器退出码 137 和 JVM 的 OutOfMemoryError 怎么区分？** 137 是内核杀的整个进程，日志里没有堆栈、`OOMKilled=true`；OutOfMemoryError 是 JVM 自己抛的，堆栈和 GC 日志都在，进程可能还没退出。
- **为什么 `docker logs` 什么都看不到？** 应用日志没写到标准输出，或者容器根本没起来；日志驱动不是 json-file 时 `docker logs` 也可能读不到。
- **容器能 ping 通但连不上服务端口，问题在哪？** 网络层通、传输层不通，多半是服务只监听 127.0.0.1 而不是 0.0.0.0，或者端口映射漏了。
- **清理磁盘为什么删了镜像空间没回来？** 镜像还被容器引用，或者构建缓存没清；`docker system df -v` 能看出空间到底还在哪一项。
- **`docker compose logs` 和 `docker logs` 有什么区别？** 前者会汇总 compose 项目下所有服务的日志并加前缀，排查多容器互相影响时更方便。

## 别踩的坑

- 现象：容器反复重启，日志每次都被冲掉看不到原因。原因：restart 策略把退出的容器立刻拉起，上一次的输出很快被覆盖。修法：先 `docker update --restart=no app` 停掉自动重启，再 `docker logs --tail 200` 和 `docker events` 定位。
- 现象：宿主访问 `http://localhost:8080` 一直连不上，容器里 `curl localhost:8080` 正常。原因：应用只监听了 127.0.0.1，或者 `-p` 写成了容器端口在前。修法：让服务监听 0.0.0.0，映射写成 `-p 8080:8080` 并用 `docker port` 确认。
- 现象：两个容器用服务名互访报 `Name or service not known`。原因：用的是默认 bridge 网络，它不做容器名 DNS 解析。修法：`docker network create appnet`，两个容器都 `--network appnet`，再用服务名访问。
- 现象：磁盘反复占满，清完没几天又满。原因：容器日志没配轮转，或者 CI 每次构建都往本地构建缓存里堆。修法：daemon.json 里配 `log-opts` 的 `max-size`、`max-file`，并定期 `docker builder prune`。
- 现象：`docker run` 直接报错退出，容器根本没创建。原因：参数写错（125）、镜像名打错、端口已被占用，这类错误属于客户端或 daemon 层。修法：先看命令行回显的错误信息，再 `docker ps -a` 确认端口和名字冲突。
- 现象：所有 `docker` 命令都报 `Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?`。原因：daemon 没启动、当前用户不在 `docker` 组没有 socket 权限，或 `DOCKER_HOST`/`docker context` 指向了不存在的远端。修法：`systemctl status docker` 确认 daemon，`sudo usermod -aG docker $USER` 后重新登录，再用 `docker context ls` 核对当前上下文。