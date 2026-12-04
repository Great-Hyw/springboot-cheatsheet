---
id: docker-network
topic: docker
title: 容器网络：bridge、host 与自定义网络
level: 进阶
readingMinutes: 9
summary: 默认 bridge 上容器只能用 IP 互访，换成自定义网络才有按容器名的 DNS；顺带讲清端口发布、host 模式和排查顺序。
tags: [网络, bridge, DNS, 端口映射]
sources:
  - https://docs.docker.com/engine/network/
  - https://docs.docker.com/reference/cli/docker/network/
  - https://docs.docker.com/reference/cli/docker/container/run/
related:
  - docker/docker-compose
  - docker/docker-troubleshoot
  - docker/dockerfile-instructions
  - project/project-deploy
---

## 一句话答案

Docker 默认给每个容器接一个 bridge 网络，但默认 bridge 上没有 DNS，容器之间只能用 IP 互访。要按容器名访问就自己 `docker network create` 一个自定义 bridge，它自带内嵌 DNS。要对外提供服务用 `-p` 发布端口，跟容器在哪个网络无关；host 模式让容器直接共享宿主网络栈，只适合 Linux 且要清楚端口会冲突。

## 配置清单

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `docker network create` | 驱动为 bridge | 建一个自定义网络 | 自定义网络自带 DNS，这是它和默认 bridge 的关键差别 |
| `docker network ls` | 无 | 列出所有网络 | `--filter driver=bridge` 只看 bridge |
| `docker network inspect` | 无 | 看网络里有哪些容器、子网和网关 | 排查连不上的第一站 |
| `docker network connect` | 无 | 把运行中的容器接进另一个网络 | 一个容器可以同时接多个网络 |
| `docker network disconnect` | 无 | 把容器从网络摘下来 | 摘除失败时可加 `-f` 强制 |
| `docker network prune` | 无 | 删掉没容器使用的自定义网络 | 内置的 bridge/host/none 不会被删 |
| `--network` | `bridge` | 指定容器加入哪个网络 | `host`、`none` 是内置的特殊值 |
| `--network-alias` | 无 | 给容器在网络上加别名 | 同一网络内用别名也能解析 |
| `-p` | 无 | 发布端口，把宿主端口转到容器端口 | 左侧宿主、右侧容器；`127.0.0.1:8080:80` 只绑回环 |
| `-P` | 无 | 把 EXPOSE 的端口随机映射到宿主 | 适合本地临时验证 |
| `--dns` | 继承宿主或 daemon 配置 | 指定容器内的 DNS 服务器 | 自定义网络的内嵌 DNS 优先解析容器名 |
| `--add-host` | 无 | 往容器 /etc/hosts 加一条记录 | Linux 访问宿主用 `--add-host=host.docker.internal:host-gateway` |
| `extra_hosts` | 无 | Compose 里加 hosts 记录 | 写法 `"host.docker.internal:host-gateway"` |
| `network_mode` | 无 | Compose 里等价于 `--network` | 设成 `service:db` 可共享别的服务网络栈 |

## 用法与示例

### ① 默认 bridge：容器之间只能用 IP 互访

`docker run` 不写 `--network` 就接默认 bridge，它没有内嵌 DNS，容器名解析不了，只能先 `inspect` 拿到 IP 再互访。IP 在容器重建后会变，所以这种方式只适合临时验证。

```bash
# 两个容器都接默认 bridge，先起一个 redis 当被访问方
docker run -d --name redis redis:7-alpine

# 拿它的 IP：默认 bridge 上只能靠这个地址互访
docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' redis

# 另起一个容器用上一步拿到的 IP 去连，直接 ping 容器名会失败
docker run --rm redis:7-alpine ping -c 1 172.17.0.2
```

### ② 自定义网络：按容器名和别名解析

用 `docker network create` 建出来的自定义 bridge 内置 DNS，同一网络里的容器可以直接用容器名或 `--network-alias` 起的别名访问。这也是 Compose 里 service 名能当主机名用的原因。

```bash
# 建自定义网络：Docker 会分配子网，并为它启动内嵌 DNS
docker network create shopnet

# 两个容器加入同一网络，分别叫 db 和 api
docker run -d --name db --network shopnet redis:7-alpine
docker run -d --name api --network shopnet -p 8080:8080 demo/api:1.0

# 在 api 里直接 ping db：名字会被内嵌 DNS 解析成容器 IP
docker exec -it api ping -c 1 db

# 看这个网络上挂了哪些容器、各自有哪些别名
docker network inspect shopnet
```

### ③ 端口发布：-p、只绑回环与 -P

端口发布是把宿主端口转发到容器端口，和容器加入哪个网络无关；不写 `-p` 的容器只能被同网络的其他容器访问。写 `127.0.0.1:8080:80` 只绑回环地址，适合本地调试，别指望外部机器能连上。

```bash
# 发布端口：宿主 8080 → 容器 80，-d 表示后台运行
docker run -d --name web -p 8080:80 nginx:1.27-alpine

# 只绑回环：外部机器访问不到，本机 curl 127.0.0.1:8080 可以
docker run -d --name web-local -p 127.0.0.1:8080:80 nginx:1.27-alpine

# 看端口映射结果，确认宿主端口和容器端口对得上
docker port web
```

```dockerfile
# 应用镜像只声明自己监听 8080，接哪个网络是运行时 docker run 决定的
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY app.jar app.jar

# EXPOSE 只是元数据：不写 -p 时这个端口不会被发布到宿主机
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
```

### ④ host 网络：共享宿主网络栈

host 模式让容器不再拥有独立的网络命名空间，直接看到宿主的网卡和端口，所以不用 `-p` 也能被访问。代价是端口直接和宿主冲突，而且 Docker Desktop 上的表现和 Linux 不同，别当通用方案。

```bash
# host 模式：容器监听 80 就等于宿主监听 80，不需要端口映射
docker run -d --name web-host --network host nginx:1.27-alpine

# 不用 -p，直接访问宿主 80 就能看到页面
curl -I http://127.0.0.1

# 确认容器网络模式是 host 而不是 bridge
docker inspect -f '{{.HostConfig.NetworkMode}}' web-host
```

### ⑤ 容器访问宿主，以及连不上时怎么查

容器里访问宿主要用 `host.docker.internal` 这个域名，Linux 上需要显式把它指到网关。连不上时按顺序查：网络里有没有目标容器、名字能不能解析、端口有没有发布，三层分开定位比乱试快得多。

```bash
# Linux 上让容器能解析宿主：把 host.docker.internal 指向默认网关
docker run --rm --add-host=host.docker.internal:host-gateway curlimages/curl \
    -sS http://host.docker.internal:8080/actuator/health

# 排查：先看网络里有没有目标容器
docker network inspect shopnet --format '{{range .Containers}}{{.Name}} {{end}}'

# 再在容器里试解析和连通，DNS 问题和端口问题分开判断
docker exec -it api nslookup db
docker exec -it api ping -c 1 db
```

```yaml
services:
  api:
    image: demo/api:1.0
    # 容器内用 host.docker.internal 访问宿主上的依赖
    extra_hosts:
      - "host.docker.internal:host-gateway"
    networks:
      - shopnet
  db:
    image: redis:7-alpine
    # 同一自定义网络：api 里可以直接用 db 当主机名
    networks:
      - shopnet

networks:
  shopnet:
    # 自定义网络，Compose 会为它创建带 DNS 的 bridge
    name: shopnet
```

### ⑥ 网络管理：connect、disconnect 与 prune

运行中的容器可以用 `docker network connect` 临时接进另一个网络，不用重建；调完再 `disconnect`，容器本身不受影响。悬空的自定义网络会一直占着子网，定期 `prune` 一下，内置网络不会被删。

```bash
# 把正在跑的 api 接进另一个网络，适合临时联调
docker network connect monitoring api

# 调完摘下来，容器继续跑，只是不再属于那个网络
docker network disconnect monitoring api

# 列出所有网络，看有没有没人用的自定义网络残留
docker network ls

# 清掉没有容器使用的自定义网络
docker network prune -f
```

## 底层它是干嘛的

每个容器有自己的网络命名空间，里面能看到一张虚拟网卡；Docker 在宿主机上建一对 veth，一头插进容器的命名空间，另一头接在宿主侧的网桥上，容器就这样「插」进了一个二层网络。默认 bridge 和自定义 bridge 都是这个结构，区别在自定义网络额外跑了内嵌 DNS，能把容器名和别名解析成 IP。`-p` 发布端口时，Docker 在宿主上写 iptables 的 DNAT 规则，把目标端口改写到容器 IP 上，所以它和网络驱动是两层东西。host 模式干脆不建新的网络命名空间，容器直接用宿主的网卡和端口表，因此没有隔离也就没有映射。`--network none` 则只留一个 lo 回环。

## 追问与加分点

- **默认 bridge 和自定义 bridge 最关键的差别是什么？** 自定义网络有内嵌 DNS，容器名和别名能解析；默认 bridge 只能靠 IP，且要手动 `--link` 那种老办法。
- **`-p 8080:80` 两个端口哪个是宿主哪个是容器？** 左边宿主、右边容器；反过来写会连不上，因为服务并不监听宿主那个端口。
- **为什么 `-p 127.0.0.1:8080:80` 在公司内网别的机器上访问不了？** 只绑了回环地址，只有本机能连；要对外就写 `-p 8080:80` 或绑具体网卡 IP。
- **host 模式能解决端口冲突吗？** 不能，它反而把冲突暴露出来，容器和宿主抢同一个端口；跨平台也不一致，生产别依赖它。
- **容器里访问宿主为什么用 host.docker.internal 而不是 127.0.0.1？** 容器里的 127.0.0.1 是容器自己，宿主地址得靠网关或这个特殊域名指过去。

## 别踩的坑

- 现象：两个容器在同一台机器上，`ping db` 提示 `bad address`，用 IP 却能通。原因：它们接的是默认 bridge，没有 DNS，容器名根本解析不了。修法：`docker network create shopnet` 建自定义网络，两个容器都用 `--network shopnet` 启动。
- 现象：容器里 `curl localhost:8080` 正常，宿主机访问 `localhost:8080` 不通。原因：没写 `-p`，或者写成了 `-p 127.0.0.1:8080:80` 只绑回环，又或者服务只监听 127.0.0.1。修法：补上 `-p 8080:8080`，并让应用监听 0.0.0.0。
- 现象：`docker run -p 8080:80` 报 `port is already allocated`。原因：宿主 8080 已被别的容器或本机进程占用，Docker 的端口映射不会自动换端口。修法：`docker ps` 或 `ss -lntp` 找到占用者，换宿主端口或先停掉旧容器。
- 现象：`docker exec` 进容器访问宿主上的 MySQL，连 `host.docker.internal` 超时。原因：Linux 上这个域名默认不存在，容器不知道宿主地址。修法：启动时加 `--add-host=host.docker.internal:host-gateway`，或在 Compose 里配 `extra_hosts`。
- 现象：服务名互访报 `dial tcp: lookup db on 127.0.0.11:53: no such host`。原因：两个容器不在同一个自定义网络上，或其中一个中途被重连到了默认 bridge；`127.0.0.11` 是 Docker 内嵌 DNS。修法：`docker network inspect <网络名>` 确认两端都列出，重连用 `docker network connect <网络名> <容器>`，再核对服务名与 Compose 服务名一致。