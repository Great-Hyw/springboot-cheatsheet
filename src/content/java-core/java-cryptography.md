---
id: java-cryptography
topic: java-core
title: Java 加密怎么选：密码、数据、签名与传输
level: 进阶
readingMinutes: 12
summary: 按使用场景区分密码哈希、AES-GCM、HMAC、数字签名和 TLS，并给出 Java 安全实现与密钥管理原则。
tags: [密码学, AES-GCM, PBKDF2, HMAC, TLS]
sources:
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/javax/crypto/Cipher.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/javax/crypto/spec/GCMParameterSpec.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/security/Signature.html
related:
  - java-core/java-io-nio
  - java-core/java-basics
  - java-core/java-exception
---

## 一句话答案

先确定安全目标，再选算法：用户登录密码只存**带独立盐的慢哈希**，不要可逆加密；需要取回的手机号、身份证等字段用 **AES-GCM 认证加密**；共享密钥双方验证消息完整性用 **HMAC**；需要第三方验证来源用**数字签名**；网络传输启用 **TLS**，不能靠业务字段加密替代 HTTPS。Base64 只是编码，不是加密。下面示例基于 Java 21 标准库；Spring Boot 登录优先使用 Spring Security [`PasswordEncoder`](https://docs.spring.io/spring-security/reference/6.5/features/authentication/password-storage.html)，不要自行设计密码协议。

## 关键点清单

| 知识点 | 关键 API/关键字 | 用途 | 备注 |
| --- | --- | --- | --- |
| 随机源 | `SecureRandom` | 生成盐、nonce 与密钥材料 | 不用 Random、时间戳或自增序号 |
| 密码派生 | `SecretKeyFactory` / `PBEKeySpec` | 将口令与盐派生为难猜测的校验值 | 迭代数按部署环境和政策基准校准 |
| 密码校验 | `MessageDigest.isEqual` | 比较派生字节 | 不是密码哈希算法本身 |
| 对称密钥 | `KeyGenerator` / `SecretKey` | 生成、持有 AES 密钥 | 密钥不能与密文存一处 |
| 认证加密 | `Cipher` / `AES/GCM/NoPadding` | 字段加密并同时校验完整性 | 同一密钥下 nonce 不得重复 |
| GCM 参数 | `GCMParameterSpec` | 指定 128 位认证标签与 nonce | 常用 12 字节随机 nonce |
| 完整性 | `Mac` / `HmacSHA256` | 共享密钥双方校验消息 | 无法提供第三方可验证性 |
| 签名 | `Signature` / `SHA256withRSA` | 私钥签名、公钥验签 | 不等于加密，不隐藏明文 |
| 安全编码 | `Base64` | 将二进制存为文本 | 编码可逆，不保密 |
| 传输 | `HttpsURLConnection` | 通过 TLS 保护 HTTP 链路 | 使用默认的证书链及主机名校验 |

## 用法与示例

### ① 登录密码：用框架慢哈希；纯 JDK 演示 PBKDF2 原理

盐不是秘密，每个用户的密码都要独立随机生成；将版本、算法参数、盐、派生值一起保存，验证时按记录中的参数重新派生。下面是**原理与互操作示例**，迭代次数只是演示值而非生产统一推荐值；生产请优先采用 Spring Security `PasswordEncoderFactories.createDelegatingPasswordEncoder()` 的 `encode` 和 `matches`，结合机器基准和安全策略选择 bcrypt、scrypt、Argon2（Argon2 实现还需 BouncyCastle）或 PBKDF2。不能把普通 SHA-256(password) 当密码存储。

```java
import java.security.MessageDigest;
import java.security.SecureRandom;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

// 每个密码分别生成盐；保存盐、迭代次数和派生结果，而不是保存明文
// 片段放在处理输入的方法中，相关安全异常交给调用方按业务策略处理
byte[] salt = new byte[16];
new SecureRandom().nextBytes(salt);
int iterations = 600_000; // 示例参数，生产需基准测试与合规评估
char[] password = "example-password".toCharArray(); // 演示输入；业务代码从安全输入获取
PBEKeySpec spec = new PBEKeySpec(password, salt, iterations, 256); // 校验登录时从存储记录读取盐/参数/摘要
try {
    byte[] stored = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
            .generateSecret(spec).getEncoded();
    // 校验时用记录里的盐和参数重新派生，再比较字节；不要直接比较明文
    char[] candidatePassword = "example-password".toCharArray(); // 演示重新输入；真实场景不得复用注册时的变量
    PBEKeySpec check = new PBEKeySpec(candidatePassword, salt, iterations, 256);
    try {
        byte[] actual = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
                .generateSecret(check).getEncoded();
        boolean valid = MessageDigest.isEqual(stored, actual);
    } finally {
        check.clearPassword();
        java.util.Arrays.fill(candidatePassword, '\0');
    }
} finally {
    spec.clearPassword();
    java.util.Arrays.fill(password, '\0');
}
```

### ② 可恢复的敏感字段：AES-GCM 加密和解密

AES 是同一密钥加解密的对称算法；GCM 在加密同时生成认证标签。示例生成随机 256 位 AES 密钥及每次加密独立的 12 字节 nonce；生产密钥从 KMS/HSM 或专用密钥服务加载，而不是每次请求生成后丢弃。持久化记录需包含**版本/密钥标识、nonce、密文及标签**；JCA `doFinal` 的结果已含标签，解密若校验失败应拒绝使用明文（JDK 典型报错 `javax.crypto.AEADBadTagException: Tag mismatch!`）。

```java
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

// 演示生成密钥；实际业务需由安全密钥系统持久管理并定期轮换
KeyGenerator generator = KeyGenerator.getInstance("AES");
generator.init(256);
SecretKey key = generator.generateKey();
byte[] nonce = new byte[12];
new SecureRandom().nextBytes(nonce); // 同一密钥下每次加密都必须使用不重复的 nonce
byte[] aad = "customer:42:v1".getBytes(StandardCharsets.UTF_8);
Cipher encrypt = Cipher.getInstance("AES/GCM/NoPadding");
encrypt.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, nonce));
encrypt.updateAAD(aad); // 关联数据不加密，但参与完整性校验
byte[] ciphertextWithTag = encrypt.doFinal("敏感字段".getBytes(StandardCharsets.UTF_8));
Cipher decrypt = Cipher.getInstance("AES/GCM/NoPadding");
decrypt.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, nonce));
decrypt.updateAAD(aad); // 解密须使用完全一致的关联数据
byte[] plaintext = decrypt.doFinal(ciphertextWithTag); // 标签不匹配会抛 AEADBadTagException: Tag mismatch!
```

### ③ 防篡改：共享密钥 HMAC，不要用裸 SHA-256

HMAC 用共享密钥给消息计算认证码；发送方和校验方都能计算它，因此适合双方共享密钥的 Webhook。验签需对**原始请求字节**做 MAC，避免 JSON 重排造成不一致，并设计时间戳/随机数与重放窗口；若第三方需要独立验签，则改用非对称数字签名。

```java
import java.security.MessageDigest;
import javax.crypto.KeyGenerator;
import javax.crypto.Mac;
import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;

// 演示生成共享密钥；生产从密钥管理系统读取且不打印到日志
KeyGenerator generator = KeyGenerator.getInstance("HmacSHA256");
SecretKey key = generator.generateKey();
byte[] outgoingRequestBytes = "{\"order\":42}".getBytes(StandardCharsets.UTF_8);
Mac signer = Mac.getInstance("HmacSHA256");
signer.init(key);
byte[] transmittedSignature = signer.doFinal(outgoingRequestBytes); // 发送端将签名随请求发出
// 接收端对收到的原始字节验签；示例复制发送数据模拟一次无篡改的传输
byte[] incomingRequestBytes = outgoingRequestBytes.clone();
Mac verifier = Mac.getInstance("HmacSHA256");
verifier.init(key);
byte[] expected = verifier.doFinal(incomingRequestBytes);
// 实际协议还须校验时间戳/nonce，防止合法请求被重放
boolean authentic = MessageDigest.isEqual(transmittedSignature, expected);
```

### ④ 第三方可验证：私钥签名、公钥验签；传输仍走 TLS

数字签名证明持有私钥的一方签过这段字节，**不会隐藏数据**。选择算法需与协议/密钥格式一致，不能把示例临时密钥对直接用于生产；生产中由密钥服务生成和保护私钥，公钥经可信渠道分发。无论消息是否已签名，HTTP 通信仍应启用 TLS 以保护传输机密性及连接身份。

```java
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;

// 演示生成 RSA 密钥对；生产私钥在 KMS/HSM 中保存并设置访问控制
KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
generator.initialize(3072);
KeyPair pair = generator.generateKeyPair();
byte[] message = "订单=42".getBytes(StandardCharsets.UTF_8);
Signature signer = Signature.getInstance("SHA256withRSA");
signer.initSign(pair.getPrivate());
signer.update(message); // 签名的是精确字节，不是抽象的 JSON 对象
byte[] signature = signer.sign();
Signature verifier = Signature.getInstance("SHA256withRSA");
verifier.initVerify(pair.getPublic());
verifier.update(message); // 接收方使用同一份原始消息字节
boolean valid = verifier.verify(signature);
```

## 底层它是干嘛的

哈希函数把任意长度输入压成定长摘要，无法凭摘要直接还原原文，却能通过猜测密码逐个试验，因此密码必须叠加每条独立的盐和昂贵的派生过程。对称加密持有相同密钥的一方可以解密，认证加密进一步校验密文与关联数据是否被改动；GCM 的随机数在同一密钥下不能重用。消息认证码证明消息来自共享密钥持有者，数字签名则由私钥签、公钥验。TLS 在传输层校验证书并建立加密连接，不能替代数据库静态数据保护。密钥管理是所有可逆方案的信任根。

## 追问与加分点

- **如何选？** 登录密码 → 慢哈希；需要还原的字段/文件 → AEAD（如 AES-GCM）；Webhook → HMAC 加时间戳和防重放；公开验证 → 数字签名；跨网络 → TLS。文件分块不能把一段完整 GCM 流任意拆开独立解密，应采用经审查的分块协议并确保每块 nonce 唯一。
- **怎样存密钥？** 区分开发/生产与加密/签名用途；使用 KMS/HSM 或专用服务，限制读取权限，密钥不进 Git、配置明文、日志或与密文同库的同权限表。记录 key id 与算法版本；轮换时新写入使用新密钥、旧数据按计划重加密并保留受控旧密钥直至迁移完成。
- **为什么不能复用 GCM nonce？** 重复会破坏保密性及认证安全；多实例、高吞吐或超大加密量应有可审计的唯一 nonce 分配策略和每密钥使用量上限，不能只依赖“随机碰撞概率很小”而无预算。注意 JDK 只在**复用同一 Cipher 实例**时抛 `InvalidAlgorithmParameterException: Cannot reuse iv for GCM encryption`，每次新建 Cipher 不会拦截，安全性要靠分配流程保证。
- **如何对接 Spring Boot？** Spring Security `PasswordEncoder` 管登录密码；字段加密封装为服务，启动时通过安全配置获取密钥句柄，数据库记录版本/nonce/密文；HTTPS 在网关与应用之间按部署拓扑配置，并核实代理到后端的链路。

## 别踩的坑

- **现象**：密文被替换、明文泄露。**原因**：使用 AES/ECB、DES、固定 IV 或同一密钥下重复 GCM nonce。**修复**：采用标准 AEAD，保证 nonce 唯一；不要自行拼装协议。
- **现象**：数据库泄露后密码或令牌可读。**原因**：把 Base64、URL 编码、普通 SHA-256 或 JWT 本身误当加密。**修复**：密码用慢哈希、敏感字段用 AEAD；签名 JWT 的载荷通常可直接解码。
- **现象**：被篡改的密文仍进入业务流程。**原因**：忽略 GCM 标签校验失败或在校验前使用明文。**修复**：校验失败立即拒绝；区分可公开的盐与必须保密的密钥。
- **现象**：源码或日志泄露后所有记录都可解密。**原因**：硬编码密钥、关闭 TLS 证书校验或打印密钥。**修复**：使用密钥管理服务和正常证书验证；旧密码哈希仅在成功验证后升级。
