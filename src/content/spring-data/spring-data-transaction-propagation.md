---
id: spring-data-transaction-propagation
topic: spring-data
title: 事务传播行为：REQUIRED、REQUIRES_NEW 与嵌套
level: 进阶
readingMinutes: 7
summary: 传播行为决定内层方法加入还是新建事务；REQUIRED 内层失败会拖垮外层，REQUIRES_NEW 会多占连接。
tags: [事务, 传播行为, 回滚]
sources:
  - https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html
  - https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html
---

## 一句话答案

`@Transactional` 默认传播行为是 `REQUIRED`：有事务就加入，没有就新建，所以内层和外层其实是同一个物理事务，内层一旦把自己标记成只能回滚，外层提交时会抛 `UnexpectedRollbackException`。`REQUIRES_NEW` 则每次都开一个独立的物理事务，内外互不影响，代价是外层连接没释放、内层又要一条新连接，连接池不够时会互相等死。`NESTED` 是一个物理事务里打 savepoint，内层回滚只回到存档点，外层还能继续提交，但它依赖 JDBC 的 savepoint 能力。

## 展开讲

**先分清物理事务和逻辑事务。** 逻辑事务是方法上的 `@Transactional` 边界，物理事务是真正拿到的那条连接上的事务。`REQUIRED` 下多个逻辑边界共享一个物理事务：内层参与外层，内层声明的隔离级别、超时、只读标志都会被静默忽略，只有把事务管理器的 `validateExistingTransaction` 设成严格模式，才会在内外声明不一致时报错。本文语义以 Spring Framework 6.2 为基线核对，Framework 参考文档链接指向 latest。

**`REQUIRED` 的隐藏行为是 rollback-only。** 内层抛出运行时异常，Spring 在这个逻辑边界上把共享事务标记为 rollback-only，然后异常继续往上抛；如果外层 `try/catch` 把异常吞了、以为还能正常提交，提交阶段就会发现事务只能回滚，于是抛 `UnexpectedRollbackException`。这不是 bug，是框架不让你误以为提交成功。所以要么别吞异常，要么把内层改成 `REQUIRES_NEW`。

**`REQUIRES_NEW` 是独立事务，不是嵌套。** 它挂起外层事务、开一个新的物理事务，内外各自提交或回滚，内层结束后锁立即释放，还能声明自己的隔离级别和超时。代价写在文档里：外层事务占着的连接不会释放，内层又要新连接，连接池至少要能容纳「并发线程数 + 1」，否则高并发时线程各自持着外层连接等内层连接，直接死锁。日志、审计、发送记录这类「无论主流程成败都要落库」的场景适合它。

**`NESTED` 是 savepoint 语义。** 一个物理事务里设置多个保存点，内层失败可以只回滚到保存点，外层捕获异常后继续执行并最终提交。它只能用于支持保存点的资源，通常就是 JDBC 事务；JPA 或某些连接池/驱动不支持 savepoint 时，这个传播行为不会按预期工作。数据库层面的 savepoint 也是有成本的，嵌套层数别太深。

**剩下三个是「不做事」的变体。** `SUPPORTS` 有事务就加入、没有也能跑；`NOT_SUPPORTED` 挂起当前事务、以非事务方式执行；`MANDATORY` 要求必须已有事务，否则抛异常；`NEVER` 要求当前不能有事务，否则抛异常。批量导入、调用外部接口这类不希望被事务包住的操作用它们更明确。

**别忽略默认回滚规则。** 只有 `RuntimeException` 和 `Error` 默认触发回滚，受检异常不会；要回滚受检异常必须写 `rollbackFor`。另外事务靠代理生效，同类内部自调用不经过代理，注解等于没写；接口代理要求方法 public，类代理从 Spring 6.0 起 protected 和包可见方法也能被拦截，但 `@PostConstruct` 阶段不要依赖事务。

```java
public class PropagationDemo {

    static final class Tx {
        private boolean rollbackOnly;

        void markRollbackOnly() {
            this.rollbackOnly = true;
        }

        void commit() {
            if (rollbackOnly) {
                // 对应外层提交时发现共享事务已被内层标记为 rollback-only
                throw new IllegalStateException("UnexpectedRollbackException");
            }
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
        Tx inner = new Tx();
        if (fail) {
            inner.markRollbackOnly();
        }
        try {
            inner.commit();
        } catch (IllegalStateException e) {
            // 内层回滚，外层继续
        }
    }

    public static void main(String[] args) {
        Tx outer = new Tx();
        required(outer, true);       // 外层事务被标记
        requiresNew(true);           // 独立事务回滚，outer 不受影响
        try {
            outer.commit();
        } catch (IllegalStateException e) {
            System.out.println("外层提交失败：" + e.getMessage());
        }
    }
}
```

## 追问与加分点

- **为什么内层 `REQUIRES_NEW` 抛异常被外层 catch 住就没事？** 因为它是独立物理事务，回滚的是它自己；外围事务根本没被标记。这正是「主流程失败也要记日志」的实现方式。
- **`REQUIRED` 和 `NESTED` 都能部分回滚吗？** 不能。`REQUIRED` 是同一个事务，要么全提交要么全回滚；只有 `NESTED` 能回到 savepoint。
- **事务里调用远程服务会怎样？** 连接和锁一直持有到方法结束，远程调用越慢，锁等待越久。把远程调用挪到事务外，或者用事务事件在提交后触发。
- **`readOnly = true` 有用吗？** 它是给底层驱动和 ORM 的提示，能省掉脏检查等开销，但不等于数据库层面的只读保护，写操作仍可能成功——别拿它当权限控制。

## 别踩的坑

- 在内层 `REQUIRED` 方法里 `try/catch` 掉异常，外层以为能提交，最后抛 `UnexpectedRollbackException`。
- 滥用 `REQUIRES_NEW` 又没扩连接池，高并发下线程互等连接，接口整体超时。
- 把 `NESTED` 用在 JPA 场景，底层不支持 savepoint，回滚行为和预期不一致。
- 受检异常被抛出却指望事务回滚，忘了配 `rollbackFor`，数据已经半写入。