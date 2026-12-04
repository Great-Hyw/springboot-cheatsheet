---
id: spring-circular-dependency
topic: spring-core
title: 循环依赖：三级缓存到底解决了什么
level: 进阶
readingMinutes: 8
summary: 讲清循环依赖在单例池里的形成过程、三级缓存的提前暴露机制，以及构造器注入为何救不了。
tags: [循环依赖, 三级缓存, 提前暴露, 构造器注入]
sources:
  - https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html
  - https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-lazy-init.html
  - https://docs.spring.io/spring-boot/3.5/appendix/application-properties/index.html
related:
  - interview/interview-circular-dependency
  - project/project-service
  - spring-core/spring-aop
---

## 一句话答案

循环依赖是 A 依赖 B、B 又依赖 A 的引用闭环。Spring 只对「单例 + setter/字段注入」这一种形态解环：A 实例化后先把一个能解析出 A 的对象工厂放进三级缓存，再去创建 B，B 注入 A 时拿到的是提前暴露的引用，等 B 创建完，再把真正的 A 填完属性放进单例池。构造器注入没有这个窗口，必须拿到完整的对方才能 new，所以直接启动失败。Boot 2.6 起默认禁止循环依赖，setter 环也会被拦下，需要显式打开开关；更好的做法是拆依赖或用 `@Lazy` 延迟一方。

## 配置清单

解环开关、延迟注解和几个会放大问题的配置都在这里，先看前两行再考虑改代码。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `spring.main.allow-circular-references` | false | 是否允许容器自动解开单例循环依赖 | Boot 2.6 起默认 false，setter 环也会启动失败 |
| `spring.main.lazy-initialization` | false | 全局延迟初始化，间接掩盖部分依赖冲突 | 排障时应关闭，避免环在运行期才暴露 |
| `@Lazy` | true（注解 value 默认值） | 给注入点加延迟代理，创建顺序被推迟 | 只打断一边就能解环；构造器参数上也能用 |
| `@Lazy(false)` | 无 | 在全局延迟初始化下强制某个 Bean 立即创建 | 用来单独恢复关键 Bean 的启动期校验 |
| `@Autowired(required)` | true | 按类型注入，required=false 找不到时留空 | 置 false 会让环表现成空指针而不是启动失败 |
| `@DependsOn` | 无 | 强制先创建指定 Bean | 只调整创建顺序，解不开真正的环 |
| `@Primary` | 无 | 同类型多候选时选默认实现 | 环里有两个实现时先收敛候选，避免误判 |
| `@Scope("prototype")` | singleton | 指定作用域 | prototype 的环容器不缓存提前引用，解不了 |

## 用法与示例

### setter 注入形成的环：能解，但要打开开关

A、B 互相 setter 注入时，容器在 A 实例化后就能提前暴露引用，理论上可解；但 Boot 2.6 起默认关掉了这条路。

```java
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class OrderService {

    private PaymentService paymentService;

    // setter 注入发生在实例化之后，容器有机会先暴露未完成初始化的 A 再创建 B
    @Autowired
    public void setPaymentService(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    public void submit() {
        // 运行期两个引用都已填好，业务代码感知不到中间的半成品阶段
        paymentService.charge();
    }
}

@Service
class PaymentService {

    private OrderService orderService;

    // 反向依赖同样走 setter，形成 A 与 B 的引用闭环
    @Autowired
    public void setOrderService(OrderService orderService) {
        this.orderService = orderService;
    }

    public void charge() {
        // 调用时 orderService 已经完成注入，不会拿到 null
    }
}
```

### 构造器注入形成的环：直接启动失败

构造器要求创建 A 之前先拿到完整的 B，B 又要求完整的 A，容器没有可提前暴露的对象，于是抛异常。

```java
import org.springframework.stereotype.Service;

@Service
public class AService {

    private final BService bService;

    // 构造器注入在实例化阶段就要拿到 B，此时 A 还只是个待创建的定义，没有引用可暴露
    public AService(BService bService) {
        this.bService = bService;
    }
}

@Service
class BService {

    private final AService aService;

    // B 又要求完整的 A，两边互相等待，启动时直接抛 BeanCurrentlyInCreationException
    public BService(AService aService) {
        this.aService = aService;
    }
}
```

### 用 @Lazy 打断其中一边

给注入点加 `@Lazy`，容器注入的是延迟代理，真正调用时才去容器取目标对象，环就被推迟到运行期。

```java
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;

@Service
public class NotifyService {

    private final AuditService auditService;

    // @Lazy 让容器注入一个延迟代理，创建 NotifyService 时不必先创建 AuditService
    public NotifyService(@Lazy AuditService auditService) {
        this.auditService = auditService;
    }

    public void send() {
        // 第一次真正调用时才解析目标 Bean，此时对方通常已经创建完成
        auditService.record();
    }
}

@Service
class AuditService {

    private final NotifyService notifyService;

    // 只打断一边就够了，另一边保持正常构造器注入
    public AuditService(NotifyService notifyService) {
        this.notifyService = notifyService;
    }

    public void record() {
        // 记录审计日志，调用链可回环到 NotifyService
    }
}
```

### 用 yaml 显式打开循环依赖开关

迁移遗留项目时可能暂时需要打开开关，但要清楚它只是让容器容忍环，不是把设计问题解决掉。

```yaml
spring:
  main:
    allow-circular-references: true   # 默认 false；仅为兼容旧代码临时打开，新代码不要依赖它
    lazy-initialization: false        # 保持启动即初始化，让循环依赖在启动期就暴露而不是运行期
```

## 底层它是干嘛的

容器创建单例 A 时，先反射实例化得到原始对象，在属性填充之前把能生成 A 的 ObjectFactory 放进三级缓存 singletonFactories，此时 A 还没有进入二级缓存。接着填充属性发现需要 B，转去创建 B；B 填充属性又需要 A，容器按一级、二级、三级的顺序查找，在一级和二级都没命中后从三级缓存取出工厂、调用它拿到 A 的提前引用（必要时在这里生成代理），并把这个引用提升进二级缓存 earlySingletonObjects，B 顺利完成创建。回到 A，把 B 注入后走完初始化，最后把成品放进一级缓存 singletonObjects，同时清掉二、三级缓存里的临时记录。三级缓存的意义在于「延迟决定是否要代理」：只有真的发生循环引用时才调用工厂生成代理对象，避免所有单例都提前代理。构造器注入没有实例化后的窗口，所以解不了；prototype 不缓存提前引用，也解不了。

## 追问与加分点

- **三级缓存分别是哪三级？** 一级 singletonObjects 放成品单例；二级 earlySingletonObjects 放提前暴露的半成品；三级 singletonFactories 放能生成提前引用的 ObjectFactory。取用顺序是一级、二级、三级。
- **为什么需要三级而不是两级？** 为了支持 AOP：工厂可以在真正发生循环引用时才决定生成代理，普通单例不必提前代理，省掉不必要的开销与语义变化。
- **构造器注入为什么不行？** 构造器参数必须在实例化之前就绪，A 还没实例化，没有对象可提前暴露，只能互相等待并最终报错。
- **allow-circular-references 打开就万事大吉？** 不是。它只对单例 setter/字段注入生效，prototype 环、构造器环仍然失败；而且掩盖了设计问题，升级 Spring 时容易踩坑。
- **应该怎么彻底解决？** 优先拆职责，把公共逻辑下沉到第三个 Bean；退一步用 `@Lazy` 只延迟一边；再不行才考虑 `ApplicationContext` 延迟取 Bean，别长期依赖开关。

## 别踩的坑

- **setter 环启动报 BeanCurrentlyInCreationException**：现象是应用起不来，异常消息形如 `Error creating bean with name 'a': Requested bean is currently in creation: Is there an unresolvable circular reference?`。原因是 Boot 2.6 起 `spring.main.allow-circular-references` 默认 false；修法是优先拆依赖或用 `@Lazy` 打断一边，确认必须兼容旧代码时才打开开关。
- **构造器环里加 @Lazy 位置写错**：现象是仍然启动失败。原因是 `@Lazy` 加在了字段或类上，而构造器参数注入需要标在参数上；修法是把 `@Lazy` 放到构造器参数前，或改为 setter 注入。
- **全局延迟初始化后问题延后爆发**：现象是启动很快、第一次调用才报空指针或栈溢出。原因是 `spring.main.lazy-initialization=true` 把创建推迟，环在运行期才显形；修法是排障时关掉全局延迟初始化，只对确需的 Bean 用 `@Lazy`。
- **以为打开开关就安全**：现象是本地能起、线上换个调用顺序就出问题。原因是开关只容忍特定的环形态，prototype 和构造器环依旧失败；修法是把环当成设计信号，拆成单向依赖。