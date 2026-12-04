---
id: docker-registry-ci
topic: docker
title: 镜像仓库与 CI：打标签、推送与拉取
level: 进阶
readingMinutes: 9
summary: 讲清镜像命名、tag 与 digest 的取舍，以及 CI 里登录、构建、多架构推送和缓存复用的正确顺序。
tags: [镜像仓库, CI, 标签, buildx]
sources:
  - https://docs.docker.com/reference/cli/docker/image/push/
  - https://docs.docker.com/build/building/multi-platform/
  - https://docs.docker.com/reference/cli/docker/buildx/build/
related:
  - docker/docker-image-container
  - docker/docker-build-multistage
  - docker/docker-springboot
  - docker/docker-security
---

## 一句话答案

镜像名是「仓库地址/命名空间/名字:tag」，省略仓库地址就默认推 Docker Hub，省略 tag 就默认 latest。tag 只是可变的指针，digest 才是内容哈希，生产部署按 digest 拉取才不会出现同名镜像内容已变的情况。推送前必须 `docker login`，推非 Docker Hub 的仓库要带完整 registry 前缀；CI 里的正确顺序是登录、生成不可变 tag、多架构构建并直接推送、记录 digest。最容易出错的地方不是命令，而是名字写不全和缓存没复用。

## 配置清单

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `docker login` | 无 | 登录仓库，凭据写入 `~/.docker/config.json` | 推送前必须登录，CI 里用 token 代替密码 |
| `docker tag` | 无 | 给镜像加一个带仓库地址的名字 | 只加引用，不复制层 |
| `docker push` | 无 | 把镜像层和 manifest 推到仓库 | 名字不带 registry 前缀会被当成 Docker Hub |
| `docker pull` | 无 | 按 tag 或 digest 拉取镜像 | 生产用 `仓库@sha256:...` 精确固定 |
| `docker buildx build` | 无 | 一次构建多架构镜像 | 配 `--platform` 和 `--push` 使用 |
| `--platform` | 无 | 指定目标架构，如 `linux/amd64,linux/arm64` | 多架构构建必须走 buildx |
| `--push` | 无 | 构建完直接推到仓库，不落本地 | 多架构构建本地无法落盘为单个镜像 |
| `--cache-to` | 无 | 把本次构建缓存导出到仓库 | 常配 `type=registry,ref=...` 和 `mode=max` |
| `--cache-from` | 无 | 从仓库拉回上次的构建缓存 | 与 `--cache-to` 同一个 ref 成对使用 |
| `insecure-registries` | 无 | 允许通过 http 访问私有仓库 | 只在 daemon.json 里配，仅限内网，生产要 TLS |
| `DOCKER_CONFIG` | `~/.docker` | 指定 docker 配置目录 | CI 里挂载凭据文件时常用 |
| `docker manifest inspect` | 无 | 查看一个 tag 的 manifest list 覆盖哪些架构 | 多架构推送后验收入口 |

## 用法与示例

### ① 镜像名的三段结构，以及推送为什么会被拒绝

`docker push` 只认带仓库地址的全名。本地构建出来的 `myapp:1.0` 在不加前缀时会被理解成 Docker Hub 上的 `library/myapp`，没有权限当然是被拒绝。所以推私有仓库前先登录，再用 `docker tag` 把完整地址补上。

```bash
# 先用 token 登录：凭据落到 config.json，CI 里不要用明文密码
docker login registry.example.com -u "$REGISTRY_USER" --password-stdin <<<"$REGISTRY_TOKEN"

# 打上完整名字：仓库地址/团队/镜像:tag，少一段都会被当成 Docker Hub
docker tag myapp:1.0 registry.example.com/team/myapp:1.0

# 推这个全名，docker push 只认带 registry 前缀的名字
docker push registry.example.com/team/myapp:1.0
```

### ② tag 只是指针，digest 才是那一次构建

同一个 tag 今天指向 A、明天可以指向 B，部署脚本写 `latest` 就等于把上线内容交给运气。`docker inspect` 能拿到某个 tag 当前对应的 digest，之后按 digest 拉取，拉到的永远是同一份内容。

```bash
# 语义化版本给人看，commit sha 给回滚用，两个 tag 指向同一份镜像
docker tag myapp:1.0 registry.example.com/team/myapp:1.0.0-3f2a91c

# 取出这个 tag 当前指向的 digest（repo@sha256:...），记到发布记录里
docker inspect -f '{{index .RepoDigests 0}}' registry.example.com/team/myapp:1.0.0-3f2a91c

# 按 digest 拉取：内容和当时推送的那份完全一致，不受 tag 漂移影响
DIGEST=$(docker inspect -f '{{index .RepoDigests 0}}' registry.example.com/team/myapp:1.0.0-3f2a91c)
docker pull "$DIGEST"
```

### ③ 多架构：一条命令同时构建 amd64 和 arm64

开发机是 arm64、服务器是 amd64 时，单架构镜像会报 `exec format error`。buildx 能在一个命令里构建多种架构，产出的 manifest list 让不同机器各自拉到适合自己的那份。

```bash
# 建一个容器驱动的 builder 并切过去：默认 builder 只能构建当前架构
docker buildx create --name multiarch --driver docker-container --use

# 同时构建两种 CPU 架构，--push 直接推到仓库，不在本地留下镜像
docker buildx build --platform linux/amd64,linux/arm64 \
  -t registry.example.com/team/myapp:1.0.0 --push .

# 验证这个 tag 的 manifest list 里确实有两种架构
docker manifest inspect registry.example.com/team/myapp:1.0.0
```

### ④ CI 里把构建缓存存到仓库

CI 每次都是干净环境，缓存不落盘，构建等于每次全量重来。把缓存导出成仓库里的一个独立 tag，下次构建先拉回来，依赖层就能直接命中。

```bash
# 缓存导出到独立 tag：mode=max 连中间层一起存，重建时命中率更高
docker buildx build \
  --cache-to type=registry,ref=registry.example.com/team/myapp:buildcache,mode=max \
  --cache-from type=registry,ref=registry.example.com/team/myapp:buildcache \
  -t registry.example.com/team/myapp:1.0.0 --push .

# 缓存本身也是个 tag，可以在仓库里单独设置保留和清理策略
docker manifest inspect registry.example.com/team/myapp:buildcache
```

### ⑤ CI 里构建镜像用的 Dockerfile

流水线里构建的镜像最好只有一个职责：把 CI 已经打好的 jar 装进去。基础镜像选 JRE 而不是 JDK，构建工具留在 CI 的构建阶段，运行时不需要。

```dockerfile
# 运行时只要 JRE：JDK 的编译工具进镜像只会白占几百 MB
FROM eclipse-temurin:21-jre

# 只拷构建产物：jar 由 CI 的 maven 步骤产出，镜像里不放源码
COPY target/myapp-1.0.0.jar /app/app.jar

# exec 形式启动，SIGTERM 能直接传给 java 进程，优雅停机才生效
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
```

### ⑥ 本地起一个私有仓库，把推送链路走通

演练推送不必上云，`registry:2` 一个容器就是一个完整仓库。localhost 默认被允许走 http，所以本地推送不需要额外配 insecure-registries。

```bash
# 起本地仓库：5000 端口映射到宿主，数据默认落在容器里（练习够用）
docker run -d -p 5000:5000 --name registry registry:2

# 带本地仓库地址重新打 tag，再推上去
docker tag myapp:1.0 localhost:5000/team/myapp:1.0
docker push localhost:5000/team/myapp:1.0

# 拉一份验证仓库里确实有，删掉本地容器后还能再拉回来
docker pull localhost:5000/team/myapp:1.0
```

## 底层它是干嘛的

仓库（registry）是内容寻址的存储服务：每个镜像层按自己的 digest 存成 blob，manifest 描述这些层和启动配置，tag 只是一条指向某个 manifest 的记录。`docker push` 先问仓库缺哪些 blob、只上传缺的部分，最后提交 manifest；`docker pull` 反过来只下载本地没有的层，所以多个镜像共享的基础层不会重复拉。多架构镜像在仓库里是一份 manifest list 指向多份架构 manifest，客户端按自己的架构选一份。CI 缓存也是同一条路：构建缓存的每一块被当成 blob 存进一个特殊 tag，下次构建按 digest 命中，这就是为什么缓存放仓库比放构建机本地更可靠。理解这层职责，就能明白为什么 tag 能被覆盖、digest 不会、以及推送慢通常慢在层上传而不是 manifest。

## 追问与加分点

- **tag 和 digest 到底差在哪，为什么生产推荐 digest？** tag 是可变的指针，可以随时重新指向别的镜像；digest 是内容哈希，内容不变 digest 就不变，部署按 digest 拉取才能保证每次跑的是同一份。
- **推送报 denied 一般是什么原因？** 没登录，或者镜像名没带 registry 前缀被当成 Docker Hub 仓库，或者登录账号对该命名空间没有写权限。
- **多架构镜像在仓库里存了几份？** 存的是若干份单架构 manifest 加一份 manifest list，客户端拉取时按架构挑其中一份，不是把所有架构塞进一个镜像。
- **CI 里为什么用 buildx 的 `--push` 而不是先 build 再 push？** 多架构构建产物在本地没有单个可 tag 的镜像，`--push` 一次完成构建和推送，还能顺便复用 registry 缓存。
- **构建缓存放仓库会不会把仓库撑爆？** 会占空间，所以缓存通常单独一个 tag 并配保留策略或定期清理，和正式镜像分开管理。

## 别踩的坑

- 现象：`docker push` 报 `denied: requested access to the resource is denied`。原因：要么没 `docker login`，要么镜像名没带 registry 前缀被当成 Docker Hub 仓库，账号当然没有写权限。修法：登录后 `docker tag` 成完整的 `仓库地址/命名空间/名字:tag` 再推。
- 现象：部署脚本一直用 `latest`，某天重启后行为和上一版不一样了。原因：latest 被新构建覆盖，同一台机器不同时间拉到的内容不同。修法：部署固定 digest，或者至少用带 commit sha、不会被覆盖的 tag。
- 现象：CI 拉公共基础镜像偶发 `toomanyrequests: You have reached your pull rate limit`。原因：Docker Hub 对匿名拉取按来源 IP 限速，CI 出口 IP 常被多人共用。修法：CI 里用账号 token 登录，或改用私有仓库、镜像加速地址。
- 现象：arm64 机器上拉下镜像后启动报 `exec format error`。原因：只推了 amd64 单架构镜像，没有 manifest list。修法：用 `docker buildx build --platform linux/amd64,linux/arm64 --push` 重新推送。
- 现象：私有仓库在另一台机器上 `docker push` 报 `http: server gave HTTP response to HTTPS client`。原因：仓库只开了 http，而 Docker 默认走 https。修法：仓库上 TLS；内网临时演练时才在 daemon.json 的 `insecure-registries` 里加上仓库地址并重启 docker。