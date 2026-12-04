---
id: docker-security
topic: docker
title: 容器安全：非 root、只读文件系统与最小权限
level: 进阶
readingMinutes: 9
summary: 从默认 root 讲起，把 USER、只读文件系统、capabilities 收缩、no-new-privileges、secrets 与镜像扫描串成一套最小权限清单，附可直接照抄的配置。
tags: [容器安全, 非 root, capabilities, secrets]
sources:
  - https://docs.docker.com/engine/security/
  - https://docs.docker.com/reference/dockerfile/
  - https://docs.docker.com/reference/cli/docker/container/run/
related:
  - docker/dockerfile-instructions
  - docker/docker-runtime-limits
  - docker/docker-registry-ci
---

## 一句话答案

容器默认以 root 运行、根文件系统可写、带着一组默认 capabilities，一旦应用被攻破，攻击者拿到的权限远大于需要。最小权限的做法是四步：Dockerfile 里 `USER` 切非 root、运行时 `--read-only` 加 `--tmpfs`、`--cap-drop ALL` 再按需 `--cap-add`、加 `--security-opt no-new-privileges`。密钥别放环境变量，用 secrets 挂文件；基础镜像固定 digest 并定期扫描。

## 配置清单

安全相关的 Dockerfile 指令、运行时参数和 Compose 键都在这里。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `USER` | 无（默认 root） | Dockerfile 里指定运行用户 | 写数字 uid 更稳，镜像里不一定有同名用户 |
| `--user` | 无（默认 root） | 运行时覆盖容器用户 | 写成 uid:gid 可避免挂载目录权限问题 |
| `--read-only` | 未启用 | 把根文件系统挂成只读 | 需要写的地方单独挂 tmpfs 或卷 |
| `--tmpfs` | 无 | 给只读容器挂一块可写内存目录 | 配合 `--read-only` 才能正常启动 |
| `--cap-drop` | 无（默认保留一组基础 cap） | 丢弃 Linux capabilities | ALL 表示全部丢弃，再按需加回 |
| `--cap-add` | 无 | 加回必要的 capability | NET_BIND_SERVICE 绑定低端口最常用 |
| `--security-opt` | 无 | 安全相关的运行选项 | no-new-privileges 阻止 setuid 提权 |
| `--privileged` | false | 给容器几乎全部宿主权限 | 生产禁用，调试也优先用 cap-add 替代 |
| `secrets` | 无 | Compose 里把密钥以文件挂进容器 | 挂到 `/run/secrets/` 下，不落镜像层 |
| `docker scout` | 无 | 扫描镜像里的已知漏洞 | cves 子命令看明细，需要联网 |
| `read_only` | false | Compose 里对应 `--read-only` | 常与 tmpfs 键一起用 |
| `cap_drop` | 无 | Compose 里对应 `--cap-drop` | 列表写法，ALL 表示全部丢弃 |

## 用法与示例

### ① Dockerfile 里用 USER 降权

镜像默认以 root 运行，第一步就是把运行用户换掉。复制文件时顺手改属主，运行时用数字 uid，这样镜像里没有同名用户也不会启动失败。

```dockerfile
# 基础镜像
FROM eclipse-temurin:21-jre
# 复制应用时顺手把属主改成非 root，避免运行用户读不到文件
COPY --chown=10001:10001 app.jar /app/app.jar
# 运行时切到非 root 用户；用数字 uid，镜像里没有同名用户也能用
USER 10001:10001
# 容器入口
CMD ["java", "-jar", "/app/app.jar"]
```

### ② 只读根文件系统 + tmpfs

应用被攻破后最常见的一步是利用可写目录落木马，把根文件系统挂成只读能直接堵住这条路。代价是临时目录写不了，所以要单独用 `--tmpfs` 挂出 `/tmp`。

```bash
# --read-only 把根文件系统挂成只读，应用只能写挂载出来的目录
docker run -d --name api --read-only --tmpfs /tmp:size=64m demo/api:1.0

# 需要持久化的目录单独挂卷；只读根文件系统下日志也必须挂出去
docker run -d --name api2 --read-only \
  --tmpfs /tmp:size=64m -v api-data:/app/data demo/api:1.0
```

### ③ capabilities 最小化：先全丢，再按需加

容器里的 root 不是完整 root，默认只保留一组基础 capability，但这一组里仍有不少用不上的。做法是 `--cap-drop ALL` 全部丢掉，再把确实需要的那一个加回来。

```bash
# 先丢弃全部 capability，只把绑定低端口需要的那一个加回来
docker run -d --name web --cap-drop ALL --cap-add NET_BIND_SERVICE nginx:1.27-alpine

# 看容器实际拿到的 capability 列表，确认没有意外多出来的项
docker inspect --format '{{.HostConfig.CapAdd}} {{.HostConfig.CapDrop}}' web
```

### ④ no-new-privileges，以及别挂 docker.sock

`no-new-privileges` 阻止容器内进程通过 setuid 程序获得更高权限，属于成本最低的一层加固。比它更危险的是把宿主 docker.sock 挂进容器，那等于把宿主的容器管理权限整个交出去。

```bash
# no-new-privileges 阻止 setuid 程序提权，运行参数和 Dockerfile 都能配
docker run -d --name app --security-opt no-new-privileges demo/app:1.0

# 反面例子：挂宿主 docker.sock 等于把 docker 控制权交给容器，生产别这么做
docker run -it -v /var/run/docker.sock:/var/run/docker.sock docker:27-cli
```

### ⑤ Compose secrets 代替环境变量传密码

环境变量会出现在 `docker inspect`、进程环境和崩溃日志里，不适合放密码。Compose 的 secrets 把文件挂到 `/run/secrets/` 下，应用只拿路径，内容不进镜像也不进环境变量。

```yaml
services:
  app:
    image: demo/app:1.0
    # 密钥以文件形式挂进容器，不会出现在 docker inspect 的 Env 里
    secrets:
      - db_password
    environment:
      # 只传密钥文件路径，密码本身留在宿主或 secret 存储里
      DB_PASSWORD_FILE: /run/secrets/db_password
secrets:
  # 顶层 secrets 定义来源，这里用本地文件；生产换成外部 secret 驱动
  db_password:
    file: ./secrets/db_password.txt
```

```bash
# 不用 Compose 时，把密钥文件只读挂进容器，路径与应用读取的保持一致
docker run -d --name app -v "$PWD/secrets/db_password.txt":/run/secrets/db_password:ro demo/app:1.0

# 扫描镜像漏洞：按严重级别看明细，CI 里可以拿退出码卡住高危
docker scout cves demo/app:1.0

# 运行前确认镜像 digest：固定 digest 拉取可以避免 tag 被覆盖带来的漂移
docker image inspect --format '{{index .RepoDigests 0}}' demo/app:1.0
```

## 底层它是干嘛的

容器的隔离靠 namespace 和 cgroup，但它们不负责「进程能做什么」；那部分由 capabilities、seccomp、AppArmor/SELinux 这些安全机制决定。capabilities 把 root 的特权拆成一个个独立开关，容器默认只拿到一组基础开关，`--cap-drop ALL` 就是把这组也关掉；`no-new-privileges` 阻止 exec 时通过 setuid 提升权限。Docker 默认会加载一份 seccomp 白名单，拦住一部分危险系统调用。镜像扫描则是把镜像里的软件包和漏洞库比对，给出可修复的 CVE 清单，它不改变运行时权限，但决定了你带多少已知漏洞上线。

## 追问与加分点

- **容器里已经是 root 了，为什么还要讲提权？** 容器内的 root 受 capabilities、seccomp 限制，攻击者拿到容器 root 后仍会尝试利用内核或配置漏洞逃逸，减少权限能抬高成本。
- **`--read-only` 之后应用起不来怎么办？** 先把需要写的目录找出来（如 `/tmp`、日志目录），分别挂 tmpfs 或卷，而不是干脆去掉只读。
- **`--privileged` 到底给了什么？** 几乎全部 capabilities、所有设备访问、关闭默认 seccomp 等限制，等于容器和宿主之间没有安全边界。
- **secrets 和环境变量相比安全在哪？** secrets 以文件挂载，默认只读，不出现在 `docker inspect` 的 Env 和镜像层里，泄漏面小得多。
- **固定 digest 有什么用？** tag 可以被重新推送覆盖，digest 是内容哈希，拉到的永远是同一份镜像。

## 别踩的坑

- **现象**：加了 `--read-only` 后容器启动即退出，日志报写入失败。**原因**：应用启动时要写临时目录或日志目录，根文件系统只读后无处可写。**修法**：用 `--tmpfs /tmp` 和单独的日志卷把可写目录挂出来，再保持根只读。
- **现象**：切换 `USER` 后容器报权限不足，挂载的配置文件读不到。**原因**：宿主文件属主是 root 或别的 uid，容器内非 root 用户没有读权限。**修法**：用 `--user uid:gid` 与宿主属主对齐，或把文件属主改成镜像里的运行用户。
- **现象**：为了在容器里跑 `docker` 命令挂了 docker.sock，结果容器被入侵后宿主也被接管。**原因**：docker.sock 等价于宿主 root 权限，挂进去等于放弃隔离边界。**修法**：改用 CI runner 或受限的远程 API，不要在生产容器里挂 socket。
- **现象**：密码写在 `environment` 里，`docker inspect` 直接能看到明文。**原因**：环境变量会进入容器配置与进程环境，任何能 inspect 的人都能读到。**修法**：改用 Compose secrets 或密钥管理服务，应用通过读取文件获取密码。