---
id: spring-boot-conditional
topic: spring-boot
title: '条件装配：@Conditional 家族怎么判断'
level: 进阶
readingMinutes: 9
summary: 讲清条件注解的判断时机与组合方式，以及自定义 Condition、跑条件报告、排查「配置类没生效」的完整路径。
tags: [条件装配, Conditional, 自动配置]
sources:
  - https://docs.spring.io/spring-boot/3.5/reference/features/developing-auto-configuration.html
  - https://docs.spring.io/spring-boot/3.5/reference/using/auto-configuration.html
  - https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html
related:
  - spring-boot/spring-boot-auto-config
  - interview/interview-auto-configuration
  - project/project-skeleton
---

## 一句话答案

条件注解解决的是「同一份代码在不同环境里装哪些 Bean」的问题。所有 `@ConditionalOnXxx` 底层都是 `@Conditional` 的派生：Spring 在解析 Bean 定义时调用 `Condition.matches`，返回 true 才把这批定义注册进容器，返回 false 就整体跳过，连类都不会实例化。判断发生在上下文刷新阶段、Bean 实例化之前，所以条件里不要依赖那些还没创建的 Bean。日常最常用的三类条件是：类路径判断（`@ConditionalOnClass`）、配置开关判断（`@ConditionalOnProperty`）、容器内 Bean 判断（`@ConditionalOnBean` 与 `@ConditionalOnMissingBean`）。配置类没生效时，先用 debug 条件报告看是 Positive 还是 Negative，再去核对是哪一条条件没通过。

## 配置清单

前几行是注解，后几行是能直接写在配置里的开关和排查手段。注解不占 application 文件，但它们的判定输入都来自配置和环境，所以放在一起对照更直观。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `@Conditional` | 无 | 通用条件注解，指定 `Condition` 实现 | 其他 `@ConditionalOnXxx` 都是它的组合派生 |
| `@ConditionalOnClass` | 无 | classpath 存在指定类时才匹配 | 类可能不存在时用 `name` 写字符串，避免加载失败 |
| `@ConditionalOnMissingClass` | 无 | classpath 不存在指定类时才匹配 | 用来提供缺依赖时的降级实现 |
| `@ConditionalOnBean` | 无 | 容器里有指定类型 Bean 时才匹配 | 依赖定义顺序，自动配置里要慎用 |
| `@ConditionalOnMissingBean` | 无 | 容器里没有同类型 Bean 时才匹配 | 让用户自定义覆盖默认实现的标准手段 |
| `@ConditionalOnProperty` | 无 | 指定配置项存在或等于某值才匹配 | `havingValue` 和 `matchIfMissing` 常一起用 |
| `@ConditionalOnWebApplication` | 无 | 当前是 Web 应用时才匹配 | `type` 可选 SERVLET、REACTIVE、ANY |
| `@ConditionalOnExpression` | 无 | SpEL 表达式结果为 true 才匹配 | 表达能力最强也最慢，能不用就不用 |
| `@ConditionalOnResource` | 无 | classpath 存在指定资源才匹配 | 适合按配置文件是否存在于切换实现 |
| `debug` | false | 启动时打印自动配置条件报告 | 排查问题的第一入口 |
| `spring.autoconfigure.exclude` | 无 | 按类名排除自动配置 | 条件写错时的兜底开关 |
| `management.endpoints.web.exposure.include` | [health] | 通过 HTTP 暴露的端点列表 | 排查时临时加上 conditions |
| `management.endpoint.conditions.access` | 未显式设置（默认 unrestricted） | conditions 端点的访问级别 | 线上建议设成 read-only |

## 用法与示例

### 类级条件：让整份配置按需参与

类级条件是最省事的一层，任意一条不满足，整个配置类连同里面所有 `@Bean` 一起被跳过。自动配置类几乎都会同时挂类路径条件和 Web 类型条件，保证只在真正需要的应用里生效。

```java
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.Bean;

// 类级条件全满足才解析这份配置，任一为 false 就整体跳过
@AutoConfiguration
@ConditionalOnClass(name = "com.example.pay.PayClient")
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
public class PayAutoConfiguration {

    // 业务方自己声明了 PayClient 就退让，避免 Bean 定义冲突
    @Bean
    @ConditionalOnMissingBean(PayClient.class)
    public PayClient payClient() {
        return new DefaultPayClient();
    }
}
```

### 用 @ConditionalOnProperty 做开关与默认值

配置开关类条件要让「没配」和「配了 false」有明确区分。`havingValue` 决定取什么值才算开启，`matchIfMissing` 决定键不存在时怎么算，两者搭配才能既兼容老配置又支持显式关闭。

```yaml
app:
  pay:
    # 键不存在时 matchIfMissing=true 视为开启，升级不会破坏既有行为
    enabled: true
    # 不同的值可以走不同实现，条件里用 havingValue 精确匹配
    channel: alipay
```

### 自定义 Condition：matches 里返回布尔值

内置条件不够用时，实现 `Condition` 即可。两个入参分工明确：`ConditionContext` 用来读环境、Bean 工厂和资源加载器，`AnnotatedTypeMetadata` 用来读注解本身的属性。注意这里只能做判断，不要在里面创建 Bean 或发起远程调用。

```java
import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.core.type.AnnotatedTypeMetadata;

// 实现 Condition 后，matches 返回 true 才会注册被标注的配置
public class OnPayChannelCondition implements Condition {

    @Override
    public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
        // 从 Environment 读渠道配置，没配时视为关闭，避免默认误开
        String channel = context.getEnvironment().getProperty("app.pay.channel");
        // 只有明确配置为 alipay 才让这套支付实现参与装配
        return "alipay".equalsIgnoreCase(channel);
    }
}
```

### 把条件包装成业务注解：@Conditional 的复用方式

同一个条件在多个配置类上重复写 `@Conditional(OnPayChannelCondition.class)` 很啰嗦，可以像官方那样定义一个组合注解，把条件挂上去，使用处只写语义化的注解名，以后改判断逻辑只改一处。

```java
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.springframework.context.annotation.Conditional;

// 组合注解本身不带逻辑，只是把 Condition 实现绑上来
@Target({ElementType.TYPE, ElementType.METHOD})
// 运行时保留，Spring 解析配置类时才读得到挂在上面的条件
@Retention(RetentionPolicy.RUNTIME)
@Conditional(OnPayChannelCondition.class)
public @interface ConditionalOnPayChannel {
}
```

### 看条件到底过没过：debug 与 conditions 端点

条件不匹配是静默的，不会报错也不会打日志，所以排查必须依赖条件报告。启动加 `debug` 看最近一次评估结果，线上则可以临时暴露 conditions 端点用 HTTP 查，避免为了看一眼就重启。

```properties
# 启动加 debug 会打印条件评估报告，先确认目标是 Positive 还是 Negative
debug=true
# 不方便重启时暴露 conditions 端点，在线查最近一次启动的条件结果
management.endpoints.web.exposure.include=health,conditions
# 端点设为只读，避免误操作影响到正在运行的实例
management.endpoint.conditions.access=read-only
```

## 底层它是干嘛的

条件判断发生在 Bean 定义解析阶段，而不是实例化阶段。Spring 扫描到带条件的配置类或方法后，先把注解上的条件收集成一组 `Condition`，再逐个调用 `matches`，任意一个返回 false 就丢弃这份定义，后面的依赖注入自然也不会发生。正因为如此，条件里读不到尚未注册的 Bean，`@ConditionalOnBean` 的结果也依赖配置类的解析顺序。Boot 在自动配置层面还额外做了排序与分组，按条件类别分别评估并缓存结果，最后汇总成条件报告，也就是 debug 日志和 conditions 端点看到的那份 Positive 与 Negative 清单。

## 追问与加分点

- **`@ConditionalOnBean` 为什么容易踩坑？** 它按定义顺序判断，自动配置类之间没有保证的顺序时结果不稳定。官方建议只在自动配置类里用，并且配合 `@AutoConfiguration(after = ...)` 声明依赖顺序，业务配置类里别用它。
- **`@ConditionalOnClass` 直接写类字面量有什么风险？** 被引用的类不存在时，条件注解本身的元数据解析可能先失败。稳妥写法是用 `name` 属性写全限定名，让条件只做字符串判断。
- **多个条件注解是怎么组合的？** 同一层级上是「与」的关系，全部满足才匹配。需要「或」时得自己写 `Condition`，或者用 `AnyNestedCondition` 把子条件组合起来。
- **条件判断能读到 `@ConditionalOnProperty` 之外的配置吗？** 可以，`ConditionContext` 能拿到 Environment，读任意属性。但读的属性越多，配置类之间的隐式耦合越强，注释里要写清楚依赖了哪些键。
- **自定义条件需要注册成 Bean 吗？** 不需要。条件类由 Spring 直接实例化，写无参构造即可；它不能注入依赖，需要什么从 `ConditionContext` 里取。

## 别踩的坑

- **现象**：配置类写好了，启动后对应的 Bean 却不存在，也没有任何报错。**原因**：某个条件没通过，条件不匹配是静默跳过，不会抛异常。**修法**：启动加 `debug` 看条件报告里该配置是 Negative，再逐条核对类路径、属性值和 Bean 是否存在。
- **现象**：本地生效，生产环境却不生效。**原因**：生产 profile 里把开关写成了 false，或者依赖的类因为裁剪被打包排除了。**修法**：对比两边实际生效的配置与依赖树，把条件依赖的键在配置清单里显式声明。
- **现象**：自定义 `Condition` 里注入的依赖全是 null，判断结果永远不符合预期。**原因**：把条件类当普通 Bean 写，加了构造器注入或字段注入，而条件实例不参与依赖注入。**修法**：改成无参构造，所有信息从 `ConditionContext` 的 Environment、BeanFactory 里取。
- **现象**：加了 `@ConditionalOnMissingBean` 的默认实现反而覆盖了业务方自定义的 Bean。**原因**：条件只按类型判断，而用户声明的类型与默认实现不完全一致（比如用了子类或包装类型），条件没匹配到就在后面注册成功；或者这段配置被 `@Import` 提前解析，先于业务配置注册。**修法**：确认自动配置类顺序与 `@AutoConfiguration(after)` 声明，把条件收窄到明确的接口类型，业务侧也尽量声明条件里判断的那个类型。
- **现象**：启动直接失败，错误里只有「上下文加载失败」而没有业务线索。**原因**：自定义 `Condition#matches` 内部抛了异常（空指针、配置解析失败），条件评估错误会中断启动，原始异常藏在 cause 里。**修法**：条件里只做无副作用的判断，必要时 catch 后返回 false 并打日志；先看 `debug` 条件报告定位是哪个配置类评估失败。