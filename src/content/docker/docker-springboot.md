---
id: docker-springboot
topic: docker
title: Spring Boot 应用容器化：分层镜像与启动参数
level: 进阶
readingMinutes: 10
summary: 把 Spring Boot 可执行 jar 做成分层镜像，说明 JVM 内存、时区、健康检查和优雅停机该怎么配。
tags: [Spring Boot, 分层镜像, JVM, 优雅停机]
sources:
  - https://docs.spring.io/spring-boot/3.5/reference/packaging/container-images/dockerfiles.html
  - https://docs.docker.com/reference/dockerfile/
  - https://docs.docker.com/reference/cli/docker/container/run/
related:
  - docker/docker-image-container
  - docker/dockerfile-instructions
  - docker/docker-runtime-limits
  - docker/docker-registry-ci
---

## 一句话答案

Spring Boot 的可执行 jar 自带启动器，容器化时只需要一个 JRE 基础镜像加一条 `java -jar`，难点在「怎么让每次改代码只重建最后一层」和「JVM 怎么知道自己被限了内存」。官方给的答案是两层：用 `java -Djarmode=tools -jar app.jar extract --layers` 把 jar 拆成分层目录，Dockerfile 按依赖、加载器、业务代码的顺序 COPY，依赖层就稳在缓存里；运行参数上把容器内存上限和 `-XX:MaxRAMPercentage` 对齐，再配好健康检查和停机宽限期，镜像和进程都才算真正上线可用。

## 配置清单

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `FROM` | 无 | 指定基础镜像 | 运行时用 JRE 就够，JDK 的编译工具只会占体积 |
| `COPY` | 无 | 把 jar 或分层目录拷进镜像 | 分层构建时按 dependencies、loader、application 的顺序 COPY |
| `ENTRYPOINT` | 无 | 容器启动入口 | 用 exec 形式，SIGTERM 才能传到 java 进程 |
| `HEALTHCHECK` | 无 | 镜像级健康检查 | 参数默认 interval=30s、timeout=30s、retries=3 |
| `JAVA_TOOL_OPTIONS` | 无 | JVM 自动读取的环境变量 | 常用 `-XX:MaxRAMPercentage=75` 设堆占比 |
| `--memory` | 无 | 容器内存上限 | 不设就不限，JVM 按宿主机内存算比例容易超配 |
| `--stop-timeout` | 无 | docker stop 等多久再 SIGKILL | 默认 10s，优雅停机要留够时间 |
| `--restart` | `no` | 容器退出后的重启策略 | 重启由退出码触发，不看健康检查 |
| `stop_grace_period` | `10s` | Compose 停机宽限期 | 要大于 Spring 的停机超时，否则没等收尾就被杀 |
| `docker inspect` | 无 | 查看容器状态和健康状态 | `-f '{{.State.Health.Status}}'` 直接取健康值 |
| `docker stats` | 无 | 查看实时内存与 CPU 占用 | 用来确认堆有没有顶到容器上限 |

## 用法与示例

### ① 最小可用：JRE + 可执行 jar 就是全部

Spring Boot 打出来的 jar 内嵌了 Tomcat 和启动器，运行阶段不需要 JDK，也不需要外部容器。基础镜像选带 JRE 的 temurin 就够了，镜像大小主要取决于 jar 本身。

```dockerfile
# 运行时只要 JRE：JDK 里的 javac 等工具进镜像纯属浪费空间
FROM eclipse-temurin:21-jre

# 只拷构建产物，源码和 Maven 缓存都留在 CI 里
COPY target/myapp-1.0.0.jar /app/app.jar

# exec 形式启动：容器收到的 SIGTERM 会直接交给 java，优雅停机才有意义
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
```

```bash
# 先在 CI 里打出可执行 jar，这一步和镜像无关
./mvnw -q -DskipTests package

# 构建镜像并打 tag，最后的 . 表示构建上下文
docker build -t myapp:1.0 .

# 跑起来映射 8080，用 docker logs 确认 Spring Boot 启动完成
docker run -d --name myapp -p 8080:8080 myapp:1.0
```

### ② 分层镜像：改一行业务代码不必重装依赖

整个 jar 是一个文件，只要代码变了整层就失效，构建时得把依赖重新塞一遍。Boot 3.5 的 tools 模式能把 jar 拆成依赖、加载器、快照依赖、应用代码四层目录，Dockerfile 按这个顺序 COPY，前几层就固定命中缓存。

```bash
# 用 tools 模式把可执行 jar 拆成分层目录，产物在 extracted 下
java -Djarmode=tools -jar target/myapp-1.0.0.jar extract --layers --destination extracted

# 拆出来四个目录：dependencies、spring-boot-loader、snapshot-dependencies、application
ls -R extracted

# 之后的 docker build 按层 COPY，只改业务代码时前三层直接命中缓存
docker build -t myapp:1.0 .
```

```dockerfile
# 基础镜像和启动命令不变，只把整包 COPY 换成逐层 COPY
FROM eclipse-temurin:21-jre

# 依赖层：第三方 jar 几乎不变，放最前面让缓存最稳
COPY extracted/dependencies/ /app/

# 加载器层：Spring Boot 自己的启动器，比依赖变得还少
COPY extracted/spring-boot-loader/ /app/

# 快照依赖层：本地 SNAPSHOT 包，CI 里经常变，所以放在应用代码前面
COPY extracted/snapshot-dependencies/ /app/

# 应用代码层：只有这层会随每次提交失效，重建成本最低
COPY extracted/application/ /app/

# 用 JarLauncher 启动分层目录，等价于 java -jar 可执行 jar
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
```

### ③ JVM 内存要和容器上限对齐

JDK 在容器里能读到 cgroup 的内存上限，`-XX:MaxRAMPercentage` 就是按这个上限算堆大小。但如果容器没设 `--memory`，JDK 看到的是宿主机内存，堆就会按物理机比例设得过大，容器一被 OOM Kill 退出码就是 137。

```bash
# 限制容器内存并用 JAVA_TOOL_OPTIONS 把堆设到上限的 75%
docker run -d --name myapp -m 1g -e JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75" myapp:1.0

# 进容器确认最大堆：1g 的 75% 大约是 750MB，而不是按宿主机算出来的值
docker exec myapp java -XX:+PrintFlagsFinal -version | grep MaxHeapSize

# 看实时占用，堆长期贴着上限就说明该调大容器内存或降百分比
docker stats --no-stream myapp
```

### ④ Spring 配置：优雅停机、超时与日志

容器停掉时 Docker 先发 SIGTERM，Spring Boot 默认会直接退出，在途请求被掐断。打开 graceful 停机让容器先停止接新请求，再按阶段等待收尾；这个等待时间必须小于 Docker 的停止超时，否则还没收尾就被 SIGKILL。

```properties
# 收到 SIGTERM 后先停止接收新请求，把在途请求处理完再关容器
server.shutdown=graceful

# 每个停机阶段最多等 30 秒，超过就强制关闭；要小于 docker stop 的等待时间
spring.lifecycle.timeout-per-shutdown-phase=30s

# 容器默认时区常常是 UTC，序列化时间统一到东八区，日志和接口才对得上
spring.jackson.time-zone=Asia/Shanghai
```

### ⑤ 不写 Dockerfile：Buildpacks 直接出镜像

不想维护 Dockerfile 时，`spring-boot-maven-plugin` 的 `build-image` 会调用 Buildpacks 从 jar 直接构建 OCI 镜像。镜像名在插件里配，构建命令是 `mvn spring-boot:build-image`，适合不想关心基础镜像版本的团队。

```xml
<!-- 用 Spring Boot 插件调 Buildpacks 出镜像，不需要自己写 Dockerfile -->
<plugin>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-maven-plugin</artifactId>
  <configuration>
    <!-- 镜像名和 tag：不配的话默认用 artifactId:version，推仓库还要再加前缀 -->
    <image>
      <name>registry.example.com/team/myapp:${project.version}</name>
    </image>
  </configuration>
</plugin>
```

```bash
# 直接构建镜像到本地 docker，Buildpacks 会自动选 JRE 基础镜像
./mvnw spring-boot:build-image -DskipTests

# 打完的镜像和手写 Dockerfile 一样可以 run、push
docker run -d -p 8080:8080 registry.example.com/team/myapp:1.0.0
```

### ⑥ 健康探针与停机宽限期配在一起

编排平台靠健康状态决定要不要给容器导流量，靠宽限期决定停容器时给多久收尾。Actuator 的 `/actuator/health` 是现成的探针入口，自定义指标能让「数据库挂了」也反映成 DOWN；Compose 里把健康检查和宽限期写成一组。

```java
package com.example.myapp.health;

import java.sql.Connection;
import java.sql.SQLException;
import javax.sql.DataSource;

import org.springframework.boot.actuate.health.Health;
import org.springframework.boot.actuate.health.HealthIndicator;
import org.springframework.stereotype.Component;

// 自定义健康指标：数据库连不上时 /actuator/health 直接返回 DOWN
// 容器 HEALTHCHECK 和编排平台探针读这个状态，决定要不要把流量摘掉
@Component
public class DatabaseHealthIndicator implements HealthIndicator {

    private final DataSource dataSource;

    public DatabaseHealthIndicator(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    @Override
    public Health health() {
        // 只做一次轻量探活，别在健康检查里跑统计查询拖慢探针
        try (Connection conn = dataSource.getConnection()) {
            // 1 秒超时：连不上就快速失败，探针不能被卡住
            boolean valid = conn.isValid(1);
            return valid ? Health.up().build() : Health.down().withDetail("db", "invalid").build();
        } catch (SQLException ex) {
            // 返回 DOWN 而不是抛出：抛异常会让整个 health 端点变成 500
            return Health.down(ex).build();
        }
    }
}
```

```yaml
# Compose 里把健康检查和停机宽限期配在一起，和容器的启动参数保持一致
services:
  app:
    image: registry.example.com/team/myapp:1.0.0
    ports:
      - "8080:8080"
    # 内存上限要和 JAVA_TOOL_OPTIONS 的 MaxRAMPercentage 一起算，别只配一边
    mem_limit: 1g
    # 宽限期必须大于 Spring 的 timeout-per-shutdown-phase，否则收尾没做完就被杀
    stop_grace_period: 30s
    healthcheck:
      # 探针读 Actuator 健康端点；distroless 里没有 curl，可以改用 wget 或自建探针
      test: ["CMD-SHELL", "wget -qO- http://localhost:8080/actuator/health | grep UP"]
      interval: 15s
      timeout: 3s
      retries: 3
```

## 底层它是干嘛的

分层镜像解决的是「哪一层会变」：依赖层和加载器层在几个月里几乎不动，业务代码每次提交都变，把稳定层放前面，Docker 就能跳过重建。tools 模式只是把可执行 jar 按 `BOOT-INF/lib`、加载器、应用类拆成四个目录，Dockerfile 按目录 COPY 而已，启动时 `JarLauncher` 再把这几个目录拼回 classpath。JVM 一侧靠 cgroup 感知容器上限，`MaxRAMPercentage` 是按上限算堆，容器没设上限时 JDK 读到的是宿主机内存，这是超配和 OOM Kill 的根源。健康检查与停机宽限期则是编排层的两只手：一个决定流量给不给，一个决定停的时候等多久。三者串起来，才是一个能被平台安全调度、也能优雅退出的 Spring Boot 容器。

## 追问与加分点

- **为什么分层镜像能提速？** Docker 按指令和文件内容判断缓存，依赖层内容不变就一直命中，只有 application 层随每次提交失效，重建等于只打包业务类。
- **`-Xmx` 和 `-XX:MaxRAMPercentage` 该用哪个？** 容器里优先用百分比，堆随容器内存上限自动缩放；写死 `-Xmx` 一旦改了 `--memory` 就得同步改，很容易忘。
- **容器被 OOM Kill 和 JVM 抛 OutOfMemoryError 有什么区别？** OOM Kill 是内核杀的整进程，退出码 137、没有堆栈；OutOfMemoryError 是 JVM 自己抛的，堆栈和日志都在。
- **为什么健康检查不等于自动重启？** restart 策略看的是进程退出码，健康检查只把状态标成 unhealthy，要不要重启、摘流量由编排平台决定。
- **distroless 镜像里没有 shell 和 curl，健康检查怎么做？** 用 JRE 自带的能力或应用自己暴露探针，也可以让编排平台在镜像外探测 HTTP 端口，不要往 distroless 里塞 curl。

## 别踩的坑

- 现象：容器跑一会儿就被杀，`docker inspect` 看到 `OOMKilled=true`、退出码 137。原因：只用 `--memory` 限了容器，JVM 却按宿主机内存算堆，堆加元空间超了上限被内核杀。修法：加 `-e JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75"`，留出堆外内存余量。
- 现象：改了业务代码，`docker build` 每次都要重新下载依赖，CI 构建慢到十几分钟。原因：整个 jar 一个 COPY，jar 变了这层就失效，后面的层全部重来。修法：用 `java -Djarmode=tools -jar app.jar extract --layers` 拆层，按依赖、加载器、应用的顺序 COPY。
- 现象：滚动发布时请求偶发 502，日志里看不到异常。原因：容器收到 SIGTERM 直接退出，在途请求被掐断，或者停机等待时间小于应用收尾时间。修法：`server.shutdown=graceful` 配 `spring.lifecycle.timeout-per-shutdown-phase`，并让 `--stop-timeout` 或 `stop_grace_period` 比它大。
- 现象：镜像里的时间和接口返回的时间都差 8 小时。原因：容器默认时区是 UTC，日志与业务时间按 UTC 记。修法：`spring.jackson.time-zone=Asia/Shanghai`，或者启动参数加 `-Duser.timezone=Asia/Shanghai`。
- 现象：`docker run -p 8080:8080` 起不来，日志显示端口已占用。原因：`server.port` 改过但映射没跟着改，或者同宿主机已有容器占了 8080。修法：`docker ps` 查端口占用，映射改成 `-p 8081:8080` 或调整 `server.port`。
- 现象：镜像启动立即退出，日志只有 `no main manifest attribute, in app.jar` 或 `Error: Unable to access jarfile app.jar`。原因：打进镜像的是普通 jar（没被 spring-boot-maven-plugin 重打包）或分层后 `ENTRYPOINT` 路径与 `WORKDIR` 下的实际文件不一致。修法：确认构建产物是 Boot fat jar / 分层目录，`ENTRYPOINT` 的 jar 路径与 `COPY` 落点一致，进容器 `ls` 验证一次。