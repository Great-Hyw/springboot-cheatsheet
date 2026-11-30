#!/usr/bin/env node
/**
 * tools/sql-audit/audit.mjs 自测：
 *  - fixtures/good：全部合法（且示例在真实 MySQL 上可执行）→ 0 错误、exit 0
 *  - fixtures/bad：注入故意缺陷 → 命中预期 code、exit 1
 *
 * 用法：node tools/sql-audit/selftest.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const FIX = path.join(HERE, 'fixtures')
const AUDIT = path.join(HERE, 'audit.mjs')
let pass = 0
let fail = 0
const ok = (cond, msg) => {
  if (cond) { pass++; console.log(`  ✓ ${msg}`) }
  else { fail++; console.log(`  ✗ ${msg}`) }
}

const ITEM = (over) => ({
  id: 'sql-select',
  module: 'sql-query',
  name: 'SELECT',
  level: '入门',
  tagline: '从表里查出需要的列和行',
  plain: 'SELECT 是查询入口：先写要哪些列，再写从哪张表查，最后用 WHERE、ORDER BY、LIMIT 收窄结果，日常九成查询都是它加几个子句。',
  syntax: 'SELECT <列名>, ...\nFROM <表名>\n[WHERE <条件>];',
  keyPoints: [
    'SELECT * 会取全部列，线上查询建议只取需要的列，减少 IO 和网络传输',
    'WHERE 在分组前过滤行，HAVING 在分组后过滤分组，别混用',
    'LIMIT 不带 ORDER BY 时返回顺序不保证，分页必须显式排序',
  ],
  examples: [
    { desc: '查指定列', sql: "SELECT id, name FROM users;" },
    { desc: '按条件过滤', sql: "SELECT id, name FROM users WHERE status = 'active';" },
  ],
  pitfalls: [
    'SELECT * 遇到表结构变更时可能把大字段带出来，接口里最好显式列名',
    'LIMIT 分页必须配合 ORDER BY，否则翻页结果可能重复或漏行',
  ],
  related: ['sql-where', 'sql-order-by'],
  docs: [{ label: 'MySQL 8.0 SELECT 语法', url: 'https://dev.mysql.com/doc/refman/8.0/en/select.html' }],
  tags: ['查询', 'select'],
  versionNote: null,
  ...over,
})

const items = {
  select: ITEM(),
  where: ITEM({
    id: 'sql-where', name: 'WHERE',
    tagline: '按条件过滤出需要的行',
    syntax: 'WHERE <条件>',
    examples: [
      { desc: '等值过滤', sql: "SELECT id FROM users WHERE status = 'active';" },
      { desc: '范围过滤', sql: 'SELECT id FROM users WHERE age > 18;' },
    ],
    related: ['sql-select', 'sql-order-by'],
    docs: [{ label: 'MySQL 8.0 WHERE 子句', url: 'https://dev.mysql.com/doc/refman/8.0/en/select.html' }],
  }),
  orderBy: ITEM({
    id: 'sql-order-by', name: 'ORDER BY',
    tagline: '把结果按指定列排序',
    syntax: 'ORDER BY <列名> [ASC|DESC]',
    examples: [
      { desc: '按创建时间倒序', sql: 'SELECT id, name FROM users ORDER BY created_at DESC;' },
      { desc: '多列排序', sql: 'SELECT id FROM users ORDER BY city ASC, id DESC;' },
    ],
    related: ['sql-select', 'sql-limit'],
    docs: [{ label: 'MySQL 8.0 ORDER BY 优化', url: 'https://dev.mysql.com/doc/refman/8.0/en/order-by-optimization.html' }],
  }),
  createIndex: ITEM({
    id: 'sql-create-index', module: 'sql-index', name: 'CREATE INDEX',
    tagline: '给表的列建索引加速查询',
    plain: 'CREATE INDEX 用于给已有表的一列或多列建立普通索引，建完查询条件命中前缀时能显著减少扫描行数；大表建索引会占用 IO，建议低峰执行。',
    syntax: 'CREATE [UNIQUE] INDEX <索引名> ON <表名> (<列名>);',
    examples: [
      { desc: '给城市列建索引', sql: 'CREATE INDEX idx_users_status ON users (status);' },
      { desc: '查看执行计划', sql: "EXPLAIN SELECT * FROM users WHERE status = 'active';" },
    ],
    keyPoints: [
      '索引名在表内唯一，重复创建会报错，可先查询 information_schema.statistics',
      '普通索引允许 NULL 和重复值，唯一索引才会强制唯一',
      '建索引会锁表或占用 IO，大表建议用在线 DDL 或低峰执行',
    ],
    related: ['sql-explain', 'sql-composite-index'],
    docs: [{ label: 'MySQL 8.0 CREATE INDEX', url: 'https://dev.mysql.com/doc/refman/8.0/en/create-index.html' }],
  }),
  startTx: ITEM({
    id: 'sql-start-transaction', module: 'sql-transaction', name: 'START TRANSACTION',
    tagline: '开启一个显式事务',
    plain: 'START TRANSACTION 开启显式事务，后续语句作为一个整体提交或回滚；InnoDB 下事务保证原子性，不长事务是避免锁等待和回滚段膨胀的关键。',
    syntax: 'START TRANSACTION;\n...\nCOMMIT; -- 或 ROLLBACK;',
    examples: [
      { desc: '开启事务并提交', sql: 'START TRANSACTION;\nSELECT id FROM users WHERE id = 1;\nCOMMIT;' },
      { desc: '开启事务后回滚', sql: 'BEGIN;\nUPDATE users SET balance = balance + 1 WHERE id = 1;\nROLLBACK;' },
    ],
    keyPoints: [
      'START TRANSACTION 与 BEGIN 等价，显式事务需要 COMMIT 或 ROLLBACK 结束',
      'DDL 语句会隐式提交事务，事务里不要混入建表改表',
      '事务越长持有的锁越久，尽量缩短事务范围',
    ],
    related: ['sql-commit-rollback', 'sql-savepoint'],
    docs: [{ label: 'MySQL 8.0 START TRANSACTION', url: 'https://dev.mysql.com/doc/refman/8.0/en/commit.html' }],
  }),
  showDbs: ITEM({
    id: 'sql-show-databases', module: 'sql-mysql', name: 'SHOW DATABASES',
    tagline: '列出当前实例的数据库',
    plain: 'SHOW DATABASES 列出当前账号有权限看到的数据库名，排查环境、确认库是否建好时最常用；结果受权限限制，看不到没有权限的库。',
    syntax: 'SHOW DATABASES [LIKE <模式>];',
    examples: [
      { desc: '列出全部数据库', sql: 'SHOW DATABASES;' },
      { desc: '按模式过滤', sql: "SHOW DATABASES LIKE 'sqlqa%';" },
    ],
    keyPoints: [
      '只显示当前用户有权限的数据库，没权限的库不会出现',
      'information_schema 里也有 SCHEMATA 视图可查同样信息',
      'SHOW DATABASES 是元数据查询，不会锁表',
    ],
    related: ['sql-show-create-table', 'sql-show-engines'],
    docs: [{ label: 'MySQL 8.0 SHOW DATABASES', url: 'https://dev.mysql.com/doc/refman/8.0/en/show-databases.html' }],
  }),
  describe: ITEM({
    id: 'sql-describe', module: 'sql-mysql', name: 'DESCRIBE',
    tagline: '查看表结构',
    plain: 'DESCRIBE 等价于 SHOW COLUMNS，快速查看表的列名、类型、是否允许 NULL、键和默认值；排查字段含义和索引情况时比翻建表语句更快。',
    syntax: 'DESCRIBE <表名>;',
    examples: [
      { desc: '查看用户表结构', sql: 'DESCRIBE users;' },
      { desc: '查看指定列', sql: "DESCRIBE users 'email';" },
    ],
    keyPoints: [
      'DESC 是 DESCRIBE 的简写，效果完全一样',
      '输出包含 Field、Type、Null、Key、Default、Extra 六列',
      '看索引细节用 SHOW INDEX，DESCRIBE 只显示每列的键标记',
    ],
    related: ['sql-show-create-table', 'sql-show-index'],
    docs: [{ label: 'MySQL 8.0 DESCRIBE', url: 'https://dev.mysql.com/doc/refman/8.0/en/describe.html' }],
  }),
}

const good = {
  'sql-query.json': { generatedBy: 'content-data', items: [items.select, items.where, items.orderBy] },
  'sql-ddl.json': { generatedBy: 'content-core', items: [items.createIndex, items.startTx] },
  'sql-mysql.json': { generatedBy: 'content-linux-a', items: [items.showDbs, items.describe] },
}

const bad = {
  'sql-query.json': {
    generatedBy: 'content-data',
    items: [
      ITEM({
        tagline: '这是一条非常非常非常非常非常非常非常长的标签语句',
        plain: items.select.plain + '这是史上最全的速查。',
        examples: [
          { desc: '占位符示例', sql: 'SELECT <列名> FROM users;' },
          { desc: '正常示例', sql: 'SELECT id FROM users;' },
        ],
      }),
      ITEM({ id: 'sql-where', name: 'WHERE', plain: '太短了。', related: ['sql-select', 'sql-order-by'] }),
      ITEM({
        id: 'sql-order-by', name: 'ORDER BY',
        examples: [
          { desc: '语法错误示例', sql: 'SELEC id FROM users ORDER BY id;' },
          { desc: '正常示例', sql: 'SELECT id FROM users ORDER BY id;' },
        ],
        related: ['sql-select', 'sql-limit'],
      }),
      ITEM({
        id: 'sql-limit', name: 'LIMIT',
        tagline: '限制返回行数',
        syntax: 'LIMIT <行数>',
        examples: [
          { desc: '取前 10 行', sql: 'SELECT id FROM users LIMIT 10;' },
          { desc: '偏移分页', sql: 'SELECT id FROM users LIMIT 10 OFFSET 20;' },
        ],
        related: ['sql-limit', 'sql-where'],
        docs: [{ label: 'MySQL 8.0 LIMIT', url: 'https://dev.mysql.com/doc/refman/8.0/en/select.html' }],
      }),
      ITEM({
        id: 'sql-group-by', name: 'GROUP BY',
        tagline: '按列分组做聚合',
        syntax: 'GROUP BY <列名>',
        examples: [
          { desc: '只按 name 分组却选 age', sql: 'SELECT name, age FROM users GROUP BY name;' },
          { desc: '正确写法', sql: 'SELECT name, COUNT(*) FROM users GROUP BY name;' },
        ],
        related: ['sql-select', 'sql-having'],
        docs: [{ label: 'MySQL 8.0 GROUP BY', url: 'https://dev.mysql.com/doc/refman/8.0/en/group-by-handling.html' }],
      }),
    ],
  },
  'sql-ddl.json': {
    generatedBy: 'content-core',
    items: [
      items.createIndex,
      items.startTx,
      ITEM({
        id: 'sql-update', module: 'sql-dml', name: 'UPDATE',
        tagline: '修改已存在的行',
        plain: 'UPDATE 修改表里已存在的行，一定要用 WHERE 限定范围并用 SELECT 先验证，避免把整表数据改错；生产环境执行前先备份。',
        syntax: 'UPDATE <表名> SET <列名> = <值> [WHERE <条件>];',
        examples: [
          { desc: '全表更新（故意）', sql: "UPDATE users SET status = 'x';" },
          { desc: '带条件更新', sql: "UPDATE users SET status = 'active' WHERE id = 1;" },
        ],
        keyPoints: ['UPDATE 返回受影响行数，注意客户端可能返回匹配行数', '没有 WHERE 会更新全表，务必先用 SELECT 验证', '大批量更新建议分批提交，避免长事务和锁等待'],
        related: ['sql-select', 'sql-where'],
        docs: [{ label: 'MySQL 8.0 UPDATE', url: 'https://dev.mysql.com/doc/refman/8.0/en/update.html' }],
      }),
      ITEM({
        id: 'sql-delete', module: 'sql-dml', name: 'DELETE',
        tagline: '删除表里的行',
        plain: 'DELETE 按条件删除表中的行，删除前先用同样的 WHERE 做 SELECT 确认；误删只能靠备份恢复，线上务必开事务并确认影响行数。',
        syntax: 'DELETE FROM <表名> [WHERE <条件>];',
        examples: [
          { desc: '全表删除（故意）', sql: 'DELETE FROM users;' },
          { desc: '带条件删除', sql: 'DELETE FROM users WHERE id = 999;' },
        ],
        keyPoints: ['DELETE 是逐行删除并写 undo，大表清理更常用 TRUNCATE 或分批', '没有 WHERE 会删全部行', '删除后表空间不会立即释放'],
        pitfalls: ['误删无法回滚，生产先备份并先 SELECT 验证'],
        related: ['sql-select', 'sql-truncate'],
        docs: [{ label: 'MySQL 8.0 DELETE', url: 'https://dev.mysql.com/doc/refman/8.0/en/delete.html' }],
      }),
    ],
  },
  'sql-mysql.json': {
    generatedBy: 'content-linux-a',
    items: [
      items.showDbs,
      items.describe,
      ITEM({
        id: 'sql-grant', module: 'sql-mysql', name: 'GRANT',
        tagline: '给账号授予权限',
        plain: 'GRANT 给已有用户授予库表级权限，原则是最小权限：只给业务需要的 SELECT/INSERT/UPDATE，并绑定具体库或表，不要用 ALL 和任意主机。',
        syntax: "GRANT <权限> ON <库名>.<表名> TO '<用户>'@'<主机>';",
        examples: [
          { desc: '授予任意库全部权限（故意）', sql: "CREATE USER IF NOT EXISTS 'game_app'@'localhost' IDENTIFIED BY 'x';\nGRANT ALL ON *.* TO 'game_app'@'localhost';" },
          { desc: '给 root 授权（故意）', sql: "GRANT SELECT ON *.* TO 'root'@'localhost';" },
        ],
        keyPoints: ['GRANT 后需要 FLUSH PRIVILEGES 吗：用账号管理语句授权不需要', '权限分全局、库、表、列四级', '最小权限原则：只给业务需要的权限'],
        related: ['sql-show-processlist', 'sql-show-variables'],
        docs: [{ label: 'MySQL 8.0 GRANT', url: 'https://dev.mysql.com/doc/refman/8.0/en/grant.html' }],
      }),
      ITEM({
        id: 'sql-show-index', module: 'sql-mysql', name: 'SHOW INDEX',
        tagline: '查看表的索引',
        plain: 'SHOW INDEX 查看表上的索引列、顺序、唯一性和基数，判断某条查询能不能命中索引时先看这里；Cardinality 是估算值，不代表精确行数。',
        syntax: 'SHOW INDEX FROM <表名>;',
        examples: [
          { desc: '查看用户表索引', sql: 'SHOW INDEX FROM users;' },
          { desc: '过滤某列', sql: "SHOW INDEX FROM users WHERE Column_name = 'name';" },
        ],
        keyPoints: ['Seq_in_index 表示联合索引中的列顺序', 'Cardinality 是采样估算，不精确', 'Non_unique=0 表示唯一索引'],
        related: ['sql-create-index', 'sql-explain'],
        docs: [{ label: '二手站点（故意）', url: 'https://www.w3schools.com/sql/sql_create_index.asp' }],
      }),
    ],
  },
}

function writeFixtures() {
  fs.rmSync(FIX, { recursive: true, force: true })
  for (const [dir, data] of [['good', good], ['bad', bad]]) {
    fs.mkdirSync(path.join(FIX, dir), { recursive: true })
    for (const [file, content] of Object.entries(data)) {
      fs.writeFileSync(path.join(FIX, dir, file), JSON.stringify(content, null, 2))
    }
  }
}

function runAudit(dir, extraArgs) {
  const json = path.join(FIX, `out-${dir}.json`)
  const md = path.join(FIX, `out-${dir}.md`)
  const r = spawnSync(process.execPath, [AUDIT, '--data-dir', path.join(FIX, dir), '--relaxed', '--skip-links', '--json', json, '--md', md, ...extraArgs], {
    encoding: 'utf8', timeout: 180000,
  })
  let report = null
  try { report = JSON.parse(fs.readFileSync(json, 'utf8')) } catch {}
  return { status: r.status, stdout: r.stdout || '', stderr: r.stderr || '', report }
}

console.log('SQL 审计器自测\n')
writeFixtures()

console.log('[1] 合法夹具（含 MySQL 执行）')
const goodRun = runAudit('good', [])
ok(goodRun.status === 0, `exit 0（实际 ${goodRun.status}）`)
ok(goodRun.report?.summary.errors === 0, `0 错误（实际 ${goodRun.report?.summary.errors}）`)
if (goodRun.report?.summary.errors) {
  for (const i of goodRun.report.issues.filter((x) => x.severity === 'error')) console.log(`      - [${i.code}] ${i.id}: ${i.message}`)
}
ok(goodRun.report?.summary.exec?.enabled === true, 'MySQL 执行已启用')
ok((goodRun.report?.summary.exec?.failed ?? 1) === 0, `执行失败 0（实际 ${goodRun.report?.summary.exec?.failed}）`)
if (goodRun.report?.summary.exec?.failed) {
  for (const d of goodRun.report.execChecks.filter((x) => x.verdict !== 'OK')) console.log(`      - ${d.id}#${d.exampleIndex} ${d.verdict}: ${d.errorMessage}`)
}

console.log('\n[2] 缺陷夹具（静态 + 执行错误）')
const badRun = runAudit('bad', [])
ok(badRun.status === 1, `exit 1（实际 ${badRun.status}）`)
const codes = new Set((badRun.report?.issues || []).filter((i) => i.severity === 'error').map((i) => i.code))
const expected = [
  'TAGLINE_TOO_LONG', 'PLAIN_LENGTH', 'MARKETING_WORD', 'EXAMPLE_PLACEHOLDER',
  'RELATED_SELF', 'DESTRUCTIVE_NO_WHERE', 'GRANT_TOO_BROAD', 'GRANT_ROOT',
  'DOC_URL_INVALID', 'EXEC_SYNTAX', 'EXEC_ONLY_FULL_GROUP_BY',
]
for (const c of expected) ok(codes.has(c), `命中 ${c}`)
ok(!codes.has('EXEC_FIXTURE_DEPENDENCY'), '没有把夹具缺表误判为执行错误')

console.log('\n[3] --skip-exec')
const skipRun = runAudit('good', ['--skip-exec'])
ok(skipRun.status === 0, `exit 0（实际 ${skipRun.status}）`)
ok(skipRun.report?.summary.exec?.enabled === false, '执行被跳过')
ok(skipRun.report?.summary.errors === 0, '0 错误')

console.log(`\n结果：${pass} 通过 / ${fail} 失败`)
process.exit(fail ? 1 : 0)