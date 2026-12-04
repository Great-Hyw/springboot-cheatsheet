---
id: docker-image-container
topic: docker
title: 镜像、容器与仓库：三者到底什么关系
level: 入门
readingMinutes: 6
summary: 从 docker pull 到 docker run，把镜像、容器、仓库三者的关系讲清楚，顺带说明 tag 与 digest 的差别。
tags: [镜像, 容器, 仓库, 分层]
sources:
  - https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-an-image/
  - https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-a-container/
  - https://docs.docker.com/reference/cli/docker/image/
related:
  - docker/dockerfile-instructions
  - docker/docker-build-multistage
  - docker/docker-registry-ci
---

## 一句话答案

镜像是一份只读的分层文件系统模板；容器是「镜像 + 一层可写层 + 一组被隔离的进程」；仓库（registry）是存放镜像层、并按 tag 或 digest 提供下载的地方。`docker run` 实际做了三件事：拉镜像、加一层可写层创建容器、启动容器里的 1 号进程。

## 配置清单

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `docker pull` | 无 | 从仓库拉取镜像到本地 | 不写 tag 时按 latest 处理 |
| `docker images` | 无 | 列出本地镜像 | `-a` 连中间层镜像一起显示 |
| `docker tag` | 无 | 给同一镜像再加一个名字（repo:tag） | 只加引用，不复制层 |
| `docker run` | 无 | 本地没有镜像时先拉取，再创建容器并启动 | `--rm` 退出即删；`-d` 后台运行 |
| `docker ps` | 无 | 列出运行中的容器 | `-a` 含已退出；`-q` 只输出 ID |
| `docker inspect` | 无 | 查看镜像或容器的完整 JSON 元数据 | 输出是数组，取第一个用 `.[0]` |
| `docker history` | 无 | 查看镜像每一层的命令与大小 | 排查镜像为什么这么大 |
| `docker rmi` | 无 | 删除本地镜像 | 被容器引用时要先删容器 |
| `docker save` | 无 | 把镜像（含各层与 tag）导出成 tar | 离线迁移用，配 `-o` 指定文件 |
| `docker load` | 无 | 从 tar 文件导入镜像 | 与 save 成对使用 |
| `docker system df` | 无 | 查看镜像、容器、卷、构建缓存的占用 | 加 `-v` 看每一项明细 |

## 用法与示例

### ① 一次 docker run 到底发生了什么

下面四条命令把 `docker run` 拆开看：先按 tag 拉镜像，再创建容器并映射端口，最后确认状态、进容器里看一眼。`-p 8080:80` 是把宿主机的 8080 转发到容器的 80 端口，不是「暴露」容器端口。

```bash
# 拉取带 tag 的镜像：tag 决定拿哪个版本，不写 tag 就等同于 latest
docker pull nginx:1.27-alpine

# 创建并启动容器：-d 后台运行，--name 起名，-p 宿主机端口:容器端口
docker run -d --name web -p 8080:80 nginx:1.27-alpine

# 看容器是否在跑：STATUS 出现 Up 才算启动成功
docker ps --filter name=web

# 进容器内部看一眼：容器里是一个独立的小文件系统
docker exec -it web sh
```

### ② 本地没有镜像，容器也能跑起来吗

能。`docker run` 发现本地没有对应镜像时会先 pull，pull 失败才报错。另外要记住：容器退出不等于删除，去掉 `--rm` 的容器会留在 `docker ps -a` 里，占着名字和可写层。

```bash
# 给容器起名 demo：本地没有 hello-world 镜像时会先拉取，再运行
docker run --rm --name demo hello-world

# 不加 --rm 的容器退出后仍然存在，用 -a 能看到 Exited 状态
docker run --name demo2 hello-world
docker ps -a

# 容器名全局唯一，重复使用会报 Conflict，所以先删掉旧容器
docker rm demo2
```

### ③ 同一镜像为什么能有多个名字

`docker tag` 只是给镜像再加一个引用，层完全不动，所以 `docker images` 里两行的 IMAGE ID 相同。推送到仓库必须用「仓库地址/命名空间/名字:tag」的完整名字，并且先 `docker login`，否则 push 会被 denied。

```bash
# 给镜像打两个名字：一个给本地用，一个带仓库地址用于推送
docker tag nginx:1.27-alpine web/nginx:1.27
docker tag nginx:1.27-alpine web/nginx:latest

# 两个 tag 指向同一个 IMAGE ID，磁盘上并没有多一份数据
docker images web/nginx

# 登录仓库后再推送；不 login 直接 push 会 denied
docker login
docker push web/nginx:1.27
```

### ④ 最短的 Dockerfile：镜像也能自己做

镜像不只能从仓库拉，还能用 Dockerfile 构建。下面这段没有一行是多余的：以 alpine 为基础镜像，装一个 curl，声明容器启动时跑什么；`docker build` 会把它构建成本地镜像，最后的 `.` 是构建上下文。

```dockerfile
# 基础镜像：镜像的第一层，后面的指令都叠在它之上
FROM alpine:3.20

# 安装依赖：RUN 里的操作会形成新的一层，--no-cache 顺手减少体积
RUN apk add --no-cache curl

# 容器启动时执行的默认命令，进程结束容器就退出
CMD ["curl", "--version"]
```

```bash
# 构建并打 tag；最后的 . 表示构建上下文是当前目录
docker build -t demo/curl:1.0 .

# 用构建出来的镜像跑一次，验证 CMD 确实生效
docker run --rm demo/curl:1.0
```

### ⑤ 镜像层、缓存与磁盘清理

镜像按层存储，层可以在多个镜像之间共享，所以删掉一个 tag 往往不会马上释放空间。排查先用 `docker history` 看哪一层最大，再用 `docker system df` 看总体占用，最后清掉悬空镜像。

```bash
# 看每一层的命令与大小，找出把镜像撑大的那一步
docker history nginx:1.27-alpine

# 汇总镜像、容器、卷、构建缓存各占了多少磁盘
docker system df -v

# 清理悬空镜像（没有 tag 也没被任何镜像引用的层）
docker image prune -f
```

## 底层它是干嘛的

镜像本质上是「带元数据的只读层堆叠」：每一层是一份文件系统 diff，再加一个记录层顺序和启动配置的 manifest；层用内容哈希命名，所以相同的层可以在多个镜像、多台机器之间复用。容器是在镜像层之上再叠一层可写层，再套上 Linux 的 namespace（隔离进程号、网络、文件系统视图）和 cgroup（限制 CPU、内存），容器里的 1 号进程就是那条启动命令。仓库（registry）由 manifest 引用一堆层 blob，pull 时只下载本地缺失的层。tag 是可变的指针，digest 是内容哈希因而不可变。理解这三层职责，就能解释为什么删了容器数据会丢、为什么两个 tag 能指向同一份镜像却不多占磁盘。

## 追问与加分点

- 镜像和容器能不能类比成类和对象？这个类比哪里不准确？——只能帮记忆；容器本质是宿主内核上的普通进程，隔离靠 namespace/cgroup 而不是虚拟化。
- 为什么同一个镜像 `docker tag` 两次，`docker images` 里 IMAGE ID 一样，磁盘却没有翻倍？
- 仓库里的 tag 和 digest 有什么区别？生产环境为什么更推荐按 digest 拉镜像？
- `docker save` 和 `docker export` 都能导出，区别是什么？——save 保留镜像层与 tag；export 只导出容器当前的文件系统，丢掉历史和元数据。
- 删除镜像时提示 `image is being used by stopped container`，为什么已经停止的容器也算占用？

## 别踩的坑

- 现象：`docker run nginx` 启动容器，改了里面的页面，`docker rm` 之后再 run 页面又变回原样。原因：改动写在容器可写层，`docker rm` 时随容器一起删除，镜像本身没变。修法：要持久化的数据用 `-v 卷名:/路径` 或 bind mount 挂到宿主机。
- 现象：`docker pull nginx` 很慢甚至报 `toomanyrequests`。原因：Docker Hub 对匿名拉取有速率限制（按来源 IP 计），共享出口 IP 很容易触顶。修法：`docker login` 后再拉，或改用私有仓库、镜像加速。
- 现象：`docker rmi` 报 `image is being used by stopped container`。原因：镜像仍被已停止的容器引用，停止不等于删除。修法：`docker ps -a` 找到容器，`docker rm` 之后再删镜像。
- 现象：容器里 `curl localhost` 正常，宿主机访问 `localhost:8080` 却不通。原因：没写 `-p`，或容器里的服务只监听了 127.0.0.1。修法：`-p 8080:80` 并让服务监听 0.0.0.0。
- 现象：重复启动同名容器报 `Conflict. The container name "/web" is already in use`。原因：容器名全局唯一，旧容器还留着。修法：`docker rm -f web`，或改用 `--rm` 让容器退出即删。
- 现象：拉镜像报 `manifest for nginx:notexist not found` 或 `pull access denied for xxx, repository does not exist or may require 'docker login'`。原因：tag 不存在、镜像名拼错，或私有仓库未登录/无拉取权限。修法：核对镜像名与 tag（必要时用 digest），私有仓库先 `docker login`；`toomanyrequests` 与权限错误要分开看，别混为一谈。