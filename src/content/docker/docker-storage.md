---
id: docker-storage
topic: docker
title: 数据持久化：volume、bind mount 与 tmpfs
level: 进阶
readingMinutes: 8
summary: 把具名卷、bind mount、tmpfs 三种挂载讲清楚，说明各自的数据生命周期、权限与备份方式，以及容器可写层为什么不能存数据。
tags: [数据卷, bind mount, tmpfs, 持久化]
sources:
  - https://docs.docker.com/engine/storage/volumes/
  - https://docs.docker.com/engine/storage/bind-mounts/
  - https://docs.docker.com/engine/storage/tmpfs/
related:
  - docker/docker-image-container
  - docker/docker-compose
  - docker/docker-runtime-limits
---

## 一句话答案

容器写出来的数据默认落在可写层里，`docker rm` 一删就没了，所以持久化必须挂载。要跨容器共享、由 Docker 托管的数据用具名卷；开发时想直接改宿主代码用 bind mount；缓存和临时文件用 tmpfs，因为它只占内存、容器停就丢。记住一个判断：数据要在容器生命周期之外存活，就别留在可写层。

## 配置清单

三种挂载的选型、生命周期和常用命令都在这张表里，先看数据属于谁，再决定挂哪一种。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `docker volume create` | 无 | 创建一个具名卷 | 不指定名字会随机生成，卷名在 `docker volume ls` 里查 |
| `docker volume ls` | 无 | 列出本机所有卷 | 加 `-f dangling=true` 只看没被容器使用的 |
| `docker volume inspect` | 无 | 查看卷的挂载点与标签 | Linux 下 Mountpoint 在 `/var/lib/docker/volumes/` 下 |
| `docker volume prune` | 无 | 删除所有未被容器使用的卷 | 会连匿名卷一起删，数据不可恢复 |
| `docker run` | 无 | 创建容器时可以挂载卷或宿主目录 | 挂载点在容器删除后仍然保留 |
| `-v` | 无 | 旧式挂载语法：卷名或宿主路径:容器路径 | 冒号左边以 `/` 开头是 bind，不是则按具名卷处理 |
| `--mount` | 无 | 新式挂载语法，字段更明确 | 用 type=volume/bind/tmpfs 显式声明类型 |
| `--read-only` | 未启用 | 把容器根文件系统挂成只读 | 需要写的数据目录仍要单独挂载，否则写不进去 |
| `VOLUME` | 无 | Dockerfile 里声明匿名卷挂载点 | 声明的路径自动挂匿名卷，容易攒成垃圾卷 |
| `volumes` | 无 | Compose 里声明服务挂载与顶层卷 | 只有顶层 volumes 里定义的才是具名卷 |
| `tmpfs` | 无 | Compose 里挂内存文件系统 | 容器停止数据即丢，适合缓存与临时文件 |
| `docker system df` | 无 | 查看镜像、容器、卷各占多少磁盘 | 清理前先看是哪一类占得多 |

## 用法与示例

### ① 具名卷：数据库数据要活过容器重建

数据库、消息队列这类有状态服务，数据目录必须挂具名卷。卷由 Docker 管理，容器删了卷还在，重建一个同名容器挂回去就能接着用。

```bash
# 先建一个具名卷：名字自己起，Docker 负责在宿主机分配目录
docker volume create mysql-data

# 启动 MySQL 并挂载：/var/lib/mysql 是数据库的数据目录，挂卷后容器删了数据还在
docker run -d --name mysql -e MYSQL_ROOT_PASSWORD=root \
  -v mysql-data:/var/lib/mysql mysql:8.4

# 看卷被挂到了宿主机哪个目录，Linux 下通常在 /var/lib/docker/volumes/ 下
docker volume inspect mysql-data
```

### ② bind mount：把开发代码直接挂进容器

开发阶段改一行代码不想重新构建镜像，就把宿主目录 bind 挂到容器里的站点目录。宿主机文件一变，容器里立刻能看到；加 `:ro` 可以防止容器反向修改宿主文件。

```bash
# 把当前目录挂到容器的站点目录：改宿主文件，容器里立刻生效
docker run -d --name site -p 8080:80 \
  -v "$(pwd)":/usr/share/nginx/html:ro nginx:1.27-alpine

# 新写法用 --mount，字段名更清楚；readonly 表示容器内只读
docker run -d --name site2 \
  --mount type=bind,source="$(pwd)",target=/usr/share/nginx/html,readonly nginx:1.27-alpine
```

### ③ tmpfs：只进内存的临时目录

session、编译缓存、临时上传文件这类可以重建的数据放 tmpfs，读写快、不落磁盘。代价是容器一停内容就没了，所以只能用在丢了也不影响正确性的地方。

```bash
# --tmpfs 把目录挂成内存文件系统：写入快，容器停掉内容就没了
docker run -d --name cache --tmpfs /tmp:size=64m redis:7-alpine

# 用 --mount 显式写类型，参数看得更清楚；tmpfs-size 控制内存上限
docker run -d --name cache2 \
  --mount type=tmpfs,destination=/tmp,tmpfs-size=64m redis:7-alpine
```

### ④ Compose 里声明具名卷

Compose 里挂卷分两层：服务下写挂载声明，顶层 `volumes` 里定义具名卷，两边的名字必须对上。这样 `docker compose down` 删容器时卷不会被删，加 `-v` 才会连卷一起清掉。

```yaml
# 服务里的 volumes 只是挂载声明，冒号左边必须是顶层 volumes 里定义的名字
services:
  db:
    image: mysql:8.4
    environment:
      MYSQL_ROOT_PASSWORD: root
    volumes:
      - db-data:/var/lib/mysql
# 顶层 volumes 才真正创建具名卷，名字和上面的引用保持一致
volumes:
  db-data:
```

```dockerfile
# 基础镜像
FROM mysql:8.4
# 声明数据目录为匿名卷：容器删除后由 Docker 的匿名卷保管，容易攒成垃圾卷
VOLUME /var/lib/mysql
```

### ⑤ 备份与恢复：把卷打成 tar

卷在宿主机上就是一个目录，但不要直接去 `/var/lib/docker` 里翻，正规做法是起一个临时容器同时挂卷和宿主目录，用 tar 打包或解包。

```bash
# 备份：临时容器同时挂卷和当前目录，把卷内容打成 tar 放到宿主机
docker run --rm -v mysql-data:/data -v "$(pwd)":/backup alpine \
  tar czf /backup/mysql-data.tgz -C /data .

# 恢复：新建一个卷，把 tar 解回去，再让数据库容器挂这个新卷
docker volume create mysql-data-restore
docker run --rm -v mysql-data-restore:/data -v "$(pwd)":/backup alpine \
  tar xzf /backup/mysql-data.tgz -C /data
```

## 底层它是干嘛的

容器可写层是镜像层之上的一层文件系统，所有没挂载出去的写操作都落在这里，随容器删除一起消失。具名卷是 Docker 在宿主机数据目录下创建的一个实际目录，再 bind 到容器里的指定路径，由 dockerd 统一管理生命周期；bind mount 则跳过 Docker 的管理，直接把宿主路径映射进去；tmpfs 由内核的内存文件系统提供，不落盘。这三者的区别只在「数据存在哪、谁负责清理」，挂载点都是通过 mount 系统调用进入容器的命名空间。

## 追问与加分点

- **具名卷和匿名卷有什么区别？** 具名卷有名字，方便复用和备份；匿名卷是容器启动时自动生成的随机名，容器删了通常就找不到了，不建议依赖。
- **`-v` 和 `--mount` 该用哪个？** 前者短、写起来快，但路径写错会被当成具名卷；后者字段显式，排错时更清楚，生产配置建议用 `--mount`。
- **bind mount 下容器写文件，宿主机所有者变成 root 怎么办？** 文件属主跟着容器内进程的 uid 走，用 `--user` 指定 uid 或在镜像里建同名用户映射即可。
- **删除容器后卷还在吗？** 具名卷不会随容器删除，`docker volume prune` 只清未被使用的卷；匿名卷会变成 dangling，同样要手动清。
- **为什么不建议把数据库数据目录 bind 到宿主机？** 宿主路径权限、SELinux 标签、跨平台行为都要自己处理，具名卷由 Docker 管这些细节，迁移和备份也更省事。

## 别踩的坑

- **现象**：容器里写进数据库的数据，`docker rm` 重建后全没了。**原因**：数据目录没有挂卷，写操作落在容器可写层，随容器一起删除。**修法**：给数据目录挂具名卷，并确认 `docker volume inspect` 能看到 Mountpoint。
- **现象**：`-v /data:/var/lib/mysql` 挂载后容器里是空的，数据没同步过来。**原因**：`-v /data` 左侧以 `/` 开头，被当成 bind mount 的宿主绝对路径而不是具名卷。**修法**：要具名卷就写卷名（不带 `/`），要 bind 就明确写宿主路径。
- **现象**：只读根文件系统启动的应用报 `Read-only file system` 写入失败。**原因**：`--read-only` 把整个根目录挂成只读，临时文件、日志目录都没地方写。**修法**：用 `--tmpfs /tmp` 给临时目录，日志和数据目录单独挂卷。
- **现象**：`docker volume prune` 一跑，几个还在用的环境数据没了。**原因**：命令清理所有未被容器引用的卷，停着的容器不算引用，数据直接删掉。**修法**：执行前用 `docker volume ls -f dangling=true` 确认清单，重要卷先备份再清。
- **现象**：容器写挂载目录报 `Permission denied`（errno 13），宿主机上目录明明可写。**原因**：容器内运行 UID/GID 与宿主目录属主不一致，或 SELinux/AppArmor 拦住了 bind mount。**修法**：用 `--user uid:gid` 与目录属主对齐，或 `chown` 宿主目录；SELinux 环境给挂载加 `:z`/`:Z` 标签，别直接用 `--privileged` 绕过。