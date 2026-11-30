#!/usr/bin/env node
// tools/redis-audit/audit.mjs 自测：good 夹具应 0 错误；bad 夹具命中预期缺陷
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const FIX = path.join(HERE, 'fixtures');
const AUDIT = path.join(HERE, 'audit.mjs');

const A = { file: 'knowledge-c.json', author: 'redis-writer-a', ids: ['redis-basics', 'redis-data-types', 'redis-persistence', 'redis-expiration-eviction', 'redis-cache-problems'] };
const B = { file: 'knowledge-d.json', author: 'redis-writer-b', ids: ['redis-distributed-lock', 'redis-replication-cluster', 'redis-spring-data', 'redis-pubsub-streams', 'redis-ops'] };
const SECTIONS = ['## 一句话结论', '## 它怎么工作', '## 怎么用', '## 常见坑与边界'];
const FILL = '这一节把机制讲清楚并给出可以照着做的步骤，读完以后能够自己判断什么时候该用、什么时候不该用，遇到问题时知道从哪里开始排查并且能够验证修复是否生效。';

function goodContent(i) {
  const fence = '```bash\nredis-cli SET user:1:name tom EX 60\nredis-cli GET user:1:name\nredis-cli TTL user:1:name\n```';
  return [
    SECTIONS[0],
    'Redis 的结论是这一篇要说明的核心判断，先给结论再解释原因，避免只背命令。',
    SECTIONS[1],
    FILL.repeat(7),
    SECTIONS[2],
    '照着下面的命令操作即可验证：',
    fence,
    SECTIONS[3],
    '- 现象：TTL 返回 -1。原因：没有设置过期时间。改法：SET 时带 EX。',
    '- 现象：命令报错。原因：参数个数不对。改法：对照官方命令页。',
    '- 现象：内存上涨。原因：key 没有回收。改法：检查淘汰策略与 TTL。',
    '- 现象：并发下读到旧值。原因：写入延迟。改法：确认持久化与主从延迟。',
  ].join('\n\n');
}

function badContent(i) {
  // 缺第 2 节、汉字不足、无围栏、坑不足、含禁止用语
  return [
    SECTIONS[0],
    'Redis 一点说明。',
    SECTIONS[2],
    '看 CSDN 的教程，最强神器。',
    SECTIONS[3],
    '- 只有一条坑。',
  ].join('\n\n');
}

function item(spec, i, good) {
  return {
    id: spec.ids[i],
    title: (spec.author === 'redis-writer-a' ? 'Redis A' : 'Redis B') + ' 主题文章第 ' + (i + 1) + ' 篇说明',
    category: good ? 'redis' : 'spring',
    level: i === 0 ? '入门' : '进阶',
    readingMinutes: good ? 4 : 11,
    summary: '这一篇用一句话给出结论，并说明它怎么工作、怎么用以及常见的坑与边界。',
    tags: good ? ['Redis', '缓存'] : ['Redis'],
    sources: good
      ? [{ label: 'Redis docs · SET', url: 'https://redis.io/docs/latest/commands/set/' }]
      : [{ label: 'Redis 首页', url: 'https://redis.io/docs/latest/' }],
    content: good ? goodContent(i) : badContent(i),
  };
}

function writeFixture(dir, good) {
  fs.mkdirSync(dir, { recursive: true });
  for (const spec of [A, B]) {
    const items = spec.ids.map((_, i) => item(spec, i, good));
    if (!good) {
      // 注入重复 id 与坏域名来源
      items[1].id = items[0].id;
      items[2].sources = [{ label: '某博客', url: 'https://www.cnblogs.com/x/p/1.html' }];
    }
    fs.writeFileSync(path.join(dir, spec.file), JSON.stringify({ generatedBy: spec.author, items }, null, 2));
  }
}

function run(dir, extra = []) {
  const r = spawnSync(process.execPath, [AUDIT, '--data-dir', dir, '--skip-links', '--json', path.join(FIX, path.basename(dir) + '.json'), '--md', path.join(FIX, path.basename(dir) + '.md'), ...extra], { cwd: REPO, encoding: 'utf8' });
  return { status: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

let passed = 0;
let failed = 0;
const check = (name, cond, detail) => { if (cond) { passed++; console.log('PASS ' + name); } else { failed++; console.log('FAIL ' + name + (detail ? ' — ' + detail : '')); } };

fs.rmSync(FIX, { recursive: true, force: true });
writeFixture(path.join(FIX, 'good'), true);
writeFixture(path.join(FIX, 'bad'), false);

const good = run(path.join(FIX, 'good'));
check('good 退出码 0', good.status === 0, 'status=' + good.status + '\n' + good.out);
check('good 0 错误', /错误 0/.test(good.out), good.out);
const goodReport = JSON.parse(fs.readFileSync(path.join(FIX, 'good.json'), 'utf8'));
check('good 10 篇', goodReport.summary.items === 10, JSON.stringify(goodReport.summary));
check('good 抽样 4', goodReport.sample.length === 4, JSON.stringify(goodReport.sample.map((s) => s.id)));
check('good 无 error', goodReport.issues.filter((i) => i.severity === 'error').length === 0, JSON.stringify(goodReport.issues.filter((i) => i.severity === 'error')));

const bad = run(path.join(FIX, 'bad'));
check('bad 退出码 1', bad.status === 1, 'status=' + bad.status + '\n' + bad.out);
const badReport = JSON.parse(fs.readFileSync(path.join(FIX, 'bad.json'), 'utf8'));
const codes = new Set(badReport.issues.map((i) => i.code));
for (const expected of ['CATEGORY_NOT_REDIS', 'SECTION_MISSING', 'CONTENT_CJK_HARD', 'FORBIDDEN_TEXT', 'SOURCE_BAD_DOMAIN', 'SOURCE_HOMEPAGE', 'DUPLICATE_ID', 'TAGS_COUNT', 'READING_MINUTES_INVALID', 'FENCE_MISSING', 'PITFALLS_MIN']) {
  check('bad 命中 ' + expected, codes.has(expected), [...codes].join(','));
}
check('bad 无 FILE_MISSING 误报', !codes.has('FILE_MISSING'), [...codes].join(','));

console.log('\n' + passed + '/' + (passed + failed) + ' 通过');
process.exit(failed ? 1 : 0);