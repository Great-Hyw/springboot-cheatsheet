---
id: spring-aop
topic: spring-core
title: Spring AOP：代理、切点与自调用失效
level: 进阶
readingMinutes: 8
summary: 讲清 Spring AOP 靠代理实现、JDK 与 CGLIB 的选择条件、切点表达式里 this 和 target 的区别，以及自调用为什么绕过增强。
tags: [Spring AOP, JDK 代理, CGLIB, 自调用]
sources:
  - https://docs.spring.io/spring-framework/reference/core/aop/proxying.html
  - https://docs.spring.io/spring-framework/reference/core/aop/ataspectj/pointcuts.html
  - https://docs.spring.io/spring-boot/3.5/reference/features/aop.html
---

## 一句话答案

Spring AOP 是运行期代理增强：容器给命中的 Bean 生成一个代理对象，调用先经过代理里的拦截器链，再进入目标方法。目标类实现接口时默认用 JDK 动态代理，没有接口时用 CGLIB；Spring Boot 的自动配置默认改成 CGLIB。它只能拦截「经过代理」的调用，所以同类内部用 this 调用不生效，这不是 bug，而是代理模型的边界。

## 展开讲

本文引用的 Spring Framework 参考文档为 latest 页面，语义已按 Framework 6.2 基线核对。

**它是什么。** 用 `@Aspect` 定义切面，`@Pointcut` 定义在哪切，`@Before`、`@After`、`@Around` 定义切面做什么。容器启动时由 BeanPostProcessor（`AbstractAutoProxyCreator` 这一类）检查每个 Bean 是否命中切点，命中就生成代理放进容器。所以容器里拿到的 Bean 其实是代理，真正的方法在 target 上。

**代理怎么选。** 官方文档给的条件是：目标对象至少实现一个接口，并且被代理的是它的所有接口时，用 JDK 动态代理；没有接口时用 CGLIB。`proxy-target-class=true`（Boot 里是 `spring.aop.proxy-target-class`）可以强制 CGLIB。Spring Boot 文档明确说，默认自动配置成 CGLIB 代理。CGLIB 通过生成子类来代理，因此 final 类、final 方法没法增强，private 方法也进不去；JDK 代理只能拦截接口里声明的方法。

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

**自调用为什么失效。** 文档说得很直接：代理只拦截从外部经过代理的调用，目标对象内部用 this 调自己的另一个方法，走的是真实对象，不经过代理。所以 `@Transactional`、`@Cacheable`、`@Async` 这些基于代理的增强会一起失效。这是「基于代理的 AOP」的固有边界，真有需要就换 AspectJ 做编译期或加载期织入。

**this 和 target 的区别。** 切点里 `this(...)` 匹配的是代理对象（Bean 引用）的类型，`target(...)` 匹配的是代理背后目标对象的类型，Spring AOP 在运行时能区分两者。接口代理场景下，想匹配实现类就用 target 更稳。但要注意，它们只决定「方法是否命中切点」，不能突破自调用的限制。

**@Around 怎么用。** 它最灵活，但必须自己调 `proceed()`：不调就等于把目标方法吞了；目标方法抛出的异常要原样往外抛，`@AfterThrowing` 才会触发。多个切面叠加时用 `@Order` 或实现 Ordered 控制顺序。

## 追问与加分点

- **JDK 代理为什么只能代理接口**：生成的代理类实现同样的接口，方法调用全部转到 InvocationHandler，没有接口就没有可以实现的类型。
- **CGLIB 怎么绕过无参构造**：生成子类本来需要调父类构造器，Spring 4.0 之后用 Objenesis 绕过这个限制，但 final 类仍然不能被代理。
- **切面 Bean 会不会被自己增强**：不会，避免无限递归，别在这个点上纠结。
- **编译期织入和运行期代理的差别**：AspectJ 织入能拦构造器、字段访问和自调用，代价是多一个编译步骤；Spring AOP 只做方法级，而且只拦截经过代理的调用。

## 别踩的坑

- 自调用、private 方法、final 方法、同类内部调用，这几种都会绕过代理，别怀疑配置写错了。
- 注入的是接口类型还是实现类，会影响代理方式；如果代码把代理强转成实现类，可能直接抛 ClassCastException。
- `@Around` 不调 proceed，或者把异常捕获后不往外抛，业务错误会被悄悄吞掉。
- 切点写太宽，比如 `execution(* com.example..*(..))`，会把基础设施 Bean 也一起代理，启动变慢，事务和缓存还可能意外生效。
- 切面自身依赖复杂时，会放大初始化顺序和循环依赖问题，最后表现成启动失败。