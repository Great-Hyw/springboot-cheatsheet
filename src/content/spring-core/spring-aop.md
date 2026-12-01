---
id: spring-aop
topic: spring-core
title: Spring AOP：代理、切点与自调用失效
level: 进阶
readingMinutes: 9
summary: 讲清 Spring AOP 靠代理实现、JDK 与 CGLIB 的选择条件、切点表达式里 this 和 target 的区别，以及自调用为什么绕过增强。
tags: [Spring AOP, JDK 代理, CGLIB, 自调用]
sources:
  - https://docs.spring.io/spring-framework/reference/core/aop/proxying.html
  - https://docs.spring.io/spring-framework/reference/core/aop/ataspectj/pointcuts.html
  - https://docs.spring.io/spring-boot/3.5/reference/features/aop.html
related:
  - project/project-service
  - interview/interview-aop-proxy
  - spring-core/spring-transaction
---

## 一句话答案

Spring AOP 是运行期代理增强：容器给命中的 Bean 生成一个代理对象，调用先经过代理里的拦截器链，再进入目标方法。目标类实现接口时默认用 JDK 动态代理，没有接口时用 CGLIB；Spring Boot 的自动配置默认改成 CGLIB。它只能拦截「经过代理」的调用，所以同类内部用 this 调用不生效，这不是 bug，而是代理模型的边界。

## 展开讲

本文引用的 Spring Framework 参考文档为 latest 页面，语义已按 Framework 6.2 基线核对。

### 1. 从注解到代理的四步

1. **开启 AOP**：`@EnableAspectJAutoProxy` 通过 `AspectJAutoProxyRegistrar` 往容器注册 `AnnotationAwareAspectJAutoProxyCreator`，它本身是一个 `SmartInstantiationAwareBeanPostProcessor`，也是 `BeanPostProcessor`。
2. **收集切面**：容器创建任何 Bean 之后，后置处理阶段 `AbstractAutoProxyCreator#postProcessAfterInitialization` 调用 `wrapIfNecessary`，从容器里找出所有 `@Aspect` Bean，解析出 Advisor（切点 + 通知）。
3. **生成代理**：`getAdvicesAndAdvisorsForBean` 用切点匹配目标类的方法，命中就交给 `DefaultAopProxyFactory` 决定用 `JdkDynamicAopProxy` 还是 `ObjenesisCglibAopProxy`，代理对象替换原对象放进容器。
4. **调用拦截**：调用进入代理后，JDK 代理走 `InvocationHandler#invoke`，CGLIB 代理走方法拦截器，两者最终都构造 `ReflectiveMethodInvocation`，按 `@Order` 排好的拦截器链依次 `proceed()`，最后反射调用目标方法。

所以容器里拿到的 Bean 其实是代理，真正的方法在 target 上；`@Transactional`、`@Cacheable`、`@Async` 本质都是「在某个拦截器里做增强」，跟 AOP 共用同一套代理机制（事务细节见 `spring-transaction`）。

### 2. 代理怎么选

官方文档给的条件是：目标对象至少实现一个接口，并且被代理的是它的所有接口时，用 JDK 动态代理；没有接口时用 CGLIB。`proxy-target-class=true`（Boot 里是 `spring.aop.proxy-target-class`）可以强制 CGLIB。Spring Boot 文档明确说，默认自动配置成 CGLIB 代理。CGLIB 通过生成子类来代理，因此 final 类、final 方法没法增强，private 方法也进不去；JDK 代理只能拦截接口里声明的方法。

下面这段纯 Java 用 JDK 动态代理演示拦截链，能直接看到「代理对象、拦截器、目标方法」的关系：

```java
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;

public class JdkProxyDemo {
    interface OrderService {
        void create(String id);

        void cancel(String id);
    }

    static class OrderServiceImpl implements OrderService {
        public void create(String id) {
            System.out.println("create order " + id);
        }

        public void cancel(String id) {
            System.out.println("cancel order " + id);
        }
    }

    public static void main(String[] args) {
        OrderService target = new OrderServiceImpl();
        InvocationHandler handler = (p, method, methodArgs) -> {
            if (method.getName().equals("create")) {
                System.out.println("[before] check permission");
            }
            return method.invoke(target, methodArgs);
        };
        OrderService proxy = (OrderService) Proxy.newProxyInstance(
                OrderService.class.getClassLoader(),
                new Class<?>[]{OrderService.class},
                handler);
        proxy.create("A-1");
        proxy.cancel("A-1");
        System.out.println("proxy class = " + proxy.getClass().getName());
        System.out.println("is proxy = " + Proxy.isProxyClass(proxy.getClass()));
    }
}
```

### 3. 自调用为什么失效

文档说得很直接：代理只拦截从外部经过代理的调用，目标对象内部用 this 调自己的另一个方法，走的是真实对象，不经过代理。所以 `@Transactional`、`@Cacheable`、`@Async` 这些基于代理的增强会一起失效。这是「基于代理的 AOP」的固有边界，真有需要就换 AspectJ 做编译期或加载期织入。

值得注意的是，AOP 只负责「方法调用经过代理」，它和 Web 层的 Filter、HandlerInterceptor 不是一层：Filter 在 Servlet 容器里，Interceptor 在 DispatcherServlet 内，它们不依赖 Bean 代理，所以自调用不会让它们失效，但也拦不到 Service 内部调用。

### 4. this 和 target 的区别

切点里 `this(...)` 匹配的是代理对象（Bean 引用）的类型，`target(...)` 匹配的是代理背后目标对象的类型，Spring AOP 在运行时能区分两者。接口代理场景下，想匹配实现类就用 target 更稳。但要注意，它们只决定「方法是否命中切点」，不能突破自调用的限制。

### 5. @Around 怎么用

它最灵活，但必须自己调 `proceed()`：不调就等于把目标方法吞了；目标方法抛出的异常要原样往外抛，`@AfterThrowing` 才会触发。多个切面叠加时用 `@Order` 或实现 Ordered 控制顺序；记录耗时、统一日志、权限校验这类横切逻辑在项目里通常落在 service 层（落点见 `project/project-service`）。

## 追问与加分点

- **JDK 代理为什么只能代理接口**：生成的代理类实现同样的接口，方法调用全部转到 InvocationHandler，没有接口就没有可以实现的类型。
- **CGLIB 怎么绕过无参构造**：生成子类本来需要调父类构造器，Spring 4.0 之后用 Objenesis 绕过这个限制，但 final 类仍然不能被代理。
- **代理对象和增强顺序**：多个通知叠加时先按 `Ordered`/`@Order` 排序，进入时顺序执行、返回时逆序退出；`@Around` 的 `proceed()` 前后就是这条链的位置。
- **切面 Bean 会不会被自己增强**：不会，避免无限递归，别在这个点上纠结。
- **AOP 和 AspectJ 的差别**：AspectJ 织入能拦构造器、字段访问和自调用，代价是多一个编译或加载期步骤；Spring AOP 只做方法级，而且只拦截经过代理的调用。
- **为什么接口注入和实现类注入结果不同**：JDK 代理只实现接口，若按实现类注入会因类型不匹配失败或拿到 CGLIB 代理，这取决于代理方式和 `proxyTargetClass` 配置。

## 别踩的坑

- **同类自调用不生效**：现象是方法加了 `@Transactional`/`@Cacheable` 却毫无效果；原因是 this 调用绕过代理；修法是把该方法拆到另一个 Bean、注入自身代理，或改用 AspectJ 织入。
- **private/final 方法加注解无效**：现象是注解完全不触发；原因是 JDK 代理拦不到私有方法、CGLIB 不能覆写 final 方法；修法是改成 public 且非 final，或换到接口上声明。
- **强转代理对象抛 ClassCastException**：现象是 `(OrderServiceImpl) context.getBean(...)` 失败；原因是 JDK 代理只实现接口、不是实现类；修法是按接口注入，或设置 `proxy-target-class=true`。
- **切点写太宽**：现象是启动变慢、基础设施 Bean 也被代理、事务意外生效；原因是 `execution(* com.example..*(..))` 命中了非业务类；修法是把切点收窄到 service 包并加注解限定。
- **@Around 吞异常**：现象是业务报错了但调用方毫无感知、`@AfterThrowing` 也不触发；原因是不调 `proceed()` 或捕获后不重新抛出；修法是确保 `proceed()` 被调用且异常原样抛出。