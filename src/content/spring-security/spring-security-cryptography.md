---
id: spring-security-cryptography
topic: spring-security
title: Spring 下的密码存储与数据加密
level: 进阶
readingMinutes: 12
summary: 按密码、可还原字段和 HTTPS 场景选择 Spring 加密能力，并说明 bcrypt、Argon2、PBKDF2、scrypt 怎么选。
tags: [PasswordEncoder, BCrypt, Argon2, AES-GCM, SSL Bundle]
sources:
  - https://docs.spring.io/spring-security/reference/6.5/features/authentication/password-storage.html
  - https://docs.spring.io/spring-security/reference/6.5/features/integrations/cryptography.html
  - https://docs.spring.io/spring-boot/3.5/reference/features/ssl.html
related: [spring-security/spring-security-authn-authz, spring-security/spring-security-cors-csrf, spring-security/spring-security-jwt]
---

## 一句话答案

在 Spring 应用里，「加密」要先分场景：登录密码只存不可逆哈希，用 Spring Security 的 `PasswordEncoder`；数据库里必须还原的敏感字段，可用 Spring Security Crypto 的 `Encryptors.stronger` 做带认证的 AES-GCM 加密；浏览器到服务端的传输用 Spring Boot SSL Bundle 配置 HTTPS。密码哈希本身有 bcrypt、Argon2、PBKDF2、scrypt 四种主流实现，Spring Security 都提供对应编码器，并用 `{bcrypt}` 这类前缀区分。哈希无法解密，HTTPS 不会替数据库字段加密，Base64 也不是加密。下面以 Spring Boot 3.5、Spring Security 6.5 为版本基线。

## 配置清单

这些是框架提供的 Bean、工厂方法与 Boot 配置项，并不是一份通用「加密开关」。没有默认值的应用级 Bean 必须自行声明；证书和密钥也不会由框架自动签发。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `@Bean`（`PasswordEncoder`） | 无 | 把密码编码器交给容器管理 | 注册/修改密码时编码，认证时匹配 |
| `@Configuration` | 无 | 声明包含加密 Bean 的配置类 | 启动时由组件扫描或显式导入注册 |
| `@Service` | 无 | 将密码与字段加密服务纳入容器 | 由业务接口调用；不是安全算法开关 |
| `@Value` | 无 | 注入字段加密的密码与盐 | 值来自环境变量或密钥管理系统，勿写死 |
| `@Bean`（`BytesEncryptor`） | 无 | 把字段加密器交给容器管理 | 密码与盐由外部密钥材料注入 |
| `PasswordEncoderFactories.createDelegatingPasswordEncoder()` | 新编码使用 bcrypt | 为哈希加 `{bcrypt}` 等算法标识 | 校验时按已存哈希的 `{id}` 选择算法 |
| `BCryptPasswordEncoder()` | strength 10（4–31） | bcrypt 实现，最常用的默认选择 | 每 +1 耗时约翻倍；按登录延迟 200–500 ms 实测调节 |
| `Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8()` | 16, 32, 1, 16384 KiB, 2 | Argon2 实现，内存硬、抗定制硬件 | 参数为盐长、哈希长、并行度、内存 KiB、迭代次数；需 BouncyCastle |
| `Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8()` | "", 16, 310000, SHA-256 | PBKDF2 实现 | 有 FIPS 合规要求时优先考虑；迭代次数是唯一成本旋钮 |
| `SCryptPasswordEncoder.defaultsForSpringSecurity_v5_8()` | 65536, 8, 1, 32, 16 | scrypt 实现，内存硬 | 参数为 N、r、p、keyLen、saltLen；内存约 128×N×r 字节 |
| `new DelegatingPasswordEncoder(idForEncode, encoders)` | 无 | 自定义前缀与算法映射 | `idForEncode` 决定新密码用哪种算法 |
| `PasswordEncoder.encode()` | 无 | 为新密码生成单向哈希 | 同一明文可产生不同结果；存完整编码串 |
| `PasswordEncoder.matches()` | 无 | 验证提交的明文与已存哈希 | 不要自行重新编码后做字符串相等比较 |
| `PasswordEncoder.upgradeEncoding()` | 依实现而定 | 判断存量哈希是否值得升级 | 登录成功后才考虑以新算法重编码 |
| `Encryptors.stronger()` | 无 | 创建 AES-256-GCM 的 `BytesEncryptor` | 参数是受保护的密码和随机十六进制盐 |
| `KeyGenerators.string()` | 无 | 生成随机盐的十六进制字符串 | 每套密钥材料生成一次并安全保存盐 |
| `spring.ssl.bundle.pem.webserver.keystore.certificate` | 无 | 指向 PEM 服务器证书 | `webserver` 是自定义 Bundle 名称 |
| `spring.ssl.bundle.pem.webserver.keystore.private-key` | 无 | 指向匹配的 PEM 私钥 | 私钥文件不得提交仓库或公开 |
| `server.ssl.bundle` | 无 | 让嵌入式 Web 服务使用指定 SSL Bundle | 只负责服务端 TLS，不替存储数据加密 |

## 用法与示例

### 先选算法：bcrypt、Argon2、PBKDF2、scrypt

四种都是「自适应单向函数」：算法公开、只靠随机盐和可调成本拖慢暴力破解，所以参数不是拍脑袋写个大数字，而是按目标机器的登录延迟和并发量定。选择顺序通常是：新系统优先 Argon2id（内存硬，抗 GPU/ASIC），已有 bcrypt 存量系统继续用 bcrypt 并逐步抬高 strength，有 FIPS 合规要求选 PBKDF2，已有 scrypt 记录时保留兼容编码器（Spring 的 scrypt 实现同样需要 BouncyCastle）。四者的成本形态不同：bcrypt 只处理密码前 72 字节（6.5 起超长直接拒绝），每加 1 级耗时约翻倍；Argon2 成本来自内存和迭代；PBKDF2 只靠迭代次数；scrypt 内存约为 `128 × N × r` 字节。Spring Security 对四者都提供 `PasswordEncoder`，委托编码器按 `{bcrypt}`、`{argon2}`、`{pbkdf2}`、`{scrypt}` 前缀自动分派，迁移时不用改调用方代码。Spring Security 6.5 各实现的默认参数如下，第三列是常见的生产起点，仍要在目标机器上实测后微调：

| 编码器 | 关键参数（构造器顺序） | Spring 默认 | 常见起点 |
| --- | --- | --- | --- |
| `BCryptPasswordEncoder` | `strength`（4–31，实际轮数 2^strength） | 10 | 12；每 +1 耗时约翻倍 |
| `Argon2PasswordEncoder` | `saltLength, hashLength, parallelism, memoryKiB, iterations` | 16, 32, 1, 16384, 2 | 16, 32, 1, 19456, 2（OWASP 19 MiB 基线） |
| `Pbkdf2PasswordEncoder` | `secret, saltLength, iterations, algorithm` | `""`, 16, 310000, SHA-256 | 600000 次迭代（OWASP 对 SHA-256 的建议） |
| `SCryptPasswordEncoder` | `cpuCost(N), memoryCost(r), parallelization(p), keyLength, saltLength` | 65536, 8, 1, 32, 16 | 同默认；内存约 64 MiB/次 |

参数怎么算清楚：

- **bcrypt**：`strength` 是 log2 轮数，10 表示 2^10 轮，12 就是 4 倍工作量。例如基准测出每次校验用 0.25 个 CPU 秒，峰值每秒 20 次，就需要约 5 个满载核心，仅计哈希。再为业务请求留出余量，实测高峰期的登录延迟。
- **Argon2**：`memory` 单位是 KiB，19456 即 19 MiB，`iterations` 是 t，`parallelism` 是 p；Spring 的 `Argon2PasswordEncoder` 固定使用 Argon2id。并发登录时按「并发数 × 单次内存」估内存占用，例如 50 并发 × 19 MiB ≈ 950 MiB。
- **PBKDF2**：迭代次数是唯一成本旋钮，SHA-256 下 OWASP 建议 600000；FIPS 场景还要验证实际使用的密码模块及其运行模式；单选这个算法不代表系统已通过认证。
- **scrypt**：`N` 必须大于 1 且为 2 的幂，内存按 `128 × N × r` 字节估算；Spring 默认组合约 64 MiB/次，登录并发高时先做容量评估，再决定是否降到 `N=32768`（约 32 MiB）。

```java
import java.util.HashMap;
import java.util.Map;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.DelegatingPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;
import org.springframework.security.crypto.scrypt.SCryptPasswordEncoder;

@Configuration
class HashAlgorithmConfig {

    @Bean
    PasswordEncoder passwordEncoder() {
        Map<String, PasswordEncoder> encoders = new HashMap<>();

        // 1) bcrypt：strength=12 表示 2^12 轮；默认 10，每 +1 耗时约翻倍。
        //    存量 {bcrypt} 哈希继续用同一个编码器校验，不要拿旧哈希重新 encode。
        encoders.put("bcrypt", new BCryptPasswordEncoder(12));

        // 2) Argon2id：构造器顺序 = saltLength, hashLength, parallelism, memoryKiB, iterations。
        //    16 字节盐、32 字节输出、p=1、19456 KiB=19 MiB 内存、t=2（OWASP 基线；
        //    Spring 默认内存是 16384 KiB=16 MiB）。运行还需要 BouncyCastle。
        encoders.put("argon2",
                new Argon2PasswordEncoder(16, 32, 1, 19456, 2));

        // 3) PBKDF2-HMAC-SHA256：secret 传空串表示不用额外密钥 + 16 字节盐 +
        //    600000 次迭代（OWASP 对 SHA-256 的建议）；Spring 默认 310000。
        // PBKDF2 的结果不包含迭代次数，不能复用旧 id 改参数，否则旧密码会验证失败。
        // 这里的版本化 id 只对应这一个参数组合；历史 id 要映射回原来的设置。
        encoders.put("pbkdf2-sha256-600k",
                new Pbkdf2PasswordEncoder("", 16, 600000,
                        Pbkdf2PasswordEncoder.SecretKeyFactoryAlgorithm.PBKDF2WithHmacSHA256));

        // 4) scrypt：cpuCost=N, memoryCost=r, parallelization=p, keyLength, saltLength。
        //    内存 ≈ 128*N*r 字节；默认 (65536, 8, 1, 32, 16) 约 64 MiB/次，
        //    50 并发登录就是 50 × 64 MiB，容量不够先降到 N=32768。
        encoders.put("scrypt", new SCryptPasswordEncoder(65536, 8, 1, 32, 16));

        // 5) 新密码统一用 argon2，写入形如
        //    {argon2}$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>；
        //    matches 按存量串的 {id} 选编码器，所以 {bcrypt}... 仍能登录。
        //    注意 idForEncode 必须在 map 里；没有 {id} 的旧哈希会抛
        //    IllegalArgumentException（There is no PasswordEncoder mapped for the id "null"），
        //    迁移期可用 setDefaultPasswordEncoderForMatches 临时兜底，不能长期保留。
        return new DelegatingPasswordEncoder("argon2", encoders);
    }
}
```

参数最终要在目标机器上测，不要在压测环境里用拍脑袋的数字上线：

```java
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

// 一次性探测程序：测当前机器单次 matches 的耗时，据此选 strength 或 Argon2 内存。
// 不要放进业务代码，也不要在生产请求线程里跑。
public class PasswordCostProbe {
    public static long measureAverageMatchMillis() {
        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(12);
        String hash = encoder.encode("probe-password");
        // 先跑几次让 JIT 预热，否则第一次的耗时不能代表稳定值
        for (int i = 0; i < 3; i++) encoder.matches("probe-password", hash);
        int rounds = 10;
        long start = System.nanoTime();
        for (int i = 0; i < rounds; i++) encoder.matches("probe-password", hash);
        long perMatchMs = (System.nanoTime() - start) / rounds / 1_000_000;
        return perMatchMs;
        // 这里是单线程平均墙钟耗时，不是峰值延迟。再用部署时的 CPU/内存限额
        // 回放高峰登录速率，测 p95、CPU 和峰值内存后再选参数。
    }
}
```

换 Argon2、PBKDF2、scrypt 时把探测对象换成对应编码器，测法相同；其中 Argon2 和 scrypt 还要统计并发校验时的峰值内存。`PasswordEncoder.upgradeEncoding` 只回答「旧哈希参数是否落后」，是否重编码仍要业务决定，因为它只应在用户刚登录成功、手里有明文的那一刻做。

### 密码编码、校验与升级：PasswordEncoder

注册时调用 `encode`，数据库只保存完整编码串（含 `{id}` 和盐；PBKDF2 的迭代次数和算法不在串里，必须保留对应配置）；登录时把用户提交的原文与已存串传给 `matches`，由 `DaoAuthenticationProvider` 在认证链路里完成比对，不要把明文比较写进 SQL。`PasswordEncoderFactories.createDelegatingPasswordEncoder()` 内置 bcrypt、argon2、pbkdf2、scrypt 等映射，默认新哈希用 bcrypt；想换新算法就自己 `new DelegatingPasswordEncoder("argon2", map)`。委托编码器的分派规则是：`encode` 写入 `idForEncode` 对应前缀，`matches` 从已存串头部读 `{id}` 再选实现，所以不同算法可以长期共存。

升级分三个动作，顺序不能反：先用旧哈希 `matches(raw, stored)` 验证成功，再用 `upgradeEncoding(stored)` 判断参数是否落后，最后用当前编码器 `encode(raw)` 生成新串并原子更新用户记录。`upgradeEncoding` 只回答「是否落后」，不负责更新；失败登录绝不能触发重编码，否则等于把「密码错误」和「账号不存在」以外的差异暴露出来，还会在并发登录时互相覆盖。若配置了 `UserDetailsPasswordService`，`DaoAuthenticationProvider` 会在登录成功后自动调用 `updatePassword`，不用手写这段。存量记录若没有合法 `{id}`，默认委托编码器会抛 `IllegalArgumentException`，必须先把旧格式迁成带前缀的哈希，或用 `setDefaultPasswordEncoderForMatches` 临时兜底。

```java
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

// 复用上面的 HashAlgorithmConfig，只注入一个 PasswordEncoder。

@Service
class PasswordService {
    private final PasswordEncoder encoder;
    PasswordService(PasswordEncoder encoder) { this.encoder = encoder; }

    String forStorage(String rawPassword) {
        // 只返回用于保存的编码串；调用方不能记录原始密码日志
        return encoder.encode(rawPassword);
    }

    boolean verify(String rawPassword, String storedHash) {
        // 传入原文和存量哈希；不要 encode 后比较两次生成的字符串
        return encoder.matches(rawPassword, storedHash);
    }

    boolean shouldReencode(String storedHash) {
        // 仅在用户登录成功后调用，判断是否需要用当前算法重编码
        return encoder.upgradeEncoding(storedHash);
    }
}
```

完整的「登录成功才升级」写法（`User`、`UserRepository` 省略，重点是顺序和事务）：

```java
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class LoginService {
    private final PasswordEncoder encoder;
    private final UserRepository users;

    LoginService(PasswordEncoder encoder, UserRepository users) {
        this.encoder = encoder;
        this.users = users;
    }

    @Transactional
    boolean login(String username, String rawPassword) {
        User user = users.findByUsername(username).orElse(null);
        // 账号不存在直接返回；生产可再对一个预置哈希跑一次 matches 来拉平耗时，此处从简
        if (user == null) {
            return false;
        }
        // 1) 先按存量哈希的 {id} 校验；失败直接拒绝，绝不重编码后再比较
        if (!encoder.matches(rawPassword, user.getPasswordHash())) {
            return false;
        }
        // 2) 只有验证成功、手里还有明文时，才判断参数是否落后
        if (encoder.upgradeEncoding(user.getPasswordHash())) {
            // 3) 生成新串并更新；{} 中的并发保护按项目选乐观锁或行锁
            user.setPasswordHash(encoder.encode(rawPassword));
            users.save(user);
        }
        return true;
    }
}
```

### 可还原字段：AES-GCM 加密与盐、密钥版本

只有必须向授权用户还原的字段（如部分证件号）才需要可逆加密。`Encryptors.stronger` 使用 PBKDF2 从应用保管的密码和随机盐派生密钥，再用 AES-256-GCM 加密字节；GCM 能检测密文被修改，框架为每条消息使用随机 IV。盐用 `KeyGenerators.string()` 在新建密钥材料时生成一次并持久保存，不要在每次解密时重新生成；生产环境的密码材料由密钥管理系统或受控密文注入，**不要写进配置仓库**，持久化时记录密钥版本以便轮换。解密时认证标签不匹配会抛 `javax.crypto.AEADBadTagException: Tag mismatch!`，必须当作安全事件处理。

```java
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.encrypt.BytesEncryptor;
import org.springframework.security.crypto.encrypt.Encryptors;
import org.springframework.security.crypto.keygen.KeyGenerators;
import org.springframework.stereotype.Service;

@Configuration
class FieldCryptoConfig {
    @Bean
    BytesEncryptor fieldEncryptor(
            @Value("${app.crypto.password}") String password,
            @Value("${app.crypto.salt}") String hexSalt) {
        // 密码与盐从受控密钥材料注入；盐为随机生成、持久保存的十六进制串
        return Encryptors.stronger(password, hexSalt);
    }
}

class FieldKeySetup {
    static String newSalt() {
        // 只在初始化一套新密钥材料时执行一次，随后持久保存盐与版本
        return KeyGenerators.string().generateKey();
    }
}

@Service
class SensitiveFieldService {
    private final BytesEncryptor encryptor;
    SensitiveFieldService(BytesEncryptor encryptor) { this.encryptor = encryptor; }

    String protect(String value) {
        // 每次加密由实现生成新的随机 IV；Base64 只负责存储编码
        byte[] encrypted = encryptor.encrypt(value.getBytes(StandardCharsets.UTF_8));
        return Base64.getEncoder().encodeToString(encrypted);
    }

    String reveal(String stored) {
        // 认证失败或密文损坏应报错，绝不能静默返回空明文
        byte[] encrypted = Base64.getDecoder().decode(stored);
        return new String(encryptor.decrypt(encrypted), StandardCharsets.UTF_8);
    }
}
```

### 传输加密：Spring Boot SSL Bundle

对浏览器或客户端传输的数据，使用 TLS。下面是 Boot 3.5 的 PEM Bundle；证书及私钥路径需换成实际部署位置，证书由可信机构或内部 PKI 签发和更新，Boot **不会自动申请证书**；证书链不受信任时握手失败，常见报错是 `SSLHandshakeException: PKIX path building failed`，需把签发 CA 加入客户端信任库。如果 TLS 在网关终止，后端到网关、网关到其他服务的链路也要按威胁模型保护；HTTPS 并不消除数据库明文或 CSRF 风险。

```yaml
spring:
  ssl:
    bundle:
      pem:
        webserver:
          keystore:
            # 指向已签发的 PEM 服务端证书，不能用私钥文件代替
            certificate: file:/etc/app/tls/server.crt
            # 对应证书的 PEM 私钥必须限制文件权限
            private-key: file:/etc/app/tls/server.key
server:
  ssl:
    # 引用上面的 Bundle 名称，交给嵌入式服务器启用 TLS
    bundle: webserver
```

## 底层它是干嘛的

下面按「主流做法 → 实现类」说明各组件在链路里的位置。

- **密码哈希**：主流用 `PasswordEncoder`；默认实现是 `BCryptPasswordEncoder`（strength 10），新系统也常选 `Argon2PasswordEncoder`，FIPS 场景用 `Pbkdf2PasswordEncoder`，需要内存硬时用 `SCryptPasswordEncoder`。`DelegatingPasswordEncoder` 按 `{id}` 前缀分派，`DaoAuthenticationProvider` 在登录时调用 `matches`。
- **可逆字段**：主流用 `BytesEncryptor`，`Encryptors.stronger()` 返回基于 AES-256-GCM 的 `AesBytesEncryptor`；`KeyGenerators` 只生成盐，密钥与版本交给 KMS、Vault 或受控配置管理。
- **传输**：`SslBundle` / `SslBundles` 装载 PEM 证书，Spring Boot 把它交给嵌入式 Tomcat、Jetty 或 Undertow 完成 TLS 握手。
- **实际项目的主流组合**：bcrypt 存密码、AES-GCM 加密少量需还原字段、全站 HTTPS；数据库密码交给 Vault 或 KMS，老项目才用 Jasypt 过渡。

## 追问与加分点

- **为什么密码不能用 AES 存？** 用户认证只需校验，不需取回；可逆密钥一旦泄露就会暴露所有密码，因此使用带随机盐且计算成本可调的单向密码哈希。
- **bcrypt 的 72 字节限制怎么办？** bcrypt 算法只使用密码前 72 字节；超长时不同版本行为不同：Spring Security 6.5 的 `BCryptPasswordEncoder` 直接抛 `IllegalArgumentException: password cannot be more than 72 bytes`，更早实现可能静默截断。注册时统一限制长度上限（按 UTF-8 字节），或改用 Argon2、PBKDF2，别做「先哈希再 bcrypt」的自制预处理。
- **为什么 Argon2 要额外依赖？** Spring Security 的 Argon2 实现基于 BouncyCastle，项目要引入 `org.bouncycastle:bcprov-jdk18on`；没有它时不要把 argon2 放进编码器映射。
- **什么时候选 PBKDF2？** 需要 FIPS 认证或必须使用经过长期审查的标准算法时；它不是内存硬，抗 GPU 能力不如 Argon2/scrypt，靠迭代次数抬高成本。
- **为什么选 `Encryptors.stronger` 不选 `Encryptors.text`？** 前者是 AES-GCM，具备认证保护；后者内部基于标准 CBC 加密器，不提供密文真实性保证。需要文本存储时用 Base64 编码 GCM 密文字节。
- **换密码编码算法如何迁移？** 保留旧哈希的 `{id}`，登录时先 `matches`；确认成功后按 `upgradeEncoding` 与业务策略生成新编码并原子更新，不需要也不能批量解密原密码。
- **盐、IV、密钥分别做什么？** 盐参与密码派生并需要保存，随机 IV 用来区分同一密钥下每条加密消息，真正保密的是密码或派生密钥。不要自己固定或复用 GCM IV。

## 别踩的坑

- **现象** 超长密码注册时报 `IllegalArgumentException: password cannot be more than 72 bytes`，老版本则两个前 72 字节相同的密码会被当成同一个；**原因** bcrypt 算法只取前 72 字节，6.5 起实现主动拒绝超长、旧实现可能静默截断；**修法** 注册时限制密码长度上限（按 UTF-8 字节），或改用 Argon2、PBKDF2。
- **现象** 登录总是提示密码不对；**原因** 对已存 bcrypt 哈希再调用 `encode` 比较，或旧记录没有委托编码器要求的 `{id}`；**修法** 用 `matches(raw, stored)`，迁移旧数据时明确标识旧算法并做好受控过渡。
- **现象** 密文被篡改仍可能生成看似正常的数据；**原因** 使用 `Encryptors.text` 或 `Encryptors.standard` 的 CBC 模式时没有认证保护；**修法** 对新字段使用 `Encryptors.stronger` 的 AES-GCM，并让解密认证失败显式报错（典型异常 `AEADBadTagException: Tag mismatch!`）。
- **现象** 发布后旧数据突然无法解密；**原因** 部署时重生盐、替换密码材料却没有记录版本或保留旧密钥；**修法** 在受控密钥管理中持久保存盐与版本，按版本读取并渐进轮换。
- **现象** 开了 HTTPS 却依然泄露敏感信息；**原因** 把完整原文打印日志、数据库明文存储，或把 HTTPS 误当成 CSRF 防护；**修法** 脱敏日志并按场景做存储加密、授权与 CSRF 防护，分别检查传输和存储链路。