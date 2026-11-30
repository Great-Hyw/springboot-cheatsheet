#!/usr/bin/env node
/**
 * SQL / MySQL 语句速查 —— 独立审计器（verifier）
 *
 * 与 scripts/validate-sql.mjs 互补：本工具独立实现 schema 校验、官方文档可达性、
 * 跨模块污染、安全红线，并**在真实 MySQL 上执行每条 examples[].sql**。
 *
 * 用法：
 *   node tools/sql-audit/audit.mjs                       # 全量：结构 + 链接 + 执行
 *   node tools/sql-audit/audit.mjs --skip-links          # 跳过联网
 *   node tools/sql-audit/audit.mjs --skip-exec           # 跳过 MySQL 执行
 *   node tools/sql-audit/audit.mjs --relaxed             # 自测夹具用：放宽清单/条数
 *   node tools/sql-audit/audit.mjs --allow-missing       # 文件未到齐时降级为 info
 *   node tools/sql-audit/audit.mjs --strict              # 警告也导致 exit 1
 *
 * 输出：tools/sql-audit/report.json + report.md
 * 退出码：0 无错误；1 有错误；2 运行失败。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const OUT_DIR = path.join(ROOT, 'tools', 'sql-audit')

/* ------------------------------ 规范常量 ------------------------------ */

const FILES = {
  'sql-query.json': {
    author: 'content-data',
    modules: { 'sql-query': 14, 'sql-dml': 9 },
  },
  'sql-ddl.json': {
    author: 'content-core',
    modules: { 'sql-ddl': 10, 'sql-index': 7, 'sql-transaction': 8 },
  },
  'sql-mysql.json': {
    author: 'content-linux-a',
    modules: { 'sql-function': 11, 'sql-mysql': 11 },
  },
}

const MODULE_ORDER = [
  'sql-query', 'sql-dml', 'sql-ddl', 'sql-index',
  'sql-transaction', 'sql-function', 'sql-mysql',
]

const IDS = {
  'sql-query': [
    'sql-select', 'sql-where', 'sql-order-by', 'sql-limit', 'sql-distinct', 'sql-group-by',
    'sql-having', 'sql-inner-join', 'sql-left-join', 'sql-union', 'sql-subquery', 'sql-exists',
    'sql-cte', 'sql-recursive-cte',
  ],
  'sql-dml': [
    'sql-insert', 'sql-insert-select', 'sql-update', 'sql-delete', 'sql-replace', 'sql-upsert',
    'sql-truncate', 'sql-insert-ignore', 'sql-delete-join',
  ],
  'sql-ddl': [
    'sql-create-database', 'sql-create-table', 'sql-data-types', 'sql-primary-key',
    'sql-constraints', 'sql-foreign-key', 'sql-alter-table', 'sql-drop-table', 'sql-create-view',
    'sql-charset-collation',
  ],
  'sql-index': [
    'sql-create-index', 'sql-composite-index', 'sql-explain', 'sql-covering-index',
    'sql-index-not-used', 'sql-index-hint', 'sql-prefix-index',
  ],
  'sql-transaction': [
    'sql-start-transaction', 'sql-commit-rollback', 'sql-savepoint', 'sql-isolation-level',
    'sql-select-for-update', 'sql-select-for-share', 'sql-deadlock', 'sql-lock-wait-timeout',
  ],
  'sql-function': [
    'sql-count', 'sql-aggregate', 'sql-round', 'sql-string', 'sql-date', 'sql-null', 'sql-case',
    'sql-json', 'sql-row-number', 'sql-rank', 'sql-sum-over',
  ],
  'sql-mysql': [
    'sql-show-databases', 'sql-show-create-table', 'sql-show-index', 'sql-describe',
    'sql-show-variables', 'sql-show-processlist', 'sql-show-engine-innodb', 'sql-grant',
    'sql-show-engines', 'sql-slow-query', 'sql-optimize-table',
  ],
}

const ALL_IDS = MODULE_ORDER.flatMap((m) => IDS[m])
const ID_SET = new Set(ALL_IDS)
const ID_TO_MODULE = new Map(MODULE_ORDER.flatMap((m) => IDS[m].map((id) => [id, m])))
const MODULES = new Set(MODULE_ORDER)

const MARKETING = [
  '史上最全', '史上最强', '最强', '必考', '吊打', '秒杀', '绝绝子', 'yyds', '干货满满',
  '千万不要错过', '一文搞定', '一文掌握', '彻底掌握', '深入浅出', '面试必问', '无敌', '神器',
]
const FORBIDDEN_SOURCE = /(csdn\.net|juejin\.cn|zhihu\.com|cnblogs\.com|w3school|runoob|jianshu\.com)/i

const DOC_RE = /^https:\/\/dev\.mysql\.com\/doc\/refman\/(8\.0|8\.4)\/en\/([a-z0-9_-]+)\.html$/

const MYSQL_BIN = process.env.MYSQL_BIN || 'mysql'
const MYSQL_HOST = process.env.SQL_AUDIT_HOST || '127.0.0.1'
const MYSQL_PORT = process.env.SQL_AUDIT_PORT || '3307'
const MYSQL_USER = process.env.SQL_AUDIT_USER || 'root'
const TEST_DB = 'sqlqa_audit'

/* ------------------------------ 工具函数 ------------------------------ */

const fnv1a = (s) => {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

const cjkLen = (s) => (String(s ?? '').match(/[\u4e00-\u9fa5]/g) || []).length
const visibleLen = (s) => String(s ?? '').replace(/\s+/g, '').length

function stripSqlStrings(sql) {
  // 把 '...' 与 "..." 内容替换为空格，避免字符串里的关键字误伤
  return String(sql).replace(/'(?:[^'\\]|\\.|'')*'/g, "''").replace(/"(?:[^"\\]|\\.|"")*"/g, '""')
}

/* ------------------------------ 结果收集 ------------------------------ */

const issues = []
const add = (severity, code, file, id, message, extra = {}) => {
  issues.push({ severity, code, file, id: id || null, message, ...extra })
}
const err = (code, file, id, message, extra) => add('error', code, file, id, message, extra)
const warn = (code, file, id, message, extra) => add('warning', code, file, id, message, extra)
const info = (code, file, id, message, extra) => add('info', code, file, id, message, extra)

/* ------------------------------ MySQL 执行 ------------------------------ */

function mysqlAvailable() {
  const args = ['-h', MYSQL_HOST, '-P', MYSQL_PORT, '-u', MYSQL_USER, '--batch', '--skip-column-names', '-e', 'SELECT VERSION();']
  const r = spawnSync(MYSQL_BIN, args, { encoding: 'utf8', timeout: 8000 })
  if (r.error || r.status !== 0) {
    return { ok: false, version: null, error: r.error ? r.error.message : (r.stderr || '').trim() }
  }
  return { ok: true, version: String(r.stdout).trim() }
}

const MYSQL_BASE_ARGS = [
  '-h', MYSQL_HOST, '-P', MYSQL_PORT, '-u', MYSQL_USER,
  '--default-character-set=utf8mb4', '--batch', '--raw', '--skip-column-names',
]

function runMysql(sql, dbName, timeoutMs) {
  const args = [...MYSQL_BASE_ARGS]
  if (dbName) args.push(dbName)
  const started = Date.now()
  const r = spawnSync(MYSQL_BIN, args, {
    input: sql,
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 32 * 1024 * 1024,
  })
  const durationMs = Date.now() - started
  if (r.error && r.error.code === 'ETIMEDOUT') {
    return { ok: false, timeout: true, durationMs, stdout: r.stdout || '', stderr: 'execution timeout' }
  }
  if (r.error) {
    return { ok: false, timeout: false, durationMs, stdout: r.stdout || '', stderr: `spawn error: ${r.error.message}` }
  }
  const stderr = String(r.stderr || '')
  const m = stderr.match(/ERROR (\d+) \(([0-9A-Z]+)\)(?: at line (\d+))?: ([\s\S]*)/)
  return {
    ok: r.status === 0 && !m,
    timeout: false,
    durationMs,
    stdout: String(r.stdout || ''),
    stderr,
    errorCode: m ? Number(m[1]) : null,
    sqlState: m ? m[2] : null,
    errorMessage: m ? m[4].split('\n')[0].trim() : null,
  }
}

function resetDatabase(timeoutMs) {
  const sql = `DROP DATABASE IF EXISTS ${TEST_DB};\nCREATE DATABASE ${TEST_DB} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;\n`
  const r = runMysql(sql, null, timeoutMs)
  if (!r.ok) return r
  const seed = runMysql(FIXTURE_SQL, TEST_DB, timeoutMs)
  return seed
}

const FIXTURE_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  username VARCHAR(64),
  name VARCHAR(64) NOT NULL,
  email VARCHAR(128),
  password VARCHAR(128),
  age INT,
  status VARCHAR(16) DEFAULT 'active',
  city VARCHAR(64),
  phone VARCHAR(32),
  balance DECIMAL(12,2) DEFAULT 0.00,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  profile JSON,
  UNIQUE KEY uk_users_email (email),
  KEY idx_users_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS orders (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  order_no VARCHAR(64),
  amount DECIMAL(12,2) DEFAULT 0.00,
  total DECIMAL(12,2) DEFAULT 0.00,
  status VARCHAR(32) DEFAULT 'pending',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_orders_user (user_id),
  KEY idx_orders_user_status (user_id, status),
  KEY idx_orders_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  order_id BIGINT NOT NULL,
  product_id BIGINT,
  product_name VARCHAR(128),
  price DECIMAL(12,2),
  quantity INT DEFAULT 1,
  qty INT DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_items_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS products (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(128) NOT NULL,
  price DECIMAL(12,2),
  stock INT DEFAULT 0,
  category_id BIGINT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS categories (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(64)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS employees (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(64),
  dept_id BIGINT,
  salary DECIMAL(12,2),
  hired_at DATE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS departments (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(64)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS students (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(64),
  class_id BIGINT,
  score DECIMAL(6,2)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS scores (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  student_id BIGINT,
  subject VARCHAR(32),
  score DECIMAL(6,2)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS demo_tx (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  amount DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS logs (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT,
  action VARCHAR(64),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO users (id, username, name, email, age, status, city, balance, profile) VALUES
  (1, 'alice', '爱丽丝', 'alice@example.com', 28, 'active', '北京', 100.00, '{"name":"爱丽丝","city":"北京","tags":["vip","new"]}'),
  (2, 'bob', '鲍勃', 'bob@example.com', 32, 'active', '上海', 250.50, '{"name":"鲍勃","city":"上海","tags":["vip"]}'),
  (3, 'carol', '卡罗尔', 'carol@example.com', 25, 'inactive', '广州', 0.00, '{"name":"卡罗尔","city":"广州","tags":[]}'),
  (4, 'dave', '戴夫', 'dave@example.com', 40, 'active', '北京', 999.99, '{"name":"戴夫","city":"北京","tags":["vip","old"]}'),
  (5, 'eve', '伊芙', 'eve@example.com', NULL, 'active', '深圳', 10.00, '{"name":"伊芙","city":"深圳","tags":[]}');

INSERT INTO orders (id, user_id, order_no, amount, total, status) VALUES
  (1, 1, 'A1001', 100.00, 100.00, 'paid'),
  (2, 1, 'A1002', 50.00, 50.00, 'pending'),
  (3, 2, 'A1003', 300.00, 300.00, 'paid'),
  (4, 3, 'A1004', 0.00, 0.00, 'cancelled'),
  (5, 2, 'A1005', 88.00, 88.00, 'paid'),
  (6, 5, 'A1006', 12.50, 12.50, 'pending');

INSERT INTO order_items (id, order_id, product_id, product_name, price, quantity, qty) VALUES
  (1, 1, 1, '键盘', 80.00, 1, 1),
  (2, 1, 2, '鼠标', 20.00, 1, 1),
  (3, 2, 2, '鼠标', 25.00, 2, 2),
  (4, 3, 3, '显示器', 300.00, 1, 1),
  (5, 5, 1, '键盘', 88.00, 1, 1),
  (6, 6, 4, 'U 盘', 12.50, 1, 1);

INSERT INTO products (id, name, price, stock, category_id) VALUES
  (1, '键盘', 80.00, 100, 1),
  (2, '鼠标', 25.00, 200, 1),
  (3, '显示器', 300.00, 30, 2),
  (4, 'U 盘', 12.50, 500, 1);

INSERT INTO categories (id, name) VALUES (1, '外设'), (2, '显示器');

INSERT INTO employees (id, name, dept_id, salary, hired_at) VALUES
  (1, '张三', 1, 8000.00, '2020-01-01'),
  (2, '李四', 1, 9000.00, '2021-03-15'),
  (3, '王五', 2, 12000.00, '2019-07-01'),
  (4, '赵六', 2, 7000.00, '2023-11-11');

INSERT INTO departments (id, name) VALUES (1, '研发部'), (2, '市场部');

INSERT INTO students (id, name, class_id, score) VALUES
  (1, '学生A', 1, 88.50), (2, '学生B', 1, 92.00), (3, '学生C', 2, 76.00), (4, '学生D', 2, 59.50);

INSERT INTO scores (id, student_id, subject, score) VALUES
  (1, 1, '数学', 88.50), (2, 1, '语文', 76.00), (3, 2, '数学', 92.00),
  (4, 2, '语文', 85.00), (5, 3, '数学', 76.00), (6, 4, '语文', 59.50);

INSERT INTO logs (id, user_id, action) VALUES
  (1, 1, 'login'), (2, 1, 'view'), (3, 2, 'login'), (4, 3, 'logout'), (5, 1, 'logout');
`

const FIXTURE_DEP_CODES = new Set([1146, 1054, 1049, 1051, 1109, 1146])
const CONSTRAINT_CODES = new Set([1062, 1451, 1452, 1217, 1216, 1553, 1822, 1364, 1048])
const PRIV_CODES = new Set([1044, 1142, 1227, 1370, 1410, 1396])

function classifyExecError(code, timeout) {
  if (timeout) return 'EXEC_TIMEOUT'
  if (code === 1064 || code === 1065) return 'EXEC_SYNTAX'
  if (code === 1055) return 'EXEC_ONLY_FULL_GROUP_BY'
  if (code === 1052) return 'EXEC_AMBIGUOUS_COLUMN'
  if (CONSTRAINT_CODES.has(code)) return 'EXEC_CONSTRAINT'
  if (PRIV_CODES.has(code)) return 'EXEC_PRIVILEGE'
  if (FIXTURE_DEP_CODES.has(code)) return 'EXEC_FIXTURE_DEPENDENCY'
  return 'EXEC_ERROR'
}

/* ------------------------------ 静态校验 ------------------------------ */

function readJson(file, dir) {
  const p = path.join(dir, file)
  try {
    return { data: JSON.parse(fs.readFileSync(p, 'utf8')), raw: true }
  } catch (e) {
    return { data: null, error: e.message }
  }
}

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0
}
function isStringArray(v, min, max) {
  return Array.isArray(v) && v.length >= min && v.length <= max && v.every(isNonEmptyString)
}

function checkSqlLint(sql, file, id, where) {
  const s = String(sql)
  const code = stripSqlStrings(s)
  // 占位符（示例必须可执行）
  if (/<(?:[A-Za-z\u4e00-\u9fa5][^<>\n]{0,19})>/.test(s)) {
    err('EXAMPLE_PLACEHOLDER', file, id, `${where} 含 <占位符>，示例必须可直接执行：${s.slice(0, 80)}`)
  }
  // 提示符
  if (/^\s*(\$|mysql>)\s/m.test(s)) {
    err('EXAMPLE_PROMPT', file, id, `${where} 含命令行提示符，示例不应带 $ / mysql>`)
  }
  // 引号/括号平衡（去字符串后）
  const single = (code.match(/'/g) || []).length
  if (single % 2 !== 0) warn('UNBALANCED_QUOTES', file, id, `${where} 单引号数量为奇数，可能不完整`)
  let depth = 0
  let parenBad = false
  for (const ch of code) {
    if (ch === '(') depth++
    else if (ch === ')') { depth--; if (depth < 0) { parenBad = true; break } }
  }
  if (parenBad || depth !== 0) warn('UNBALANCED_PARENS', file, id, `${where} 括号不平衡`)
  // 危险系统库
  if (/\b(DROP|TRUNCATE|ALTER)\s+(DATABASE|SCHEMA)\s+`?(mysql|sys|information_schema|performance_schema)`?/i.test(code)) {
    err('SYSTEM_DB_PROTECTED', file, id, `${where} 不得操作系统库`)
  }
  if (/\b(GRANT|REVOKE)\b/i.test(code) && /\bALL(\s+PRIVILEGES)?\b/i.test(code)) {
    err('GRANT_TOO_BROAD', file, id, `${where} 使用了 GRANT ALL / ALL PRIVILEGES，违反最小权限红线`)
  }
  if (/'root'@/i.test(s)) {
    err('GRANT_ROOT', file, id, `${where} 直接给 root 授权，违反安全红线`)
  }
  // 破坏性语句无 WHERE
  const trimmed = code.trim().replace(/^(START\s+TRANSACTION|BEGIN)\s*;\s*/i, '')
  if (/^(UPDATE|DELETE)\b/i.test(trimmed) && !/\bWHERE\b/i.test(trimmed)) {
    err('DESTRUCTIVE_NO_WHERE', file, id, `${where} 的 UPDATE/DELETE 没有 WHERE，示例会全表修改/删除：${s.slice(0, 100)}`)
  }
  // 示例不应是纯注释
  const noComments = code.split('\n').filter((l) => l.trim() && !l.trim().startsWith('--') && !l.trim().startsWith('#')).join('\n')
  if (!noComments.trim()) err('EXAMPLE_EMPTY', file, id, `${where} 去掉注释后没有可执行内容`)
  // 展示符号
  if (/\.\.\./.test(code)) warn('EXAMPLE_ELLIPSIS', file, id, `${where} 含省略号 "..."; 示例应完整可执行`)
}

function checkItem(file, cfg, item, idx, opts) {
  const id = item && item.id
  const where = `items[${idx}]${id ? ` ${id}` : ''}`
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    err('ITEM_TYPE', file, null, `${where} 必须是对象`)
    return
  }
  if (!isNonEmptyString(id) || !/^sql-[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) {
    err('ID_FORMAT', file, id, 'id 必须是 sql- 前缀的 kebab-case')
  } else if (!ID_SET.has(id)) {
    err('ID_NOT_IN_SPEC', file, id, `id 不在 SQL-SPEC 第 3 节清单：${id}`)
  }
  if (!isNonEmptyString(item.module) || !MODULES.has(item.module)) {
    err('MODULE_INVALID', file, id, `module 必须是七个模块之一（实际 ${item.module}）`)
  } else if (!(item.module in cfg.modules)) {
    err('MODULE_NOT_ALLOWED', file, id, `module ${item.module} 不属于 ${file}（本文件允许：${Object.keys(cfg.modules).join('、')}）`)
  } else if (ID_SET.has(id) && ID_TO_MODULE.get(id) !== item.module) {
    err('MODULE_ID_MISMATCH', file, id, `模块归属错误：SQL-SPEC 中 ${id} 属于 ${ID_TO_MODULE.get(id)}，实际 ${item.module}`)
  }
  if (!isNonEmptyString(item.name) || !/^[A-Z][A-Z0-9 ]*$/.test(item.name)) {
    err('NAME_FORMAT', file, id, 'name 必须是全大写语句名，如 SELECT / CREATE TABLE')
  }
  if (!['入门', '进阶'].includes(item.level)) err('LEVEL_INVALID', file, id, 'level 必须是 入门 或 进阶')
  if (!isNonEmptyString(item.tagline) || cjkLen(item.tagline) > 22) {
    err('TAGLINE_TOO_LONG', file, id, `tagline 必须非空且 ≤22 汉字（当前 ${cjkLen(item.tagline)}）`)
  }
  if (!isNonEmptyString(item.plain) || visibleLen(item.plain) < 60 || visibleLen(item.plain) > 180) {
    err('PLAIN_LENGTH', file, id, `plain 必须是 60–180 可见字符（当前 ${visibleLen(item.plain)}）`)
  }
  if (!isNonEmptyString(item.syntax)) {
    err('SYNTAX_MISSING', file, id, 'syntax 不能为空')
  } else if (isNonEmptyString(item.name)) {
    const first = String(item.name).trim().split(/\s+/)[0]
    if (!item.syntax.trim().toUpperCase().startsWith(first.toUpperCase())) {
      err('SYNTAX_START', file, id, `syntax 应以 ${first} 开头（当前：${item.syntax.trim().slice(0, 40)}）`)
    }
  }
  if (!isStringArray(item.keyPoints, 3, 5)) err('KEYPOINTS_COUNT', file, id, 'keyPoints 必须是 3–5 条非空字符串')
  if (!isStringArray(item.pitfalls, 1, 3)) err('PITFALLS_COUNT', file, id, 'pitfalls 必须是 1–3 条非空字符串')
  if (!isStringArray(item.tags, 2, 5)) err('TAGS_COUNT', file, id, 'tags 必须是 2–5 个检索词')

  // related
  if (!isStringArray(item.related, 2, 4)) {
    err('RELATED_COUNT', file, id, 'related 必须是 2–4 个 id')
  } else {
    for (const r of item.related) {
      if (!ID_SET.has(r)) err('RELATED_UNKNOWN', file, id, `related 引用了不存在的 id：${r}`)
      if (r === id) err('RELATED_SELF', file, id, 'related 不能引用自己')
    }
  }

  // versionNote
  if (item.versionNote !== null && item.versionNote !== undefined) {
    if (!isNonEmptyString(item.versionNote)) err('VERSION_NOTE_FORMAT', file, id, 'versionNote 必须是 null 或非空字符串')
    else if (/据说|网上|好像|貌似|应该/.test(item.versionNote)) {
      warn('VERSION_NOTE_UNSOURCED', file, id, `versionNote 用了不确定措辞：${item.versionNote.slice(0, 60)}`)
    }
  }

  // docs
  if (!Array.isArray(item.docs) || item.docs.length < 1 || item.docs.length > 2) {
    err('DOCS_COUNT', file, id, 'docs 必须是 1–2 条')
  } else {
    const seen = new Set()
    item.docs.forEach((d, i) => {
      if (!d || !isNonEmptyString(d.label) || !isNonEmptyString(d.url)) {
        return err('DOCS_FORMAT', file, id, `docs[${i}] 必须含 label/url`)
      }
      const m = String(d.url).match(DOC_RE)
      if (!m) {
        err('DOC_URL_INVALID', file, id, `docs[${i}] 不是 MySQL 8.0/8.4 手册具体页面：${d.url}`)
        return
      }
      if (seen.has(d.url)) warn('DOC_DUPLICATE', file, id, `docs 重复 URL：${d.url}`)
      seen.add(d.url)
      if (FORBIDDEN_SOURCE.test(d.url)) err('DOC_BAD_SOURCE', file, id, `docs 来自二手站点：${d.url}`)
    })
  }

  // examples
  const examples = Array.isArray(item.examples) ? item.examples : []
  if (examples.length < 2 || examples.length > 4) {
    err('EXAMPLES_COUNT', file, id, `examples 必须是 2–4 条（当前 ${examples.length}）`)
  } else {
    examples.forEach((ex, i) => {
      const ew = `examples[${i}]`
      if (!ex || typeof ex !== 'object' || Array.isArray(ex)) {
        return err('EXAMPLE_FORMAT', file, id, `${ew} 必须是 {desc, sql} 对象`)
      }
      if (!isNonEmptyString(ex.desc)) err('EXAMPLE_DESC_MISSING', file, id, `${ew}.desc 不能为空`)
      if (!isNonEmptyString(ex.sql)) return err('EXAMPLE_SQL_EMPTY', file, id, `${ew}.sql 不能为空`)
      const sql = String(ex.sql).trim()
      if (!/;\s*$/.test(sql)) err('EXAMPLE_NOT_SEMICOLON', file, id, `${ew}.sql 应以分号结尾`)
      if (sql.length > 2000) warn('EXAMPLE_TOO_LONG', file, id, `${ew}.sql 过长（${sql.length} 字符）`)
      checkSqlLint(sql, file, id, ew)
    })
  }

  // 安全红线：破坏性语句必须有后果说明
  const text = [item.plain, ...(item.keyPoints || []), ...(item.pitfalls || []), ...examples.map((e) => `${e.desc} ${e.sql}`)].join('\n')
  const hasConsequence = /备份|不可恢复|无法回滚|无法恢复|先 ?SELECT|先查询|确认|谨慎|误删|生产|全表|所有行|整表/.test(text)
  if (['sql-delete', 'sql-truncate', 'sql-drop-table', 'sql-update', 'sql-delete-join', 'sql-alter-table'].includes(id) && !hasConsequence) {
    warn('DESTRUCTIVE_NO_CONSEQUENCE', file, id, '破坏性语句未在 plain/pitfalls 提醒备份、先验证或不可恢复后果')
  }
  if (examples.some((e) => /^\s*GRANT\b/i.test(String(e.sql || '')))) {
    if (examples.some((e) => /GRANT\s+ALL\b|ALL\s+PRIVILEGES/i.test(String(e.sql || '')))) {
      err('GRANT_TOO_BROAD', file, id, 'GRANT 示例使用 ALL/ALL PRIVILEGES，应只演示最小权限')
    }
    if (examples.some((e) => /WITH\s+GRANT\s+OPTION/i.test(String(e.sql || '')))) {
      warn('GRANT_GRANT_OPTION', file, id, 'GRANT 示例带 WITH GRANT OPTION，权限可转授，建议避免')
    }
    if (examples.some((e) => /TO\s+'[^']+'@'%'/i.test(String(e.sql || '')))) {
      warn('GRANT_WILDCARD_HOST', file, id, "GRANT 示例使用 '%' 任意主机，建议用具体 host 或 localhost")
    }
  }

  // 营销词
  const marketingText = [item.tagline, item.plain, ...(item.keyPoints || []), ...(item.pitfalls || []), ...examples.map((e) => e.desc)].join('\n')
  for (const bad of MARKETING) {
    if (marketingText.includes(bad)) err('MARKETING_WORD', file, id, `出现营销/夸张词「${bad}」`)
  }

  // 跨模块污染（启发式，warning）
  const allText = `${text}\n${item.syntax || ''}`
  const contaminations = [
    { re: /SHOW\s+(PROCESSLIST|ENGINE|VARIABLES|STATUS)|SET\s+GLOBAL|OPTIMIZE\s+TABLE|FLUSH\s+/i, when: (m) => m === 'sql-query' || m === 'sql-dml', msg: '查询/增删改模块出现运维语句' },
    { re: /最左前缀|覆盖索引|回表|filesort|执行计划/i, when: (m) => m === 'sql-transaction', msg: '事务模块出现索引原理内容' },
    { re: /最左前缀|覆盖索引|回表|USE\s+INDEX|FORCE\s+INDEX|IGNORE\s+INDEX/i, when: (m) => m === 'sql-function', msg: '函数模块出现索引提示/原理内容' },
    { re: /窗口函数|OVER\s*\(|ROW_NUMBER|WITH\s+RECURSIVE/i, when: (m) => m === 'sql-mysql', msg: '运维模块出现函数/窗口内容' },
    { re: /隔离级别|锁等待|死锁|REPEATABLE\s+READ/i, when: (m) => m === 'sql-ddl' || m === 'sql-index', msg: 'DDL/索引模块出现事务隔离内容' },
  ]
  for (const c of contaminations) {
    if (c.when(item.module) && c.re.test(allText)) {
      warn('CROSS_MODULE', file, id, `疑似跨模块内容：${c.msg}`)
    }
  }
  if (item.module === 'sql-mysql' && examples.length) {
    const firstWords = examples.map((e) => String(e.sql || '').trim().match(/^(--[^\n]*\n\s*)*([A-Za-z]+)/)?.[2]?.toUpperCase() || '?')
    if (firstWords.every((w) => ['SELECT', 'WITH'].includes(w))) {
      warn('CROSS_MODULE_QUERY', file, id, '运维模块的示例全是普通 SELECT，可能更像查询内容')
    }
  }
}

/* ------------------------------ 链接校验 ------------------------------ */

const LINK_CACHE = path.join(OUT_DIR, '.cache', 'links.json')
const LINK_TTL = 7 * 24 * 3600 * 1000

function loadLinkCache() {
  try {
    return JSON.parse(fs.readFileSync(LINK_CACHE, 'utf8'))
  } catch {
    return {}
  }
}
function saveLinkCache(cache) {
  fs.mkdirSync(path.dirname(LINK_CACHE), { recursive: true })
  fs.writeFileSync(LINK_CACHE, JSON.stringify(cache, null, 2))
}

async function probe(url, timeoutMs) {
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    })
    return res.status
  } catch (e) {
    return 0
  }
}

async function checkLinks(urls, opts, warningsCount) {
  const cache = loadLinkCache()
  const now = Date.now()
  const results = []
  const queue = [...urls]
  const concurrency = opts.concurrency
  let idx = 0
  async function worker() {
    while (idx < queue.length) {
      const url = queue[idx++]
      const cached = cache[url]
      let status
      let viaMirror = false
      if (cached && now - cached.fetchedAt < LINK_TTL) {
        status = cached.status
        viaMirror = !!cached.viaMirror
      } else {
        status = await probe(url, opts.timeout)
        // dev.mysql.com 在本环境常返回 403（机器人拦截）：改用 Oracle 官方镜像复核页面是否存在
        if (status === 403 || status === 0 || status >= 500) {
          const m = url.match(DOC_RE)
          if (m) {
            const mirror = `https://docs.oracle.com/cd/E17952_01/mysql-${m[1]}-en/${m[2]}.html`
            const mirrorStatus = await probe(mirror, opts.timeout)
            if (mirrorStatus === 200) {
              status = 200
              viaMirror = true
            } else if (mirrorStatus === 404) {
              status = 404
            } else if (mirrorStatus === 0) {
              status = 0
            }
            cache[mirror] = { status: mirrorStatus, fetchedAt: now, viaMirror: false }
          }
        }
        cache[url] = { status, fetchedAt: now, viaMirror }
      }
      results.push({ url, status, viaMirror, cached: !!cached })
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker))
  saveLinkCache(cache)
  return results
}

/* ------------------------------ 主流程 ------------------------------ */

function parseArgs(argv) {
  const opts = {
    dataDir: path.join(ROOT, 'src', 'data'),
    json: path.join(OUT_DIR, 'report.json'),
    md: path.join(OUT_DIR, 'report.md'),
    skipLinks: false,
    skipExec: false,
    relaxed: false,
    allowMissing: false,
    strict: false,
    verbose: false,
    timeout: 25000,
    concurrency: 5,
    execTimeout: 10000,
    sampleRatio: 0.4,
    minPerModule: 3,
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const val = () => {
      const v = argv[i + 1]
      if (v === undefined || v.startsWith('--')) throw new Error(`参数 ${a} 缺少值`)
      i++
      return v
    }
    switch (a) {
      case '--data-dir': opts.dataDir = path.resolve(val()); break
      case '--json': opts.json = path.resolve(val()); break
      case '--md': opts.md = path.resolve(val()); break
      case '--skip-links': opts.skipLinks = true; break
      case '--skip-exec': opts.skipExec = true; break
      case '--relaxed': opts.relaxed = true; break
      case '--allow-missing': opts.allowMissing = true; break
      case '--strict': opts.strict = true; break
      case '--verbose': opts.verbose = true; break
      case '--timeout': opts.timeout = Number(val()); break
      case '--concurrency': opts.concurrency = Number(val()); break
      case '--exec-timeout': opts.execTimeout = Number(val()); break
      case '--sample-ratio': opts.sampleRatio = Number(val()); break
      case '--help': opts.help = true; break
      default: throw new Error(`未知参数：${a}`)
    }
  }
  return opts
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    console.log('node tools/sql-audit/audit.mjs [--skip-links] [--skip-exec] [--relaxed] [--allow-missing] [--strict] [--json p] [--md p]')
    return
  }
  fs.mkdirSync(OUT_DIR, { recursive: true })

  const files = fs.existsSync(opts.dataDir)
    ? fs.readdirSync(opts.dataDir).filter((f) => /^sql-.*\.json$/.test(f))
    : []
  for (const f of files) if (!(f in FILES)) warn('UNKNOWN_FILE', f, null, `不在 SQL-SPEC 约定文件清单内：${f}`)

  const seenIds = new Map()
  const fileReports = []
  const sampleCandidates = []
  const moduleItems = new Map(MODULE_ORDER.map((m) => [m, []]))
  const allItems = []

  for (const [file, cfg] of Object.entries(FILES)) {
    const exists = files.includes(file)
    if (!exists) {
      add(opts.allowMissing ? 'info' : 'error', 'FILE_MISSING', file, null, `缺少数据文件 ${file}`)
      fileReports.push({ file, exists: false, count: 0, expected: Object.values(cfg.modules).reduce((a, b) => a + b, 0) })
      continue
    }
    const { data, error } = readJson(file, opts.dataDir)
    if (error) {
      err('JSON_PARSE', file, null, `JSON 解析失败：${error}`)
      fileReports.push({ file, exists: true, count: 0, parseError: error })
      continue
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      err('FILE_FORMAT', file, null, '顶层必须是对象 {generatedBy, items}')
      continue
    }
    if (data.generatedBy !== cfg.author) {
      err('GENERATED_BY_MISMATCH', file, null, `generatedBy 应为 ${cfg.author}，实际 ${data.generatedBy}`)
    }
    if (!Array.isArray(data.items)) {
      err('ITEMS_NOT_ARRAY', file, null, 'items 必须是数组')
      continue
    }
    const expectedTotal = Object.values(cfg.modules).reduce((a, b) => a + b, 0)
    if (data.items.length !== expectedTotal) {
      add(opts.relaxed ? 'warning' : 'error', 'ITEM_COUNT_MISMATCH', file, null, `应有 ${expectedTotal} 条，实际 ${data.items.length}`)
    }
    data.items.forEach((item, i) => {
      checkItem(file, cfg, item, i, opts)
      if (item && item.id) {
        if (seenIds.has(item.id)) err('DUPLICATE_ID', file, item.id, `id 与 ${seenIds.get(item.id)} 重复`)
        else seenIds.set(item.id, file)
        allItems.push({ file, item })
        if (item.module && moduleItems.has(item.module)) moduleItems.get(item.module).push(item)
      }
    })
    // 模块内 id 清单与条数
    for (const [mod, count] of Object.entries(cfg.modules)) {
      const items = data.items.filter((it) => it && it.module === mod)
      if (items.length !== count) {
        add(opts.relaxed ? 'warning' : 'error', 'MODULE_COUNT_MISMATCH', file, mod, `模块 ${mod} 应有 ${count} 条，实际 ${items.length}`)
      }
      if (!opts.relaxed) {
        const got = new Set(items.map((it) => it.id))
        const want = IDS[mod]
        const missing = want.filter((id) => !got.has(id))
        const extra = [...got].filter((id) => !want.includes(id))
        if (missing.length) err('MODULE_ID_MISSING', file, mod, `模块 ${mod} 缺少 id：${missing.join('、')}`)
        if (extra.length) err('MODULE_ID_EXTRA', file, mod, `模块 ${mod} 多出 id：${extra.join('、')}`)
      }
    }
    fileReports.push({
      file,
      exists: true,
      count: data.items.length,
      expected: expectedTotal,
      modules: Object.fromEntries(Object.entries(cfg.modules).map(([m, c]) => [m, { expected: c, actual: data.items.filter((it) => it?.module === m).length }])),
    })
  }

  if (!opts.relaxed) {
    const presentModules = new Set(Object.values(FILES).flatMap((cfg) => Object.keys(cfg.modules)).filter((m) => fileReports.some((fr) => fr.exists && fr.modules && m in (fr.modules || {}))))
    const missingGlobal = ALL_IDS.filter((id) => !seenIds.has(id) && presentModules.has(ID_TO_MODULE.get(id)))
    if (missingGlobal.length) err('GLOBAL_ID_MISSING', '全局', null, `全站缺 id：${missingGlobal.join('、')}`)
  }

  // 抽样：每模块 max(min, round(count*ratio))，确定性
  for (const [mod, items] of moduleItems) {
    const sorted = [...items].sort((a, b) => fnv1a(`${a.file}:${a.id}`) - fnv1a(`${b.file}:${b.id}`))
    const take = Math.min(sorted.length, Math.max(opts.minPerModule, Math.round(sorted.length * opts.sampleRatio)))
    for (const it of sorted.slice(0, take)) sampleCandidates.push({ module: mod, file: allItems.find((x) => x.item.id === it.id)?.file, id: it.id, name: it.name })
  }

  // 链接
  let linkResults = []
  if (!opts.skipLinks) {
    const urls = [...new Set(allItems.flatMap(({ item }) => (item.docs || []).map((d) => d?.url).filter((u) => DOC_RE.test(String(u)))))].sort()
    if (urls.length) {
      if (opts.verbose) console.log(`检查 ${urls.length} 个官方文档链接…`)
      linkResults = await checkLinks(urls, opts)
      for (const r of linkResults) {
        if (r.status === 200) {
          if (r.viaMirror) info('LINK_MIRROR_OK', 'docs', null, `${r.url} → dev.mysql.com 被拦，经 Oracle 官方镜像验证页面存在（200）`)
        } else if (r.status === 404 || r.status === 410) {
          err('LINK_NOT_FOUND', 'docs', null, `官方文档页面不存在（HTTP ${r.status}）：${r.url}`)
        } else if (r.status === 0) {
          warn('LINK_UNREACHABLE', 'docs', null, `网络不可达，未完成核对：${r.url}`)
        } else {
          warn('LINK_BLOCKED', 'docs', null, `dev.mysql.com 返回 HTTP ${r.status}（本环境反爬），且镜像复核失败：${r.url}`)
        }
      }
    }
  }

  // 执行验证
  let execSummary = { enabled: false }
  const execDetails = []
  if (!opts.skipExec) {
    const db = mysqlAvailable()
    if (!db.ok) {
      warn('MYSQL_UNAVAILABLE', 'mysql', null, `MySQL 不可用，跳过执行验证：${db.error}`)
      execSummary = { enabled: false, error: db.error }
    } else {
      if (opts.verbose) console.log(`MySQL ${db.version} 可用，开始执行 ${allItems.length} 条的 examples…`)
      const baselineUsers = listUsers()
      const baselineDbs = listDatabases()
      const byFile = {}
      let ddlShadowCount = 0
      for (const { file, item } of allItems) {
        if (!Array.isArray(item.examples) || !item.examples.length) continue
        const reset = resetDatabase(opts.execTimeout)
        if (!reset.ok) {
          warn('MYSQL_RESET_FAILED', file, item.id, `重置测试库失败：${reset.errorMessage || reset.stderr}`)
          continue
        }
        // DDL 影子：若示例会重建演示表，先移除 fixture 同表，确保 CREATE TABLE 定义本身被真实执行（而非 IF NOT EXISTS 空转）
        const needsDdlShadow = item.examples.some((ex) => String(ex?.sql || '').split(';').some((stmt) => /^\s*(?:--[^\n]*\n\s*)*create\s+table\s+(?:if\s+not\s+exists\s+)?(?:users|orders|order_items)\s*\(/i.test(stmt)))
        if (needsDdlShadow) {
          ddlShadowCount++
          runMysql('SET FOREIGN_KEY_CHECKS=0; DROP TABLE IF EXISTS users, orders, order_items; SET FOREIGN_KEY_CHECKS=1;', TEST_DB, opts.execTimeout)
        }
        let itemFailures = 0
        for (let i = 0; i < item.examples.length; i++) {
          const ex = item.examples[i]
          if (!isNonEmptyString(ex?.sql)) continue
          const r = runMysql(String(ex.sql), TEST_DB, opts.execTimeout)
          if (!r.ok) {
            itemFailures++
            const code = classifyExecError(r.errorCode, r.timeout)
            const detail = {
              file, id: item.id, module: item.module, exampleIndex: i,
              desc: ex.desc, sql: String(ex.sql).slice(0, 500),
              errorCode: r.errorCode, sqlState: r.sqlState,
              errorMessage: r.errorMessage || (r.timeout ? '超过执行超时' : r.stderr.slice(0, 300)),
              durationMs: r.durationMs, verdict: code,
            }
            execDetails.push(detail)
            const severity = code === 'EXEC_FIXTURE_DEPENDENCY' ? 'warning' : code === 'EXEC_CONSTRAINT' ? 'warning' : code === 'EXEC_PRIVILEGE' ? 'warning' : 'error'
            add(severity, code, file, item.id, `examples[${i}] 执行失败（MySQL ${r.errorCode ?? 'timeout'}）：${r.errorMessage || r.stderr.slice(0, 160)} | SQL: ${String(ex.sql).replace(/\s+/g, ' ').slice(0, 140)}`)
          } else {
            execDetails.push({
              file, id: item.id, module: item.module, exampleIndex: i,
              desc: ex.desc, sql: String(ex.sql).slice(0, 200), errorCode: null, durationMs: r.durationMs, verdict: 'OK',
            })
          }
        }
        byFile[file] = byFile[file] || { items: 0, examples: 0, failures: 0 }
        byFile[file].items++
        byFile[file].examples += item.examples.length
        byFile[file].failures += itemFailures
      }
      cleanupUsers(baselineUsers)
      cleanupDatabases(baselineDbs)
      execSummary = {
        enabled: true,
        version: db.version,
        items: allItems.length,
        examples: execDetails.length,
        ok: execDetails.filter((d) => d.verdict === 'OK').length,
        failed: execDetails.filter((d) => d.verdict !== 'OK').length,
        byVerdict: execDetails.reduce((acc, d) => { acc[d.verdict] = (acc[d.verdict] || 0) + 1; return acc }, {}),
        byFile,
        ddlShadowItems: ddlShadowCount,
      }
      // 清理测试库
      runMysql(`DROP DATABASE IF EXISTS ${TEST_DB};`, null, opts.execTimeout)
    }
  }

  /* ---- 汇总 ---- */
  const summary = {
    files: fileReports.length,
    items: allItems.length,
    errors: issues.filter((i) => i.severity === 'error').length,
    warnings: issues.filter((i) => i.severity === 'warning').length,
    infos: issues.filter((i) => i.severity === 'info').length,
    byCode: issues.reduce((acc, i) => { acc[i.code] = (acc[i.code] || 0) + 1; return acc }, {}),
    linkChecks: { enabled: !opts.skipLinks, total: linkResults.length, ok: linkResults.filter((r) => r.status === 200).length, failed: linkResults.filter((r) => r.status === 404 || r.status === 410).length, blocked: linkResults.filter((r) => r.status !== 200 && r.status !== 404 && r.status !== 410).length },
    exec: execSummary,
    sampleSize: sampleCandidates.length,
    verdict: 'pass',
  }
  summary.verdict = summary.errors > 0 ? 'needs-fix' : summary.warnings > 0 ? 'review-warnings' : 'pass'

  const report = {
    schemaVersion: 1,
    tool: 'tools/sql-audit/audit.mjs',
    generatedAt: new Date().toISOString(),
    options: opts,
    summary,
    perFile: fileReports,
    sample: sampleCandidates,
    linkChecks: linkResults,
    execChecks: execDetails,
    issues,
  }
  fs.mkdirSync(path.dirname(opts.json), { recursive: true })
  fs.writeFileSync(opts.json, JSON.stringify(report, null, 2))

  const md = renderMarkdown(report)
  fs.writeFileSync(opts.md, md)

  // 控制台摘要
  console.log(`\nSQL 审计：${summary.files} 文件，${summary.items} 条；错误 ${summary.errors} / 存疑 ${summary.warnings} / 建议 ${summary.infos}；抽样 ${summary.sampleSize}；结论 ${summary.verdict}`)
  if (summary.linkChecks.enabled) console.log(`链接：${summary.linkChecks.total} 个，200 ${summary.linkChecks.ok}，404 ${summary.linkChecks.failed}，其他 ${summary.linkChecks.blocked}`)
  if (summary.exec.enabled) console.log(`执行：${summary.exec.examples} 条 SQL，通过 ${summary.exec.ok}，失败 ${summary.exec.failed}`)
  if (opts.verbose || summary.errors) {
    for (const i of issues.filter((x) => x.severity === 'error')) console.log(`  ❌ [${i.code}] ${i.file} ${i.id || ''} — ${i.message}`)
  }
  if (opts.verbose) {
    for (const i of issues.filter((x) => x.severity === 'warning')) console.log(`  ⚠️  [${i.code}] ${i.file} ${i.id || ''} — ${i.message}`)
  }
  console.log(`报告：${opts.json}\n`)

  if (summary.errors > 0) process.exit(1)
  if (opts.strict && summary.warnings > 0) process.exit(1)
}

function listUsers() {
  const r = runMysql('SELECT CONCAT(user, \'@\', host) FROM mysql.user;', null, 8000)
  return r.ok ? new Set(r.stdout.split('\n').map((s) => s.trim()).filter(Boolean)) : new Set()
}
function listDatabases() {
  const r = runMysql('SHOW DATABASES;', null, 8000)
  return r.ok ? new Set(r.stdout.split('\n').map((s) => s.trim()).filter(Boolean)) : new Set()
}
const SYSTEM_USERS = new Set(['root@localhost', 'mysql.sys@localhost', 'mysql.session@localhost', 'mysql.infoschema@localhost'])
const SYSTEM_DBS = new Set(['mysql', 'information_schema', 'performance_schema', 'sys'])
function cleanupUsers(baseline) {
  if (!baseline.size) return
  const now = listUsers()
  for (const u of now) {
    if (!baseline.has(u) && !SYSTEM_USERS.has(u)) {
      const m = u.match(/^(.*)@(.*)$/)
      if (m) runMysql(`DROP USER IF EXISTS '${m[1].replace(/'/g, "''")}'@'${m[2].replace(/'/g, "''")}';`, null, 8000)
    }
  }
}
function cleanupDatabases(baseline) {
  if (!baseline.size) return
  const now = listDatabases()
  for (const d of now) {
    if (!baseline.has(d) && !SYSTEM_DBS.has(d) && d !== TEST_DB) {
      runMysql(`DROP DATABASE IF EXISTS \`${d.replace(/`/g, '``')}\`;`, null, 8000)
    }
  }
}

function renderMarkdown(report) {
  const s = report.summary
  const lines = []
  lines.push('# SQL 模块独立审计报告（自动生成）', '')
  lines.push(`- 生成时间：${report.generatedAt}`)
  lines.push(`- 工具：\`${report.tool}\``)
  lines.push(`- 数据：${s.files} 个文件、${s.items} 条`)
  lines.push(`- 结论：**${s.verdict}**（错误 ${s.errors} / 存疑 ${s.warnings} / 建议 ${s.infos}）`)
  lines.push(`- 抽样：${s.sampleSize} 条`)
  lines.push('')
  lines.push('## 链接与执行', '')
  lines.push(`- 链接：${s.linkChecks.enabled ? `共 ${s.linkChecks.total}，200 ${s.linkChecks.ok}，404 ${s.linkChecks.failed}，其他 ${s.linkChecks.blocked}` : '未检查（--skip-links）'}`)
  lines.push(`- 执行：${s.exec.enabled ? `MySQL ${s.exec.version}，${s.exec.examples} 条 SQL，通过 ${s.exec.ok}，失败 ${s.exec.failed}` : '未执行（--skip-exec 或 MySQL 不可用）'}`)
  if (s.exec.enabled) lines.push(`- 失败分类：${Object.entries(s.exec.byVerdict || {}).filter(([k]) => k !== 'OK').map(([k, v]) => `${k} ${v}`).join('、') || '无'}`)
  lines.push('')
  lines.push('## 每文件', '', '| 文件 | 条数 | 期望 | 模块分布 |', '| --- | --- | --- | --- |')
  for (const f of report.perFile) {
    const mods = f.modules ? Object.entries(f.modules).map(([m, v]) => `${m} ${v.actual}/${v.expected}`).join('；') : '—'
    lines.push(`| ${f.file} | ${f.count} | ${f.expected} | ${mods} |`)
  }
  lines.push('')
  if (report.sample.length) {
    lines.push('## 人工抽查清单（40%，每模块 ≥3）', '')
    for (const smp of report.sample) lines.push(`- [${smp.module}] ${smp.id}（${smp.file}）`)
    lines.push('')
  }
  lines.push('## 问题清单', '')
  for (const sev of ['error', 'warning', 'info']) {
    const list = report.issues.filter((i) => i.severity === sev)
    if (!list.length) continue
    lines.push(`### ${sev === 'error' ? '错误' : sev === 'warning' ? '存疑' : '建议'}（${list.length}）`, '')
    lines.push('| code | 文件 | id | 说明 |', '| --- | --- | --- | --- |')
    for (const i of list) {
      lines.push(`| ${i.code} | ${i.file} | ${i.id || ''} | ${String(i.message).replace(/\|/g, '\\|')} |`)
    }
    lines.push('')
  }
  if (report.execChecks?.length) {
    const failed = report.execChecks.filter((d) => d.verdict !== 'OK')
    if (failed.length) {
      lines.push('## 执行失败明细', '', '| 文件 | id | # | 错误码 | 消息 | SQL |', '| --- | --- | --- | --- | --- | --- |')
      for (const d of failed) {
        lines.push(`| ${d.file} | ${d.id} | ${d.exampleIndex} | ${d.errorCode ?? 'timeout'} | ${String(d.errorMessage || '').replace(/\|/g, '\\|').slice(0, 200)} | \`${String(d.sql || '').replace(/\|/g, '\\|').slice(0, 160)}\` |`)
      }
      lines.push('')
    }
  }
  lines.push('## 复跑', '', '```bash', 'node tools/sql-audit/audit.mjs                 # 结构 + 链接 + MySQL 执行', 'node tools/sql-audit/audit.mjs --skip-links    # 离线：结构 + 执行', 'node tools/sql-audit/audit.mjs --skip-exec     # 只做静态检查', '```')
  return lines.join('\n')
}

main().catch((e) => {
  console.error('审计器异常：', e)
  process.exit(2)
})