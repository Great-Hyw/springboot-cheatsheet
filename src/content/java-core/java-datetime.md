---
id: java-datetime
topic: java-core
title: 时间与金额：java.time 与 BigDecimal
level: 入门
readingMinutes: 8
summary: 讲清 Instant、LocalDateTime、ZonedDateTime 怎么选，DateTimeFormatter 为什么线程安全，以及金额为什么必须用 BigDecimal 和如何正确舍入。
tags: [java.time, BigDecimal, 时间格式化]
sources:
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/time/Instant.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/time/format/DateTimeFormatter.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html
related:
  - java-core/java-basics
  - java/java-equals-hashcode
  - project/project-database
---

## 一句话答案

时间点统一用 `Instant` 表示并存成时间戳，需要展示时再带上明确的 `ZoneId` 转成 `ZonedDateTime`；`LocalDateTime` 和 `LocalDate` 只用于不带时区的业务语义。格式化用线程安全、可做成常量的 `DateTimeFormatter`，别再用 `SimpleDateFormat`。金额一律用 `BigDecimal` 并以字符串或 `valueOf` 构造，除法必须显式给 scale 和舍入模式，比较用 `compareTo`。

## 关键点清单

这张表按「选类型、做换算、定金额」三组排列，第二列是真正要记的 API，最后一列是容易写错的地方。

| 知识点 | 关键 API/关键字 | 用途 | 备注 |
| --- | --- | --- | --- |
| 时间点 | `java.time.Instant` | 表示某一瞬间，存库首选 | 与系统时区无关 |
| 本地时间 | `java.time.LocalDateTime` | 表示不带时区的本地时间 | 跨时区传输会有歧义 |
| 带时区时间 | `java.time.ZonedDateTime` | 展示、跨时区换算 | 必须搭配 ZoneId |
| 日期 | `java.time.LocalDate` | 日历上的某一天 | 没有时分秒 |
| 时区与偏移 | `java.time.ZoneId` / `java.time.ZoneOffset` | 解析和换算时区 | 业务时区写死，别用系统默认 |
| 格式化 | `java.time.format.DateTimeFormatter` | 格式化与解析时间字符串 | 不可变、线程安全，可做常量 |
| 时间戳互转 | `java.time.Instant` | toEpochMilli / ofEpochMilli | 秒级用 toEpochSecond |
| 精确时长 | `java.time.Duration` | 超时、缓存过期这类秒级间隔 | 与日历日期无关 |
| 日期间隔 | `java.time.Period` | 按年、月、日算间隔 | 和 Duration 天数可能差一天 |
| 日期差值 | `java.time.temporal.ChronoUnit` | between 计算两个日期差 | 只想要天数时最直观 |
| 金额 | `java.math.BigDecimal` | 精确十进制运算 | 用字符串或 valueOf 构造 |
| 舍入 | `java.math.RoundingMode` | setScale、divide 的舍入方式 | 金额常用 HALF_UP |

## 用法与示例

### 先选对时间类型

存库和传输用 Instant，展示给用户前再转成业务时区；LocalDateTime 只是「墙上时间」，一旦跨时区就说不清是哪一刻。把业务时区写成常量，避免服务器时区变化导致展示时间漂移八小时。

```java
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;

public class OrderTimeline {
    // 业务时区固定写死，别依赖 JVM 默认时区
    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");

    public ZonedDateTime toBusinessTime(Instant createdAt) {
        // 数据库存的是 Instant，展示给用户前必须转成业务时区
        return createdAt.atZone(ZONE);
    }

    public LocalDate dayOf(Instant createdAt) {
        // LocalDate 不带时间和时区，只适合表达「哪一天」这类日历概念
        return createdAt.atZone(ZONE).toLocalDate();
    }

    public LocalDateTime toLocal(Instant createdAt) {
        // LocalDateTime 丢掉时区信息，只用于同城场景内的展示
        return LocalDateTime.ofInstant(createdAt, ZONE);
    }
}
```

### 时间戳与格式化互转

跨系统交换时间最稳的是毫秒时间戳，不依赖任何时区设置；格式化时把时区配置到 formatter 上，输出就不会随部署机器的默认时区变化。DateTimeFormatter 不可变，可以安全地做成静态常量。

```java
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

public class TimeFormatter {
    // DateTimeFormatter 不可变且线程安全，可以放心做成静态常量复用
    private static final DateTimeFormatter PATTERN =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss").withZone(ZoneId.of("Asia/Shanghai"));

    public long toMillis(Instant instant) {
        // Instant 本身就是时间点，转毫秒直接用 toEpochMilli
        return instant.toEpochMilli();
    }

    public Instant fromMillis(long millis) {
        // 毫秒是跨系统交换最稳妥的格式，不依赖任何时区设置
        return Instant.ofEpochMilli(millis);
    }

    public String format(Instant instant) {
        // 格式化时把时区交给 formatter，避免依赖 JVM 默认时区
        return PATTERN.format(instant);
    }
}
```

### Duration 与 Period 别混用

Duration 表示精确的秒级时长，适合超时、缓存过期；Period 按年月日字段计算，适合「过了几个日历月」。同样两个日期，用 Period 和用 ChronoUnit.DAYS 算出来的天数可能不一样，因为 Period 只保存年月日三个字段，`getDays()` 拿到的是残余的「日」，不是总天数。

```java
import java.time.Duration;
import java.time.LocalDate;
import java.time.Period;
import java.time.temporal.ChronoUnit;

public class SlaCalculator {
    public long secondsOf(Duration duration) {
        // Duration 表示精确的秒级时长，适合超时、缓存过期这类机器时间
        return duration.getSeconds();
    }

    public long hoursBetween(long startMillis, long endMillis) {
        // 两个时间戳之间的小时数用 Duration.between，别自己拿毫秒除
        return Duration.ofMillis(endMillis - startMillis).toHours();
    }

    public int daysOf(LocalDate start, LocalDate end) {
        // Period.getDays() 只是年月日字段里的「日」，跨月时不是总天数
        return Period.between(start, end).getDays();
    }

    public long calendarDays(LocalDate start, LocalDate end) {
        // 只想要相差几天时，ChronoUnit.DAYS.between 比 Period 更直观
        return ChronoUnit.DAYS.between(start, end);
    }
}
```

### BigDecimal 构造与四则运算

BigDecimal 是不可变对象，每次运算都返回新实例，所以 `add`、`multiply` 的返回值必须接住。构造时用字符串或 `valueOf`，直接用 double 构造会把二进制误差原样带进来；乘法之后由业务决定保留几位，不要中途随手 setScale。

```java
import java.math.BigDecimal;

public class Money {
    public BigDecimal sum(BigDecimal price, BigDecimal tax) {
        // BigDecimal 不可变，add 返回新对象，别指望它修改原值
        return price.add(tax);
    }

    public BigDecimal fromDouble(double amount) {
        // new BigDecimal(0.1) 会把二进制误差带进来，必须用 valueOf
        return BigDecimal.valueOf(amount);
    }

    public BigDecimal fromText(String amount) {
        // 接口传进来的金额字符串直接用字符串构造，精度完全可控
        return new BigDecimal(amount);
    }

    public BigDecimal priceWithTax(BigDecimal price, BigDecimal rate) {
        // 乘法先算精确值，保留几位由最后的 setScale 统一决定
        return price.multiply(rate);
    }
}
```

### 金额的舍入与比较

除法遇到除不尽的小数必须同时给 scale 和 RoundingMode，否则直接抛 ArithmeticException。判断两个金额是否相等要用 compareTo，因为 equals 会连 scale 一起比，`1.0` 和 `1.00` 会被判成不相等。

```java
import java.math.BigDecimal;
import java.math.RoundingMode;

public class MoneyCompare {
    public BigDecimal round(BigDecimal amount) {
        // 保留两位并明确指定四舍五入，缺 RoundingMode 可能抛异常
        return amount.setScale(2, RoundingMode.HALF_UP);
    }

    public boolean sameAmount(BigDecimal a, BigDecimal b) {
        // equals 比的是值和 scale，判断金额大小必须用 compareTo
        return a.compareTo(b) == 0;
    }

    public BigDecimal split(BigDecimal total, int parts) {
        // divide 除不尽时必须给 scale 和舍入模式，否则可能抛 ArithmeticException
        return total.divide(BigDecimal.valueOf(parts), 2, RoundingMode.HALF_UP);
    }
}
```

## 底层它是干嘛的

java.time 把「时间点」和「人类日历」拆成两套抽象：Instant 内部就是一个从 1970 年起点算起的秒数和纳秒数，与任何时区无关；LocalDateTime、LocalDate 只保存年月日时分秒字段，需要 ZoneId 才能和 Instant 互相换算，时区换算本质是查规则表算出当时的偏移量，所以上海夏天和冬天展示同一 Instant 会差一小时。BigDecimal 用一个任意精度整数加上一个 scale 来表示十进制数，加减乘都按十进制精确计算，除法在结果无法精确表示时只能由调用方指定保留位数和舍入方式，这也是它比 double 慢但适合金额的原因。

## 追问与加分点

- Instant 和 LocalDateTime 什么时候用哪个？机器间传递、落库存时间点用 Instant，只在本地展示「几点几分」且确定不跨时区时才用 LocalDateTime。
- DateTimeFormatter 为什么能替代 SimpleDateFormat？它是不可变的，所有状态都在对象创建时固定，多线程共享也不会互相串数据。
- 金额用 double 会有什么现象？0.1 加 0.2 得到 0.30000000000000004，累加后对账差几分钱，只能全程 BigDecimal 并把库存成 DECIMAL。
- Duration 和 Period 的边界在哪里？Duration 是精确到纳秒的机器时长，Period 是年月日字段的日历间隔，判断「是否满 30 天」两者结论可能不同。
- BigDecimal 的 equals 和 compareTo 差在哪？equals 同时比较数值和 scale，compareTo 只比较数值大小，判等一律用 compareTo。

## 别踩的坑

- **现象**：对账时发现金额差一分钱，或者 0.1 加 0.2 打出 0.30000000000000004。**原因**：用 double 或 float 表示金额，十进制小数在二进制里无法精确表示，运算误差被不断累积。**修法**：金额字段、计算、传参全程用 BigDecimal，数据库列类型改成 DECIMAL，构造时用字符串或 BigDecimal.valueOf。
- **现象**：明明传的是 0.1，BigDecimal 的运算结果却带一长串小数。**原因**：用了 `new BigDecimal(0.1)`，double 的二进制误差被完整保留进对象。**修法**：改用 `new BigDecimal("0.1")` 或 `BigDecimal.valueOf(0.1)`，接口入参也优先按字符串解析。
- **现象**：本地和测试环境展示的时间总差几个小时，或者换台服务器时间就对不上。**原因**：代码里散落着 `LocalDateTime.now()`、`new Date()`，依赖 JVM 默认时区，部署环境一换就漂移。**修法**：时间点统一取 `Instant.now()`，展示时用显式 `ZoneId` 转换，配置里固定业务时区。
- **现象**：两个金额用 equals 判断相等却返回 false，比如 1.0 和 1.00。**原因**：BigDecimal 的 equals 同时比较数值和 scale，scale 不同就被判为不相等。**修法**：金额判等与大小比较统一用 compareTo，返回值 0 才表示数值相等。
- **现象**：分摊金额或计算单价时抛 ArithmeticException: Non-terminating decimal expansion。**原因**：divide 没有指定 scale 和舍入模式，而结果又是无限循环小数。**修法**：`divide(divisor, 2, RoundingMode.HALF_UP)`，scale 与舍入方式按业务规则明确写出。
- **现象**：解析日期抛 `DateTimeParseException: Text '2024-13-01' could not be parsed: Invalid value for MonthOfYear (valid values 1 - 12): 13`。**原因**：输入文本与格式化器模式不匹配，或字段值本身越界（13 月、32 日）。**修法**：先用与输入一致的 `DateTimeFormatter` 解析，捕获 `DateTimeParseException` 转成参数校验错误返回 400；不要用 `lenient` 模式的旧 `SimpleDateFormat` 兜底。