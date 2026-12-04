---
id: spring-aop
topic: spring-core
title: AOP：代理、切点与自调用失效
level: 进阶
readingMinutes: 9
summary: 从 Spring AOP 的代理本质讲起，说清切点写法、通知类型、自调用失效原因与两种修法。
tags: [AOP, 代理, 切点, 自调用]
sources:
  - https://docs.spring.io/spring-framework/reference/core/aop/proxying.html
  - https://docs.spring.io/spring-framework/reference/core/aop/ataspectj/pointcuts.html
  - https://docs.spring.io/spring-boot/3.5/reference/features/aop.html
related:
  - interview/interview-aop-proxy
  - project/project-service
  - spring-core/spring-transaction
---

## 一句话答案

Spring AOP 在运行期给 Bean 生成代理对象，调用方拿到的是代理而不是原对象，代理在方法前后插入通知逻辑。切点负责描述「拦哪些方法」，通知负责「拦到之后做什么」，两者用 `@Aspect` 组合起来。只支持方法级拦截，字段访问和构造器拦不了。自调用失效的根因也在这里：类内部用 this 调自己的方法，不经过代理，通知自然不执行；修法是注入自己、用 `AopContext.currentProxy()` 或把逻辑拆到另一个 Bean。

## 配置清单

切面声明、代理方式和排序开关都在这一张表里，自调用与代理类型问题优先看后三行。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `@Aspect` | 无 | 声明切面类，配合 `@Component` 才会被扫描 | 切面本身也是 Bean |
| `@Pointcut` | 无 | 定义可复用的切点表达式 | 常与 `@Around("pointcut()")` 配合 |
| `@Around` | 无 | 环绕通知，能决定是否放行目标方法 | 必须调用 `proceed()` 目标方法才会执行 |
| `@Before` / `@After` | 无 | 方法执行前、后通知 | 后通知在 finally 语义下执行 |
| `@AfterReturning` / `@AfterThrowing` | 无 | 正常返回、抛异常时执行的通知 | 用 returning、throwing 属性接收值或异常 |
| `@EnableAspectJAutoProxy(proxyTargetClass)` | false | 是否强制 CGLIB 代理 | true 表示全部用 CGLIB，false 表示有接口走 JDK 代理 |
| `@EnableAspectJAutoProxy(exposeProxy)` | false | 是否把当前代理暴露到 `AopContext` | 自调用修法之一，有性能与耦合成本 |
| `@Order` | 默认 LOWEST_PRECEDENCE（value 可省略） | 多个切面的执行顺序 | 数值越小越先执行，不写时排最后 |
| `spring.aop.auto` | true | Boot 是否自动开启 AOP 自动配置 | 设 false 后 `@Aspect` 不再生效 |
| `spring.aop.proxy-target-class` | true | Boot 默认用 CGLIB 还是 JDK 代理 | 设 false 才回到「有接口用 JDK 代理」 |

## 用法与示例

### @Aspect + @Pointcut + @Around 写一个耗时切面

最常用的是环绕通知：进入前记时间，调用 `proceed()` 放行，返回后算差值，异常时也能统一处理。

```java
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.annotation.Pointcut;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Aspect
@Component
public class TimingAspect {

    private static final Logger log = LoggerFactory.getLogger(TimingAspect.class);

    // 切点限定在 service 包下的所有 public 方法，避免把 controller 和 dao 也拦进来
    @Pointcut("execution(public * com.example.order.service..*(..))")
    public void serviceMethods() {
    }

    @Around("serviceMethods()")
    public Object recordTime(ProceedingJoinPoint pjp) throws Throwable {
        // 记录开始时间，pjp.getSignature() 能拿到方法签名，方便定位慢方法
        long start = System.nanoTime();
        try {
            // 必须调用 proceed()，不调用目标方法就不会执行，等于把业务吞掉
            return pjp.proceed();
        } finally {
            // 放在 finally 里保证异常路径也记耗时，排障时不会漏掉失败请求
            log.info("{} 耗时 {} ms", pjp.getSignature(), (System.nanoTime() - start) / 1_000_000);
        }
    }
}
```

### @AfterReturning 与 @AfterThrowing 分开处理结果和异常

返回值增强和异常增强是两条独立路径，用 returning、throwing 属性把结果或异常接进通知方法。

```java
import org.aspectj.lang.annotation.AfterReturning;
import org.aspectj.lang.annotation.AfterThrowing;
import org.aspectj.lang.annotation.Aspect;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Aspect
@Component
public class ResultAuditAspect {

    private static final Logger log = LoggerFactory.getLogger(ResultAuditAspect.class);

    // returning 指定的参数名要和通知方法参数名一致，才能拿到目标方法的返回值
    @AfterReturning(pointcut = "execution(* com.example.order.service.*.*(..))", returning = "result")
    public void auditResult(Object result) {
        // 正常返回时记录审计日志；返回值只读，别在这里改它
        log.info("调用成功，返回值类型 {}", result == null ? "null" : result.getClass().getSimpleName());
    }

    // throwing 同理，只有目标方法抛出匹配类型的异常时通知才会执行
    @AfterThrowing(pointcut = "execution(* com.example.order.service.*.*(..))", throwing = "ex")
    public void auditFailure(RuntimeException ex) {
        // 记录失败原因，注意这里吞不掉异常，异常仍会继续向上抛
        log.warn("调用失败: {}", ex.getMessage());
    }
}
```

### 自调用失效与 AopContext 修法

同一个类里 this 调自己的方法不经过代理，切面失效；打开 exposeProxy 后可以从 `AopContext` 拿到当前代理再调。

```java
import org.springframework.aop.framework.AopContext;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.EnableAspectJAutoProxy;
import org.springframework.stereotype.Service;

@Configuration
@EnableAspectJAutoProxy(exposeProxy = true)
// exposeProxy=true 会把当前代理放进 AopContext，自调用修法才有代理可取；默认 false
class AopConfig {
}

@Service
public class CouponService {

    public void outer() {
        // 直接 this.inner() 走的是原对象，不经过代理，切面不会触发
        inner();
        // 从 AopContext 取出代理再调用，才会走到通知链
        ((CouponService) AopContext.currentProxy()).inner();
    }

    public void inner() {
        // 这里假设有切面拦 inner，只有经过代理的调用才会被增强
    }
}
```

### this() 与 target()：判断代理对象还是目标对象

`this()` 匹配代理对象的类型，`target()` 匹配目标对象的类型；用 JDK 动态代理时目标类实现的接口之外的类型只有 target 能匹配。

```java
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.annotation.Before;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Aspect
@Component
public class ProxyKindAspect {

    private static final Logger log = LoggerFactory.getLogger(ProxyKindAspect.class);

    // this() 看的是代理对象，JDK 代理只实现接口，所以这里按接口类型匹配
    @Before("this(com.example.order.service.OrderService)")
    public void onProxy() {
        log.info("命中代理对象类型");
    }

    // target() 看的是被代理的目标对象，CGLIB 代理下目标是子类，能匹配到具体实现类
    @Before("target(com.example.order.service.OrderServiceImpl)")
    public void onTarget() {
        log.info("命中目标对象类型");
    }
}
```

### 用 yaml 控制 AOP 自动配置与代理方式

Boot 默认用 CGLIB，需要 JDK 代理时改一个开关；排查切面不生效时先确认 auto 没被关掉。

```yaml
spring:
  aop:
    auto: true              # 默认 true，关掉后 @Aspect 不再被自动装配，切面全部失效
    proxy-target-class: true # 默认 true 用 CGLIB；设 false 时实现了接口的 Bean 会改用 JDK 代理
```

## 底层它是干嘛的

容器在 Bean 初始化后置处理阶段判断这个 Bean 是否命中切点，命中就生成代理对象替换原 Bean 放进单例池。有接口且 `proxyTargetClass=false` 时用 JDK 动态代理，否则用 CGLIB 生成子类，所以 final 类和 final 方法拦不住。调用方拿到的引用指向代理，代理按通知链依次执行前置、环绕、后置逻辑，最后反射调用目标方法。自调用的失效点也在这里：类内部 this 调用绕开了代理这一层，通知链根本没有机会介入。切点表达式在运行期匹配方法签名和类型，因此切点写错时表现往往是「编译没问题、运行不拦截」。

## 追问与加分点

- **Spring AOP 和 AspectJ 什么关系？** Spring AOP 是运行期代理实现，只支持方法级；AspectJ 是编译期或加载期织入，能力更强但要额外编译器或 agent。Spring 只是借用了 AspectJ 的注解和切点语法。
- **JDK 代理和 CGLIB 怎么选？** 有接口时 JDK 代理更轻，但只能拦接口方法；CGLIB 生成子类，能拦类上的方法但拦不了 final。Boot 默认 CGLIB，就是为了避免「注入实现类时报类型不匹配」。
- **@Around 里不调 proceed() 会怎样？** 目标方法不执行，等于把业务逻辑短路；需要放行时一定调用，返回值也要原样返回。
- **多个切面怎么排序？** 用 `@Order` 或实现 Ordered 接口，数值小的先进入、后退出；不写顺序时依赖容器注册顺序，结果不稳定。
- **exposeProxy 有什么代价？** 需要额外把代理放进 ThreadLocal，多一层间接调用和内存开销，团队也容易滥用；优先用拆 Bean 或注入自身的方式解决自调用。

## 别踩的坑

- **切面写了但方法不拦截**：现象是日志和事务都没生效。原因是类内部自调用绕过了代理，或者切点表达式没匹配上；修法是改成通过代理调用（注入自身、AopContext 或拆 Bean），并用 `execution(* com.example..*(..))` 逐步收窄验证切点。
- **注入实现类报类型不匹配**：现象是启动失败，顶层抛 `BeanNotOfRequiredTypeException`，消息形如 `Bean named 'orderService' is expected to be of type '...OrderServiceImpl' but was actually of type 'jdk.proxy2.$Proxy45'`（JDK 8 为 `com.sun.proxy.$Proxy…`）。原因是 Bean 有接口且走了 JDK 动态代理，代理只实现接口；修法是改为注入接口，或设 `spring.aop.proxy-target-class=true` 强制 CGLIB。
- **final 方法上切面不生效**：现象是同类其它方法有增强，唯独 final 方法没有。原因是 CGLIB 靠继承生成子类，final 方法不能被重写；修法是去掉 final，或把逻辑挪到可代理的方法里。
- **@Order 不写导致顺序随机**：现象是多个切面的日志顺序每次不同。原因是没有显式排序，容器按注册顺序执行；修法是给每个切面标 `@Order`，把事务、日志的优先级固定下来。
