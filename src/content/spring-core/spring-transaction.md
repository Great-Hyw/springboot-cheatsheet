---
id: spring-transaction
topic: spring-core
title: 事务失效：代理、传播与回滚规则
level: 进阶
readingMinutes: 9
summary: 把 @Transactional 还原成事务拦截器，说明调用链、七种传播行为与四类典型失效场景，并给出可落地的排查顺序。
tags: [事务, 传播行为, 代理失效]
sources:
  - https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html
  - https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html
  - https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html
related:
  - project/project-service
  - interview/interview-transaction-failure
  - spring-core/spring-aop
---

## 一句话答案

`@Transactional` 不是方法自带的魔法，而是 AOP 代理加一个事务拦截器：代理在调用前后向 `PlatformTransactionManager` 申请事务、提交或回滚。所以事务失效大多不是注解写错了，而是「调用没有经过代理」，或者「传播行为、回滚规则、连接管理器」三者之一和预期不一致。

## 展开讲

本文引用的 Spring Framework 参考文档为 latest 页面，语义已按 Framework 6.2 基线核对。

### 1. 从注解到拦截器的四步

1. `@EnableTransactionManagement`（Boot 的 `TransactionAutoConfiguration` 会自动等价开启）导入 `ProxyTransactionManagementConfiguration`。
2. 该配置注册 `BeanFactoryTransactionAttributeSourceAdvisor`，它持有一个 `TransactionAttributeSource`（解析 `@Transactional` 的属性）和一个 `TransactionInterceptor`。
3. 后置处理器把 Advisor 织入候选 Bean，生成代理。
4. 调用时进入 `TransactionInterceptor#invokeWithinTransaction`，由它决定开启、加入、提交还是回滚。

所以判断「事务是否生效」的本质问题是：这次调用有没有穿过代理。和 `spring-aop` 里的代理生成是同一套机制，区别只是拦截器换成了事务拦截器。

### 2. 一次事务方法调用发生什么

1. 代理拦截到调用，`invokeWithinTransaction` 从 `TransactionAttributeSource` 拿到传播行为、隔离级别、超时、只读、`rollbackFor` 等属性。
2. 通过 `PlatformTransactionManager#getTransaction` 开事务：`REQUIRED` 且已有事务时加入，否则新建；新建时从数据源取连接、关自动提交、绑定到 `TransactionSynchronizationManager`。
3. 执行业务方法。
4. 正常返回则 `commit`；抛异常则看是否在回滚规则内，在就 `rollback`，不在就 `commit` 后把异常继续抛出。
5. 最后清理线程绑定（连接、同步器），避免连接泄漏。

这也是为什么「事务方法里 catch 掉异常再返回」会失效：异常没有传回拦截器，它看到的是正常返回。

### 3. 七种传播行为的一句话版本

- `REQUIRED`（默认）：有事务就加入，没有就新建。
- `REQUIRES_NEW`：挂起当前事务，自己开新的，内外互不影响。
- `NESTED`：在当前事务里打保存点，内层失败只回滚到保存点。
- `SUPPORTS`：有事务就加入，没有就以非事务方式执行。
- `NOT_SUPPORTED`：挂起当前事务，以非事务方式执行。
- `MANDATORY`：必须有事务，没有就抛异常。
- `NEVER`：必须没有事务，有就抛异常。

容易踩的是 `REQUIRES_NEW` 和 `NESTED` 看起来都像「内层独立」，但前者是新连接、外层挂起，后者是同一连接上的保存点；数据库不支持保存点时 `NESTED` 会退化成新事务或失败。传播行为的完整语义与边界建议对照参考文档 tx-propagation 一节。

### 4. 四类典型失效

**代理不生效**：自调用 `this.method()`、`private`/`final`/`static` 方法（CGLIB 不能覆写 final，JDK 代理要求接口）、对象是 `new` 出来的、同类内部调用。这些情况下调用没有穿过代理，注解等于注释。

**异常没传到拦截器**：`try/catch` 吞掉异常、在 catch 里 return。默认回滚规则只认 `RuntimeException` 和 `Error`（参考文档 rolling-back 一节），受检异常想回滚必须 `@Transactional(rollbackFor = Exception.class)`。

**管理器/连接不匹配**：多数据源时用错 `TransactionManager`、数据库引擎本身不支持事务（例如某些 MySQL 老表的 MyISAM）、`@Transactional` 标在接口而代理方式是 CGLIB 导致属性解析不到。

**传播边界理解错**：内层 `REQUIRES_NEW` 失败被外层 catch，外层以为「已经回滚了」，其实内层独立提交/回滚；或者 `NESTED` 失败没有抛出，外层根本不知道要回滚到保存点。

### 5. 一个纯 Java 的调用路径演示

下面的代码模拟「代理拦截 → 目标方法 → 自调用绕过代理」的差别，不依赖 Spring：

```java
public class TxSelfInvocationDemo {
    interface OrderService {
        void create();

        void doCreate();
    }

    static class OrderServiceImpl implements OrderService {
        @Override
        public void create() {
            System.out.println("create: 直接调用 this.doCreate()，没有经过代理");
            this.doCreate();
        }

        @Override
        public void doCreate() {
            System.out.println("doCreate: 真正需要事务的写入逻辑");
        }
    }

    static class TxProxy implements OrderService {
        private final OrderService target;

        TxProxy(OrderService target) {
            this.target = target;
        }

        @Override
        public void create() {
            System.out.println("[代理] 开启事务");
            target.create();
            System.out.println("[代理] 提交");
        }

        @Override
        public void doCreate() {
            System.out.println("[代理] 开启事务");
            target.doCreate();
            System.out.println("[代理] 提交");
        }
    }

    public static void main(String[] args) {
        OrderService proxy = new TxProxy(new OrderServiceImpl());
        proxy.create();
        System.out.println("--- 外部调用 doCreate，走代理 ---");
        proxy.doCreate();
    }
}
```

输出能直观看到：`create()` 里的 `this.doCreate()` 只打印了一次「开启事务」，因为自调用没有回到代理；而从外部直接调 `doCreate()` 时，代理才真正介入。

### 6. 和相邻模块的关系

事务代理是 AOP 的特例（见 `spring-aop`）；代理对象和早期引用的关系会影响事务是否织入（见 `spring-circular-dependency`）；项目里事务边界通常落在 service 层（见 `project/project-service`）；面试里更关注「失效场景怎么排查」（见 `interview/interview-transaction-failure`）。

## 追问与加分点

- **同类方法互相调用怎么让事务生效**：把方法拆到另一个 Bean，用 `AopContext.currentProxy()`（需 `exposeProxy = true`），或注入自身代理；最稳的是拆服务。
- **`REQUIRES_NEW` 会带来什么风险**：新连接意味着连接池可能被吃满，内外事务不一致时更难补偿，日志和锁的持有时间都会变长。
- **`readOnly = true` 有什么用**：给驱动和 ORM 一个优化提示，不是强制只读，写操作仍可能成功；不要拿它当权限控制。
- **事务同步器能做什么**：`TransactionSynchronizationManager` 可以注册提交后回调，用于发消息、清缓存，但要接受「提交后回调失败无法回滚已提交事务」。
- **为什么 `@Transactional` 不建议标在接口上**：CGLIB 代理下注解可能解析不到，且接口上的属性覆盖关系容易让人误判。
- **编程式事务什么时候更合适**：需要精细控制提交点、批量分片提交、或事务里混合同步 IO 时，`TransactionTemplate` 比注解更直观。

## 别踩的坑

- **自调用导致事务失效**：现象是异常抛出但数据没回滚；原因是 `this.method()` 不经过代理；修法是拆 Bean、注入自身代理或改用编程式事务。
- **catch 住异常后不抛**：现象是外层看到成功、内层其实失败；原因是拦截器没收到异常；修法是记录后重新抛出，或显式 `TransactionAspectSupport.currentTransactionStatus().setRollbackOnly()`。
- **受检异常不回滚**：现象是抛了 `IOException` 数据仍提交；原因是默认只回滚运行时异常和 Error；修法是 `rollbackFor = Exception.class` 并确认调用链没有吞异常。
- **传播行为配错**：现象是内层失败外层仍提交，或 `UnexpectedRollbackException`；原因是 `REQUIRED` 下内层标记回滚、外层试图提交；修法是明确谁拥有事务边界，内层用 `REQUIRES_NEW` 时接受独立提交的语义。
- **连接池耗尽**：现象是并发时事务超时、等待连接；原因是长事务或嵌套 `REQUIRES_NEW` 持有多个连接；修法是缩短事务范围、把远程调用移出事务、检查连接池与超时配置。