---
id: spring-data-transaction-propagation
topic: spring-data
title: 事务传播行为与回滚边界
level: 进阶
readingMinutes: 10
summary: REQUIRED 加入当前事务、REQUIRES_NEW 独立提交；默认只回滚运行时异常；自调用不走代理。
tags: [事务, 传播行为, 回滚, 连接池]
sources:
  - https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html
  - https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html
related:
  - project/project-service
  - interview/interview-transaction-failure
  - spring-core/spring-transaction
---

## 一句话答案

事务传播解决的是「已经在事务里，再调一个带 `@Transactional` 的方法会发生什么」。默认的 REQUIRED 表示加入当前事务，两边一荣俱荣、一损俱损；REQUIRES_NEW 会挂起外层、另开一条独立事务，外层回滚它也不受影响，代价是多占一条数据库连接。回滚只看 `RuntimeException` 和 `Error`，受检异常必须用 `rollbackFor` 显式声明。另外自调用不经过代理，事务注解会直接失效。

## 配置清单

下表一半是注解属性、一半是全局属性，排障时先看注解，再看全局默认值。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `@Transactional(propagation)` | `REQUIRED` | 声明方法如何加入或新建事务 | 七种取值的取舍见下文，REQUIRES_NEW 与 NESTED 要单独评估 |
| `@Transactional(rollbackFor)` | 无（只回滚 `RuntimeException`/`Error`） | 指定哪些异常触发回滚 | 方法声明 `throws` 受检异常时必须显式写 |
| `@Transactional(readOnly)` | `false` | 给驱动和 ORM 的只读提示 | 只是提示，不等于禁止写入，也不能替代权限校验 |
| `@Transactional(isolation)` | 跟随数据库默认 | 设置隔离级别 | 加入已有事务时会被忽略，除非开启 `validateExistingTransaction` |
| `@Transactional(timeout)` | 无（不限） | 事务超时秒数 | 同样只在新建事务时生效，加入外层时不生效 |
| `spring.transaction.default-timeout` | 无 | 全局默认事务超时 | 纯数字按秒解析，适合给所有事务兜一个上限 |
| `spring.transaction.rollback-on-commit-failure` | `false` | 提交失败时是否走回滚流程 | 提交阶段抛异常后，这个开关决定是否再发一次回滚 |
| `spring.datasource.hikari.maximum-pool-size` | `10`（HikariCP 默认） | 连接池上限 | REQUIRES_NEW 每次多占一条连接，池小的时候容易互等 |
| `@EnableTransactionManagement` | 自动配置已开启 | 启用注解驱动事务 | Boot 检测到事务管理器会自动配，一般无需手动加 |
| `TransactionTemplate` | 无 | 编程式事务 | 需要在方法内部精确控制提交、回滚时机时使用 |

## 用法与示例

### REQUIRED 是默认值，也是最隐蔽的坑源

不写 `propagation` 就是 REQUIRED：外层已有事务就加入，没有才新建。加入意味着内层和外层共用一条物理连接，内层抛异常会把整个事务标成只能回滚，外层就算捕获了异常，提交时也会失败。

```java
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrderService {

    private final OrderRepository orderRepository;
    private final StockService stockService;

    // 不写 propagation 就是 REQUIRED：外层已有事务就直接加入
    @Transactional
    public void placeOrder(Long orderId) {
        orderRepository.markPaid(orderId);
        // 内层用同一个物理事务，这里抛异常会连带外层一起回滚
        stockService.deduct(orderId);
    }
}
```

### REQUIRES_NEW 用挂起外层换取独立提交

审计、日志、失败记录这类数据，业务主流程回滚了也必须留下痕迹，这时用 REQUIRES_NEW。它会挂起外层的事务同步状态和连接，自己开一条事务，内层提交与否和外层完全解耦，代价是同一时刻要占两条连接。

```java
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuditService {

    private final AuditRepository auditRepository;

    // 挂起外层事务，另开一条独立事务：内层先提交，外层后续回滚也带不走它
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(Long orderId, String action) {
        // 这一步必须落库，哪怕主流程最终失败
        auditRepository.insert(orderId, action);
    }
}
```

### 回滚规则：默认只认运行时异常

`@Transactional` 的默认回滚规则只看 `RuntimeException` 和 `Error`，方法如果声明了受检异常、调用方还要捕获它，异常不会被当成回滚信号，事务会照常提交，于是出现写了一半的数据。

```java
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;

@Service
public class PaymentService {

    private final PaymentRepository paymentRepository;

    // 受检异常不在默认回滚范围内，必须用 rollbackFor 点名
    @Transactional(rollbackFor = IOException.class)
    public void charge(Long paymentId) throws IOException {
        paymentRepository.markPaid(paymentId);
        // 网关失败抛受检异常，靠 rollbackFor 才会回滚上面那条更新
        if (!paymentRepository.remoteCharge(paymentId)) {
            throw new IOException("支付网关返回失败");
        }
    }
}
```

### 自调用不经过代理，注解会悄悄失效

事务是靠代理实现的：外部调用先经过代理，代理再开事务并调目标方法。在同一个类里用 `this` 调另一个带注解的方法，走的是原始对象，注解根本没人读，事务不会生效。

```java
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReportService {

    private final ReportRepository reportRepository;

    // 从外部调用 load 时，事务由代理开启，正常生效
    @Transactional
    public void load(Long id) {
        // 这里的 this 是原始对象不是代理，下面方法上的注解不解析
        build(id);
    }

    @Transactional
    public void build(Long id) {
        reportRepository.insert(id);
    }
}
```

### YAML：超时和连接池要和传播行为一起调

事务配置不能只改注解。全局超时决定慢事务最多占多久连接，连接池上限决定 REQUIRES_NEW 嵌套时还有没有余量，这两项和数据库侧的事务超时要一起看。

```yaml
spring:
  transaction:
    # 全局默认超时，纯数字按秒算；不配就是不限，慢事务会一直占着连接
    default-timeout: 30
    # 提交阶段抛异常时也走回滚流程，避免出现状态不明的半提交
    rollback-on-commit-failure: true
  datasource:
    hikari:
      # REQUIRES_NEW 会额外占一条连接，池太小会在高并发时互相等死
      maximum-pool-size: 20
```

## 底层它是干嘛的

容器创建 bean 时，带 `@Transactional` 的类会被代理，调用先落到 `TransactionInterceptor`。它读取注解上的传播、隔离级别、超时与回滚规则，再交给 `AbstractPlatformTransactionManager` 处理。REQUIRED 时先查 `TransactionSynchronizationManager` 里当前线程绑没绑事务资源：绑了就加入，没绑才新建 `ConnectionHolder` 并绑定到线程。REQUIRES_NEW 会把当前同步状态挂起，包括外层连接和 JPA 的 `EntityManager`，然后开一条新事务，内层结束后恢复外层。事务资源跟线程走，所以同一线程里跨 bean 的调用共享同一条连接。事务一旦被内层标成 rollback-only，提交入口发现状态不一致就直接回滚并抛出 `UnexpectedRollbackException`。

## 追问与加分点

- **内层 REQUIRES_NEW 抛异常被外层 catch 了，外层会回滚吗？** 不会，那是两条独立事务；只有外层自己再抛异常，外层才会回滚，内层已经提交的数据不受影响。
- **REQUIRED 和 NESTED 差在哪？** NESTED 在外层事务里打一个 savepoint，内层失败只回滚到保存点，不独立提交；它依赖底层连接的 savepoint 能力，少数驱动或 ORM 组合不支持，选之前先验证。
- **事务里调远程接口有什么问题？** 连接和行锁在整个远程调用期间都被持有，QPS 一高就是连接池被打满、锁等待超时，应该把远程调用挪到事务外，或者拆成短事务加补偿。
- **readOnly 能防住写操作吗？** 不能。它只是给驱动和 ORM 的优化提示，Hibernate 会少做脏检查，但绕过它的写路径照样会落库。
- **多数据源怎么保证原子性？** 只有同一个事务管理器管理的资源才能一起提交；跨库要么上 JTA，要么用本地消息表、Saga 这类最终一致方案，别指望 REQUIRES_NEW 帮你兜底。

## 别踩的坑

- **现象**：内层方法抛异常被外层捕获，接口返回成功，但最后抛 `UnexpectedRollbackException`、数据其实没提交。**原因**：内层是 REQUIRED，把共享事务标成了 rollback-only。**修法**：要么让异常继续往外抛，要么给内层换成 REQUIRES_NEW 或 NESTED，并补一个集成测试验证提交结果。
- **现象**：压测时接口大量超时，日志里全是等待连接、拿不到连接。**原因**：循环里套 REQUIRES_NEW，外层占着连接不释放，内层又各要一条，池子很快耗尽，线程互相等锁。**修法**：合并成一条事务或用批量提交，确需独立事务时把循环拆到事务外异步执行，并把池上限和并发量一起评估。
- **现象**：方法声明 `throws Exception`，异常也抛出来了，数据库里却只写进去一半。**原因**：受检异常不在默认回滚范围，事务照常提交。**修法**：`@Transactional(rollbackFor = Exception.class)`，或者把异常包装成运行时异常再抛。
- **现象**：Service 里加了 `@Transactional` 却没有事务效果，日志里也看不到事务开启。**原因**：类内部自调用绕过了代理。**修法**：把事务方法拆到独立 bean，或注入自身代理、用 `TransactionTemplate` 显式开事务。
- **现象**：接口 500，顶层是 `CannotCreateTransactionException`，根因消息是 `Could not get JDBC Connection` 或获取连接超时。**原因**：连接池耗尽、数据库不可达，或事务里混用了不受事务管理器管辖的数据源。**修法**：先看池活跃连接与慢 SQL，扩池同时缩短事务；确认 `@Transactional` 所在方法与事务管理器使用同一个 `DataSource`，多数据源要显式指定事务管理器。