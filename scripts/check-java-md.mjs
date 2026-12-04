#!/usr/bin/env node
/**
 * 校验 Java 核心知识线 Markdown 文章（src/content/java-core/*.md）——v1 契约。
 *
 * 用法：
 *   node scripts/check-java-md.mjs                          # 校验 src/content/java-core 下全部
 *   node scripts/check-java-md.mjs --dir src/content/java-core
 *   node scripts/check-java-md.mjs --strict                 # 篇数不足也算错误
 *
 * 契约见 docs/JAVA-MD-SPEC.md：
 *   - frontmatter 字段齐全、取值合法
 *   - 固定 6 个二级小节且顺序正确：一句话答案 / 关键点清单 / 用法与示例 / 底层它是干嘛的 / 追问与加分点 / 别踩的坑
 *   - 「关键点清单」是 4 列表格（≥8 行），关键 API/关键字必须是真实 JDK 类/方法/关键字/启动参数
 *   - 「用法与示例」≥4 个 ### 知识点，每个都有带中文注释的真实 JDK 示例
 *   - 「底层它是干嘛的」只写职责（60–400 汉字，不放代码）
 *   - 正文汉字 700–2800；sources 1–3 条 https 白名单具体页
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const CONTENT_DIR = path.join(ROOT, 'src', 'content', 'java-core')
const DATA_DIR = path.join(ROOT, 'src', 'data')

const EXPECTED = {
  'java-core': [
    'java-basics',
    'java-collections',
    'java-generics',
    'java-stream',
    'java-exception',
    'java-datetime',
    'java-io-nio',
    'java-concurrency',
    'java-reflection',
    'java-jvm',
    'java-new-features',
    'java-cryptography',
  ],
}

const HEADINGS = ['一句话答案', '关键点清单', '用法与示例', '底层它是干嘛的', '追问与加分点', '别踩的坑']

const SOURCE_DOMAINS = ['docs.oracle.com', 'openjdk.org', 'dev.java', 'inside.java', 'jcp.org']

const ALLOWED_LANGS = new Set(['java', 'text', 'bash', 'yaml', 'properties', 'xml', 'sql'])

const FORBIDDEN = /大厂原题|大厂真题|内部面经|必考题|全网最全|某公司真题/
const PURE_JAVA = /纯\s*(?:JDK|Java)\s*(?:模拟|实现|手写)|用\s*JDK\s*(?:模拟|实现|手写)|手写(?:一个)?(?:简化版)?(?:的)?(?:JDK|Demo)/

/** JDK 里值得在速查表里出现的类型/工具类（用于判断「关键 API」是不是真的）。 */
const JDK_TYPES = new Set([
  // 基础类型包装与字符串
  'String', 'StringBuilder', 'StringBuffer', 'StringJoiner', 'CharSequence', 'Integer', 'Long', 'Short',
  'Byte', 'Double', 'Float', 'Character', 'Boolean', 'Number', 'BigDecimal', 'BigInteger', 'Math',
  'StrictMath', 'Random', 'ThreadLocalRandom', 'Object', 'Objects', 'Enum', 'Record', 'Void', 'Class',
  'System', 'Runtime', 'ProcessBuilder', 'Thread', 'Runnable', 'ThreadLocal', 'InheritableThreadLocal',
  'RuntimeException', 'Exception', 'Error', 'Throwable',
  // 集合
  'List', 'ArrayList', 'LinkedList', 'ArrayList', 'Map', 'HashMap', 'LinkedHashMap', 'TreeMap', 'WeakHashMap',
  'IdentityHashMap', 'Set', 'HashSet', 'LinkedHashSet', 'TreeSet', 'SortedSet', 'SortedMap', 'NavigableMap',
  'NavigableSet', 'Queue', 'Deque', 'ArrayDeque', 'PriorityQueue', 'Stack', 'Vector', 'Hashtable',
  'Properties', 'Iterator', 'ListIterator', 'Iterable', 'Collection', 'Collections', 'Arrays',
  'Comparator', 'Comparable', 'Map.Entry', 'RandomAccess', 'Spliterator',
  // 函数式与 Stream
  'Optional', 'OptionalInt', 'OptionalLong', 'OptionalDouble', 'Stream', 'IntStream', 'LongStream',
  'DoubleStream', 'Collectors', 'Collector', 'Function', 'BiFunction', 'UnaryOperator', 'BinaryOperator',
  'Consumer', 'BiConsumer', 'Supplier', 'Predicate', 'BiPredicate', 'IntFunction', 'ToIntFunction',
  // 并发
  'Executor', 'ExecutorService', 'ScheduledExecutorService', 'Executors', 'ThreadPoolExecutor',
  'ScheduledThreadPoolExecutor', 'ForkJoinPool', 'ForkJoinTask', 'Callable', 'Future', 'CompletableFuture',
  'CompletionStage', 'TimeUnit', 'ReentrantLock', 'ReentrantReadWriteLock', 'ReadWriteLock', 'Condition',
  'LockSupport', 'CountDownLatch', 'CyclicBarrier', 'Semaphore', 'Phaser', 'Exchanger', 'AtomicInteger',
  'AtomicLong', 'AtomicBoolean', 'AtomicReference', 'LongAdder', 'LongAccumulator', 'ConcurrentHashMap',
  'ConcurrentLinkedQueue', 'ConcurrentLinkedDeque', 'CopyOnWriteArrayList', 'CopyOnWriteArraySet',
  'BlockingQueue', 'ArrayBlockingQueue', 'LinkedBlockingQueue', 'SynchronousQueue', 'PriorityBlockingQueue',
  'DelayQueue', 'BlockingDeque', 'ConcurrentMap', 'ConcurrentNavigableMap',
  // IO / NIO
  'InputStream', 'OutputStream', 'Reader', 'Writer', 'BufferedInputStream', 'BufferedOutputStream',
  'BufferedReader', 'BufferedWriter', 'InputStreamReader', 'OutputStreamWriter', 'FileReader', 'FileWriter',
  'FileInputStream', 'FileOutputStream', 'DataInputStream', 'DataOutputStream', 'ObjectInputStream',
  'ObjectOutputStream', 'PrintStream', 'PrintWriter', 'RandomAccessFile', 'File', 'Files', 'Path', 'Paths',
  'FileSystem', 'StandardCharsets', 'Charset', 'ByteBuffer', 'CharBuffer', 'ShortBuffer', 'IntBuffer',
  'LongBuffer', 'FloatBuffer', 'DoubleBuffer', 'MappedByteBuffer', 'FileChannel', 'SocketChannel',
  'ServerSocketChannel', 'Selector', 'SelectionKey', 'Channels', 'ByteChannel', 'AsynchronousFileChannel',
  // 时间
  'LocalDate', 'LocalTime', 'LocalDateTime', 'Instant', 'ZonedDateTime', 'OffsetDateTime', 'ZoneId',
  'ZoneOffset', 'Duration', 'Period', 'DateTimeFormatter', 'Clock', 'Temporal', 'ChronoUnit',
  'DayOfWeek', 'Month',
  // 反射 / 代理 / 注解
  'Field', 'Method', 'Constructor', 'Modifier', 'Proxy', 'InvocationHandler', 'InvocationTargetException',
  'ParameterizedType', 'Type', 'TypeVariable', 'GenericArrayType', 'WildcardType', 'Annotation',
  'AnnotatedElement', 'MethodHandles', 'MethodHandle', 'MethodType', 'VarHandle',
  // 工具
  'UUID', 'Base64', 'MessageDigest', 'SecureRandom', 'Cipher', 'KeyGenerator', 'SecretKey', 'SecretKeyFactory', 'PBEKeySpec', 'GCMParameterSpec', 'Mac', 'Signature', 'KeyPair', 'KeyPairGenerator', 'HttpsURLConnection', 'AES/GCM/NoPadding', 'HmacSHA256', 'SHA256withRSA', 'HexFormat', 'Formatter', 'Formatter',
  'DecimalFormat', 'DateFormat', 'SimpleDateFormat', 'Calendar', 'Locale', 'Currency', 'Pattern', 'Matcher',
  'RegularEnumSet', 'EnumSet', 'EnumMap', 'BitSet', 'Optional', 'Arrays',
  // JVM 相关
  'ClassLoader', 'Runtime', 'ManagementFactory', 'MemoryMXBean', 'ThreadMXBean', 'GarbageCollectorMXBean',
  'Instrumentation', 'StackWalker',
])

/** Java 语言关键字里常在速查表出现的条目。 */
const JAVA_KEYWORDS = new Set([
  'synchronized', 'volatile', 'transient', 'final', 'static', 'native', 'sealed', 'permits', 'record',
  'var', 'instanceof', 'try', 'catch', 'finally', 'throw', 'throws', 'yield', 'default', 'assert',
  'try-with-resources', 'multi-catch', 'switch', 'compact-constructor', 'text-block', 'lambda', 'method-reference',
  'enum', 'class', 'interface', 'abstract', 'extends', 'implements', 'new', 'return', 'this', 'super',
  'null', 'true', 'false', 'public', 'private', 'protected', 'package', 'import', 'void', 'boolean',
  'byte', 'char', 'short', 'int', 'long', 'float', 'double', 'break', 'continue', 'case', 'for', 'while',
])

/** JDK 里最常见的成员方法名（出现这些名字按「已识别」处理，减少误报）。 */
const JDK_METHODS = new Set([
  'equals', 'hashCode', 'toString', 'getClass', 'clone', 'compareTo', 'wait', 'notify', 'notifyAll',
  'intValue', 'longValue', 'doubleValue', 'floatValue', 'booleanValue', 'byteValue', 'shortValue',
  'values', 'valueOf', 'ordinal', 'name', 'formatted', 'length', 'charAt', 'substring', 'indexOf',
  'lastIndexOf', 'split', 'replace', 'replaceAll', 'trim', 'strip', 'isEmpty', 'isBlank', 'toCharArray',
  'getBytes', 'intern', 'parseInt', 'parseLong', 'parseDouble', 'parseBoolean', 'format', 'append',
  'insert', 'reverse', 'of', 'copyOf', 'asList', 'unmodifiableList', 'requireNonNull', 'isNull', 'nonNull',
  'sort', 'binarySearch', 'stream', 'parallelStream', 'forEach', 'collect', 'filter', 'map', 'flatMap',
  'reduce', 'distinct', 'sorted', 'limit', 'skip', 'count', 'findFirst', 'findAny', 'anyMatch', 'allMatch',
  'noneMatch', 'toList', 'toMap', 'toSet', 'groupingBy', 'joining', 'counting', 'summingInt', 'averagingInt',
  'orElse', 'orElseGet', 'orElseThrow', 'ifPresent', 'isPresent', 'getNow', 'thenApply', 'thenCompose',
  'thenAccept', 'exceptionally', 'handle', 'join', 'complete', 'allOf', 'anyOf', 'supplyAsync', 'runAsync',
  'submit', 'execute', 'shutdown', 'awaitTermination', 'invoke', 'setAccessible', 'getDeclaredFields',
  'getDeclaredMethods', 'getMethod', 'getField', 'getConstructor', 'newInstance', 'getAnnotation',
  'isAnnotationPresent', 'newProxyInstance', 'getStackTrace', 'printStackTrace', 'getMessage', 'getCause',
  'getSuppressed', 'addSuppressed', 'close', 'flush', 'read', 'write', 'flip', 'clear', 'compact',
  'position', 'limit', 'capacity', 'remaining', 'hasNext', 'next', 'remove', 'add', 'put', 'get', 'containsKey',
  'containsValue', 'entrySet', 'keySet', 'putIfAbsent', 'computeIfAbsent', 'merge', 'size', 'poll', 'offer',
  'take', 'peek', 'element', 'push', 'pop', 'ofNullable', 'empty', 'isBefore', 'isAfter', 'plusDays',
  'minusDays', 'atStartOfDay', 'toEpochMilli', 'ofEpochMilli', 'now', 'plus', 'minus', 'between', 'setScale',
  'divide', 'multiply', 'add', 'subtract', 'stripTrailingZeros', 'toPlainString',
])

const OPERATORS = new Set(['==', '!=', '>=', '<=', '&&', '||', '?', 'instanceof'])

/** JVM 工具与常见 GC / 参数写法。 */
const JVM_TOOLS = new Set([
  'java', 'javac', 'javap', 'javadoc', 'jshell', 'jar', 'jps', 'jcmd', 'jstack', 'jmap', 'jstat',
  'jconsole', 'jfr', 'jlink', 'jdeps', 'jhsdb', 'jinfo',
])
const JVM_FLAG_RE = /^-{1,2}[A-Za-z][\w:+-]*$/
const GC_NAME_RE = /^(?:G1|ZGC|Shenandoah|Parallel|Serial|CMS|Epsilon)(?:\s?GC)?$/

/** 判断一个「关键 API/关键字」是不是真的 JDK 元素。返回 'ok' / 'unknown'。 */
function classifyApiToken(raw) {
  const token = String(raw).trim()
  if (!token) return 'unknown'
  if (/[\u4e00-\u9fff]/.test(token)) return 'ok' // 中文描述（如「不可变集合」）不在这里判定
  if (/^(java|javax|jdk|sun)\./.test(token)) return 'ok'
  if (token.startsWith('@')) return 'ok' // 注解 @FunctionalInterface / @SafeVarargs
  if (JVM_FLAG_RE.test(token)) return 'ok'
  if (GC_NAME_RE.test(token)) return 'ok'
  if (JVM_TOOLS.has(token)) return 'ok'
  // 去掉调用/成员访问，只看基名：List.of() -> List，Comparator.comparing -> Comparator
  const base = token.replace(/\(\)$/, '').split(/[.(\s]/)[0].replace(/^@/, '')
  if (JDK_TYPES.has(base) || JAVA_KEYWORDS.has(token) || JAVA_KEYWORDS.has(base)) return 'ok'
  if (OPERATORS.has(token)) return 'ok'
  if (JDK_METHODS.has(base) || JDK_METHODS.has(token.replace(/\(\)$/, ''))) return 'ok'
  // 形如 String::valueOf / Integer.parseInt / Collectors.toMap
  const member = token.replace(/\(\)$/, '')
  if (JDK_TYPES.has(member.split('.')[0]) || member.split('.')[0] === base) {
    if (JDK_TYPES.has(base)) return 'ok'
  }
  return 'unknown'
}

/** JDK 示例里至少要出现的真实 API 特征。 */
const JDK_API_RE =
  /(?:import\s+(?:static\s+)?(?:java|javax|jdk)\.)|\b(?:java|javax|jdk)\.[a-z][\w.]*|\b(?:List|Map|Set|Queue|Deque|Optional|Stream|Collectors|CompletableFuture|ExecutorService|Executors|ThreadPoolExecutor|Thread|Runnable|Callable|Future|TimeUnit|AtomicInteger|AtomicLong|ReentrantLock|CountDownLatch|Semaphore|ConcurrentHashMap|CopyOnWriteArrayList|LocalDate|LocalDateTime|Instant|ZonedDateTime|Duration|DateTimeFormatter|BigDecimal|BigInteger|String|StringBuilder|Integer|Long|Double|Boolean|Character|Object|Objects|Arrays|Collections|Comparator|Iterator|Files|Path|Paths|ByteBuffer|FileChannel|BufferedReader|InputStream|OutputStream|Reader|Writer|Class|Method|Field|Constructor|Proxy|InvocationHandler|Stream|System|ThreadLocal)\b/

/** 伪代码/玩具类的痕迹。 */
const TOY_CLASS_RE = /\b(?:class|interface|enum|record|@interface)\s+\w*(?:Demo|Example|Simulator|Toy)\b/

const args = process.argv.slice(2)
const dirArgIdx = args.indexOf('--dir')
const dirArg = dirArgIdx >= 0 ? args[dirArgIdx + 1] : ''
const strict = args.includes('--strict')

const cjkCount = (s) => (s.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g) || []).length
const hasCjk = (s) => /[\u4e00-\u9fff]/.test(s)
const errors = []
const warnings = []
const fail = (msg) => errors.push(msg)
const warn = (msg) => warnings.push(msg)

function parseFrontmatter(raw) {
  if (!raw.startsWith('---\n')) return { fm: null, body: raw }
  const end = raw.indexOf('\n---\n', 4)
  if (end < 0) return { fm: null, body: raw }
  const fmRaw = raw.slice(4, end)
  const body = raw.slice(end + 5)
  const fm = {}
  let lastListKey = null
  for (const line of fmRaw.split('\n')) {
    if (!line.trim()) continue
    const li = line.match(/^\s+-\s+(.*)$/)
    if (li && lastListKey) {
      fm[lastListKey].push(li[1].trim().replace(/^["']|["']$/g, ''))
      continue
    }
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/)
    if (!kv) continue
    const [, key, valRaw] = kv
    const val = valRaw.trim()
    if (val === '') {
      fm[key] = []
      lastListKey = key
    } else if (val.startsWith('[') && val.endsWith(']')) {
      fm[key] = val.slice(1, -1).split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean)
      lastListKey = null
    } else {
      fm[key] = val.replace(/^["']|["']$/g, '')
      lastListKey = null
    }
  }
  return { fm, body }
}

function loadKnownRefs() {
  const refs = new Set()
  for (const [topic, ids] of Object.entries(EXPECTED)) ids.forEach((id) => refs.add(`${topic}/${id}`))
  if (fs.existsSync(DATA_DIR)) {
    for (const f of fs.readdirSync(DATA_DIR)) {
      if (!/^topics-.*\.json$/.test(f)) continue
      try {
        const doc = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'))
        for (const it of doc.items || []) {
          const t = (it && it.topic) || doc.topic
          if (it && t && it.id) refs.add(`${t}/${it.id}`)
        }
      } catch {
        /* 数据文件损坏由各自校验器负责 */
      }
    }
    for (const f of fs.readdirSync(DATA_DIR)) {
      if (!/^knowledge-.*\.json$/.test(f)) continue
      try {
        const doc = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'))
        for (const it of doc.items || []) if (it && it.id) refs.add(`knowledge/${it.id}`)
      } catch {
        /* 同上 */
      }
    }
  }
  return refs
}

const knownRefs = loadKnownRefs()

function fencesOf(content) {
  const out = []
  const re = /```([^\n`]*)\n([\s\S]*?)```/g
  let m
  while ((m = re.exec(content))) out.push({ lang: m[1].trim(), code: m[2] })
  return out
}

const stripFences = (s) => s.replace(/```[\s\S]*?```/g, '')
const stripInlineCode = (s) => s.replace(/`[^`]*`/g, '')

function parseTables(content) {
  const tables = []
  const lines = content.split('\n')
  let i = 0
  while (i < lines.length) {
    const line = lines[i].trim()
    const next = (lines[i + 1] || '').trim()
    if (/^\|.*\|$/.test(line) && /^\|[\s:|-]+\|$/.test(next)) {
      const header = line.split('|').slice(1, -1).map((c) => c.trim())
      const rows = []
      i += 2
      while (i < lines.length && /^\|.*\|\s*$/.test(lines[i].trim())) {
        const cells = lines[i].trim().split('|').slice(1, -1).map((c) => c.trim())
        if (cells.length === header.length) rows.push(cells)
        i++
      }
      tables.push({ header, rows })
      continue
    }
    i++
  }
  return tables
}

const cleanCell = (s) => String(s).replace(/`/g, '').replace(/\*\*/g, '').trim()
const backtickTokens = (s) => [...String(s).matchAll(/`([^`]+)`/g)].map((m) => m[1].trim())

/** 检查「关键点清单」小节。 */
function checkKeyPointSection(content, at) {
  const tables = parseTables(content)
  if (!tables.length) {
    fail(`${at}: 「关键点清单」里没有表格（要求 4 列表格：知识点/关键 API/关键字/用途/备注）`)
    return { rows: 0 }
  }
  const primary = tables.find((t) => t.header.some((h) => h.includes('知识点')))
  if (!primary) {
    fail(`${at}: 「关键点清单」缺少表头含「知识点」的表格`)
    return { rows: 0 }
  }
  if (!primary.header.some((h) => h.includes('关键'))) fail(`${at}: 「关键点清单」表头缺少「关键 API/关键字」列`)
  if (!primary.header.some((h) => h.includes('用途'))) fail(`${at}: 「关键点清单」表头缺少「用途」列`)
  if (primary.header.length < 4) fail(`${at}: 「关键点清单」必须是 4 列表格，实际 ${primary.header.length} 列`)
  if (primary.rows.length < 8) fail(`${at}: 「关键点清单」数据行 ${primary.rows.length} 行，要求 ≥8 行`)

  let apiTokens = 0
  const unknown = []
  for (const row of primary.rows) {
    const node = cleanCell(row[0] || '')
    if (!node) warn(`${at}: 关键点清单有一行缺少知识点名称`)
    const rawCell = row[1] || ''
    const tokens = backtickTokens(rawCell)
    const candidates = tokens.length ? tokens : cleanCell(rawCell) ? [cleanCell(rawCell)] : []
    for (const token of candidates) {
      if (!token || /^\d/.test(token)) continue
      const verdict = classifyApiToken(token)
      if (verdict === 'ok') apiTokens++
      else unknown.push(token)
    }
    const usage = cleanCell(row[2] || '')
    if (!usage) warn(`${at}: 关键点清单「${node || '(空)'}」缺少用途说明`)
  }
  for (const token of [...new Set(unknown)].slice(0, 10)) {
    warn(`${at}: 关键点清单里的 \`${token}\` 不是已识别的 JDK API/关键字/参数（拼写核对；确认无误可忽略）`)
  }
  if (apiTokens < 6) fail(`${at}: 关键点清单里只有 ${apiTokens} 个可识别的真实 API/关键字，要求 ≥6（用反引号包住真实 JDK 名字）`)
  return { rows: primary.rows.length, apiTokens }
}

/** 统计某个语言围栏里的中文注释行数。 */
function cjkCommentLines(lang, code) {
  return code
    .split('\n')
    .filter((line) => {
      const t = line.trim()
      if (!t || !hasCjk(t)) return false
      if (lang === 'java') return t.startsWith('//') || t.startsWith('*') || /\/\/.*[\u4e00-\u9fff]/.test(t)
      if (lang === 'bash' || lang === 'yaml' || lang === 'properties') return t.startsWith('#') || /#.*[\u4e00-\u9fff]/.test(t)
      if (lang === 'xml') return t.startsWith('<!--') || /<!--.*[\u4e00-\u9fff]/.test(t)
      if (lang === 'sql') return t.startsWith('--') || /--.*[\u4e00-\u9fff]/.test(t)
      return /\/\/.*[\u4e00-\u9fff]/.test(t) || /#.*[\u4e00-\u9fff]/.test(t) || /<!--.*[\u4e00-\u9fff]/.test(t)
    }).length
}

/** 校验 java 围栏：必须是真实 JDK 写法。 */
function checkJavaSnippet(code, at, no) {
  if (!JDK_API_RE.test(code)) {
    fail(`${at}: ${no} 的 java 示例没有出现任何真实 JDK API（要 import java.* 或用常用 JDK 类型）`)
  }
  if (TOY_CLASS_RE.test(code)) fail(`${at}: ${no} 的 java 示例出现 XxxDemo/XxxExample 这类玩具类名（示例主体应是真实 JDK 用法）`)
  if (PURE_JAVA.test(code)) fail(`${at}: ${no} 的 java 示例出现「纯 JDK 模拟/手写简化版」写法`)
}

/** 校验 bash 围栏：只能是运行 JDK 命令。 */
function checkBashSnippet(code, at, no) {
  const re = /\b(java|javac|javap|jshell|jar|jps|jcmd|jstack|jmap|jstat|jconsole|jfr|jlink|jdeps|jinfo)\b/
  if (!re.test(code)) warn(`${at}: ${no} 的 bash 示例里没有 JDK 命令（javac/java/jcmd/jstack 等）`)
}

function checkExampleSection(content, at, id) {
  const indices = []
  let m
  const re = /^###\s+(.+)$/gm
  while ((m = re.exec(content))) indices.push({ title: m[1].trim(), start: m.index, bodyStart: m.index + m[0].length })
  if (!indices.length) {
    fail(`${at}: 「用法与示例」没有 ### 知识点小节（每个知识点：一句说明 + 一段带注释示例）`)
    return { points: 0, fences: 0, java: 0 }
  }
  const parts = indices.map((p, i) => ({
    title: p.title,
    body: content.slice(p.bodyStart, i + 1 < indices.length ? indices[i + 1].start : content.length),
  }))
  if (parts.length < 4) fail(`${at}: 「用法与示例」只有 ${parts.length} 个知识点，要求 ≥4（每个知识点配一个示例）`)

  let fencesTotal = 0
  let javaFences = 0
  let mains = 0
  parts.forEach((p, i) => {
    const no = `第 ${i + 1} 个知识点「${p.title}」`
    const proseCjk = cjkCount(stripInlineCode(stripFences(p.body)))
    if (proseCjk < 15) fail(`${at}: ${no} 说明文字只有 ${proseCjk} 汉字，要求 ≥15（先说清这段示例在干嘛）`)
    const fences = fencesOf(p.body)
    if (!fences.length) fail(`${at}: ${no} 没有示例代码围栏`)
    for (const f of fences) {
      fencesTotal++
      if (!ALLOWED_LANGS.has(f.lang)) {
        fail(`${at}: ${no} 的代码围栏语言「${f.lang || '(空)'}」不在允许范围（java/text/bash/yaml/properties/xml/sql）`)
        continue
      }
      if (f.lang === 'java') {
        javaFences++
        checkJavaSnippet(f.code, at, no)
        mains += (f.code.match(/public\s+static\s+void\s+main\s*\(/g) || []).length
      }
      if (f.lang === 'bash') checkBashSnippet(f.code, at, no)
      const comments = cjkCommentLines(f.lang, f.code)
      if (f.lang !== 'text' && comments < 2) {
        fail(`${at}: ${no} 的 ${f.lang} 示例只有 ${comments} 行中文注释，要求 ≥2（注释解释这行在干嘛）`)
      }
    }
  })
  if (javaFences < 1) fail(`${at}: 全文没有 java 示例，要求 ≥1 段（这条线是讲怎么写代码的）`)
  if (mains > 1) fail(`${at}: java 示例里出现了 ${mains} 个 main 方法，每篇最多 1 个可运行 demo`)
  return { points: parts.length, fences: fencesTotal, java: javaFences }
}

function checkFile(file) {
  const raw = fs.readFileSync(file, 'utf8')
  const rel = path.relative(ROOT, file).replace(/\\/g, '/')
  const { fm, body } = parseFrontmatter(raw)
  if (!fm) {
    fail(`${rel}: 缺少 frontmatter（文件必须以 ---\\n 开头并有结束 ---）`)
    return null
  }
  const topic = fm.topic
  const id = fm.id
  const at = `${rel} (${id || '无 id'})`

  if (!topic || !EXPECTED[topic]) fail(`${at}: topic 必须是 ${Object.keys(EXPECTED).join(' / ')} 之一`)
  if (!id || !/^[a-z][a-z0-9-]+$/.test(id)) fail(`${at}: id 必须是小写短横线串（EXPECTED 白名单会再校验具体取值）`)
  if (topic && EXPECTED[topic] && id && !EXPECTED[topic].includes(id)) {
    fail(`${at}: id 不在 java-core 篇目清单里（见 docs/JAVA-MD-SPEC.md §6）`)
  }
  if (!fm.title) fail(`${at}: 缺少 title`)
  else {
    const len = [...String(fm.title)].length
    if (len < 6 || len > 34) fail(`${at}: title 长度 ${len}，要求 6–34`)
    if (/[!！]/.test(fm.title)) warn(`${at}: title 含感叹号，建议去掉`)
  }
  if (!['入门', '进阶'].includes(fm.level)) fail(`${at}: level 必须是 入门 / 进阶`)
  if (!Number.isInteger(Number(fm.readingMinutes)) || Number(fm.readingMinutes) < 4 || Number(fm.readingMinutes) > 12) {
    fail(`${at}: readingMinutes 必须是 4–12 的整数`)
  }
  const summaryCjk = fm.summary ? cjkCount(String(fm.summary)) : 0
  if (summaryCjk < 8 || summaryCjk > 60) fail(`${at}: summary 汉字数 ${summaryCjk}，要求 8–60`)
  if (!Array.isArray(fm.tags) || fm.tags.length < 2 || fm.tags.length > 5) fail(`${at}: tags 必须是 2–5 个`)

  const related = Array.isArray(fm.related) ? fm.related : []
  if (!related.length) warn(`${at}: 缺少 related 关联链接（要求每篇串 1–4 条）`)
  if (related.length > 6) fail(`${at}: related 超过 6 条（${related.length}）`)
  const seenRelated = new Set()
  for (const ref of related) {
    if (!/^(knowledge|[a-z0-9-]+)\/[a-z0-9-]+$/.test(ref)) {
      fail(`${at}: related 格式错误「${ref}」，应为 topic/articleId 或 knowledge/id`)
      continue
    }
    if (seenRelated.has(ref)) fail(`${at}: related 重复「${ref}」`)
    seenRelated.add(ref)
    if (ref === `${topic}/${id}`) fail(`${at}: related 不能引用自己（${ref}）`)
    else if (!knownRefs.has(ref)) warn(`${at}: related 目标暂不存在「${ref}」（可能尚未写入）`)
  }

  const sources = Array.isArray(fm.sources) ? fm.sources : []
  if (sources.length < 1 || sources.length > 3) fail(`${at}: sources 必须是 1–3 条`)
  for (const s of sources) {
    let u
    try {
      u = new URL(s)
    } catch {
      fail(`${at}: sources 不是合法 URL：${s}`)
      continue
    }
    if (u.protocol !== 'https:') fail(`${at}: sources 必须是 https：${s}`)
    const host = u.hostname
    if (!SOURCE_DOMAINS.some((d) => host === d || host.endsWith('.' + d))) {
      fail(`${at}: sources 域名不在白名单：${host}`)
    }
    if (u.pathname === '/' || u.pathname === '') fail(`${at}: sources 不能是站点首页：${s}`)
  }

  // 二级小节结构：固定 6 个、顺序不可变
  const sections = [...body.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1].trim())
  if (sections.length !== HEADINGS.length || sections.some((h, i) => h !== HEADINGS[i])) {
    fail(`${at}: 二级小节必须是且顺序为 ${HEADINGS.map((h) => '## ' + h).join(' / ')}，实际：${sections.join(' | ') || '无'}`)
  }
  const sectionMap = new Map()
  const secMatches = [...body.matchAll(/^##\s+(.+)$/gm)]
  secMatches.forEach((m, i) => {
    const start = m.index + m[0].length
    const end = i + 1 < secMatches.length ? secMatches[i + 1].index : body.length
    sectionMap.set(m[1].trim(), body.slice(start, end))
  })

  const bodyNoCode = stripFences(body)
  const cjk = cjkCount(stripInlineCode(bodyNoCode))
  if (cjk < 700 || cjk > 2800) fail(`${at}: 正文汉字数 ${cjk}，要求 700–2800`)

  // 代码围栏只允许出现在「用法与示例」
  for (const [heading, secContent] of sectionMap) {
    if (heading !== '用法与示例' && /```/.test(secContent)) {
      fail(`${at}: 「${heading}」里出现了代码围栏，代码只允许放在「用法与示例」`)
    }
  }

  const answer = sectionMap.get('一句话答案') || ''
  const answerCjk = cjkCount(stripInlineCode(stripFences(answer)))
  if (answerCjk < 40 || answerCjk > 200) fail(`${at}: 「一句话答案」汉字数 ${answerCjk}，要求 40–200`)

  const keyInfo = checkKeyPointSection(sectionMap.get('关键点清单') || '', at)
  const exampleInfo = checkExampleSection(sectionMap.get('用法与示例') || '', at, id)

  const low = sectionMap.get('底层它是干嘛的') || ''
  if (/```/.test(low)) fail(`${at}: 「底层它是干嘛的」不允许放代码，只写职责`)
  const lowCjk = cjkCount(stripInlineCode(low))
  if (lowCjk < 60 || lowCjk > 400) fail(`${at}: 「底层它是干嘛的」汉字数 ${lowCjk}，要求 60–400（只讲它是干嘛的）`)

  const follow = sectionMap.get('追问与加分点') || ''
  const followBullets = follow.split('\n').filter((l) => /^\s*[-*]\s+/.test(l))
  if (followBullets.length < 4) fail(`${at}: 「追问与加分点」只有 ${followBullets.length} 条，要求 ≥4 条`)
  for (const b of followBullets) {
    if (cjkCount(stripInlineCode(b)) < 15) warn(`${at}: 「追问与加分点」有一条过短：${b.slice(0, 30)}`)
  }

  const pits = sectionMap.get('别踩的坑') || ''
  const pitBullets = pits.split('\n').filter((l) => /^\s*[-*]\s+/.test(l))
  if (pitBullets.length < 3) fail(`${at}: 「别踩的坑」只有 ${pitBullets.length} 条，要求 ≥3 条`)
  for (const b of pitBullets) {
    const missing = ['现象', '原因', '修'].filter((k) => !b.includes(k))
    if (missing.length) fail(`${at}: 「别踩的坑」有一条缺少 ${missing.join('/')}：${stripInlineCode(b).slice(0, 40)}`)
  }

  if (FORBIDDEN.test(raw)) fail(`${at}: 出现被禁止的话术（大厂原题/必考题/全网最全等）`)
  if (PURE_JAVA.test(bodyNoCode)) fail(`${at}: 出现「纯 JDK 模拟/手写简化版」这类写法（示例必须是真实 JDK 用法）`)

  return {
    rel, id, topic, title: fm.title, level: fm.level, cjk,
    keyRows: keyInfo.rows,
    apiTokens: keyInfo.apiTokens,
    points: exampleInfo.points,
    fences: exampleInfo.fences,
    javaFences: exampleInfo.java,
    sources: sources.length,
  }
}

// 收集文件
let files = []
if (dirArg) {
  const abs = path.resolve(ROOT, dirArg)
  if (!fs.existsSync(abs)) {
    console.error(`目录不存在：${dirArg}`)
    process.exit(1)
  }
  files = fs.readdirSync(abs).filter((f) => f.endsWith('.md')).map((f) => path.join(abs, f))
} else {
  if (!fs.existsSync(CONTENT_DIR)) {
    console.error('src/content/java-core 不存在（还没有 Java 核心内容）')
    process.exit(0)
  }
  files = fs.readdirSync(CONTENT_DIR).filter((f) => f.endsWith('.md')).map((f) => path.join(CONTENT_DIR, f))
}

console.log(`\n检查 ${files.length} 个 Java Markdown 文件${dirArg ? `（目录 ${dirArg}）` : ''}`)
const seenIds = new Map()
const rows = []
for (const file of files) {
  const r = checkFile(file)
  if (!r) continue
  if (seenIds.has(r.id)) fail(`id 重复：${r.id}（${seenIds.get(r.id)} 与 ${r.rel}）`)
  seenIds.set(r.id, r.rel)
  rows.push(r)
}

// 篇目完整性（全量模式）
if (!dirArg) {
  for (const [topic, ids] of Object.entries(EXPECTED)) {
    const found = rows.filter((r) => r.topic === topic).map((r) => r.id)
    const missing = ids.filter((id) => !found.includes(id))
    if (missing.length) {
      const msg = `${topic} 缺 ${missing.length} 篇：${missing.join(', ')}`
      if (strict) fail(msg)
      else warn(msg)
    }
  }
}

console.log('')
for (const r of rows.sort((a, b) => a.rel.localeCompare(b.rel))) {
  console.log(
    `- ${r.rel}  [${r.level}] CJK=${r.cjk} 关键点=${r.keyRows}行(${r.apiTokens} API) 示例=${r.points}点/${r.fences}段(java ${r.javaFences}) sources=${r.sources}`,
  )
}

const totalCjk = rows.reduce((s, r) => s + r.cjk, 0)
console.log(`\n==== Java 核心知识线 Markdown 校验（v1）====`)
console.log(`文章 ${rows.length} 篇，正文合计 ${totalCjk} 汉字，示例围栏 ${rows.reduce((s, r) => s + r.fences, 0)} 段`)
if (warnings.length) {
  console.log(`\n⚠️ ${warnings.length} 条警告`)
  warnings.forEach((w) => console.log('  - ' + w))
}
if (errors.length) {
  console.log(`\n❌ ${errors.length} 个错误`)
  errors.forEach((e) => console.log('  - ' + e))
  process.exit(1)
}
console.log('\n✅ 全部通过')