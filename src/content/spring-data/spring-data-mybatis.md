---
id: spring-data-mybatis
topic: spring-data
title: MyBatis 集成：Mapper、分页与事务
level: 入门
readingMinutes: 9
summary: SQL 自己写、映射交给框架；#{} 走预编译、${} 是拼接；分页别用 RowBounds 扫全表。
tags: [MyBatis, Mapper, 分页, 事务]
sources:
  - https://mybatis.org/spring-boot-starter/mybatis-spring-boot-autoconfigure/
  - https://mybatis.org/spring/mappers.html
  - https://mybatis.org/mybatis-3/sqlmap-xml.html
related:
  - project/project-repository
  - interview/interview-transaction-failure
  - spring-data/spring-data-jdbc-template
---

## 一句话答案

MyBatis 的思路是 SQL 你自己写、映射交给我：定义一个 Mapper 接口，用注解或同名 XML 写 SQL，`mybatis-spring-boot-starter` 会自动创建 `SqlSessionFactory`、把接口注册成可注入的代理 bean。参数占位用 `#{}`，它被编译成预编译语句的占位符，能防注入；`${}` 是纯文本拼接，只该用在列名、表名这类没法参数化的结构上，并且必须白名单校验。分页别用 `RowBounds`，它查全量再截取；和 JPA 的取舍就看复杂 SQL 多不多。

## 配置清单

MyBatis 的配置项来自 `mybatis-spring-boot-starter` 与分页插件，不在 Spring Boot 属性附录里，以官方文档为准。

| 配置项 | 默认值 | 作用 | 备注 |
| --- | --- | --- | --- |
| `mybatis.mapper-locations` | 无 | XML 映射文件的搜索路径 | XML 与接口不同包、不同名时必须配，支持 `classpath*:` 通配 |
| `mybatis.config-location` | 无 | 指定 `mybatis-config.xml` | 想配 settings、typeHandlers 又不想写 starter 属性时用 |
| `mybatis.type-aliases-package` | 无 | 给实体注册短类名 | 多个包用逗号分隔，写错要到启动或首次映射时才报错 |
| `mybatis.type-handlers-package` | 无 | 扫描自定义 `TypeHandler` | 枚举、JSON 字段需要自定义转换时用 |
| `mybatis.configuration.map-underscore-to-camel-case` | `false` | 下划线列名自动转驼峰属性 | 表用 snake_case、实体用 camelCase 时必须开启 |
| `mybatis.configuration.log-impl` | 无 | 指定 SQL 日志实现 | 开发期可用 `StdOutImpl`，上线交给 `Slf4jImpl` |
| `@MapperScan` | 无 | 扫描 Mapper 接口所在包 | 写在配置类上，`basePackages` 指定包名 |
| `@Mapper` | 无 | 标记单个接口由框架生成代理 | 与 `@MapperScan` 二选一，接口少时更直观 |
| `#{param}` | 无 | 预编译参数占位 | 值不进入 SQL 文本，能防注入；null 需显式 `jdbcType` |
| `${param}` | 无 | 纯文本替换 | 只能拼列名、表名这类结构，调用前必须白名单校验 |
| `pagehelper.helper-dialect` | 无（自动探测） | 分页插件的数据库方言 | 显式写 `mysql`、`postgresql` 更稳，多数据源时尤其要写 |

## 用法与示例

### Mapper 接口与 `@MapperScan` 扫描

Mapper 接口没有实现类，框架靠 `@MapperScan` 扫描包、为每个接口注册 `MapperFactoryBean`，注入时拿到的就是 JDK 动态代理。接口少可以逐个标 `@Mapper`，接口多就统一扫描。

```java
import org.mybatis.spring.annotation.MapperScan;
import org.springframework.context.annotation.Configuration;

// 集中扫描 Mapper 接口所在包，比每个接口写 @Mapper 更好维护
@Configuration
@MapperScan(basePackages = "com.example.order.mapper")
public class MyBatisConfig {
    // 扫描到的接口会注册成 MapperFactoryBean 生成的代理，注入时直接用接口类型
}
```

### XML 映射文件：namespace 与 statement id

XML 里的 `namespace` 必须是 Mapper 接口的全限定名，`id` 必须与方法名一致，框架靠这两个值把接口调用和 SQL 语句绑在一起。XML 和接口同包同名时 starter 能自动关联，否则就要配 `mybatis.mapper-locations`。

```xml
<?xml version="1.0" encoding="UTF-8" ?>
<!-- namespace 必须是 Mapper 接口全限定名，否则语句绑不上接口，调用时报绑定异常 -->
<mapper namespace="com.example.order.mapper.OrderMapper">
    <!-- id 与方法名一致，resultType 可以写全限定名或配合别名包写短类名 -->
    <select id="findById" resultType="com.example.order.entity.Order">
        select id, order_no, amount_cents
        from t_order
        where id = #{id}
    </select>
</mapper>
```

### `#{}` 与 `${}`：预编译与拼接的分界线

`#{}` 会生成 `?` 并通过 `PreparedStatement` 绑定值，值永远不进入 SQL 文本，所以引号、分号都只是普通字符；`${}` 直接把参数拼进语句，用它接用户输入就是注入漏洞。它存在的意义只是列名、表名、`in` 整段列表这类 JDBC 参数覆盖不到的语法位置。

```xml
<select id="search" resultType="com.example.order.entity.Order">
    select id, order_no, amount_cents from t_order
    <!-- 值用 #{}：预编译占位，用户输入里带引号也只会被当成字符串内容 -->
    where order_no like concat('%', #{keyword}, '%')
    <!-- 列名没法参数化只能用 ${}，所以 sortColumn 必须在 Service 层白名单校验 -->
    order by ${sortColumn}
</select>
```

### 分页：PageHelper 改写 SQL 而不是 RowBounds

`RowBounds` 是逻辑分页，把结果全取回内存再截取，数据量一大就是全表扫描加内存放大。生产上要么手写 `limit` 加独立 count，要么用分页插件在拦截器里改写 SQL，PageHelper 属于后者。

```java
import com.github.pagehelper.PageHelper;
import com.github.pagehelper.PageInfo;
import org.springframework.stereotype.Service;

@Service
public class OrderQueryService {

    private final OrderMapper orderMapper;

    // 构造器注入：Mapper 代理是单例，直接注入接口即可
    public OrderQueryService(OrderMapper orderMapper) {
        this.orderMapper = orderMapper;
    }

    // startPage 只作用于紧随其后的第一条查询，中间别插别的查询
    public PageInfo<Order> page(int pageNum, int pageSize) {
        PageHelper.startPage(pageNum, pageSize);
        // 插件在这里把 SQL 改写成带 limit 的语句，并额外发一条 count 查询
        return PageInfo.of(orderMapper.findByStatus("PAID"));
    }
}
```

### application.yml 里的 MyBatis 配置

YAML 里最常改的是 XML 位置、别名包、下划线转驼峰和日志实现。四项都写成 `mybatis.` 前缀，别和旧版 starter 的 `mybatis.configuration` 之外的键混用。

```yaml
mybatis:
  # XML 放在 resources/mapper 下、与接口不同包时必须显式指定，否则启动找不到语句
  mapper-locations: classpath*:mapper/**/*.xml
  # 结果映射里可以直接写实体短类名，省掉重复的全限定名
  type-aliases-package: com.example.order.entity
  configuration:
    # 列名是 snake_case、属性是 camelCase，不开这个一半字段会映射成 null
    map-underscore-to-camel-case: true
    # 开发期想看 SQL 就换 StdOutImpl，上线用 Slf4jImpl 交给日志框架
    log-impl: org.apache.ibatis.logging.slf4j.Slf4jImpl
```

## 底层它是干嘛的

`@MapperScan` 导入 `MapperScannerRegistrar`，它扫描包内接口并为每个接口注册 `MapperFactoryBean`；`getObject` 时用 `SqlSessionTemplate` 创建 JDK 动态代理，`InvocationHandler` 是 `MapperProxy`。每次调用把方法包装成 `MapperMethod`，按命名空间加方法名找到 XML 语句，再交给 `SqlSessionTemplate` 取 `SqlSession`。`DefaultSqlSession` 选 `Executor`，`SimpleExecutor` 依次创建 `StatementHandler`、`ParameterHandler`、`ResultSetHandler`，完成预编译、设参、执行和结果映射。事务交给 Spring 的 `DataSourceTransactionManager`，`SqlSessionTemplate` 把会话绑定到当前线程，所以同一个事务里多次 Mapper 调用共享连接，方法结束才提交并关闭会话。

## 追问与加分点

- **MyBatis 和 JPA 怎么选？** SQL 复杂、要精细调优、团队熟悉 SQL 的选 MyBatis；领域模型稳定、以 CRUD 为主的选 JPA。两者能共存，但要确认 `SqlSessionFactory` 和事务管理器指向同一个 `DataSource`。
- **批量插入怎么做？** 用 `<foreach>` 拼多值 insert，或用 `ExecutorType.BATCH` 的批量会话；一次别拼太多，五百到一千行一批，避免撞包大小上限。
- **二级缓存能用吗？** 默认关闭，开了是命名空间级共享；多实例部署时本地缓存会不一致，除非能接受，否则改用 Redis 做集中缓存。
- **Mapper 接口能重载吗？** 不能。框架用「接口全限定名 + 方法名」定位语句，重载会撞同一个语句 id，运行期抛绑定异常。
- **`association` 和 `collection` 什么时候用？** 一对一、一对多时用嵌套结果映射一次查回，能用 join 拿全就别拆成 N+1，嵌套查询会把循环查库藏在映射里。

## 别踩的坑

- **现象**：接口能注入，一调用就报 `Invalid bound statement (not found)`。**原因**：XML 路径没进 `mapper-locations`，或 `namespace`/`id` 与接口对不上。**修法**：把 XML 放到扫描路径里并核对全限定名和方法名，或改回同包同名。
- **现象**：搜索框输入 `' or 1=1 --` 之后返回了全表。**原因**：用 `${}` 接收用户输入，SQL 文本被直接拼改。**修法**：值一律 `#{}`，结构片段走白名单，并在参数进入 Mapper 前做长度与字符校验。
- **现象**：分页接口越翻越慢，越往后越像全表扫描。**原因**：用了 `RowBounds` 做逻辑分页，数据全量取回内存再截取。**修法**：改成物理分页，`limit` 配独立 count；深页改用游标分页。
- **现象**：Service 里同类内部调用带 `@Transactional` 的方法，异常后数据没回滚。**原因**：自调用绕过代理，事务注解没被解析。**修法**：把事务方法拆到另一个 bean，或注入自身代理，并补一个回滚测试验证。
- **现象**：多参数方法报 `BindingException: Parameter 'id' not found. Available parameters are [arg0, arg1, param1, param2]`。**原因**：Mapper 方法有多个参数却没用 `@Param` 命名，XML 里按业务名取不到。**修法**：给每个参数加 `@Param("id")` 这类命名，或改用单个参数对象/Map 传递，XML 与接口命名保持一致。