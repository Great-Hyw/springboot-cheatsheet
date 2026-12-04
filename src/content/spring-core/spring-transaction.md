---
id: spring-transaction
topic: spring-core
title: @Transactional 原理与失效场景
level: 进阶
readingMinutes: 9
summary: 从代理与事务管理器讲清 @Transactional 的生效条件，拆解回滚规则、传播行为和六类失效场景。
tags: [事务, @Transactional, 回滚, 传播行为]
sources:
  - https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html
  - https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html
  - https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html
related:
  - interview/interview-transaction-failure
  - project/project-service
  - spring-core/spring-aop
---

## 一句话答案

`@Transactional` 是声明式事务的入口：容器给 Bean 生成代理，代理在方法进入前从事务管理器开事务、绑定到当前线程，方法正常返回就提交，抛异常就按回滚规则回滚。默认只对 RuntimeException 和 Error 回滚，受检异常必须显式写 `rollbackFor`。它本质是 AOP，所以一切绕开代理的调用都会失效：自调用、private/final 方法、同类内部调用、非 Spring 管理的对象。事务方法内部不要吞异常，也不要自己 try-catch 掉。

## 配置清单

回滚、传播、只读、超时这些开关都在这一张表里，失效问题先按「代理是否生效」和「异常是否抛出」两条线排查。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `@Transactional` | 无 | 声明方法或类需要事务 | 类级注解对本类所有 public 方法生效 |
| `@Transactional(rollbackFor)` | 空（只回滚 RuntimeException/Error） | 指定哪些异常触发回滚 | 受检异常必须显式列出，可写多个类 |
| `@Transactional(noRollbackFor)` | 空 | 指定异常不回滚 | 用于「失败也要留痕」的补偿逻辑 |
| `@Transactional(propagation)` | REQUIRED | 事务传播行为 | REQUIRES_NEW 会挂起外层事务另开一个 |
| `@Transactional(readOnly)` | false | 声明只读事务 | 给查询方法加，能提示数据库走只读优化 |
| `@Transactional(timeout)` | -1（沿用底层默认超时） | 事务超时秒数 | 超时会抛异常并回滚 |
| `@Transactional(isolation)` | DEFAULT | 隔离级别 | 一般交给数据库默认，特殊场景才覆盖 |
| `spring.transaction.default-timeout` | 无（不设置） | 全局默认事务超时 | 只对没显式写 timeout 的注解生效 |
| `spring.transaction.rollback-on-commit-failure` | 无（不设置） | 提交失败时是否回滚 | 少数数据库驱动需要打开 |
| `@EnableTransactionManagement` | 无 | 手动开启注解事务 | Boot 自动配置已开启，纯 Spring 项目才需要 |

## 用法与示例

### rollbackFor 与 readOnly：按方法语义配事务

写方法要明确回滚异常范围，查询方法标只读，能让数据库和连接池做针对性优化。

```java
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrderService {

    // 受检异常默认不回滚，必须显式写 rollbackFor 才能把业务异常纳入回滚范围
    @Transactional(rollbackFor = Exception.class)
    public void submit(Long orderId) throws Exception {
        // 具体业务逻辑，抛任何 Exception 都会触发回滚
    }

    // 查询方法标 readOnly=true，提示底层走只读事务，避免误写也便于数据库优化
    @Transactional(readOnly = true)
    public String queryStatus(Long orderId) {
        // 只读方法里不要出现任何写操作，否则行为依赖具体数据库实现
        return "PAID";
    }
}
```

### REQUIRES_NEW：挂起外层事务、独立提交

需要「外层失败也要保留」的日志、流水号场景，用 REQUIRES_NEW 另开事务，内外互不影响。

```java
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PayService {

    private final PaymentLogService logService;

    public PayService(PaymentLogService logService) {
        this.logService = logService;
    }

    @Transactional(rollbackFor = Exception.class)
    public void pay(Long orderId) {
        try {
            // 支付失败时也要留下尝试记录，所以日志走独立事务
            logService.recordAttempt(orderId);
        } catch (RuntimeException ex) {
            // 日志失败不影响主流程，这里吞掉异常但主事务仍按自身结果回滚
        }
    }
}

@Service
class PaymentLogService {

    // REQUIRES_NEW 会挂起外层事务，另开一个独立事务，内层提交后不受外层回滚影响
    @Transactional(propagation = Propagation.REQUIRES_NEW, rollbackFor = Exception.class)
    public void recordAttempt(Long orderId) {
        // 写支付尝试记录，独立提交才能在外层回滚后依然保留
    }
}
```

### 自调用失效与拆 Bean 修法

同类内部 this 调用不经过事务代理，注解形同虚设；把方法拆到另一个 Bean 里，跨 Bean 调用才会走代理。

```java
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StockService {

    private final StockTxService stockTxService;

    public StockService(StockTxService stockTxService) {
        this.stockTxService = stockTxService;
    }

    public void batchDeduct() {
        // 通过注入的 Bean 调用，跨对象调用会经过事务代理
        stockTxService.deduct();
    }
}

@Service
class StockTxService {

    // 注解只有在被代理调用时才生效，拆成独立 Bean 是最干净的修法
    @Transactional(rollbackFor = Exception.class)
    public void deduct() {
        // 扣减库存的具体逻辑，异常时由代理统一回滚
    }
}
```

### private 与 final 方法上加注解不生效

代理只能重写 public 方法，private 方法不可见、final 方法不可重写，注解都会静默失效。

```java
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CouponService {

    // private 方法不在代理的重写范围内，注解不会被执行，且不会有任何报错
    @Transactional(rollbackFor = Exception.class)
    private void grantPrivate() {
        // 这段逻辑不会开启事务
    }

    // final 方法不能被 CGLIB 生成的子类重写，同样绕过事务增强
    @Transactional(rollbackFor = Exception.class)
    public final void grantFinal() {
        // 也不会开启事务，调用方看起来一切正常
    }

    public void grant() {
        // 正确做法：把事务逻辑挪到 public 且非 final 的方法上
        grantPrivate();
        grantFinal();
    }
}
```

### 用 yaml 设置全局事务默认值

全局超时与提交失败回滚适合统一兜底，但要清楚它们只在注解没显式配置时生效。

```yaml
spring:
  transaction:
    default-timeout: 30                    # 单位秒；注解没写 timeout 时用这个值，显式配置优先
    rollback-on-commit-failure: true       # 提交失败时尝试回滚，部分数据库驱动需要显式打开
```

## 底层它是干嘛的

容器启动时，事务自动配置会给带 `@Transactional` 的 Bean 套一层代理，代理里注册了事务拦截器。方法被调用时，拦截器先按注解解析事务属性（传播、隔离、只读、超时、回滚规则），再从事务管理器取连接、关闭自动提交、把连接绑定到当前线程；方法正常返回就提交，抛异常则交给事务管理器判断异常类型是否命中回滚规则。传播行为决定了「复用当前事务还是新开一个」：REQUIRED 有就加入、没有就新建，REQUIRES_NEW 则挂起外层另起一个，NESTED 用保存点实现部分回滚。因为整套能力挂在代理上，任何不经过代理的调用都拿不到事务，这也是各类失效场景的共同根因。

## 追问与加分点

- **@Transactional 默认对哪些异常回滚？** 只对 RuntimeException 和 Error；受检异常默认提交，需要写 `rollbackFor = Exception.class`。
- **同类方法互相调用为什么事务失效？** this 调用不经过代理，拦截器没机会介入；修法是拆 Bean、注入自身代理或改用 `AopContext.currentProxy()`。
- **REQUIRED 和 REQUIRES_NEW 区别？** 前者加入当前事务，一起提交一起回滚；后者挂起外层另开事务，内层提交不受外层回滚影响，适合日志与补偿。
- **readOnly 真的能防写吗？** 只是提示，是否真的拒绝写取决于数据库和驱动；要防写还是靠代码约束，别把它当强制锁。
- **事务方法里 try-catch 了异常会怎样？** 异常被吞掉，代理看不到，事务正常提交；要么 catch 后重新抛出，要么手动调用 setRollbackOnly。
- **异步或多线程里事务为什么失效？** 事务连接绑定在 ThreadLocal 上，新线程拿不到外层事务，`@Async` 方法也不会继承调用方的事务；修法是让异步方法自己声明事务边界，或把事务收拢到同一线程内。

## 别踩的坑

- **事务没回滚**：现象是方法抛了异常但数据已写入。原因是异常被 try-catch 吞掉，或抛的是受检异常而没写 rollbackFor；修法是别吞异常，受检异常显式配置回滚范围。
- **自调用不生效**：现象是方法 A 调方法 B，B 的 `@Transactional` 没起作用。原因是同类 this 调用绕过了代理；修法是把 B 拆到独立 Bean，或通过注入的代理调用。
- **private/final 方法注解无效**：现象是注解写了却没有任何事务。原因是代理无法重写 private 与 final 方法；修法是改成 public 非 final 方法，把事务边界放在能被代理的方法上。
- **传播行为用错导致数据不一致**：现象是内层失败外层也回滚，或反过来该保留的记录丢了。原因是用 REQUIRED 处理需要独立提交的逻辑，或 REQUIRES_NEW 与连接池配合不当；修法是按业务边界选传播行为，日志类用 REQUIRES_NEW 并确认连接池余量。
- **内层已标记回滚、外层提交时报 UnexpectedRollbackException**：现象是外层方法没抛异常却收到 `UnexpectedRollbackException: Transaction rolled back because it has been marked as rollback-only`。原因是内层 REQUIRED 加入同一事务并标记 rollback-only，外层捕获内层异常后继续走提交；修法是让内层用 REQUIRES_NEW 独立提交，或外层重新抛出异常、不做吞异常提交。