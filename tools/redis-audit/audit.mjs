#!/usr/bin/env node
/**
 * Redis 知识模块独立审计器（verifier）
 * 规范：docs/REDIS-SPEC.md
 *
 * 用法：
 *   node tools/redis-audit/audit.mjs                # 结构/内容校验（离线）
 *   node tools/redis-audit/audit.mjs --check-links  # 额外逐条检查 sources HTTP
 *   --data-dir <dir> --json <path> --md <path> --refresh-links --allow-missing --verbose
 *
 * 退出码：0 = 无错误；1 = 有错误；2 = 运行异常。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf('--' + name);
  if (i < 0) return def;
  const v = argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
};
const DATA_DIR = path.resolve(opt('data-dir', path.join(ROOT, 'src', 'data')));
const JSON_OUT = path.resolve(opt('json', path.join(ROOT, 'tools', 'redis-audit', 'report.json')));
const MD_OUT = path.resolve(opt('md', path.join(ROOT, 'tools', 'redis-audit', 'report.md')));
const CACHE_DIR = path.join(ROOT, 'tools', 'redis-audit', '.cache');
const CHECK_LINKS = argv.includes('--check-links');
const REFRESH = argv.includes('--refresh-links');
const ALLOW_MISSING = argv.includes('--allow-missing');
const STRICT = argv.includes('--strict');
const VERBOSE = argv.includes('--verbose');
const TIMEOUT = Number(opt('timeout', 20000));
const CONCURRENCY = Number(opt('concurrency', 5));
const SAMPLE_RATIO = 0.4;

const FILES = [
  { file: 'knowledge-c.json', author: 'redis-writer-a', ids: ['redis-basics', 'redis-data-types', 'redis-persistence', 'redis-expiration-eviction', 'redis-cache-problems'] },
  { file: 'knowledge-d.json', author: 'redis-writer-b', ids: ['redis-distributed-lock', 'redis-replication-cluster', 'redis-spring-data', 'redis-pubsub-streams', 'redis-ops'] },
];
const SECTIONS = ['## 一句话结论', '## 它怎么工作', '## 怎么用', '## 常见坑与边界'];
const ALLOWED_PREFIXES = [
  'https://redis.io/docs/latest/',
  'https://redis.io/commands/',
  'https://docs.spring.io/spring-data/redis/reference/',
  'https://docs.spring.io/spring-boot/',
  'https://github.com/redis/redis',
];
const HOMEPAGES = new Set([
  'https://redis.io', 'https://redis.io/', 'https://redis.io/docs', 'https://redis.io/docs/',
  'https://redis.io/docs/latest', 'https://redis.io/docs/latest/', 'https://redis.io/commands',
  'https://redis.io/commands/', 'https://github.com/redis/redis', 'https://github.com/redis/redis/',
]);
const FORBIDDEN = ['CSDN', '掘金', '知乎', '博客园', '大厂必考', '某公司内部', '背下来就行', '面试标准答案', '神器', '碾压', '最强', '吊打', '秒杀', '据说', '听说', '全网最全', '一文学会', '保姆级'];
const HYPE = ['超级', '无敌', '必学', '必考', '秒懂', '干货', 'yyds', '绝绝子'];
const CJK = /[\u4e00-\u9fff]/g;
const cjkLen = (s) => (String(s || '').match(CJK) || []).length;
const visible = (s) => String(s || '').replace(/\s/g, '');
const fnv1a = (str) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
};
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page';

const issues = [];
const add = (severity, code, file, id, message) => issues.push({ severity, code, file, id, message });

function sectionsOf(content) {
  const lines = String(content || '').split(/\r?\n/);
  const heads = [];
  lines.forEach((line, i) => { if (/^##\s+/.test(line)) heads.push({ text: line.trim(), line: i }); });
  return heads;
}
function splitSection(content, idx) {
  const lines = String(content || '').split(/\r?\n/);
  const heads = sectionsOf(content);
  if (!heads[idx]) return '';
  const start = heads[idx].line + 1;
  const end = heads[idx + 1] ? heads[idx + 1].line : lines.length;
  return lines.slice(start, end).join('\n');
}
function codeFences(content) {
  const out = [];
  const re = /```([^\n`]*)\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(String(content || '')))) out.push({ lang: (m[1] || '').trim().toLowerCase(), body: m[2] });
  return out;
}
function listCount(block) {
  const lines = String(block || '').split(/\r?\n/);
  return lines.filter((l) => /^\s*(?:[-*+]|\d+\.)\s+\S/.test(l)).length;
}

// 常见 Redis 命令白名单（用于“命令示例里的首词是否是真实命令”的提示级检查）
const REDIS_COMMANDS = new Set(('SET GET SETNX SETEX PSETEX MSET MGET GETSET GETDEL GETEX DEL UNLINK EXISTS EXPIRE PEXPIRE EXPIREAT PEXPIREAT TTL PTTL PERSIST TYPE KEYS SCAN RANDOMKEY RENAME RENAMENX DUMP RESTORE TOUCH OBJECT MEMORY INCR DECR INCRBY DECRBY INCRBYFLOAT APPEND STRLEN SETRANGE GETRANGE BITCOUNT BITOP BITPOS SETBIT GETBIT BITFIELD LPUSH RPUSH LPUSHX RPUSHX LPOP RPOP LRANGE LLEN LINDEX LSET LINSERT LTRIM LREM RPOPLPUSH LMOVE LPOS BLPOP BRPOP BRPOPLPUSH BLMOVE HSET HSETNX HGET HMSET HMGET HGETALL HDEL HLEN HEXISTS HKEYS HVALS HINCRBY HINCRBYFLOAT HSCAN SADD SREM SMEMBERS SISMEMBER SMISMEMBER SCARD SINTER SINTERCARD SUNION SDIFF SMOVE SPOP SRANDMEMBER SSCAN ZADD ZINCRBY ZRANGE ZRANGEBYSCORE ZREVRANGE ZREVRANGEBYSCORE ZRANGEBYLEX ZREMRANGEBYRANK ZREMRANGEBYSCORE ZREMRANGEBYLEX ZSCORE ZMSCORE ZCARD ZCOUNT ZLEXCOUNT ZRANK ZREVRANK ZREM ZREMRANGEBYRANK ZSCAN ZUNION ZINTER ZDIFF ZUNIONSTORE ZINTERSTORE ZDIFFSTORE ZRANGESTORE ZMPOP ZPOPMIN ZPOPMAX BZPOPMIN BZPOPMAX PUBLISH SUBSCRIBE UNSUBSCRIBE PSUBSCRIBE PUNSUBSCRIBE PUBSUB SPUBLISH SSUBSCRIBE XADD XREAD XREADGROUP XGROUP XACK XPENDING XCLAIM XAUTOCLAIM XINFO XDEL XTRIM XRANGE XREVRANGE XLEN MULTI EXEC DISCARD WATCH UNWATCH SUBSCRIBE EVAL EVALSHA SCRIPT FUNCTION FCALL FCALL_RO INFO CLIENT CONFIG CLUSTER SLOWLOG LATENCY MONITOR DEBUG ACL AUTH HELLO SELECT FLUSHDB FLUSHALL SAVE BGSAVE BGREWRITEAOF LASTSAVE SHUTDOWN REPLICAOF SLAVEOF WAIT FAILOVER SENTINEL CLUSTER GEOADD GEODIST GEOHASH GEOPOS GEOSEARCH GEOSEARCHSTORE PFADD PFCOUNT PFMERGE PFDEBUG PFDEBUG SETRANGE SORT SORT_RO TIME DBSIZE SWAPDB MOVE COPY WAIT ROLE RESET COMMAND LPOS OBJECT PEXPIRETIME EXPIRETIME SINTERCARD FUNCTION SCRIPT').split(/\s+/).filter(Boolean));
const JAVA_JDK_TYPES = new Set(['String', 'List', 'Map', 'Set', 'Long', 'Integer', 'Object', 'Duration', 'Instant', 'Optional', 'Boolean', 'Double', 'Float', 'Arrays', 'Collections', 'Date', 'UUID', 'Locale', 'BigDecimal', 'Class', 'Var', 'Void', 'Boolean', 'Character', 'Exception', 'RuntimeException', 'System', 'Thread']);
const SPRING_DATA_TYPES = new Set(['RedisTemplate', 'StringRedisTemplate', 'RedisCacheManager', 'RedisCacheConfiguration', 'RedisConnectionFactory', 'LettuceConnectionFactory', 'RedisStandaloneConfiguration', 'RedisClusterConfiguration', 'RedisSentinelConfiguration', 'RedisSerializer', 'StringRedisSerializer', 'JdkSerializationRedisSerializer', 'Jackson2JsonRedisSerializer', 'GenericJackson2JsonRedisSerializer', 'ValueOperations', 'HashOperations', 'ListOperations', 'SetOperations', 'ZSetOperations', 'SessionCallback', 'RedisCallback', 'Cacheable', 'CacheEvict', 'CachePut', 'EnableCaching', 'CachingConfigurer', 'CacheManager', 'RedisCache', 'RedisCacheWriter', 'BatchStrategy', 'LettuceClientConfiguration', 'RedisClient', 'RedisURI', 'CommandLineRunner', 'SpringBootApplication', 'Configuration', 'Bean', 'Service', 'Component', 'Autowired', 'RestController', 'Controller', 'Repository', 'CacheConfig', 'InvalidateCache', 'RedisHash', 'RedisId', 'TimeToLive', 'RedisTtl']);

function loadIndexIds() {
  const ids = new Set();
  try {
    for (const f of fs.readdirSync(DATA_DIR).filter((f) => /^knowledge-[a-z0-9]+\.json$/.test(f))) {
      if (FILES.some((x) => x.file === f)) continue;
      try {
        const d = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'));
        for (const it of d.items || []) ids.add(it.id);
      } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
  return ids;
}

function checkSource(file, id, s, seenUrls) {
  if (!s || typeof s.label !== 'string' || !s.label.trim()) return add('error', 'SOURCE_LABEL_MISSING', file, id, 'source.label 不能为空');
  if (typeof s.url !== 'string' || !/^https:\/\//.test(s.url)) return add('error', 'SOURCE_NOT_HTTPS', file, id, `source.url 必须是 https：${s.url}`);
  let u;
  try { u = new URL(s.url); } catch { return add('error', 'SOURCE_URL_INVALID', file, id, `不是合法 URL：${s.url}`); }
  const host = u.hostname.replace(/^www\./, '');
  const allowedHost = ['redis.io', 'docs.spring.io', 'github.com'].includes(host);
  if (!allowedHost) add('error', 'SOURCE_BAD_DOMAIN', file, id, `域名不在白名单：${host}`);
  if (!ALLOWED_PREFIXES.some((p) => s.url.startsWith(p))) add('error', 'SOURCE_NOT_SPECIFIC', file, id, `不是约定的具体页面前缀：${s.url}`);
  const bare = s.url.replace(/\/+$/, '').replace(/#.*$/, '');
  if (HOMEPAGES.has(bare)) add('error', 'SOURCE_HOMEPAGE', file, id, `不能只引用首页：${s.url}`);
  if (seenUrls.has(s.url)) add('error', 'SOURCE_DUPLICATE_URL', file, id, `同一篇 sources 重复 URL：${s.url}`);
  seenUrls.add(s.url);
  return undefined;
}

function auditItem(file, spec, item, idx, ctx) {
  const id = item.id || `(item-${idx})`;
  if (!item.id) add('error', 'ID_MISSING', file, id, '缺少 id');
  else if (!spec.ids.includes(item.id)) add('error', 'ID_NOT_IN_SPEC', file, id, `id 不在约定清单：${item.id}`);
  else {
    const expected = spec.ids[idx];
    if (expected && item.id !== expected) add('warning', 'ID_ORDER', file, id, `第 ${idx + 1} 篇 id 应为 ${expected}，实际 ${item.id}（顺序不作硬性要求，仅提示）`);
  }
  if (ctx.seenIds.has(item.id)) add('error', 'DUPLICATE_ID', file, id, `id 重复：${item.id}`);
  ctx.seenIds.add(item.id);
  if (item.category !== 'redis') add('error', 'CATEGORY_NOT_REDIS', file, id, `category 必须是 redis，实际 ${item.category}`);
  if (!['入门', '进阶'].includes(item.level)) add('error', 'LEVEL_INVALID', file, id, `level 非法：${item.level}`);
  if (!Number.isInteger(item.readingMinutes) || item.readingMinutes < 2 || item.readingMinutes > 10) add('error', 'READING_MINUTES_INVALID', file, id, `readingMinutes 必须是 2–10 整数：${item.readingMinutes}`);
  if (typeof item.title !== 'string' || visible(item.title).length < 6) add('error', 'TITLE_TOO_SHORT', file, id, 'title 太短');
  if (ctx.seenTitles.has(item.title)) add('error', 'DUPLICATE_TITLE', file, id, `title 重复：${item.title}`);
  ctx.seenTitles.add(item.title);
  const sum = cjkLen(item.summary);
  if (sum < 8 || sum > 60) add('error', 'SUMMARY_CJK', file, id, `summary 汉字 ${sum}，要求 8–60`);
  if (typeof item.summary !== 'string' || visible(item.summary).length < 12) add('warning', 'SUMMARY_TOO_SHORT', file, id, 'summary 过短');
  if (!Array.isArray(item.tags) || item.tags.length < 2 || item.tags.length > 5) add('error', 'TAGS_COUNT', file, id, `tags 必须 2–5 个：${Array.isArray(item.tags) ? item.tags.length : '非数组'}`);
  if (Array.isArray(item.tags)) for (const t of item.tags) if (typeof t !== 'string' || !t.trim()) add('error', 'TAG_EMPTY', file, id, 'tag 不能为空');
  if (item.summary && ctx.seenSummaries.has(item.summary)) add('warning', 'DUPLICATE_SUMMARY', file, id, 'summary 与其它篇重复');
  ctx.seenSummaries.add(item.summary);

  const content = String(item.content || '');
  const cjk = cjkLen(content);
  if (cjk < 580 || cjk > 1250) add('error', 'CONTENT_CJK_HARD', file, id, `正文汉字 ${cjk}，超出校验阈值 580–1250`);
  else if (cjk < 600 || cjk > 1200) add('warning', 'CONTENT_CJK_SOFT', file, id, `正文汉字 ${cjk}，超出规范 600–1200（阈值内，提示）`);
  const heads = sectionsOf(content);
  const headingTexts = heads.map((h) => h.text);
  if (headingTexts.length !== 4) add('error', 'SECTION_COUNT', file, id, `必须恰好 4 个 ## 小节，实际 ${headingTexts.length}`);
  SECTIONS.forEach((s, i) => {
    if (!headingTexts.includes(s)) add('error', 'SECTION_MISSING', file, id, `缺少小节 ${s}`);
    else if (headingTexts[i] !== s) add('error', 'SECTION_ORDER', file, id, `小节顺序错误：第 ${i + 1} 个应为 ${s}，实际 ${headingTexts[i]}`);
  });
  const extra = headingTexts.filter((t) => !SECTIONS.includes(t));
  if (extra.length) add('warning', 'SECTION_EXTRA', file, id, `出现约定外小节：${extra.join(' / ')}`);
  if (/^#\s+/m.test(content)) add('error', 'H1_FORBIDDEN', file, id, '不要使用一级标题 #');
  const fences = codeFences(content);
  if (!fences.length) add('error', 'FENCE_MISSING', file, id, '至少需要 1 个代码/命令围栏');
  if (/```/.test(content) && (content.match(/```/g) || []).length % 2 !== 0) add('error', 'FENCE_UNCLOSED', file, id, '代码围栏没有闭合');
  const hasList = /^\s*(?:[-*+]|\d+\.)\s+\S/m.test(content) || /^\s*\|.*\|/m.test(content);
  if (!hasList) add('error', 'LIST_MISSING', file, id, '至少需要 1 个列表或表格');
  const pit = splitSection(content, 3);
  const pitCount = listCount(pit);
  if (pitCount < 3) add('error', 'PITFALLS_MIN', file, id, `「常见坑与边界」至少 3 条，实际 ${pitCount}`);
  for (const bad of FORBIDDEN) if (content.includes(bad)) add('error', 'FORBIDDEN_TEXT', file, id, `出现禁止用语「${bad}」`);
  for (const h of HYPE) if (content.includes(h)) add('warning', 'HYPE_TEXT', file, id, `出现营销词「${h}」`);
  if (/\bgit\s+(?:commit|push|rebase)\b/i.test(content) || /\b(?:chmod|systemctl|grep\s+-r)\b/.test(content) || /\b(?:SELECT|INSERT\s+INTO|DELETE\s+FROM)\b[\s\S]{0,40}\bFROM\b/i.test(content)) add('warning', 'CROSS_MODULE', file, id, '疑似混入 Git/Linux/SQL 内容（Spring Data Redis 配置除外）');

  // 命令首词真实性（提示级）
  for (const f of fences) {
    if (!['bash', 'sh', 'shell', 'redis', 'redis-cli', ''].includes(f.lang)) continue;
    for (const raw of f.body.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#') || line.startsWith('$')) continue;
      const tok = line.split(/\s+/)[0].replace(/^['"]|['"]$/g, '');
      const OPTION_WORDS = new Set('GET SET KEY VALUE HASH LIST ZSET STRING NUM COUNT TTL SECONDS MILLISECONDS NX XX PX EX WITHSCORES LIMIT MATCH TYPE STREAM GROUP CONSUMER BLOCK NOACK APPROX MAXLEN MINID ID FIELDS STREAMS RETRYCOUNT FORCE JUSTID LASTID ENTRIESREAD LAG FULL IDLE TIME FREQ KEEPTTL PERSIST COPY REPLACE ABSTTL EXAT PXAT'.split(' '));
      if (/^[A-Z][A-Z0-9_]{1,30}$/.test(tok) && !REDIS_COMMANDS.has(tok) && !OPTION_WORDS.has(tok)) add('info', 'CMD_UNKNOWN', file, id, `命令示例首词不在已知 Redis 命令表（人工确认）：${tok}`);
    }
  }
  // Java 围栏里的类型/方法名提示
  for (const f of fences) {
    if (f.lang !== 'java') continue;
    const types = new Set((f.body.match(/\b[A-Z][A-Za-z0-9_$]{2,}\b/g) || []));
    for (const t of types) {
      if (!SPRING_DATA_TYPES.has(t) && !JAVA_JDK_TYPES.has(t)) add('info', 'JAVA_TYPE_UNVERIFIED', file, id, `Java 围栏中出现未登记类型（人工确认）：${t}`);
    }
    for (const m of f.body.matchAll(/\b([a-z][A-Za-z0-9_]*)\(/g)) {
      if (!['if', 'for', 'while', 'switch', 'catch', 'return', 'new', 'synchronized', 'assert'].includes(m[1]) && !/^(?:get|set|is|ops|execute|of|from|build|create|with|add|put|remove|delete|putAll|entries|values|keys|size|has|contains|increment|decrement|range|scan|publish|subscribe|convertAndSend|receive|hash|list|set|zset|and|then|expire|ttl|save|find|count)$/.test(m[1])) {
        // 保守：仅当方法名明显不像业务动词时提示
        if (/^[a-z]+(?:[A-Z][a-z]+){2,}$/.test(m[1])) add('info', 'JAVA_METHOD_UNVERIFIED', file, id, `Java 围栏中出现链式方法（人工确认）：${m[1]}()`);
      }
    }
  }

  const srcs = item.sources;
  if (!Array.isArray(srcs) || srcs.length < 1 || srcs.length > 3) add('error', 'SOURCES_COUNT', file, id, `sources 必须 1–3 条：${Array.isArray(srcs) ? srcs.length : '非数组'}`);
  else {
    const seenUrls = new Set();
    for (const s of srcs) checkSource(file, id, s, seenUrls);
    ctx.sources.push(...srcs.filter((s) => s && typeof s.url === 'string').map((s) => ({ url: s.url, file, id })));
  }
  ctx.items.push({ file, id: item.id, title: item.title, level: item.level, cjk });
}

function nearDup(ctx) {
  const grams = (s) => {
    const t = String(s || '').replace(/\s+/g, '');
    const set = new Set();
    for (let i = 0; i + 3 <= t.length; i++) set.add(t.slice(i, i + 3));
    return set;
  };
  for (let i = 0; i < ctx.items.length; i++) {
    for (let j = i + 1; j < ctx.items.length; j++) {
      const a = grams(ctx.items[i].contentText);
      const b = grams(ctx.items[j].contentText);
      if (!a.size || !b.size) continue;
      let inter = 0;
      for (const g of a) if (b.has(g)) inter++;
      const jac = inter / (a.size + b.size - inter);
      if (jac >= 0.85) add('warning', 'NEAR_DUPLICATE', ctx.items[i].file, ctx.items[i].id, `与 ${ctx.items[j].file} › ${ctx.items[j].id} 高度相似（jaccard ${jac.toFixed(2)}）`);
    }
  }
}

async function checkLinks(ctx) {
  const byUrl = new Map();
  for (const s of ctx.sources) if (!byUrl.has(s.url)) byUrl.set(s.url, []);
  for (const s of ctx.sources) byUrl.get(s.url).push(`${s.file}#${s.id}`);
  const urls = [...byUrl.keys()];
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const cacheFile = path.join(CACHE_DIR, 'links.json');
  let cache = {};
  try { cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch { cache = {}; }
  const now = Date.now();
  const queue = [...urls];
  const results = [];
  const worker = async () => {
    while (queue.length) {
      const url = queue.shift();
      const hit = cache[url];
      if (!REFRESH && hit && now - hit.at < 7 * 24 * 3600 * 1000) {
        results.push({ url, ...hit, cached: true });
        continue;
      }
      let status = 0;
      let error = '';
      try {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), TIMEOUT);
        const res = await fetch(url, { redirect: 'follow', signal: ac.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; redis-doc-audit/1.0)' } });
        clearTimeout(timer);
        status = res.status;
        cache[url] = { status, at: now };
      } catch (e) {
        error = e.message;
        status = 0;
      }
      results.push({ url, status, at: now, error, cached: false });
      await new Promise((r) => setTimeout(r, 80));
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, CONCURRENCY) }, worker));
  fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 2));
  for (const r of results) {
    const refs = byUrl.get(r.url) || [];
    if (r.status === 200) continue;
    if (r.status === 0) { add('warning', 'LINK_UNVERIFIABLE', refs[0] || null, refs.map((x) => x.split('#')[1]).join(','), `链接访问失败（redis.io 可能 403/超时，人工确认）：${r.url} ${r.error || ''}`); continue; }
    if (r.status === 403 || r.status === 429) { add('warning', 'LINK_BLOCKED', refs[0] || null, null, `链接返回 ${r.status}（反爬/限流，人工确认）：${r.url}`); continue; }
    if (r.status === 404 || r.status === 410) add('error', 'LINK_NOT_FOUND', refs[0] || null, null, `链接 ${r.status}：${r.url}`);
    else add('warning', 'LINK_HTTP_OTHER', refs[0] || null, null, `链接 HTTP ${r.status}：${r.url}`);
  }
  return results;
}

const main = async () => {
  const ctx = { seenIds: new Set(), seenTitles: new Set(), seenSummaries: new Set(), items: [], sources: [] };
  const existing = loadIndexIds();
  const perFile = [];
  for (const spec of FILES) {
    const abs = path.join(DATA_DIR, spec.file);
    if (!fs.existsSync(abs)) {
      if (ALLOW_MISSING) add('info', 'FILE_NOT_READY', spec.file, null, '文件尚未落盘（--allow-missing）');
      else add('error', 'FILE_MISSING', spec.file, null, '文件不存在');
      perFile.push({ file: spec.file, exists: false, count: 0, expected: spec.ids.length });
      continue;
    }
    let data;
    try { data = JSON.parse(fs.readFileSync(abs, 'utf8')); } catch (e) {
      add('error', 'JSON_PARSE', spec.file, null, `JSON 解析失败：${e.message}`);
      perFile.push({ file: spec.file, exists: true, count: 0, expected: spec.ids.length });
      continue;
    }
    if (data.generatedBy !== spec.author) add('error', 'GENERATED_BY', spec.file, null, `generatedBy 应为 ${spec.author}，实际 ${data.generatedBy}`);
    if (!Array.isArray(data.items)) { add('error', 'ITEMS_NOT_ARRAY', spec.file, null, 'items 不是数组'); perFile.push({ file: spec.file, exists: true, count: 0, expected: spec.ids.length }); continue; }
    if (data.items.length !== spec.ids.length) add('error', 'ITEM_COUNT', spec.file, null, `篇数应为 ${spec.ids.length}，实际 ${data.items.length}`);
    for (const key of Object.keys(data)) if (!['generatedBy', 'items'].includes(key)) add('info', 'EXTRA_TOP_KEY', spec.file, null, `顶层多余字段 ${key}`);
    data.items.forEach((it, i) => auditItem(spec.file, spec, it, i, ctx));
    for (const item of data.items) {
      if (item && typeof item.id === 'string') {
        const rec = ctx.items.find((x) => x.file === spec.file && x.id === item.id);
        if (rec) rec.contentText = String(item.content || '');
      }
      if (item && existing.has(item.id)) add('error', 'ID_COLLIDES_EXISTING', spec.file, item.id, 'id 与已有 knowledge 文章重复');
    }
    perFile.push({ file: spec.file, exists: true, count: data.items.length, expected: spec.ids.length, cjk: data.items.map((it) => ({ id: it.id, cjk: cjkLen(it.content), sources: (it.sources || []).length })) });
    await new Promise((r) => setTimeout(r, 0));
  }
  nearDup(ctx);
  const sampleCount = Math.max(1, Math.round(ctx.items.length * SAMPLE_RATIO));
  const sample = [...ctx.items].sort((a, b) => fnv1a(a.file + ':' + a.id) - fnv1a(b.file + ':' + b.id)).slice(0, Math.min(sampleCount, ctx.items.length)).map((x) => ({ file: x.file, id: x.id, title: x.title }));
  let linkChecks = { enabled: false, total: 0, ok: 0, failed: 0, unreachable: 0, cached: 0 };
  if (CHECK_LINKS) {
    const results = await checkLinks(ctx);
    linkChecks = {
      enabled: true,
      total: results.length,
      ok: results.filter((r) => r.status === 200).length,
      failed: results.filter((r) => r.status === 404 || r.status === 410).length,
      unreachable: results.filter((r) => r.status === 0).length,
      blocked: results.filter((r) => r.status === 403 || r.status === 429).length,
      cached: results.filter((r) => r.cached).length,
    };
  }
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const infos = issues.filter((i) => i.severity === 'info').length;
  const verdict = errors ? 'needs-fix' : warnings ? 'review-warnings' : 'pass';
  const summary = { files: perFile.filter((f) => f.exists).length, filesExpected: FILES.length, items: ctx.items.length, errors, warnings, infos, verdict, sampleSize: sample.length, linkChecks };
  const report = { schemaVersion: 1, tool: 'redis-audit', generatedAt: new Date().toISOString(), options: { dataDir: DATA_DIR, checkLinks: CHECK_LINKS }, summary, perFile, byCode: Object.fromEntries([...new Set(issues.map((i) => i.code))].map((c) => [c, issues.filter((i) => i.code === c).length])), sample, linkChecks, issues };
  fs.mkdirSync(path.dirname(JSON_OUT), { recursive: true });
  fs.writeFileSync(JSON_OUT, JSON.stringify(report, null, 2));
  fs.mkdirSync(path.dirname(MD_OUT), { recursive: true });
  const md = [];
  md.push('# Redis 知识模块审计报告', '');
  md.push(`- 生成时间：${report.generatedAt}`);
  md.push(`- 文件：${summary.files}/${summary.filesExpected}，条目：${summary.items}`);
  md.push(`- 结论：**${verdict}**（错误 ${errors} / 存疑 ${warnings} / 建议 ${infos}）`);
  if (linkChecks.enabled) md.push(`- 链接：${linkChecks.total} 条，200 ${linkChecks.ok}，404 ${linkChecks.failed}，不可达 ${linkChecks.unreachable}，403 ${linkChecks.blocked || 0}`);
  md.push('', '## 每文件统计', '', '| 文件 | 篇数 | 期望 | 缺失/问题 |', '| --- | --- | --- | --- |');
  for (const f of perFile) md.push(`| ${f.file} | ${f.count} | ${f.expected} | ${issues.filter((i) => i.file === f.file && i.severity !== 'info').length} |`);
  md.push('', '## 抽样（40%）', '');
  for (const s of sample) md.push(`- ${s.file} › ${s.id}（${s.title || ''}）`);
  md.push('', '## 问题清单', '');
  for (const sev of ['error', 'warning', 'info']) {
    const list = issues.filter((i) => i.severity === sev);
    if (!list.length) continue;
    md.push(`### ${sev === 'error' ? '错误' : sev === 'warning' ? '存疑' : '建议'}（${list.length}）`, '');
    for (const i of list) md.push(`- \`${i.code}\` ${i.file ? i.file + ' › ' : ''}${i.id || ''} — ${i.message}`);
    md.push('');
  }
  fs.writeFileSync(MD_OUT, md.join('\n'));
  console.log(`Redis 审计：${summary.files}/${summary.filesExpected} 文件，${summary.items} 篇；错误 ${errors} / 存疑 ${warnings} / 建议 ${infos}；结论 ${verdict}`);
  if (linkChecks.enabled) console.log(`链接：${linkChecks.total} 条，200 ${linkChecks.ok}，404 ${linkChecks.failed}，不可达 ${linkChecks.unreachable}，403 ${linkChecks.blocked || 0}`);
  console.log(`抽样 ${sample.length}/${summary.items}`);
  console.log(`报告：${JSON_OUT}`);
  if (VERBOSE) for (const i of issues) console.log(`[${i.severity}] ${i.code} ${i.file || ''} ${i.id || ''} ${i.message}`);
  process.exit(errors ? 1 : 0);
};

main().catch((e) => {
  console.error('审计运行失败：', e);
  process.exit(2);
});