---
id: spring-transaction
topic: spring-core
title: 事务失效：代理、传播与回滚规则
level: 进阶
readingMinutes: 8
summary: 从代理调用讲起，说清传播行为、readOnly、回滚规则，以及自调用、private、异常类型、多线程让事务不生效的原因。
tags: [事务, @Transactional, 传播行为, 回滚]
sources:
  - https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html
  - https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html
  - https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html
---

## 一句话答案

`@Transactional` 的实质是「容器给 Bean 套一层事务代理」：方法被外部调用时，代理开启事务、执行业务、按规则提交或回滚。事务是否生效，取决于调用有没有经过代理，以及异常类型有没有命中回滚规则。默认只对 RuntimeException 和 Error 回滚，受检异常要显式写 `rollbackFor = Exception.class`。

## 展开讲

本文引用的 Spring Framework 参考文档为 latest 页面，语义已按 Framework 6.2 基线核对。

**它是什么。** 声明式事务。注解本身不做事，真正起作用的是 BeanPostProcessor 生成的事务代理，加上一个 `PlatformTransactionManager`（Spring Boot 会按数据访问技术配好 `DataSourceTransactionManager` 或 `JpaTransactionManager`）。代理在方法前后做 begin、commit、rollback，业务代码只写业务逻辑。

**代理有没有被经过。** 只有外部调用进入代理才会被拦截。同类方法互相调用走的是 this，private 方法代理看不到，final 方法 CGLIB 子类不能覆盖，这几种都不生效。文档写得很明确：自调用即使被调用的方法上有注解，也不会开启事务；只有 AspectJ 模式直接织入字节码才不受这个限制。

**异常有没有触发回滚。** 默认回滚运行时异常和 Error，受检异常默认不回滚。要改就配 `rollbackFor`、`noRollbackFor`，类级和方法级都能写，方法级优先。只读属性 `readOnly` 给的是优化提示而不是强制只读：某些 ORM 和驱动会据此调整 flush 模式，另一些直接忽略，所以千万别拿它当权限控制。

**事务边界在哪个线程。** 事务状态绑定在当前线程的 `TransactionSynchronizationManager` 上。新开线程不在同一个事务里，`@Async` 方法里的事务是独立的，它抛异常也不会回滚外层，反过来外层回滚也管不到它。

**传播行为怎么选。** 默认 `REQUIRED`：有事务就加入，没有就新建。`REQUIRES_NEW` 永远新建独立物理事务，和外层互不影响，但官方有明确警告：除非连接池容量比并发线程数至少多 1，否则不要用，外层线程等内层连接会把连接池耗死。`NESTED` 用同一个物理事务加 savepoint，回滚到保存点而不影响外层。

下面这段纯 Java 模拟事务代理和自调用，能直观看到「内层注解为什么没有被执行」：

```java
public class TxSelfInvocationDemo {
    interface OrderService {
        void createOrder();

        void createOrderAndLog();
    }

    static class OrderServiceImpl implements OrderService {
        public void createOrder() {
            System.out.println("  [tx?] insert order");
        }

        public void createOrderAndLog() {
            System.out.println("  createOrderAndLog 进入");
            this.createOrder();
            System.out.println("  this.createOrder() 没有经过代理");
        }
    }

    static class TransactionProxy implements OrderService {
        private final OrderService target;
        private int txCount;

        TransactionProxy(OrderService target) {
            this.target = target;
        }

        public void createOrder() {
            begin();
            target.createOrder();
            commit();
        }

        public void createOrderAndLog() {
            begin();
            target.createOrderAndLog();
            commit();
        }

        private void begin() {
            System.out.println("begin tx #" + (++txCount));
        }

        private void commit() {
            System.out.println("commit tx #" + txCount);
        }
    }

    public static void main(String[] args) {
        OrderService proxy = new TransactionProxy(new OrderServiceImpl());
        proxy.createOrderAndLog();
        proxy.createOrder();
    }
}
```

调用 `createOrderAndLog()` 只看到一次 begin/commit，它内部 `this.createOrder()` 并没有再开一个事务；直接调 `createOrder()` 才会走代理自己的 begin/commit。把内层方法标成 `REQUIRES_NEW` 也一样被忽略，因为没有经过代理这一层。

## 追问与加分点

- **自调用怎么破**：最干净的是把内层方法拆到另一个 Bean，用注入的代理调用；也可以在启动类开 `exposeProxy` 后用 `AopContext.currentProxy()`，或者注入自身代理，但都比拆类难维护。
- **事务提交后再做副作用**：用 `TransactionSynchronization#afterCommit` 或 `@TransactionalEventListener(phase = AFTER_COMMIT)`，别在事务里发消息、调远程接口。
- **多数据源下的传播**：`@Transactional` 默认绑定一个事务管理器，多数据源要显式指定 `transactionManager`，跨库一致性不在它的能力范围内。
- **回滚标记的用法**：异常被 catch 住又不想抛时，调 `TransactionAspectSupport.currentTransactionStatus().setRollbackOnly()`，否则事务照常提交。
- **编程式事务**：需要细粒度控制时用 `TransactionTemplate`，它把 begin/commit 收进回调，避免手写 try-catch。

## 别踩的坑

- 自调用、private 方法、final 方法、静态方法，代理都拦不到，别先去怀疑数据库。
- 默认只回滚 RuntimeException 和 Error，抛受检异常事务照样提交，记得配 `rollbackFor`。
- 方法里 try-catch 把异常吞掉，事务感知不到失败，最后数据悄悄写进去。
- `@Async` 或自己 new Thread 里的事务不在外层事务里，异常也不会互相影响。
- 选 `REQUIRES_NEW` 不看连接池容量，高并发下很容易把池子拖垮。
- 在 `@PostConstruct` 里调用事务方法，此时代理可能还没完全就绪，别依赖它。