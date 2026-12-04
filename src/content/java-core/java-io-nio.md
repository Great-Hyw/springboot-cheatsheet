---
id: java-io-nio
topic: java-core
title: IO 与 NIO：流、缓冲区与文件读写
level: 进阶
readingMinutes: 9
summary: 把字节流与字符流的分工、缓冲与编码、Files 工具方法、ByteBuffer 的 flip/clear 语义、FileChannel 与内存映射以及大文件流式处理一次讲清。
tags: [IO, NIO, 文件读写]
sources:
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/nio/file/Files.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/nio/ByteBuffer.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/nio/channels/FileChannel.html
related:
  - java/java-jvm-memory
  - java-core/java-basics
  - java/java-threadpool
---

## 一句话答案

读字节用 InputStream 和 OutputStream，读文本用 Reader 和 Writer，两者之间靠 InputStreamReader 指定字符集转换；日常小文件直接用 Files 的 readString、writeString、copy，大文件必须用缓冲流或 Files.lines 流式处理。NIO 用 ByteBuffer 配合 Channel 做批量读写，put 之后要 flip 才能读、读完 clear 才能继续写；随机访问和超大文件用 RandomAccessFile 或 FileChannel 的 map 做内存映射。

## 关键点清单

这张表按「选流、加缓冲、用 NIO」排列，最后一列是容易写错的地方，尤其是 ByteBuffer 的状态切换和字符集指定。

| 知识点 | 关键 API/关键字 | 用途 | 备注 |
| --- | --- | --- | --- |
| 字节流 | `java.io.InputStream` / `java.io.OutputStream` | 读写二进制数据 | 图片、压缩包走它 |
| 字符流 | `java.io.Reader` / `java.io.Writer` | 读写文本 | 必须指定字符集 |
| 缓冲读文本 | `java.io.BufferedReader` | 按行读文本 | readLine 不含换行符 |
| 缓冲字节 | `java.io.BufferedInputStream` | 减少系统调用次数 | 小字节块读写必包一层 |
| 编码转换 | `java.nio.charset.StandardCharsets` | 明确用 UTF-8 | 不要依赖平台默认编码 |
| 文件工具 | `java.nio.file.Files` | 一次读写、复制、遍历 | 大文件别用 readAllBytes |
| 路径 | `java.nio.file.Path` / `java.nio.file.Paths` | 表示文件路径 | 用 resolve 拼路径 |
| 缓冲区 | `java.nio.ByteBuffer` | 批量读写字节 | put 后 flip 才能读 |
| 通道 | `java.nio.channels.FileChannel` | 随机读写与零拷贝 | transferTo 可交给内核 |
| 内存映射 | `java.nio.MappedByteBuffer` | 大文件随机访问 | 占用直接内存，注意释放 |
| 随机访问 | `java.io.RandomAccessFile` | 按位置读写 | 老 API，定位简单场景够用 |
| 流式处理 | `java.nio.file.Files.lines` | 惰性读取文本行 | 必须放在 try-with-resources 里 |

## 用法与示例

### 字符流按 UTF-8 读文本

文本文件先按字节打开，再用 InputStreamReader 指定字符集解码，外面套 BufferedReader 才能按行读。字符集不写会退回平台默认编码，Windows 上经常和 UTF-8 对不上，中文就直接变成乱码。

```java
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

public class TextFileReader {
    public String firstLine(Path path) throws IOException {
        // Files.newInputStream 只拿到字节流，文本还要靠 InputStreamReader 解码
        try (var reader = new BufferedReader(new InputStreamReader(
                Files.newInputStream(path), StandardCharsets.UTF_8))) {
            // readLine 返回的行里不含换行符，读到文件末尾会返回 null
            return reader.readLine();
        }
    }
}
```

### Files 一次读写小文件

几百 KB 以内的配置文件用 Files 的一站式方法最省事，读、写、复制都是一行。这些方法内部已经处理好流的打开与关闭，但只适合小文件，几十兆以上就要换成流式写法。

```java
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;

public class SmallFileStore {
    public String load(Path path) throws IOException {
        // 一次读成字符串只适合小文件，内部同样是流，只是把关闭藏起来了
        return Files.readString(path, StandardCharsets.UTF_8);
    }

    public void save(Path path, String content) throws IOException {
        // writeString 默认覆盖写，字符集要显式传，避免用平台默认
        Files.writeString(path, content, StandardCharsets.UTF_8);
    }

    public void backup(Path source, Path target) throws IOException {
        // REPLACE_EXISTING 让复制可以幂等重跑，不用先判断目标是否存在
        Files.copy(source, target, StandardCopyOption.REPLACE_EXISTING);
    }
}
```

### ByteBuffer 的写入、翻转与读取

ByteBuffer 内部维护 position、limit、capacity 三个指针，put 把数据往后写，flip 把 limit 挪到当前 position、再把 position 归零，之后才能从 0 读到末尾。读完之后 clear 复位整个缓冲区，compact 则是保留未读数据再压缩。

```java
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;

public class BufferCodec {
    public byte[] encode(String text) {
        ByteBuffer buffer = ByteBuffer.allocate(256);   // 堆内缓冲区，读写走数组，适合小数据量
        buffer.put(text.getBytes(StandardCharsets.UTF_8)); // put 把 position 往后推
        // 写完之后 limit 在末尾、position 也在末尾，必须 flip 才能从头读
        buffer.flip();
        byte[] out = new byte[buffer.remaining()];    // remaining 等于 limit 减 position
        buffer.get(out);
        // 读完想继续写要先 clear 把 position 和 limit 都复位
        buffer.clear();
        return out;
    }
}
```

### FileChannel 与内存映射

FileChannel 支持一次读写一大块，还能做位置读写和零拷贝；需要反复随机访问超大文件时，用 map 把文件映射成 MappedByteBuffer，读写像操作内存一样。注意映射区占的是直接内存，生命周期由 GC 托管，不能手动释放。

```java
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.MappedByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.charset.StandardCharsets;

public class HeaderReader {
    public String readHeader(Path path) throws IOException {
        // 只读打开通道，省得误写到只读文件
        try (FileChannel channel = FileChannel.open(path, StandardOpenOption.READ)) {
            ByteBuffer buffer = ByteBuffer.allocate(64);
            // read 返回实际读到的字节数，可能小于 buffer 容量；这里只读文件头，翻转后按 remaining 解码即可
            channel.read(buffer);
            buffer.flip();
            return StandardCharsets.UTF_8.decode(buffer).toString();
        }
    }

    public byte[] mapWhole(Path path) throws IOException {
        // map 把文件映射到直接内存，随机访问不用反复系统调用
        try (FileChannel channel = FileChannel.open(path, StandardOpenOption.READ)) {
            MappedByteBuffer mapped = channel.map(FileChannel.MapMode.READ_ONLY, 0, channel.size());
            byte[] out = new byte[mapped.remaining()];
            mapped.get(out);   // 读到数组里，大小受文件长度限制
            return out;
        }
    }
}
```

### 大文件必须流式处理

几百兆的日志直接 readAllBytes 会把整个文件读进堆，很容易 OutOfMemoryError；正确做法是逐行或按块读，用 try-with-resources 保证流的关闭。Files.lines 是惰性的，遍历时才读，既能处理大文件又能配合 Stream 做过滤。

```java
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.stream.Stream;

public class LogScanner {
    public long countErrors(Path log) throws IOException {
        // Files.lines 惰性逐行读取，不会把整个文件塞进堆
        try (Stream<String> lines = Files.lines(log, StandardCharsets.UTF_8)) {
            // 过滤和计数都在流里做，内存只占用当前一行
            return lines.filter(line -> line.contains("ERROR")).count();
        }
    }
}
```

## 底层它是干嘛的

无论什么流，最终都落到文件描述符上：读走 read 系统调用、写走 write 系统调用，每次调用都有用户态与内核态切换开销，所以小数据必须包缓冲，一次搬几千字节。InputStream 与 Reader 的区别在于后者多一层字符集解码，按字节数切分时会把一个 UTF-8 中文字符的字节拆坏，因此要由解码器按字符边界处理。NIO 把数据装进 ByteBuffer 由 Channel 批量搬运，一次系统调用能移动大块数据并可直接对接内核的零拷贝；内存映射则是把文件页直接映射进进程地址空间，读写触发缺页中断，由操作系统负责回写，所以比普通流少一次拷贝，但映射区属于直接内存，回收时机并不确定。

## 追问与加分点

- InputStream 和 Reader 的本质区别是什么？前者按字节读写，后者多一层按字符集解码，处理文本必须用 Reader 并显式指定编码。
- ByteBuffer 的 flip、clear、compact 分别做什么？flip 切换到读模式，clear 复位到写模式并丢弃未读数据，compact 保留未读数据再切到写模式。
- 为什么不建议用 readAllBytes 读大文件？它要把整个文件一次性放进字节数组，文件多大就占多少堆内存，上 GB 的日志直接把堆打爆。
- BufferedReader 和 BufferedInputStream 能不能随便互换？不能，一个是字符流一个是字节流，文本处理用前者，二进制数据用后者。
- 内存映射文件适合什么场景？需要反复随机访问、读取偏移固定的大文件，顺序扫一遍反而普通流更省内存。

## 别踩的坑

- **现象**：Ubuntu 下读文件正常，Windows 上读同一份 UTF-8 文件中文全是乱码。**原因**：InputStreamReader 或 Files.readString 没指定字符集，退回到平台默认编码，Windows 默认不是 UTF-8。**修法**：所有字符流构造都显式传 `StandardCharsets.UTF_8`，读文件和写文件保持同一编码。
- **现象**：程序读一段时间后报 Too many open files，或者删不掉正被打开的文件。**原因**：流用完没有 close，异常路径上更是直接跳过关闭逻辑。**修法**：所有流都放进 try-with-resources，让编译器在正常和异常路径上都关闭。
- **现象**：ByteBuffer 写完直接 get，结果读到的是空数组或旧数据。**原因**：put 之后 position 停在末尾、limit 也在末尾，没有 flip 就开始读。**修法**：写完统一调用 `buffer.flip()` 再读，读完要复用就 clear，要保留未读数据就 compact。
- **现象**：读取大日志时进程被 OOM Killer 杀掉，或者堆内存曲线像锯齿一样涨到顶。**原因**：用了 Files.readAllBytes 或 readAllLines，把整个大文件读进堆。**修法**：改用 Files.lines 或 BufferedReader 逐行处理，需要字节级控制就用固定大小的 ByteBuffer 循环读。
- **现象**：内存映射读取后堆外内存一直涨，触发 OutOfMemoryError: Direct buffer memory。**原因**：MappedByteBuffer 占直接内存，回收依赖 GC 与 Cleaner，大量映射不及时释放会耗光限额。**修法**：控制同时存在的映射数量，处理完及时置空引用，必要时用 `-XX:MaxDirectMemorySize` 显式限制。