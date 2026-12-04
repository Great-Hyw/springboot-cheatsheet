---
id: java-reflection
topic: java-core
title: 反射、注解与动态代理
level: 进阶
readingMinutes: 8
summary: Class 获取、字段方法调用、自定义注解读取与 JDK 动态代理的真实写法。
tags: [反射, 注解, 动态代理, JDK]
sources:
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Class.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/reflect/Proxy.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/annotation/Retention.html
related:
  - java-core/java-basics
  - interview/interview-aop-proxy
  - java/java-classloading
  - java/java-generics-erasure
---

## 一句话答案

反射就是运行时通过 `Class` 对象拿到类的字段、方法和构造器，再跳过编译期检查去读写和调用；`getDeclaredFields` 这类方法能拿到私有成员，但访问前要 `setAccessible(true)`，而 JDK 自身模块没开放时会直接抛 `InaccessibleObjectException`，要靠 `--add-opens` 开口子。注解只是带 `@Retention(RUNTIME)` 的元数据，本身没有行为，必须配反射去读才有意义；动态代理是 `Proxy.newProxyInstance` 加 `InvocationHandler`，在方法调用前后插入逻辑，Spring AOP 在有接口时默认走的就是它。

## 关键点清单

| 知识点 | 关键 API/关键字 | 用途 | 备注 |
| --- | --- | --- | --- |
| 取 Class 对象 | `Class` / `Class.forName` / `Object.getClass` | 类名、实例、全限定名三种入口 | `forName` 会触发类初始化，`.class` 不会 |
| 读成员 | `getDeclaredFields` / `getDeclaredMethods` / `getConstructor` | 拿到字段、方法、公开构造器 | 带 Declared 的包含私有，不带 Declared 只含继承的 public |
| 访问私有 | `setAccessible` / `Field` | 关闭访问检查，读写私有字段 | 模块未开放会抛 `InaccessibleObjectException` |
| 调用方法 | `Method.invoke` / `newInstance` | 反射执行方法和构造对象 | 参数类型和个数必须完全匹配 |
| 异常拆包 | `InvocationTargetException` / `getCause` | 目标方法自己抛的异常被包了一层 | 业务异常在 `getCause` 里，别只打外层 |
| 注解保留 | `@Retention` / `@Target` | 决定注解在哪个阶段可见、能贴在哪 | 默认 CLASS 保留级别，反射读不到 |
| 读取注解 | `getAnnotation` / `isAnnotationPresent` | 运行时拿到注解实例和属性值 | 只对 RUNTIME 保留的注解有效 |
| 动态代理 | `Proxy.newProxyInstance` / `InvocationHandler` | 给接口生成代理，统一加横切逻辑 | 只能代理接口，代理类在运行时生成 |
| 泛型签名 | `ParameterizedType` / `Class` | 读方法返回值上的真实泛型参数 | 擦除后的类型信息仍留在签名里 |
| 模块开放 | `--add-opens` / `--add-exports` | 反射访问 JDK 模块内部包的开关 | 启动参数形式，按模块和包逐个开放 |
| 方法句柄 | `MethodHandle` / `MethodHandles` | 比反射更接近字节码的调用方式 | 适合高频调用点，但 API 更底层 |
| 缓存调用点 | `ConcurrentHashMap` / `Method` | 把解析好的 Method 存起来复用 | 反复查找方法名才是反射慢的大头 |

## 用法与示例

### ① Class 对象的三种拿法，别混用触发时机

拿到 `Class` 是反射的起点，三种写法在语义上有差别：`类名.class` 编译期就确定且不初始化类，`实例.getClass()` 要求对象已经存在，`Class.forName` 用字符串动态加载并且默认会执行静态初始化。框架里按「配置里给类名」的场景基本都用第三种。

```java
import java.util.ArrayList;

// 编译期确定，不会触发 String 的静态初始化，最常用也最安全
Class<String> byName = String.class;

// 已经有实例时直接拿，等价于 byName，适合泛型方法里做类型推断
Class<?> byInstance = "hello".getClass();

// 字符串动态加载，会触发静态初始化，类名写错抛 ClassNotFoundException
Class<?> byForName = Class.forName("java.util.ArrayList");

// 基本类型和数组也各有对应的 Class 对象，int.class 不等于 Integer.class
Class<Integer> primitive = int.class;
Class<?> arrayType = String[].class;
```

### ② 读字段和私有方法：带 Declared 才包含私有成员

`getFields`、`getMethods` 只返回 public 成员且包含继承来的，业务里想遍历自己类里声明的私有字段和私有方法，必须用 `getDeclaredFields`、`getDeclaredMethods`。拿到的成员在使用前还要处理访问权限。

```java
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.Arrays;

class Order {
    private String id;
    private int amount;

    private int total() {
        return amount + 10;
    }
}

Field[] fields = Order.class.getDeclaredFields();
// 私有字段能拿到，但直接 get 会抛 IllegalAccessException
fields[0].setAccessible(true);

Method[] methods = Arrays.stream(Order.class.getDeclaredMethods())
        // 只挑私有的实例方法，过滤掉 static 和 public 的噪音
        .filter(m -> Modifier.isPrivate(m.getModifiers()))
        .toArray(Method[]::new);
```

### ③ setAccessible 和模块边界：JDK 内部包默认不开门

`setAccessible(true)` 只是关掉 Java 语言的访问检查，不等于绕过模块系统。Java 9 之后 `java.base` 里的包默认不对其他模块开放，反射去动 `java.lang.String` 的内部字段会直接抛异常，这时候要么改自己的设计，要么用启动参数显式开放。

```java
import java.lang.reflect.Field;
import java.lang.reflect.InaccessibleObjectException;

Field value = String.class.getDeclaredField("value");
try {
    // 自己业务类的私有字段这样写没问题，JDK 内部类的私有字段会被模块拦下
    value.setAccessible(true);
    System.out.println(value.get("hello"));
} catch (InaccessibleObjectException e) {
    // 不是代码写错，是模块没开放：需要在启动参数里加 --add-opens java.base/java.lang=ALL-UNNAMED
    System.out.println("模块未开放: " + e.getMessage());
}
```

### ④ Method.invoke 与 InvocationTargetException：异常被包了一层

反射调用方法时，目标方法内部抛出的任何异常都会被包装成 `InvocationTargetException`，外层看到的是反射框架的异常而不是业务异常。记日志和做错误码转换时，必须 `getCause()` 取出真实原因，否则排查时会误以为反射本身出错。

```java
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;

class Calculator {
    int divide(int a, int b) {
        return a / b;
    }
}

Method divide = Calculator.class.getDeclaredMethod("divide", int.class, int.class);
divide.setAccessible(true);
try {
    // 参数个数和类型必须和 getDeclaredMethod 里声明的一致
    System.out.println(divide.invoke(new Calculator(), 10, 0));
} catch (InvocationTargetException e) {
    // 真正抛的是 ArithmeticException，被反射包装成了 InvocationTargetException
    Throwable cause = e.getCause();
    System.out.println("业务异常: " + cause.getClass().getSimpleName());
} catch (IllegalAccessException e) {
    // 访问权限没放开时走这里，和业务异常是两回事
    System.out.println("访问被拒绝: " + e.getMessage());
}
```

### ⑤ 自定义注解：RUNTIME 保留 + 反射读取才有意义

注解本身是纯元数据，不加处理器就完全没行为。要让运行时读到，必须用 `@Retention(RetentionPolicy.RUNTIME)`；要限定能贴在哪，用 `@Target` 指明。写完注解，再写一段扫描代码按注解取值，这才是注解真正干活的地方。

```java
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.lang.reflect.Method;

// 不加 @Retention(RUNTIME) 就是默认的 CLASS 级别，反射读出来永远是 null
@Retention(RetentionPolicy.RUNTIME)
// 限定只能贴在方法上，编译期就能拦掉乱贴的情况
@Target(ElementType.METHOD)
@interface Route {
    String value();
}

class UserController {
    @Route("/users")
    String list() {
        return "ok";
    }
}

for (Method m : UserController.class.getDeclaredMethods()) {
    // 只对有注解的方法做映射注册，没有注解的直接跳过
    if (m.isAnnotationPresent(Route.class)) {
        Route route = m.getAnnotation(Route.class);
        System.out.println(route.value() + " -> " + m.getName());
    }
}
```

### ⑥ 动态代理：Proxy.newProxyInstance + InvocationHandler

动态代理给接口在运行时生成一个实现类，所有方法调用都会走到 `InvocationHandler.invoke`，在这里做日志、权限、事务这类横切逻辑，再通过 `Method.invoke` 调真正的目标对象。JDK 代理只能基于接口，没有接口时 Spring 会退回 CGLIB 生成子类。

```java
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;

interface PayService {
    String pay(String orderId);
}

class PayServiceImpl implements PayService {
    public String pay(String orderId) {
        return "paid-" + orderId;
    }
}

PayService target = new PayServiceImpl();
PayService proxy = (PayService) Proxy.newProxyInstance(
        PayService.class.getClassLoader(),
        // 只能传接口数组，传实现类会抛 IllegalArgumentException
        new Class<?>[] {PayService.class},
        // 每次调用都先经过这里，target 是真正干活的实现
        (InvocationHandler) (p, method, args) -> {
            System.out.println("before " + method.getName());
            Object result = method.invoke(target, args);
            System.out.println("after " + method.getName());
            return result;
        });
System.out.println(proxy.pay("A100"));
```

### ⑦ 反射慢就缓存 Method：别在循环里反复查找

反射调用的开销分两段：按名字查找 Method 对象要遍历方法表，真正 invoke 还要做参数包装和访问检查。后者可以用 `setAccessible` 减掉一部分，前者靠缓存解决——把方法名到 Method 的映射放进 `ConcurrentHashMap`，只在第一次查找。

```java
import java.lang.reflect.Method;
import java.util.concurrent.ConcurrentHashMap;

ConcurrentHashMap<String, Method> methodCache = new ConcurrentHashMap<>();

Method resolve(Class<?> type, String name, Class<?>... parameterTypes) {
    // key 里带上方法名和参数类型，重载方法才不会互相覆盖
    String key = type.getName() + "#" + name + java.util.Arrays.toString(parameterTypes);
    return methodCache.computeIfAbsent(key, k -> {
        try {
            Method m = type.getDeclaredMethod(name, parameterTypes);
            // 访问检查只做一次，后续每次 invoke 都省掉这段开销
            m.setAccessible(true);
            return m;
        } catch (NoSuchMethodException e) {
            // 查不到就换成运行时异常，别让调用方猜反射失败的原因
            throw new IllegalStateException("方法不存在: " + key, e);
        }
    });
}
```

## 底层它是干嘛的

反射的信息来自每个类对应的 `Class` 对象，它由类加载器在加载阶段从 class 文件的常量池和方法表里解析出来，`getDeclaredFields` 这类方法读的就是这份运行时元数据。`setAccessible` 改的是成员对象上的访问检查开关，逻辑上绕过 Java 语言的 private 检查，但模块系统会在更上层再挡一次，未开放包的访问请求直接抛异常。`Method.invoke` 做三件事：把参数装箱成对象数组、按声明顺序准备调用、把目标方法的异常统一包成 `InvocationTargetException`，所以它比直接调用慢。注解在 class 文件里以属性表的形式存在，是否保留到运行时就由 `@Retention` 决定。动态代理则是在运行时用 `ProxyGenerator` 生成一个实现目标接口的 class 文件字节码并加载，所有方法转发给同一个 `InvocationHandler`。反射的性能损耗集中在「按名字解析成员」和「参数包装」两处，缓存前者、减少后者就是全部优化空间。

## 追问与加分点

- **`Class.forName` 和 `类名.class` 有什么区别？** `forName` 走字符串加载并触发静态初始化，可能抛 `ClassNotFoundException`；`.class` 编译期就绑定且不初始化类，是编译期安全的首选。
- **`getDeclaredFields` 和 `getFields` 到底差在哪？** 前者返回本类声明的全部字段（含私有），后者只返回 public 字段且包含继承来的；读框架配置类时用错就会漏掉私有字段。
- **Java 17 下反射改 JDK 内部字段为什么报错？** 模块系统默认不开放 `java.base` 等模块的内部包，异常是 `InaccessibleObjectException`，要用 `--add-opens` 按包开放，而不是继续调 `setAccessible`。
- **动态代理和 CGLIB 怎么选？** JDK 代理要求目标实现接口，生成的是兄弟类；CGLIB 生成子类、不需要接口但不能代理 final 类。Spring AOP 有接口时默认用 JDK 代理，也可以强制指定。
- **反射真的会拖慢性能吗？** 单次调用比直接调用慢一个量级，但业务里通常不是瓶颈；真正要小心的是在循环或热点路径里反复 `getDeclaredMethod` 查找。
- **注解为什么有时候读不到？** 忘了 `@Retention(RetentionPolicy.RUNTIME)`，默认的 CLASS 级别在运行时已被丢弃；或者注解贴错了目标位置。

## 别踩的坑

- 现象：反射读注解一直返回 null，代码逻辑也没报错。原因：自定义注解没写 `@Retention(RUNTIME)`，默认是 CLASS 保留级别，运行期已被丢弃。修法：给注解补上 `@Retention(RetentionPolicy.RUNTIME)` 和必要的 `@Target`。
- 现象：反射调用方法时只看到 `InvocationTargetException`，日志里没有业务异常堆栈。原因：目标方法自己的异常被反射包装了一层，外层打印不到真实原因。修法：catch 后立刻 `getCause()`，按业务异常处理并记录 cause 的堆栈。
- 现象：`setAccessible(true)` 在操作 JDK 类时抛 `InaccessibleObjectException`。原因：Java 9+ 的模块系统默认不对外开放内部包，访问检查开关绕不过模块边界。修法：用 `--add-opens java.base/java.lang=ALL-UNNAMED` 显式开放，或改用公开 API 避免反射内部字段。
- 现象：高频接口用了反射后 CPU 和延迟明显变高。原因：每次调用都重新 `getDeclaredMethod` 查方法，还在循环里做参数包装。修法：把 Method 缓存到 `ConcurrentHashMap`，`setAccessible` 只执行一次，热点路径优先考虑方法句柄或直接调用。
- 现象：同一条反射调用，传基本类型参数时抛 `IllegalArgumentException`。原因：`getDeclaredMethod` 声明的是 `int.class`，而 invoke 传的是装箱后的 `Integer`，或者把 `double` 传给了 `float` 参数。修法：参数类型数组和实参严格对齐，必要时先做显式转换。