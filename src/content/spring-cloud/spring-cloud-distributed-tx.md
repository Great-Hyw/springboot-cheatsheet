---
id: spring-cloud-distributed-tx
topic: spring-cloud
title: 分布式事务：Seata AT 与最终一致
level: 进阶
readingMinutes: 9
summary: 讲清 Seata AT 的职责边界与配置接入，对比 TCC、Saga、本地消息表，说清什么场景不该用强一致。
tags: [分布式事务, Seata, 最终一致, 本地消息表]
sources:
  - https://martinfowler.com/articles/patterns-of-distributed-systems/two-phase-commit.html
  - https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html
related:
  - project/project-service
  - interview/interview-transaction-failure
  - spring-cloud/spring-cloud-openfeign
---

## 一句话答案

分布式事务解决「跨服务、跨库的一组操作要么全成功要么全失败」。Seata AT 是最省事的方案：业务照常写本地事务，Seata 通过全局事务 ID 把各服务纳入同一次协调，由 TC 统一决定提交或回滚，业务代码只多一个 `@GlobalTransactional`。代价是中间态对其它事务可见、全局锁会带来额外开销，所以只该用在对一致性要求高的短链路。长流程、跨公司、允许最终一致的场景更适合 TCC、Saga 或本地消息表；能不分布式事务就别用，先考虑把边界收进一个服务。

## 配置清单

Seata 客户端接入、事务分组、注册中心和注解都在这一张表里，事务分组名对不上是启动报错最常见的原因。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `seata.enabled` | true | 是否启用 Seata 自动配置 | 关闭后注解不再生效 |
| `seata.application-id` | 无（取 spring.application.name） | 事务参与方应用名 | 与 TC 侧记录对应，建议显式配置 |
| `seata.tx-service-group` | 无 | 事务分组名 | 决定客户端连哪个 TC 集群 |
| `seata.service.vgroup-mapping.<tx-group>` | 无 | 事务分组到 TC 集群的映射 | key 必须是 tx-service-group 的值 |
| `seata.registry.type` | file | 注册中心类型 | 改成 nacos 后走注册发现找 TC |
| `seata.config.type` | file | 配置中心类型 | 生产建议接配置中心统一管理 |
| `seata.service.grouplist` | 无 | 直连 TC 的地址列表 | registry.type=nacos 时可不配 |
| `@GlobalTransactional` | 无 | 声明全局事务入口 | 只标在发起方的方法上 |
| `@Transactional` | 无 | 本地事务边界 | 与全局事务配合，保证单库操作原子 |
| `@TwoPhaseBusinessAction` | 无 | 声明 TCC 参与者方法 | 需自行实现 try/confirm/cancel |

## 用法与示例

### yaml 接入 Seata：分组、注册中心与配置中心

最小接入三件事：起个事务分组名、配好分组到集群的映射、指定注册中心让客户端找到 TC。

```yaml
seata:
  enabled: true
  application-id: order-service     # 参与方应用名，TC 侧按它区分资源
  tx-service-group: order-tx-group  # 事务分组名，下单链路的所有服务要保持一致
  service:
    vgroup-mapping:
      order-tx-group: default       # key 必须等于 tx-service-group，value 是 TC 集群名
  registry:
    type: nacos                     # 从 Nacos 发现 TC 地址，而不是写死在 grouplist 里
    nacos:
      server-addr: 127.0.0.1:8848
      namespace: public
  config:
    type: nacos                     # 规则与配置也走 Nacos，避免每台机器改本地文件
```

### @GlobalTransactional：下单入口开启全局事务

全局事务只标在链路发起方，参与方仍然只是普通的本地事务方法，Seata 通过远程调用把 XID 传下去。

```java
import io.seata.spring.annotation.GlobalTransactional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrderPlaceService {

    private static final Logger log = LoggerFactory.getLogger(OrderPlaceService.class);
    private final InventoryClient inventoryClient;
    private final AccountClient accountClient;

    public OrderPlaceService(InventoryClient inventoryClient, AccountClient accountClient) {
        this.inventoryClient = inventoryClient;
        this.accountClient = accountClient;
    }

    // 全局事务入口：只标在发起方，参与方的接口不需要再标全局注解
    @GlobalTransactional(name = "place-order", rollbackFor = Exception.class)
    public void place(Long orderId, Long skuId, Long userId) {
        // 本地事务先落订单，失败会触发全局回滚
        saveOrder(orderId, skuId);
        // 远程扣库存与扣款，异常向上抛，由 TC 协调各参与方回滚
        inventoryClient.deduct(skuId);
        accountClient.debit(userId);
        log.info("下单成功 orderId={}", orderId);
    }

    @Transactional(rollbackFor = Exception.class)
    public void saveOrder(Long orderId, Long skuId) {
        // 本地库写入订单，这一层仍由 Spring 本地事务控制
    }
}
```

### 本地消息表：长流程用最终一致代替强一致

跨公司或长链路场景，强一致代价太高，用本地消息表把「写业务 + 记消息」放进同一本地事务，再异步补偿。

```java
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Entity
class OutboxMessage {

    @Id
    private Long id;            // 消息主键，兼幂等键
    private String bizKey;      // 业务唯一键，防止重复投递
    private String payload;     // 消息内容，JSON 序列化后存储
    private String status;      // NEW/SENT/FAILED，补偿任务按状态扫描
    private Integer retryCount; // 已重试次数，超过上限转人工处理
}

@Service
public class OutboxService {

    private final OutboxRepository repository;
    private final TransactionTemplate transactionTemplate;

    public OutboxService(OutboxRepository repository, TransactionTemplate transactionTemplate) {
        this.repository = repository;
        this.transactionTemplate = transactionTemplate;
    }

    public void saveBusinessAndMessage(Long orderId, String json) {
        // 业务落库与消息落库在同一个本地事务里，保证不会出现「业务成功消息丢失」
        transactionTemplate.executeWithoutResult(status -> {
            repository.save(new OutboxMessage(null, "order:" + orderId, json, "NEW", 0));
        });
    }
}
```

### TCC 参与者：需要精细控制时自己写两段逻辑

TCC 适合资源需要预留、或无法靠数据库回滚的场景；try 预留、confirm 确认、cancel 释放，三件事都要自己保证幂等。

```java
import io.seata.rm.tcc.api.BusinessActionContext;
import io.seata.rm.tcc.api.BusinessActionContextParameter;
import io.seata.rm.tcc.api.TwoPhaseBusinessAction;
import org.springframework.stereotype.Component;

@Component
public class InventoryTccAction {

    // try 方法负责预扣库存，cancel 与 confirm 都通过 actionContext 拿到参数
    @TwoPhaseBusinessAction(name = "inventoryTcc", commitMethod = "confirm", rollbackMethod = "cancel")
    public boolean tryDeduct(@BusinessActionContextParameter(paramName = "skuId") Long skuId) {
        // 这里只做库存预留：把可用库存挪到冻结库存，不直接扣减
        return true;
    }

    public boolean confirm(BusinessActionContext context) {
        // 确认阶段把冻结库存真正扣掉，必须保证幂等，重复回调不能多扣
        return true;
    }

    public boolean cancel(BusinessActionContext context) {
        // 取消阶段把冻结库存释放回可用库存，失败由 Seata 重试直到成功
        return true;
    }
}
```

## 底层它是干嘛的

Seata 里有三个角色：TC 是事务协调器，负责记录全局事务状态并决定提交或回滚；TM 在发起方开启和结束全局事务；RM 管各服务的数据源，负责把本地执行结果登记给 TC。AT 模式把大部分工作藏在框架里：业务方法执行时，RM 拦截本地 SQL 生成 undo log，并把行锁登记为全局锁，二阶段由 TC 通知各 RM 提交或按 undo log 回滚，业务代码几乎不用改。TCC 把控制权交给业务，需要自己实现预留、确认、取消；Saga 则按正向步骤配反向补偿，适合长流程。职责边界是：Seata 管跨服务的一致性协调，本地事务仍旧交给 Spring 的事务管理器，两者是配合而不是替代关系。

## 追问与加分点

- **AT、TCC、Saga、本地消息表怎么选？** 短链路、想少改代码选 AT；需要资源预留或跨异构存储选 TCC；长流程、每步都有补偿选 Saga；跨公司、只能最终一致选本地消息表加对账。
- **为什么 AT 不能让所有场景都用？** 它会持有全局锁，长事务会阻塞其它事务；中间态对其它事务可见，隔离性弱于单机事务。并发高、链路长时性能代价明显。
- **什么时候不该用强一致？** 通知、积分、报表、跨公司结算这类业务允许延迟，用最终一致更稳；强一致只留给下单、支付扣款这类不可回滚的核心链路。
- **本地消息表的关键是什么？** 业务与消息同库同事务、消息状态机可追踪、消费端幂等、失败可重试并有人工兜底。缺一项就会出现丢消息或重复消费。
- **分布式事务和本地事务的关系？** 全局事务只协调跨服务结果，每个服务内部的原子性仍由 `@Transactional` 保证；把本地事务写对是使用 Seata 的前提。

## 别踩的坑

- **启动报找不到事务分组**：现象是启动失败，提示 no available service 或 vgroup mapping 不存在。原因是 `seata.tx-service-group` 与 `seata.service.vgroup-mapping` 的 key 不一致，或 TC 侧没有对应集群；修法是让两处字符串完全一致，并确认 TC 注册到了同一个注册中心。
- **全局事务回滚不彻底**：现象是部分服务数据已回滚、部分没动。原因是参与方方法吞了异常、没把异常抛给 TM，或参与方用了异步线程执行 SQL；修法是让异常向上抛，参与方保持同步执行并确认 `@Transactional` 生效。
- **消息重复消费**：现象是用户收到两条相同通知。原因是本地消息表重试没有幂等控制；修法是消费端用 bizKey 做唯一约束或幂等表，重试前先查状态，别只靠「理论上不会重复」。
- **把所有链路都套上全局事务**：现象是接口 RT 明显变长、数据库锁等待增多。原因是长链路持有全局锁，未考虑一致性要求；修法是只对核心写链路开启，其余改成本地消息表或补偿任务。
- **抢不到全局锁导致回滚**：现象是并发写同一条记录时部分事务回滚，日志里出现 `LockConflictException`（如 `get global lock fail`）。原因是 AT 模式对同一行数据要先拿全局锁，冲突时按策略重试后仍失败。修法是缩短事务范围、按业务键串行化写热点，或改用 TCC 显式设计资源预留。