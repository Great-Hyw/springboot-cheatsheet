---
id: docker-runtime-limits
topic: docker
title: 资源限制、健康检查与重启策略
level: 进阶
readingMinutes: 9
summary: 讲清内存、CPU、PID 三类限制的默认值与写法，再说明 restart 策略、HEALTHCHECK 参数、日志轮转和退出码定位。
tags: [资源限制, 健康检查, 重启策略, 退出码]
sources:
  - https://docs.docker.com/config/containers/resource_constraints/
  - https://docs.docker.com/config/containers/start-containers-automatically/
  - https://docs.docker.com/config/containers/logging/configure/
related:
  - docker/docker-compose
  - docker/docker-security
  - docker/docker-troubleshoot
---

## 一句话答案

容器默认不限制内存和 CPU，一个跑飞的进程能把宿主拖垮，所以生产容器要显式限制。内存用 `-m` 和 `--memory-swap`，CPU 用 `--cpus`（绝对上限）和 `--cpu-shares`（相对权重），进程数用 `--pids-limit`。超内存会被内核 OOM 杀掉、退出码 137；restart 策略和健康检查是两回事，健康检查只记录状态，不会触发重启。

## 配置清单

资源限制、健康检查、重启策略和日志相关的参数集中在这张表里。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `--memory` | 不限 | 限制容器可用的物理内存 | 超限被内核 OOM 杀掉，退出码 137 |
| `-m` | 不限 | `--memory` 的短写法 | 与 `--memory` 等价，写一个即可 |
| `--memory-swap` | 未设置（swap 上限默认等于内存限额，总量约 2 倍） | 限制内存加 swap 的总量 | 设成与 `--memory` 相同表示禁用 swap |
| `--memory-reservation` | 未设置 | 软限制，内存紧张时才回收 | 不影响正常用量，只影响回收顺序 |
| `--cpus` | 不限 | 限制可用 CPU 核数，可写小数 | 1.5 表示最多一个半核 |
| `--cpu-shares` | 1024 | CPU 相对权重，不是核数 | 只在争抢时按比例分配 |
| `--cpuset-cpus` | 不限 | 绑定到指定物理核 | 写 `0,1` 或 `0-3` |
| `--pids-limit` | 不限 | 限制容器内进程与线程总数 | 防 fork 炸弹，线程也计入 |
| `--restart` | no | 容器退出后的重启策略 | no/on-failure/always/unless-stopped |
| `--health-cmd` | 无 | 健康检查命令，退出码 0 为健康 | Dockerfile 里对应 `HEALTHCHECK` |
| `--log-opt` | 无 | 配置日志驱动的参数 | 常用 `max-size` 与 `max-file` 做轮转 |
| `docker stats` | 无 | 实时查看 CPU、内存、网络占用 | `--no-stream` 只取一次快照 |

## 用法与示例

### ① 限制内存，并定位 OOM

内存限制是生产上最该先配的一项。只写 `-m` 时容器还能用 swap，想彻底钉死就把 `--memory-swap` 设成和 `--memory` 一样；进程超限会被 OOM Killer 杀掉，表现为容器退出而不是报错。

```bash
# 限制内存 256M 且禁用 swap：两个值相同表示没有额外 swap 可用
docker run -d --name api -m 256m --memory-swap 256m demo/api:1.0

# 没有 -m 时容器能用多少内存取决于宿主，压测前先确认限额真的生效
docker stats --no-stream api

# 看 OOMKilled 和退出码：true 表示被内核杀掉，137 就是典型结果
docker inspect --format '{{.State.OOMKilled}} {{.State.ExitCode}}' api
```

### ② CPU：--cpus 是上限，--cpu-shares 是权重

这两个参数容易混。`--cpus` 是绝对上限，超过就限流；`--cpu-shares` 只是争抢时的分配比例，单独跑时仍然能占满空闲核。要限制单容器跑飞用前者，要让多个容器按重要性分 CPU 用后者。

```bash
# --cpus 是绝对上限：1.5 表示最多用一个半核，适合限制单容器跑满
docker run -d --name worker --cpus 1.5 demo/worker:1.0

# --cpu-shares 是相对权重：默认 1024，争抢时按 1024:512 分配
docker run -d --name low --cpu-shares 512 demo/worker:1.0

# 看实时使用率；--cpus 打满会贴着上限，--cpu-shares 只在争抢时有意义
docker stats --no-stream worker low
```

### ③ PID 与 ulimit：防止进程和句柄打爆

进程数限制挡住 fork 炸弹和线程泄漏，打开文件数限制挡住连接泄漏。两者超限的表现不一样：前者是容器内创建进程失败，后者是应用报 too many open files，所以排障时要分清。

```bash
# 限制进程与线程总数，线程也计入；fork 炸弹会在这里被拦住
docker run -d --name agent --pids-limit 200 demo/agent:1.0

# ulimit 限制打开文件数，数据库、网关类容器通常要调高
docker run -d --name db --ulimit nofile=65536:65536 mysql:8.4

# 进容器看实际生效的 ulimit，确认启动参数没被镜像里的默认值覆盖
docker exec agent sh -c 'ulimit -a'
```

### ④ restart 策略：退出之后拉不拉起来

四种策略的区别只在「什么情况下重启」和「daemon 重启后管不管」。`always` 连手动停掉的容器在 dockerd 重启后也会拉起，`unless-stopped` 不会，所以生产更常用后者。

```bash
# no 是默认值：进程退出后容器停在 Exited，不会自动拉起
docker run -d --name once --restart no demo/api:1.0

# on-failure 只在非 0 退出时重启，:3 表示最多重试三次
docker run -d --name flaky --restart on-failure:3 demo/api:1.0

# always 在 daemon 重启后也会拉起；unless-stopped 不拉起被手动停掉的容器
docker run -d --name svc --restart unless-stopped demo/api:1.0
```

### ⑤ HEALTHCHECK 与日志轮转

健康检查用容器内的命令探测，默认每 30 秒一次、超时 30 秒、连续失败 3 次标记 unhealthy，但注意它不会触发重启。日志不轮转则是磁盘被吃满的常见原因，`json-file` 驱动要显式配 `max-size` 和 `max-file`。

```dockerfile
# 基础镜像
FROM eclipse-temurin:21-jre
# 健康检查默认 interval=30s、timeout=30s、start-period=0s、retries=3
HEALTHCHECK --interval=10s --timeout=3s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/actuator/health || exit 1
# 容器入口，收到 SIGTERM 后由应用自己做优雅停机
CMD ["java", "-jar", "/app/app.jar"]
```

```bash
# 日志不轮转会 24 小时吃满磁盘，json-file 驱动加 max-size 与 max-file
docker run -d --name api --log-driver json-file \
  --log-opt max-size=10m --log-opt max-file=3 demo/api:1.0

# 确认日志配置生效：看 LogConfig 里的 Type 和 Config 字段
docker inspect --format '{{.HostConfig.LogConfig}}' api
```

## 底层它是干嘛的

资源限制由 Linux cgroups 负责：内存限额写进 cgroup 的 memory 控制器，超限时内核的 OOM Killer 选择进程杀掉；CPU 配额换算成 cgroup 的 quota/period，权重换算成 shares；PID 限制则来自 pids 控制器。restart 策略由 dockerd 观察容器退出状态后决定是否重新拉起，跟应用是否健康无关；健康检查是 dockerd 周期性在容器里执行探测并记录状态。日志驱动决定 stdout/stderr 落到哪里，json-file 驱动就是按容器目录写文件，所以需要靠 `--log-opt` 控制文件大小。

## 追问与加分点

- **容器被 OOM 杀掉，退出码是多少？** 137，本质是 128 加信号 9；`docker inspect` 里的 OOMKilled 字段会同时为 true。
- **`--memory` 和 `--memory-swap` 什么关系？** 后者是内存加 swap 的总配额，设成和内存相同就是禁用 swap，设成 -1 表示 swap 不限。
- **`--cpu-shares` 能限制 CPU 使用率吗？** 不能，它只是争抢时的相对权重，单独跑时仍能占满空闲核，要硬上限用 `--cpus`。
- **restart=always 和 unless-stopped 有什么区别？** 手动停掉容器后，daemon 重启时 always 会拉起、unless-stopped 不会。
- **健康检查失败会自动重启吗？** 不会，restart 策略不看健康状态；要么用外部编排工具处理，要么在应用侧做自愈。

## 别踩的坑

- **现象**：容器运行一段时间后突然消失，`docker ps -a` 里状态是 Exited (137)。**原因**：内存用量超过 `--memory` 限额，被内核 OOM Killer 杀掉。**修法**：调大限额或用 `docker stats`、`docker inspect` 确认 OOMKilled，再按实际用量配置。
- **现象**：给容器配了 `--cpus 1`，压测时 CPU 使用率还是能到两个核。**原因**：`--cpu-shares` 和 `--cpus` 写混了，权重不限制上限。**修法**：要硬上限统一用 `--cpus`，并在 `docker stats` 里确认使用率贴着限额。
- **现象**：磁盘被写满，`docker system df` 显示容器日志占了大头。**原因**：`json-file` 日志驱动默认不轮转，单个文件无限增长。**修法**：加 `--log-opt max-size=10m --log-opt max-file=3`，或在 daemon 配置里统一设置。
- **现象**：容器状态一直是 unhealthy，但业务日志看起来正常。**原因**：健康检查命令在容器里不存在（如精简镜像没有 wget/curl），探测直接失败。**修法**：换成镜像里有的命令（如 nc、应用自带探针），或先 `docker exec` 手动执行一遍。