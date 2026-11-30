# Java 面经 14 篇独立事实核查报告

- 核查对象：`src/data/topics-java-a.json`（7 篇）+ `src/data/topics-java-b.json`（7 篇），共 14 篇
- 核查基线：Java SE 17；JLS se17、JVMS se17、Java SE 17 API Javadoc、openjdk.org JEP
- 核查方式：逐篇读全文，逐条比对官方原文；37 个 source 全部实抓并检查锚点；运行项目校验/编译脚本；做跨块与重复抽查
- 报告边界：本报告只写 `docs/JAVA-QA-REPORT.md`，未改数据、未改代码、未 commit

## 结论

**需修 5 项（P1 1 项 / P2 4 项），另有 12 项 P3 建议。** 修完 P1、P2 后可复检通过；P3 不阻塞发布，但建议同批改掉，避免继续传播半准确的表述。

结构、链接、代码三项整体健康：14 篇均为 4 个固定 `##` 小节、均含可编译 `java` 围栏；37/37 个 source URL 返回 200 且锚点存在；`check-java-draft.mjs` 编译 14/14 通过。

## 核查范围与验证命令

### 范围

`java-overload-override`、`java-equals-hashcode`、`java-string-pool`、`java-generics-erasure`、`java-arraylist-linkedlist`、`java-hashmap`、`java-concurrenthashmap`、`java-threadpool`、`java-synchronized-volatile`、`java-cas-aqs`、`java-threadlocal`、`java-jvm-memory`、`java-classloading`、`java-jvm-gc`。

### 命令与结果

```text
node scripts/validate-topics.mjs
→ Java 面经（Java SE 核心）：14 篇 → topics-java-a.json + topics-java-b.json
→ ✅ 校验通过：0 个错误

node scripts/check-java-draft.mjs
→ javac：javac 25.0.2
→ 文章 14 篇，java 围栏 14 段，编译通过 14 段
→ ✅ 全部通过
```

补充核查：

- **链接**：37 个唯一 source URL 全部 `curl` 实抓，**37/37 HTTP 200**；逐个检查 `#jls-…` / `#jvms-…` / Javadoc 锚点，**37/37 锚点存在**，无失效、无跳到错误小节。
- **结构**：14/14 恰好 4 个 `##`，顺序均为「一句话答案 / 展开讲 / 追问与加分点 / 别踩的坑」；每篇 1 段 `java` 围栏；sources 2–3 条；正文汉字 749–1091（均在 600–1400）；summary 30–50 汉字（≤60，≥8）；tags 3–4 个（2–5 内）；无「某公司真题 / 大厂原题 / 内部面经 / 必考题 / 全网最全」话术。
- **跨块污染**：`grep -E "@SpringBootApplication|@Autowired|@Transactional|spring-boot-starter|SpringApplication\.run|org\.springframework"` 扫两个 java JSON，**0 命中**。
- **与 `topics-interview.json` 重复**：去掉代码围栏和标题后按中文 20 字窗口比对，**0 段重复**；原始 JSON 的 20 字窗口只命中围栏、`## 追问与加分点`、`private final`、`System.out` 等模板文本，没有整段搬运。
- **代码抽查**：14 段围栏除编译通过外，逐段看逻辑与注释；仅发现 P3 级表述问题（见下），未发现代码本身会输出错误结果或误导结论的情况。
- **站点集成**：`src/data/topics.js` 已注册 `id='java'`、`group='career'`，篇数由数据推导为 14；`TopicsView.vue`、`TopicListView.vue`、`HomeView.vue`、`AboutView.vue`、`index.html`、`README.md` 主体均已是「六块」口径。残留一处 P3，见 P3-12。

---

## 问题清单

### P1（事实错误，必须修）

#### P1-1 `java-equals-hashcode`：只重写 equals 的后果写反

- **原文**（第 59 行）：
  > 只重写 equals 不重写 hashCode 会怎样：HashSet 里加不进“重复”元素、HashMap 用相等的键 get 不到，因为两次的桶位置不同。
- **问题**：因果写反。两个逻辑相等但 `hashCode` 不同的对象会被分到**不同桶**；HashSet 的 `add` 只在同一桶内用 `equals` 比较，因此第二次 `add` 会成功，表现为**去重失效、Set 里出现重复元素**，而不是「加不进」。文章第 9 行自己写的是「Set 里出现重复」，与第 59 行自相矛盾。`HashMap` 用相等键 `get` 不到这半句成立，但把它和「加不进」并列，结论就错了。
- **官方依据**：
  - `Object.hashCode` Javadoc：*"If two objects are equal according to the equals(Object) method, then calling the hashCode method on each of the two objects must produce the same integer result."* — <https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Object.html>
  - `HashSet` Javadoc：集合语义要求不存在 `e1.equals(e2)` 的两个元素；不同桶不会触发桶间 `equals`。 — <https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/HashSet.html>
- **修复建议**：改为「只重写 equals 不重写 hashCode：HashSet 的去重会失效，逻辑相等的元素会被当成不同元素加进去，Set 出现重复；HashMap 用相等的键 get 不到。根因是 hashCode 不同，两个对象落在不同桶，容器不会在桶间做 equals。」并统一第 9 行与第 59 行。

### P2（不准确、表述越界，建议修）

#### P2-1 `java-generics-erasure`：把「同擦除」误称为 override-equivalent

- **原文**（第 13 行）：
  > `void f(List<String>)` 和 `void f(List<Integer>)` 擦除后签名相同，属于 override-equivalent，不能共存（JLS §8.4.2）。
- **问题**：结论「不能共存」对，术语和引证错。JLS §8.4.2 的 override-equivalent 指**签名相同或互为 subsignature**；这两个方法签名不同，也不互为 subsignature，因此**不是** override-equivalent。按 JLS §8.4.9，它们属于同名的重载方法；不能共存的原因是 JLS §8.4.8.3：同名、不互为 subsignature、且擦除后相同，编译报错（官方例子 8.4.8.3-4 即 *"A class cannot have two member methods with the same name and type erasure"*）。
- **官方依据**：
  - JLS §8.4.2（方法签名、subsignature、override-equivalent）：<https://docs.oracle.com/javase/specs/jls/se17/html/jls-8.html#jls-8.4.2>
  - JLS §8.4.8.3（同名同擦除的编译错误）：<https://docs.oracle.com/javase/specs/jls/se17/html/jls-8.html#jls-8.4.8.3>
  - JLS §8.4.9（重载定义）：<https://docs.oracle.com/javase/specs/jls/se17/html/jls-8.html#jls-8.4.9>
- **修复建议**：改为「`void f(List<String>)` 和 `void f(List<Integer>)` 擦除后签名相同（same erasure），即使它们不是 override-equivalent，也不能共存（JLS §8.4.8.3）；按 §8.4.9 它们属于重载」。

#### P2-2 `java-concurrenthashmap`：把「桶级互斥」写进 Javadoc 承诺

- **原文**（第 3 行）：
  > ConcurrentHashMap 的承诺是：读操作不加锁，能读到最近一次已完成写入；写操作只对发生冲突的位置互斥，不存在锁住整表、阻止所有访问的机制……
- **问题**：「写操作只对发生冲突的位置互斥」是 JDK 8+ 的桶级锁实现，不是 Javadoc 承诺。Javadoc 只承诺「high expected concurrency for updates」「retrieval operations do not entail locking」「不存在阻止所有访问的整表锁」。文章第 9 行其实已正确标注「具体的锁粒度……是 JDK 实现」，但「一句话答案」和段末「答题讲清……写只锁冲突位置」又把实现抬成了契约，前后不一致。
- **官方依据**：`ConcurrentHashMap` Javadoc（Java SE 17）：*"supports full concurrency of retrievals and high expected concurrency for updates"*、*"retrieval operations do not entail locking"*、*"there is not any support for locking the entire table in a way that prevents all access"*。 — <https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html>
- **修复建议**：「一句话答案」只保留 Javadoc 的三项承诺（读一般不加锁、弱一致迭代不抛 CME、不允许 null）和「高并发更新」；把「写只锁冲突桶」移到实现段，并明确标注「JDK 8+ 实现细节，不是 API 契约」。

#### P2-3 `java-synchronized-volatile`：volatile 的可见性范围被说小了

- **原文**（第 9 行）：
  > 注意它只约束「这一个变量的读写顺序和可见性」，两个 volatile 变量之间、volatile 与普通变量之间都没有额外的原子性。
- **问题**：「没有额外的原子性」是对的；「只约束这一个变量的读写顺序和可见性」不准确。JLS §17.4.5 规定 volatile 写 happens-before 后续对该字段的读，且 happens-before 具有传递性；因此 volatile 写之前的普通写，对读到该 volatile 值的线程是可见的。文章自己后面的双重检查锁定（DCL）条目正是依赖这条传递可见性，前后矛盾。这里要区分的是「不提供复合操作/跨字段的原子性」，不是「只影响这一个变量」。
- **官方依据**：
  - JLS §17.4.5：*"A write to a volatile field (§8.3.1.4) happens-before every subsequent read of that field."* 以及 happens-before 的传递性。 — <https://docs.oracle.com/javase/specs/jls/se17/html/jls-17.html#jls-17.4.5>
  - JLS §8.3.1.4 只规定 volatile 字段的一致值语义与「不能同时是 final」，并未写「每次访问都按程序顺序发生」；该句是 JMM 的额外表述，建议不要挂在 §8.3.1.4 名下。 — <https://docs.oracle.com/javase/specs/jls/se17/html/jls-8.html#jls-8.3.1.4>
- **修复建议**：改为「volatile 保证该字段读写的可见性，并通过 happens-before 的传递性，让写之前的普通写对读到该值的线程可见；它不提供 `i++` 这类复合操作的原子性，也不建立跨字段的不变式。DCL 里 `instance` 必须 volatile，正是靠这条传递可见性。」

#### P2-4 `java-jvm-memory`：interned String 移入 Java 堆的版本写错

- **原文**（第 19、43 行）：
  > JEP 122 说明 JDK 8 起 HotSpot 移除永久代，类元数据移到本地内存，interned Strings 和类静态变量移到 Java 堆。
  > 说字符串常量池在方法区：JDK 8 起 interned String 移到 Java 堆，JEP 122 写得很清楚。
- **问题**：把 interned String 的搬家归到 JDK 8，版本不对。官方 JDK 7 增强说明（RFE 6962931）明确：*"In JDK 7, interned strings are no longer allocated in the permanent generation of the Java heap, but are instead allocated in the main part of the Java heap"*。也就是说 JDK 7 已完成；JDK 8 的 JEP 122 是移除永久代、把类元数据移到本地内存，并把剩余的类静态变量等分流到 Java 堆。JEP 122 的 Description 是计划性描述（"will … move interned Strings and class statics to the Java heap"），不能据此把既成事实改写成「JDK 8 起」。
- **官方依据**：
  - JDK 7 enhancements（RFE 6962931）：<https://docs.oracle.com/javase/7/docs/technotes/guides/vm/enhancements-7.html>
  - JEP 122（Release 8，移除永久代）：<https://openjdk.org/jeps/122>
- **修复建议**：改为「JDK 7 起 interned String 已在 Java 堆；JDK 8 移除永久代后，类元数据进本地内存（元空间），类静态变量进 Java 堆。不要把 interned String 的搬家算到 JDK 8。」若作者坚持 JEP 122 的措辞，可加「JEP 122 对 interned String 是计划性描述，实际 JDK 7 已先行完成」作注。

### P3（文案、覆盖与补充建议）

#### P3-1 `java-equals-hashcode`：两条无 source 的扩展断言

- **原文**：「JDK 16 起 record 会自动生成符合契约的 equals/hashCode」「Integer 只对一部分值做缓存」。
- **问题**：两句都成立，但都不在该篇 2 条 sources（JLS §15.21.3、Object Javadoc）里，属于无出处扩展；task 要求区分「有官方依据」与「经验补充」。
- **依据/修复**：record 见 JEP 395（<https://openjdk.org/jeps/395>）；Integer 缓存见 `Integer` Javadoc（<https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Integer.html>）。建议补 source，或加「扩展：」前缀说明非本篇来源。

#### P3-2 `java-string-pool`：「都返回新的 String 对象」过于绝对

- **原文**：「所有看似修改的方法（substring、concat、replace 等）都返回新的 String 对象。」
- **问题**：不可变性只意味着不修改原对象，不承诺每次新建。JDK 17 的 `substring(0)`、`concat("")`、无命中 `replace` 等空操作会返回 `this`（实现行为）；String Javadoc 只描述返回值，未承诺一定新建。用 JDK 实测：`s.substring(0)==s`、`s.concat("")==s`、`s.replace('x','y')==s` 均为 true。
- **修复建议**：改为「这些方法返回（可能是新的）String 对象，原对象不变；是否复用 `this` 取决于实现，不要依赖对象身份」。

#### P3-3 `java-string-pool`：未点出 Java 17 的 invokedynamic 拼接

- **原文**：「编译器对简单拼接可能做优化，但不要依赖它来救循环。」
- **问题**：方向对，但没落到 Java 17 的编译产物。`javac --release 17` 会把 `"x" + a + b` 编译成 `invokedynamic makeConcatWithConstants`（StringConcatFactory，JEP 280），不是 `StringBuilder`。这是该篇最容易被追问的加分点。
- **依据**：JEP 280 — <https://openjdk.org/jeps/280>；`StringConcatFactory` Javadoc — <https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/invoke/StringConcatFactory.html>
- **修复建议**：补一句「Java 9+/17 的 javac 把 `+` 编译为 invokedynamic/StringConcatFactory，不再固定生成 StringBuilder；但循环里仍应显式用 StringBuilder，避免每轮创建新对象」。

#### P3-4 `java-arraylist-linkedlist`：fail-fast 说成了保证

- **原文**：「用 for-each 遍历时结构性修改会抛 ConcurrentModificationException。」
- **问题**：Javadoc 明确 fail-fast 是 best-effort、不能保证：*"the fail-fast behavior of an iterator cannot be guaranteed … throw ConcurrentModificationException on a best-effort basis"*。单线程结构性修改通常能触发，但措辞不应写成绝对保证。
- **依据**：`ArrayList` Javadoc — <https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/ArrayList.html>
- **修复建议**：改为「单线程结构性修改通常快速失败抛 CME，但 fail-fast 只是 best-effort，不保证；遍历中删除用 Iterator.remove」。

#### P3-5 `java-threadpool`：工厂方法覆盖不全

- **原文**：只展开 `newFixedThreadPool`（无界队列）与 `newCachedThreadPool`（60 秒回收）。
- **问题**：没有 factual error；但任务点名的 `newScheduledThreadPool`（以及 `newSingleThreadExecutor`）未出现，Executors 工厂这一问的覆盖面偏窄。
- **依据**：`Executors` Javadoc — <https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/Executors.html>
- **修复建议**：补一行「newScheduledThreadPool 返回可延迟/周期调度的池；newSingleThreadExecutor 单 worker + 无界队列」，并继续用 Javadoc 原文描述队列性质。

#### P3-6 `java-cas-aqs`：「子类只定义 tryAcquire、tryRelease」不完整

- **原文**：「子类只定义 tryAcquire、tryRelease 等几个钩子。」
- **问题**：AQS 同时支持独占与共享模式；共享模式子类要实现 `tryAcquireShared`/`tryReleaseShared`。文章别处已说 AQS 支持共享，这句「只定义」容易让读者以为只有独占两个钩子。
- **依据**：`AbstractQueuedSynchronizer` Javadoc — <https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/locks/AbstractQueuedSynchronizer.html>
- **修复建议**：改为「独占模式实现 tryAcquire/tryRelease，共享模式实现 tryAcquireShared/tryReleaseShared；此外还有 tryAcquireNanos 等可选钩子」。

#### P3-7 `java-threadlocal`：未提弱引用 key，泄漏机制少了一层

- **原文**：「JDK 让每个线程维护一张线程本地表，以 ThreadLocal 实例为键」「把 ThreadLocal 变量置 null 并不能断链」。
- **问题**：结论「remove 才是可靠断链」成立，Javadoc 也只承诺「线程活着且 ThreadLocal 实例可访问时持有隐式引用；线程结束后副本可回收」，并未承诺弱引用。但 JDK 实现的 `ThreadLocalMap.Entry` 的 key 是 `WeakReference<ThreadLocal<?>>`（实现细节），这解释了为什么把 ThreadLocal 强引用置 null 后 key 可被回收、entry 变 stale，而 value 仍可能滞留到下一次清理。文章完全不提这层，读者会以为「置 null 完全无用」，与实现不完全一致。
- **依据**：`ThreadLocal` Javadoc（生命周期承诺） — <https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/ThreadLocal.html>；弱引用 key 属 OpenJDK 实现细节，以 JDK 17 源码为准，不是 Javadoc 承诺。
- **修复建议**：补一句「实现上 Entry 的 key 是弱引用，所以 ThreadLocal 实例本身可被回收、留下 stale entry；但 value 仍被表强引用，直到 get/set/remove 触发清理。Javadoc 不承诺清理时机，所以 remove() 仍是线程池场景的可靠做法。」（弱引用细节建议标注「实现细节」，不要写成规范。）

#### P3-8 `java-jvm-memory`：本地方法栈「有些实现直接用虚拟机栈」无出处

- **原文**：「本地方法栈：支持 native 方法执行，规范说它是可选的，有些实现直接用虚拟机栈。」
- **问题**：JVMS §2.5.6 只说：实现可以用传统 C 栈支持 native 方法；不能加载 native 方法且不依赖传统栈的实现，**可以不提供**本地方法栈。它没有说「直接用虚拟机栈」。HotSpot 实际用 C/native 栈；这句属于无出处的实现猜测。
- **依据**：JVMS §2.5.6 — <https://docs.oracle.com/javase/specs/jvms/se17/html/jvms-2.html#jvms-2.5.6>
- **修复建议**：改为「规范允许不提供本地方法栈；HotSpot 用 C 栈支持 native 方法（实现细节）」，或直接删掉后半句。

#### P3-9 `java-classloading`：初始化触发条件漏了「常量变量」例外

- **原文**：「触发条件包括 new、访问或修改静态字段、调用静态方法、反射、初始化子类、作为启动类等。」
- **问题**：JVMS §5.5 的触发条件本身列得对，但 JLS §12.4.1 还有一条经典例外：对**常量变量**（final 基本类型/String 编译期常量）的引用不触发初始化，因为编译期已内联。文章没提，容易被追问「访问 static final 常量会初始化吗」时答错。
- **依据**：JLS §12.4.1 — <https://docs.oracle.com/javase/specs/jls/se17/html/jls-12.html#jls-12.4.1>；JVMS §5.5 — <https://docs.oracle.com/javase/specs/jvms/se17/html/jvms-5.html#jvms-5.5>
- **修复建议**：在触发条件后补「注意：引用编译期常量变量（constant variable）不触发初始化，因为常量已内联」。

#### P3-10 `java-jvm-gc`：finalize 的弃用现状未交代

- **原文**：「finalize 要单独说：JLS §12.6 明确不规定 finalizer 何时被调用……需要确定性释放用 try-with-resources 或 Cleaner。」
- **问题**：Java 17 中 `Object.finalize` 已标注 `@Deprecated(since="9")`；JEP 421 是 **Release 18** 的「Deprecate Finalization for Removal」，不是 17。文章只讲「不要依赖」，没讲「已弃用、18 起弃用待移除」，现状不完整。注意不要把 18 的 JEP 说成 17 已移除。
- **依据**：`Object` Javadoc（`finalize` 的 `@Deprecated(since="9")`） — <https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Object.html>；JEP 421 — <https://openjdk.org/jeps/421>
- **修复建议**：补一句「Java 17 中 finalize 已自 Java 9 起 deprecated；JDK 18 的 JEP 421 进一步 deprecate for removal，但 17 仍默认启用、未移除。新代码用 try-with-resources/Cleaner。」

#### P3-11 `java-jvm-gc`：没有点名收集器，也没给 JDK 17 默认 G1

- **原文**：「具体收集器和参数随版本与部署选择变化，不要背默认值。」
- **问题**：这句话本身没错，但整篇未出现 Serial/Parallel/G1/ZGC/Shenandoah 等名称，也没有「JDK 17 默认 G1」。对「GC 面经」来说覆盖不足，且「不要背默认值」容易被误读成「默认值不重要」。
- **依据**：JEP 248（G1 自 JDK 9 起为默认） — <https://openjdk.org/jeps/248>；CMS 在 JDK 14 移除，见 JEP 363 — <https://openjdk.org/jeps/363>
- **修复建议**：补一句「JDK 17 默认 G1；常见还有 Serial、Parallel、ZGC、Shenandoah（版本/发行版有差异），CMS 已在 JDK 14 移除；具体参数以对应版本文档为准」，保持「规范不强制分代」的边界。

#### P3-12 站点集成：README 残留「五个既有分块」

- **原文**：`README.md:38`：「两条线五个既有分块（含 project 12 篇）共 104 条来源（87 个唯一 URL）」。
- **问题**：这是 Java 面经加入前的历史统计；现在站点已是六个分块，同一段前文也写了「Java 面经（14 篇）」。任务要求六块口径且无「五个分块」残留，建议改写以免读者误以为当前只有五块。
- **修复建议**：改为「Java 面经加入前的五个既有分块……」或直接更新为「两条线六个分块」并重算来源数；这是文档口径问题，不涉及数据。

---

## 14 篇逐篇核查结论

| # | 篇目 id | 关键说法是否成立 | 链接 | 代码 | 结论 |
|---|---------|------------------|------|------|------|
| 1 | `java-overload-override` | 成立。JLS §8.4.9 的重载定义、§15.12.2 编译期决议、§8.4.8.1 重写条件、§8.4.5 协变返回均对；静态方法隐藏、private/final 不可重写也对。正文「同一个类里」比 JLS 的「声明/继承/混合」窄，但一句话答案已写「或继承链」，不单独计问题。 | 3/3 200 | 编译通过，输出符合注释 | **通过** |
| 2 | `java-equals-hashcode` | 部分不成立。equals/hashCode 契约整体对（Object 五条、三条、JLS §15.21.3、Map 键可变风险），但「只重写 equals」的 HashSet 后果写反，见 P1-1。 | 2/2 200 | 编译通过，代码本身正确 | **需修 P1-1** |
| 3 | `java-string-pool` | 基本成立。JLS §3.10.5 字面量同一实例、String 不可变/可共享、intern 契约、`new String` 新建、常量折叠、运行期拼接不入池均对；池位置明确标为实现细节，边界感好。两处 P3 绝对化/未提 invokedynamic。 | 2/2 200 | 编译通过，输出 true/false 正确 | **通过（建议改 P3-2/P3-3）** |
| 4 | `java-generics-erasure` | 结论成立，术语/引证错误。§4.6 擦除映射、§4.7 可具体化类型、`instanceof`/泛型数组限制、静态上下文、Throwable 限制均对；但「同擦除 = override-equivalent」错，见 P2-1。 | 3/3 200 | 编译通过，`instanceof List<?>` 正确 | **需修 P2-1** |
| 5 | `java-arraylist-linkedlist` | 成立。ArrayList 各操作复杂度、默认容量 10、增长策略未规定；LinkedList 双向链表、按近端遍历；ArrayDeque 作为栈/队列的官方推荐；非同步/外部同步均对。fail-fast 措辞绝对，P3-4。 | 3/3 200 | 编译通过 | **通过（建议改 P3-4）** |
| 6 | `java-hashmap` | 成立。capacity/load factor/扩容约 2 倍/默认 16+0.75/散列均匀时常数时间/迭代与 capacity+size 成正比/无顺序/非同步/fail-fast/null 键值/Comparable 平局均与 Javadoc 一致；树化阈值、退树、高低位拆分正确标为 JDK 实现细节。 | 2/2 200 | 编译通过；`size>12` 扩容注释正确 | **通过** |
| 7 | `java-concurrenthashmap` | 基本成立。Javadoc 原文引用准确，弱一致迭代、不允许 null、size 瞬时值、putAll/clear 非原子、computeIfAbsent 原子都对；但「写只锁冲突桶」被写进「承诺」，见 P2-2。 | 3/3 200 | 编译通过，LongAdder 用法正确 | **需修 P2-2** |
| 8 | `java-threadpool` | 成立。7 个构造参数、核心线程懒创建、keepAlive 仅对 >core 生效（除非 allowCoreThreadTimeOut）、execute 四步、四种拒绝策略与默认 AbortPolicy、newFixedThreadPool 无界队列、newCachedThreadPool 60 秒回收、默认线程工厂非 daemon 均对。工厂覆盖偏窄，P3-5。 | 2/2 200 | 编译通过 | **通过（建议补 P3-5）** |
| 9 | `java-synchronized-volatile` | 基本成立。JLS §17.1 monitor/可重入/异常解锁、§17.4.5 的 hb 规则、数据竞争定义、§8.3.1.4 的 volatile 一致值/不能 final、monitorenter/exit 与锁优化标为 HotSpot 实现、DCL 需要 volatile 均对；volatile 可见性范围表述见 P2-3。 | 3/3 200 | 编译通过 | **需修 P2-3** |
| 10 | `java-cas-aqs` | 成立。AtomicInteger.compareAndSet 的内存语义、ABA 与 AtomicStampedReference、AQS 的 FIFO 队列/int state/getState/setState/compareAndSetState/独占共享/ConditionObject、ReentrantLock 与 synchronized 的语义关系、公平性代价、无参 tryLock 忽略公平均对。共享模式钩子表述不完整，P3-6。 | 3/3 200 | 编译通过，finally unlock 正确 | **通过（建议改 P3-6）** |
| 11 | `java-threadlocal` | 成立。Javadoc 的生命周期承诺、initialValue 首 get、remove 后重新初始化、withInitial、线程池泄漏链条、static final、InheritableThreadLocal 在子线程创建时复制均对。未提弱引用 key，P3-7。 | 2/2 200 | 编译通过，try/finally remove 正确 | **通过（建议补 P3-7）** |
| 12 | `java-jvm-memory` | 基本成立。JVMS §2.5 六块、pc 对 native 未定义且不 OOM、栈帧组成、SOE/OOM、堆/方法区共享、方法区逻辑属堆、运行时常量池按类分配、方法区位置不规定、元空间是 HotSpot 实现均对；interned String 版本见 P2-4。 | 3/3 200 | 编译通过 | **需修 P2-4** |
| 13 | `java-classloading` | 成立。JVMS §5 加载/链接/初始化顺序、defining vs initiating loader、数组类 JVM 创建、验证/准备/解析、`<clinit>`、多线程初始化同步、ClassLoader 委派模型、`loadClass` 的 `findLoadedClass → parent.loadClass → findClass`、JDK 17 三种加载器、TCCL 反向委派均对。常量变量例外未提，P3-9。 | 3/3 200 | 编译通过，父子类初始化顺序正确 | **通过（建议补 P3-9）** |
| 14 | `java-jvm-gc` | 成立。JLS §12.6.1 的 reachable/finalizer-reachable/unreachable、java.lang.ref 五级可达性、JVMS §2.5.3 不假定回收技术、HotSpot 可达性分析与根集为实现细节、分代是启发式而非规范、finalize 不保证时机、System.gc 只是建议、弱引用不保证立即回收均对。finalize 弃用现状与收集器覆盖见 P3-10/P3-11。 | 3/3 200 | 编译通过，输出注释承认不确定性 | **通过（建议补 P3-10/P3-11）** |

链接列「X/Y 200」指该篇 sources 的 URL 数，均已验证 HTTP 200 且锚点存在。

---

## 已核对项（未发现问题的部分）

### 逐篇已核对要点

- **java-overload-override**：JLS §8.4.9 原文（同一类/继承/声明+继承三类重载；实例方法运行期由 §15.12.4 动态方法查找决定）确实支持文中说法；§15.12.2 编译期选择、§8.4.8.1 重写条件、§8.4.5 协变返回、JVMS §5.4.5/§5.4.6 方法选择与重写定义均核对；静态隐藏、private/final 不重写正确。
- **java-equals-hashcode**：Object.equals 五条性质与「most discriminating possible equivalence relation」、Object.hashCode 三条契约、JLS §15.21.3 引用比较、Map Javadoc 对「key 修改后行为不受保证」的表述均核对；代码 Point/Objects.hash/HashSet 去重示例逻辑正确。
- **java-string-pool**：JLS §3.10.5 字面量 intern、String Javadoc「Strings are constant…」「Because String objects are immutable they can be shared」、intern 的 `s.intern()==t.intern()` 当且仅当 `s.equals(t)`、`new String("x")` 新建、`"ja"+"va"` 常量折叠、`"ja"+a.substring(2)` 运行期不入池、class 文件常量池 ≠ 字符串池，均核对正确；代码输出与注释一致。
- **java-generics-erasure**：JLS §4.6 擦除映射（参数化→|G|、嵌套递归、类型变量→最左边界、数组→|T|[]、方法签名擦除）、§4.7 可具体化类型与迁移兼容性讨论、`instanceof List<String>`/`new List<String>[10]` 禁止、静态上下文不能用类类型参数、泛型类不能继承 Throwable、bridge method/Signature 作为实现细节，均核对；仅 P2-1 术语问题。
- **java-arraylist-linkedlist**：ArrayList Javadoc 的 size/isEmpty/get/set/iterator/listIterator 常数时间、add 摊还常数、n 次 add O(n)、其他操作线性、默认构造器初始容量 10、增长策略未规定；LinkedList 双向链表与「从近端遍历」；ArrayDeque「作为栈可能比 Stack 快、作为队列比 LinkedList 快」；两者非同步、结构性修改需外部同步，均核对。
- **java-hashmap**：HashMap Javadoc 的 capacity/load factor 定义、条目数超过 load factor×capacity 时 rehash 且桶数约两倍、默认 0.75 的时间空间折中、默认构造器 16/0.75、散列均匀时 get/put 常数时间、迭代时间 ∝ capacity+size、不保证顺序、非同步、fail-fast、允许 null 键和值、Comparable 键可用于打破平局，逐条核对；树化/退树阈值与高低位拆分明确标为 JDK 实现，未把 8/6/64 当规范。
- **java-concurrenthashmap**：Javadoc 的「full concurrency of retrievals」「high expected concurrency for updates」「retrieval operations do not entail locking」「no support for locking entire table」、最近完成更新与 hb、putAll/clear 非原子、size/isEmpty/containsValue 瞬时、迭代器不抛 CME 但单线程使用、不允许 null、computeIfAbsent 原子，逐条核对；JLS §17.4.5 的 hb 引用正确。
- **java-threadpool**：ThreadPoolExecutor Javadoc 的 7 参数、核心线程懒创建、keepAlive 默认仅 >core、allowCoreThreadTimeOut、execute 的 core→queue→max→reject 四步（含「即使其他 worker 空闲」）、SynchronousQueue/无界队列/有界队列行为、四种拒绝策略与 AbortPolicy 默认、newFixedThreadPool「sharing an unbounded queue」、newCachedThreadPool「not used for sixty seconds are terminated and removed」、默认线程工厂非 daemon，逐条核对。
- **java-synchronized-volatile**：JLS §17.1 每对象 monitor、synchronized 语句 lock/unlock（正常/异常都解锁）、实例方法锁 this、static 方法锁 Class、可重入；§17.4.5 的程序顺序、unlock→lock、volatile 写→读、start、join、数据竞争定义；§8.3.1.4 的一致值与 final 互斥；monitorenter/monitorexit、锁消除/粗化标为 HotSpot 实现；DCL 的 volatile 必要性，均核对。
- **java-cas-aqs**：AtomicInteger Javadoc 的 compareAndSet「memory effects as specified by VarHandle.compareAndSet」、ABA 与 AtomicStampedReference；AQS Javadoc 的 FIFO 等待队列、单个 int state、getState/setState/compareAndSetState、独占/共享、ConditionObject、子类钩子；ReentrantLock Javadoc 的「same basic behavior and semantics as implicit monitor lock」、公平性偏向等待最久、吞吐更低、不保证线程调度公平、无参 tryLock 忽略公平；非公平 CAS 插队、FairSync.hasQueuedPredecessors、LockSupport park/unpark 标为实现细节，均核对。
- **java-threadlocal**：ThreadLocal Javadoc 的「each thread … own, independently initialized copy」「typically private static fields」、initialValue 首 get、remove 后再次 get 重新初始化、withInitial、线程活着且 ThreadLocal 可访问时持有隐式引用、线程结束后副本可回收、InheritableThreadLocal 在子线程创建时复制、线程池场景需 remove，均核对；泄漏链条正确。
- **java-jvm-memory**：JVMS §2.5 六块区域及私有/共享划分、pc 对 native 未定义且不抛 OOM、栈帧（局部变量表/操作数栈/当前类运行时常量池引用）、SOE 与扩展失败 OOM、堆共享/启动创建/自动存储管理/对象不显式释放/不假定 GC 技术、方法区内容与「逻辑上属于堆」、简单实现可不回收不压缩、运行时常量池按类/接口分配且类创建时构造、方法区位置不规定、元空间是 HotSpot 实现，均核对。
- **java-classloading**：JVMS §5 加载→链接（验证/准备/解析）→初始化的顺序与各阶段内容、准备阶段只给默认值不执行 Java 代码、解析可懒可急、`<clinit>`、初始化触发条件、初始化前必须链接、多线程初始化同步、defining vs initiating loader、数组类由 JVM 创建、ClassLoader 委派模型、`loadClass` 的 `findLoadedClass → parent.loadClass（null=bootstrap）→ findClass`、自定义加载器重写 findClass、JDK 17 bootstrap/platform/system 三层与 Extension 已移除、TCCL 反向委派与 SPI、委派是默认策略而非 JVM 强制，均核对。
- **java-jvm-gc**：JLS §12.6.1 reachable/finalizer-reachable/unreachable、JLS §12.6 finalizer 不保证时间/线程/顺序、java.lang.ref 五级可达性定义、JVMS §2.5.3 不假定回收技术、HotSpot 可达性分析与根集为实现细节、分代/复制/标记整理为实现选择、finalize 不能及时释放资源、System.gc 只是建议、弱引用不保证下次 GC 清除，均核对。

### 规范与实现边界

- 14 篇在「JLS/JVMS 规范」与「HotSpot/JDK 实现」的区分上整体做得较好：字符串池位置、HashMap 树化阈值、CHM 锁粒度、AQS 内部结构、ThreadLocalMap、JVM 根集、GC 算法、锁优化等都明确标为「实现细节」。
- 需要收紧的边界集中在两处：CHM 把桶级互斥写进「承诺」（P2-2）；JVM 内存把 interned String 的搬家版本写成 JDK 8（P2-4）。

### 结构、来源、跨块与站点

- 结构：14/14 四小节且顺序正确；14/14 至少 1 段 `java` 围栏；正文汉字、summary、tags、title、level、readingMinutes 均在 SPEC 范围内；无违禁话术。
- 来源：每篇 2–3 条，域名仅 `docs.oracle.com` 与 `openjdk.org`；37/37 HTTP 200，锚点 37/37 存在；没有把非白名单站点当 source。
- 跨块：java 两个 JSON 无 Spring 痕迹；与 `topics-interview.json` 无 20 字以上中文段落重复；无「真题/必考题」话术。
- 代码：14/14 编译通过；抽查代码逻辑与注释一致，未发现会误导输出结果的代码。
- 站点：`topics.js` 已注册 java 分块（career），篇数由数据推导为 14；四个视图与 `index.html` 已是六块口径；`README.md` 仅残留一处「五个既有分块」历史统计（P3-12）。

---

## 存疑 / 需作者确认

1. **ThreadLocal 弱引用 key（P3-7）**：Javadoc 只承诺生命周期，不承诺弱引用 key 与 stale entry 清理时机；「置 null 不能断链」在「value 仍被表强引用」意义上成立，但忽略弱 key 会漏掉「ThreadLocal 实例本身可被回收、entry 变 stale」这一层。建议作者按 JDK 17 源码确认措辞，不要写成 Javadoc 承诺。
2. **JEP 122 与 JDK 7 的时间差（P2-4）**：JEP 122 的 Description 使用计划性措辞（"will … move interned Strings …"），而 JDK 7 release note 已宣布 interned String 移入 Java 堆；建议作者确认是以「实际版本（JDK 7）」还是「JEP 122 文本」为准，报告按实际版本判为不准确。
3. **finalize 的版本口径（P3-10）**：Java 17 的 `Object.finalize` 是 `@Deprecated(since="9")`，不是 17 才弃用；JEP 421 是 18 的 deprecate for removal。文章未提，属覆盖缺口；若作者有意只讲 JLS 语义，可保留，但建议补一句现状。

---

## 修复优先级建议

1. 先改 **P1-1**（会造成「HashSet 去重失败」这一高频面试点直接答错）。
2. 再改 **P2-1 ~ P2-4**（术语、承诺边界、volatile 语义、版本）。
3. 最后按篇幅处理 **P3**；其中 P3-3（invokedynamic）、P3-7（弱 key）、P3-10（finalize 现状）、P3-11（G1 默认）最值得补，都是常被追问的点。