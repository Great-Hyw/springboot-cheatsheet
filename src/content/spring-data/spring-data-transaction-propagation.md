---
id: spring-data-transaction-propagation
topic: spring-data
title: 事务传播行为：REQUIRED、REQUIRES_NEW 与嵌套
level: 进阶
readingMinutes: 9
summary: 传播行为决定内层方法加入还是新建事务；REQUIRED 内层失败会拖垮外层，REQUIRES_NEW 会多占连接。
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

`@Transactional` 默认传播行为是 `REQUIRED`：有事务就加入，没有就新建，所以内层和外层其实是同一个物理事务，内层一旦把自己标记成只能回滚，外层提交时会抛 `UnexpectedRollbackException`。`REQUIRES_NEW` 则每次都开一个独立的物理事务，内外互不影响，代价是外层连接没释放、内层又要一条新连接，连接池不够时会互相等死。`NESTED` 是一个物理事务里打 savepoint，内层回滚只回到存档点，外层还能继续提交，但它依赖 JDBC 的 savepoint 能力。

传播行为解决的不是「要不要事务」，而是「已经有事务时怎么办」。七个取值可以分成三组：加入现有事务（REQUIRED、SUPPORTS、MANDATORY）、挂起现有事务（REQUIRES_NEW、NOT_SUPPORTED、NEVER）、在现有事务内打点（NESTED）。

## 展开讲

### 先分清物理事务和逻辑事务

逻辑事务是方法上的 `@Transactional` 边界，物理事务是真正拿到的那条连接上的事务。`REQUIRED` 下多个逻辑边界共享一个物理事务：内层参与外层，内层声明的隔离级别、超时、只读标志都会被静默忽略，只有把事务管理器的 `validateExistingTransaction` 设成严格模式，才会在内外声明不一致时报错。所以「内层加 `readOnly = true`」在 `REQUIRED` 下基本没有效果，别拿它当性能优化手段。

### 一次带传播行为的调用经过什么

1. 调用方进代理，`TransactionInterceptor.invoke()` 拿到方法上的事务属性。
2. `TransactionAspectSupport.invokeWithinTransaction()` 创建 `TransactionInfo`，并调用 `createTransactionIfNecessary()`。
3. `AbstractPlatformTransactionManager.getTransaction()` 判断当前线程是否已有事务（`TransactionSynchronizationManager.isActualTransactionActive()`）。
4. 已有事务时进入 `handleExistingTransaction()`：`REQUIRED` 直接返回当前事务；`REQUIRES_NEW` 调 `suspend()` 把外层连接解绑并挂起；`NESTED` 调 `createSavepoint()` 打点。
5. 方法执行完，`commit()` 或 `rollback()` 按传播行为和异常类型决定；`REQUIRES_NEW` 结束后恢复外层事务，`NESTED` 回滚到 savepoint。
6. 事务状态与连接通过 `TransactionSynchronizationManager` 绑定到线程，这也是为什么事务不跨线程传播——线程池里执行的代码默认不在调用方事务中。

### REQUIRED 的隐藏行为是 rollback-only

内层抛出运行时异常，Spring 在这个逻辑边界上把共享事务标记为 rollback-only，然后异常继续往上抛；如果外层 `try/catch` 把异常吞了、以为还能正常提交，提交阶段就会发现事务只能回滚，于是抛 `UnexpectedRollbackException`。这不是 bug，是框架不让你误以为提交成功。所以要么别吞异常，要么把内层改成 `REQUIRES_NEW`，要么用 `TransactionTemplate` 显式控制边界。

### REQUIRES_NEW 是独立事务，不是嵌套

它挂起外层事务、开一个新的物理事务，内外各自提交或回滚，内层结束后锁立即释放，还能声明自己的隔离级别和超时。代价写在文档里：外层事务占着的连接不会释放，内层又要新连接，连接池至少要能容纳「并发线程数 + 1」，否则高并发时线程各自持着外层连接等内层连接，直接死锁。日志、审计、发送记录这类「无论主流程成败都要落库」的场景适合它；但要注意内层提交后，如果外层最终回滚，内层的数据已经落库，业务上是否可接受必须想清楚。

### NESTED 是 savepoint 语义

一个物理事务里设置多个保存点，内层失败可以只回滚到保存点，外层捕获异常后继续执行并最终提交。它只能用于支持保存点的资源，通常就是 JDBC 事务；JPA 或某些连接池、驱动不支持 savepoint 时，这个传播行为不会按预期工作。数据库层面的 savepoint 也有成本，嵌套层数别太深，而且它仍然共享外层的锁，只是回滚粒度更细。

### 剩下几个是「不做事」的变体

`SUPPORTS` 有事务就加入、没有也能跑；`NOT_SUPPORTED` 挂起当前事务、以非事务方式执行，适合调用远程接口或做耗时计算；`MANDATORY` 要求必须已有事务，否则抛异常，适合「只允许被上层事务调用」的内部方法；`NEVER` 要求当前不能有事务，否则抛异常。批量导入、调用外部接口这类不希望被事务包住的操作用它们更明确。`MANDATORY` 常被用来在团队里强制「事务边界放在 Service 层」。

### 别忽略默认回滚规则

只有 `RuntimeException` 和 `Error` 默认触发回滚，受检异常不会；要回滚受检异常必须写 `rollbackFor`。另外事务靠代理生效，同类内部自调用不经过代理，注解等于没写；接口代理要求方法 public，类代理从 Spring 6.0 起 protected 和包可见方法也能被拦截，但 `@PostConstruct` 阶段不要依赖事务。还有一点容易忽略：事务里发消息、调远程接口，成功提交前消息可能已经发出去了，要用事务同步回调（`afterCommit`）或本地消息表保证一致。

### 和缓存、JPA 的配合

`@CacheEvict` 默认在方法返回时执行，而事务此时可能还没提交，并发请求会把旧值重新写进缓存——这就是「删缓存先于提交」的经典问题。解法是用 `TransactionSynchronization` 在 `afterCommit` 里删，或者换事务感知的缓存管理器。JPA 场景还要注意：`REQUIRES_NEW` 会挂起外层 `EntityManager`，两个事务看到的是不同的持久化上下文，内层改过的实体在外层可能仍是旧值。

```java
public class PropagationDemo {

    static final class Tx {
        private boolean rollbackOnly;
        private final String name;

        Tx(String name) {
            this.name = name;
        }

        void markRollbackOnly() {
            this.rollbackOnly = true;
        }

        void commit() {
            if (rollbackOnly) {
                // 对应外层提交时发现共享事务已被内层标记为 rollback-only
                throw new IllegalStateException(name + " 提交失败：UnexpectedRollbackException");
            }
            System.out.println(name + " 已提交");
        }
    }

    // REQUIRED：内层不新建事务，失败会标记共享事务，拖垮外层
    static void required(Tx shared, boolean fail) {
        if (fail) {
            shared.markRollbackOnly();
        }
    }

    // REQUIRES_NEW：独立物理事务，内层失败不影响外层
    static void requiresNew(boolean fail) {
        Tx inner = new Tx("内层独立事务");
        if (fail) {
            inner.markRollbackOnly();
        }
        try {
            inner.commit();
        } catch (IllegalStateException e) {
            // 内层回滚，外层继续
            System.out.println(e.getMessage() + " -> 外层不受影响");
        }
    }

    public static void main(String[] args) {
        Tx outer = new Tx("外层事务");
        required(outer, true);       // 外层事务被标记
        requiresNew(true);           // 独立事务回滚，outer 不受影响
        try {
            outer.commit();
        } catch (IllegalStateException e) {
            System.out.println(e.getMessage());
        }
    }
}
```

## 追问与加分点

- **为什么内层 `REQUIRES_NEW` 抛异常被外层 catch 住就没事？** 因为它是独立物理事务，回滚的是它自己；外围事务根本没被标记。这正是「主流程失败也要记日志」的实现方式。
- **`REQUIRED` 和 `NESTED` 都能部分回滚吗？** 不能混为一谈。`REQUIRED` 是同一个事务，要么全提交要么全回滚；只有 `NESTED` 能回到 savepoint，且依赖底层支持。
- **事务里调用远程服务会怎样？** 连接和锁一直持有到方法结束，远程调用越慢，锁等待越久。把远程调用挪到事务外，或者用事务事件在提交后触发。
- **`readOnly = true` 有用吗？** 它是给底层驱动和 ORM 的提示，能省掉脏检查等开销，但不等于数据库层面的只读保护，写操作仍可能成功——别拿它当权限控制。
- **异步线程里事务会传播吗？** 不会。事务状态绑定在当前线程，`@Async` 或线程池里的代码默认无事务，需要单独开事务或把事务边界收在异步方法内部。
- **多个数据源怎么办？** 每个数据源一个事务管理器，跨库一致性要靠 JTA 或业务补偿（本地消息表、Saga），别指望一个 `@Transactional` 同时提交两个库。

## 别踩的坑

- **现象**：外层明明 catch 了异常，提交时还是抛 `UnexpectedRollbackException`。**原因**：内层 `REQUIRED` 已把共享事务标记 rollback-only。**修法**：别吞异常；确需隔离就改 `REQUIRES_NEW`，或把内层逻辑移到事务外。
- **现象**：压测时接口大面积超时，连接池耗尽。**原因**：大量使用 `REQUIRES_NEW`，外层连接不释放又申请新连接。**修法**：评估是否真需要独立事务，扩连接池并限制并发，或改异步落库。
- **现象**：`NESTED` 在 JPA 场景回滚行为异常。**原因**：持久化上下文不支持 savepoint 语义，或驱动/连接池不开启 savepoint。**修法**：改用 `REQUIRES_NEW` 或业务补偿，并对回滚写集成测试。
- **现象**：受检异常抛出后数据半写入。**原因**：默认只对运行时异常回滚。**修法**：显式写 `rollbackFor = Exception.class`，并确认没有在 catch 里吞掉。
- **现象**：缓存删除后又被旧值写回。**原因**：`@CacheEvict` 在事务提交前执行，并发请求回源读到旧数据。**修法**：用事务同步回调在 `afterCommit` 删缓存，或换事务感知缓存管理器。