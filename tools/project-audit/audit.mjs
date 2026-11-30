#!/usr/bin/env node
// 项目实例（task-board）独立审计：结构 / 文章契约 / 引用路径 / 代码围栏与源码一致性 / 来源链接
// 只读 examples/、src/data/、docs/PROJECT-SPEC.md；输出 tools/project-audit/report.json + report.md
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');

// ---------- 规范常量 ----------
const SPEC_FILES = [
  {
    file: 'topics-project-a.json',
    author: 'project-writer-a',
    ids: ['project-overview', 'project-skeleton', 'project-entity', 'project-dto', 'project-repository'],
  },
  {
    file: 'topics-project-b.json',
    author: 'project-writer-b',
    ids: ['project-service', 'project-controller', 'project-error', 'project-test', 'project-run'],
  },
];
const ALL_IDS = SPEC_FILES.flatMap((f) => f.ids);
const SECTIONS = ['这一章做什么', '代码怎么写', '怎么验证', '常见坑'];
const ALLOWED_LANGS = new Set(['java', 'xml', 'yaml', 'yml', 'bash', 'shell', 'json', 'sql', 'text', '']);
const BANNED_PHRASES = ['某公司真题', '大厂原题', '内部面经', '必考题', '全网最全', '史上最全', '无敌', '神器'];
const HYPE_WORDS = ['秒懂', '保姆级', '一文搞定', '一文掌握', '吊打', '绝绝子', 'yyds', '干货满满'];
const SOURCE_HOSTS = ['docs.spring.io', 'spring.io', 'github.com', 'jakarta.ee', 'hibernate.org', 'maven.apache.org', 'repo1.maven.org', 'rfc-editor.org'];
const JAVA_TYPES = new Set(['String', 'Long', 'Integer', 'Boolean', 'Object', 'Map', 'List', 'Set', 'URI', 'Instant', 'LocalDate', 'LocalDateTime', 'Page', 'Pageable', 'Optional', 'BigDecimal', 'ResponseEntity', 'ProblemDetail', 'UUID', 'Duration']);

// ---------- CLI ----------
function parseArgs(argv) {
  const opts = {
    dataDir: path.join(REPO, 'src', 'data'),
    projectDir: path.join(REPO, 'examples', 'task-board'),
    repoRoot: REPO,
    json: path.join(HERE, 'report.json'),
    md: path.join(HERE, 'report.md'),
    skipLinks: false,
    refreshLinks: false,
    timeout: 20000,
    concurrency: 5,
    sampleRatio: 0.4,
    strict: false,
    allowMissing: false,
    verbose: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--data-dir') opts.dataDir = path.resolve(argv[++i]);
    else if (a === '--project-dir') opts.projectDir = path.resolve(argv[++i]);
    else if (a === '--json') opts.json = path.resolve(argv[++i]);
    else if (a === '--md') opts.md = path.resolve(argv[++i]);
    else if (a === '--skip-links') opts.skipLinks = true;
    else if (a === '--refresh-links') opts.refreshLinks = true;
    else if (a === '--timeout') opts.timeout = Number(argv[++i]);
    else if (a === '--concurrency') opts.concurrency = Number(argv[++i]);
    else if (a === '--sample-ratio') opts.sampleRatio = Number(argv[++i]);
    else if (a === '--strict') opts.strict = true;
    else if (a === '--allow-missing') opts.allowMissing = true;
    else if (a === '--verbose') opts.verbose = true;
    else if (a === '--help' || a === '-h') {
      console.log('用法: node tools/project-audit/audit.mjs [--data-dir <dir>] [--project-dir <dir>] [--json <file>] [--md <file>] [--skip-links] [--refresh-links] [--timeout ms] [--concurrency n] [--sample-ratio 0.4] [--strict] [--allow-missing] [--verbose]');
      process.exit(0);
    }
  }
  return opts;
}

// ---------- 工具函数 ----------
const issues = [];
function add(severity, code, file, id, message) {
  issues.push({ severity, code, file, id: id || null, message });
}
const CJK_RE = /[\u4e00-\u9fff]/g;
function cjkCount(s) {
  return (String(s).match(CJK_RE) || []).length;
}
function charsCount(s) {
  return Array.from(String(s).replace(/\s+/g, '')).length;
}
function normLine(s) {
  return String(s).replace(/\s+/g, ' ').trim();
}
function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}
function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}
function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
}

// ---------- 工程源码索引 ----------
function walkFiles(rootDir, baseDir) {
  const out = [];
  const skip = new Set(['target', 'node_modules', '.git', '.idea', 'data']);
  function walk(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.name.startsWith('.') && e.name !== '.gitignore') continue;
      if (skip.has(e.name) && dir === rootDir) continue;
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (skip.has(e.name)) continue;
        walk(abs);
      } else if (e.isFile()) {
        const rel = path.relative(baseDir, abs).split(path.sep).join('/');
        const ext = path.extname(e.name).toLowerCase();
        if (['.java', '.xml', '.yml', '.yaml', '.json', '.md', '.mjs', '.js', '.properties', '.txt', '.sql'].includes(ext)) {
          try {
            out.push({ abs, rel, text: fs.readFileSync(abs, 'utf8').replace(/^\uFEFF/, '') });
          } catch {
            /* ignore */
          }
        }
      }
    }
  }
  walk(rootDir);
  return out;
}

function buildProjectIndex(projectDir, repoRoot) {
  const projectFiles = walkFiles(projectDir, projectDir);
  const rootExtra = ['README.md', 'tools/project-example/verify.mjs', 'docs/PROJECT-EVIDENCE.md', 'docs/PROJECT-SPEC.md', 'package.json'];
  const rootFiles = [];
  for (const rel of rootExtra) {
    const abs = path.join(repoRoot, rel);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      rootFiles.push({ abs, rel, text: fs.readFileSync(abs, 'utf8').replace(/^\uFEFF/, '') });
    }
  }
  const byRel = new Map();
  for (const f of [...projectFiles, ...rootFiles]) byRel.set(f.rel, f.text);
  const corpus = [...byRel.values()].join('\n');
  const words = new Set(corpus.split(/[^A-Za-z0-9_$]+/).filter(Boolean));
  const classes = new Set();
  for (const m of corpus.matchAll(/\b(?:class|interface|enum|record)\s+([A-Z][A-Za-z0-9_$]*)/g)) classes.add(m[1]);
  const annotations = new Set();
  for (const m of corpus.matchAll(/@([A-Z][A-Za-z0-9_$]*)/g)) annotations.add(m[1]);
  const methods = new Set();
  for (const m of corpus.matchAll(/\b([a-z][A-Za-z0-9_]*)\s*\(/g)) methods.add(m[1]);
  const pom = byRel.get('pom.xml') || '';
  const pomNoParent = pom.replace(/<parent>[\s\S]*?<\/parent>/i, '');
  const artifactId = (pomNoParent.match(/<artifactId>([^<]+)<\/artifactId>/) || [])[1] || '';
  const version = (pomNoParent.match(/<version>([^<]+)<\/version>/) || [])[1] || '';
  const endpoints = parseEndpoints(byRel);
  return { projectFiles, rootFiles, byRel, corpus, words, classes, annotations, methods, artifactId, version, endpoints };
}

function parseEndpoints(byRel) {
  const controller = byRel.get('src/main/java/com/example/taskboard/task/TaskController.java') || '';
  const base = ((controller.match(/@RequestMapping\(\s*"([^"]+)"\s*\)/) || [])[1] || '').replace(/\/$/, '');
  const set = new Set();
  const re = /@(Get|Post|Put|Patch|Delete)Mapping(?:\(\s*(?:value\s*=\s*)?"([^"]*)"\s*\))?/g;
  for (const m of controller.matchAll(re)) {
    const method = m[1].toUpperCase();
    const suffix = (m[2] || '').replace(/\/$/, '');
    set.add(`${method} ${base}${suffix}`);
  }
  return set;
}

function resolveRefPath(ref, projectDir, repoRoot) {
  const clean = ref.replace(/^`|`$/g, '').trim();
  const candidates = [path.join(projectDir, clean), path.join(repoRoot, clean)];
  if (clean.startsWith('examples/task-board/')) candidates.unshift(path.join(repoRoot, clean));
  for (const c of candidates) {
    try {
      if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
    } catch {
      /* ignore */
    }
  }
  return null;
}

// ---------- 代码围栏对比 ----------
const WILDCARD_RE = /^(?:\/\/|#)\s*(?:\.{2,}|…|省略|其余|其他|下同|以下省略)/;
function isWildcardLine(line) {
  const t = normLine(line);
  return WILDCARD_RE.test(t) || t === '...' || t === '…';
}
function splitSegments(lines) {
  const segments = [];
  let cur = [];
  for (const line of lines) {
    if (isWildcardLine(line)) {
      if (cur.length) segments.push(cur);
      cur = [];
    } else {
      cur.push(line);
    }
  }
  if (cur.length) segments.push(cur);
  return segments.filter((seg) => seg.some((l) => normLine(l) !== ''));
}
function findContiguous(sourceLines, segment) {
  const hay = sourceLines.map(normLine).filter((l) => l !== '');
  const needle = segment.map(normLine).filter((l) => l !== '');
  if (!needle.length) return true;
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (hay[i + j] !== needle[j]) continue outer;
    }
    return true;
  }
  return false;
}
function findSubsequence(sourceLines, segment) {
  const hay = sourceLines.map(normLine).filter((l) => l !== '');
  const needle = segment.map(normLine).filter((l) => l !== '');
  let pos = 0;
  for (const line of needle) {
    let found = -1;
    for (let i = pos; i < hay.length; i++) {
      if (hay[i] === line) {
        found = i;
        break;
      }
    }
    if (found < 0) return false;
    pos = found + 1;
  }
  return true;
}
function languagesForFence(lang) {
  if (lang === 'java') return ['.java'];
  if (lang === 'xml') return ['.xml'];
  if (lang === 'yaml' || lang === 'yml') return ['.yml', '.yaml'];
  if (lang === 'json') return ['.json'];
  return [];
}
function compareFence(block, lang, index, project, itemId, file) {
  const lines = block.split('\n').filter((l) => l.trim() !== '' || true);
  const segments = splitSegments(lines);
  if (!segments.length) return { verdict: 'EMPTY' };
  const exts = languagesForFence(lang);
  if (!exts.length) {
    // bash/其它：不逐字比对，但做 JSON 语法检查
    if (lang === 'json') {
      try {
        JSON.parse(block);
        return { verdict: 'SKIP_JSON_OK' };
      } catch {
        return { verdict: 'JSON_INVALID', detail: 'JSON 围栏无法解析（若有占位符请用注释说明）' };
      }
    }
    return { verdict: 'SKIP', detail: `语言 ${lang || '(未标注)'} 不做逐字比对` };
  }
  const candidates = project.projectFiles.filter((f) => exts.includes(path.extname(f.rel).toLowerCase()));
  let best = null;
  for (const f of candidates) {
    const srcLines = f.text.split('\n');
    const allContig = segments.every((s) => findContiguous(srcLines, s));
    if (allContig) {
      best = { file: f.rel, verdict: 'MATCH' };
      break;
    }
    const allSub = segments.every((s) => findSubsequence(srcLines, s));
    if (allSub && !best) best = { file: f.rel, verdict: 'SUBSET', detail: '代码与源码按顺序匹配但非连续片段（节选）' };
  }
  if (best) {
    if (best.verdict === 'MATCH') return { verdict: 'MATCH', file: best.file };
    add('warning', 'FENCE_SUBSET', file, itemId, `代码围栏 #${index + 1}（${lang}）与 ${best.file} 顺序一致但不连续，可能是节选，请人工确认`);
    return { verdict: 'SUBSET', file: best.file };
  }
  const first = segments[0].map(normLine).find((l) => l !== '') || '';
  add(opts.strict ? 'error' : 'warning', 'FENCE_MISMATCH', file, itemId, `代码围栏 #${index + 1}（${lang}）未在 examples/task-board 找到对应源码片段（首行: ${first.slice(0, 80)}）`);
  return { verdict: 'MISMATCH' };
}

// ---------- 单条文章检查 ----------
function checkItem(item, spec, project, opts) {
  const file = spec.file;
  const id = item && item.id;
  if (!item || typeof item !== 'object') {
    add('error', 'ITEM_TYPE', file, null, '条目不是对象');
    return;
  }
  if (!spec.ids.includes(id)) add('error', 'ID_UNKNOWN', file, id, `id 不在规范清单（${spec.ids.join(' / ')}）`);
  const title = String(item.title || '');
  const tc = charsCount(title);
  if (!(tc >= 6 && tc <= 34)) add('error', 'TITLE_LENGTH', file, id, `title 去空白后 ${tc} 字符（规范 6–34）：${title}`);
  if (!['入门', '进阶'].includes(item.level)) add('error', 'LEVEL_INVALID', file, id, `level 必须是 入门/进阶：${item.level}`);
  if (!Number.isInteger(item.readingMinutes) || item.readingMinutes < 2 || item.readingMinutes > 10) {
    add('error', 'READING_MINUTES', file, id, `readingMinutes 必须是 2–10 整数：${item.readingMinutes}`);
  }
  const sc = cjkCount(item.summary || '');
  if (sc < 8 || sc > 60) add('error', 'SUMMARY_CJK', file, id, `summary 需 8–60 汉字，实际 ${sc}`);
  const tags = Array.isArray(item.tags) ? item.tags : null;
  if (!tags) add('error', 'TAGS_TYPE', file, id, 'tags 必须是数组');
  else {
    if (tags.length < 2 || tags.length > 5) add('error', 'TAGS_COUNT', file, id, `tags 需 2–5 个，实际 ${tags.length}`);
    for (const t of tags) {
      if (typeof t !== 'string' || !t.trim()) add('error', 'TAG_EMPTY', file, id, 'tag 不能为空');
      else if (Array.from(t).length > 12) add('error', 'TAG_TOO_LONG', file, id, `tag 超过 12 字符：${t}`);
    }
  }
  if ('coordinates' in item) add('error', 'COORDINATES_FORBIDDEN', file, id, 'project 文章不允许 coordinates 字段');
  if (!Array.isArray(item.sources) || item.sources.length < 1 || item.sources.length > 3) {
    add('error', 'SOURCES_COUNT', file, id, `sources 需 1–3 条，实际 ${Array.isArray(item.sources) ? item.sources.length : '非数组'}`);
  } else {
    const seen = new Set();
    item.sources.forEach((s, i) => {
      const label = String((s && s.label) || '').trim();
      const url = String((s && s.url) || '').trim();
      if (!label) add('error', 'SOURCE_LABEL', file, id, `sources[${i}] label 为空`);
      if (!/^https:\/\//i.test(url)) add('error', 'SOURCE_NOT_HTTPS', file, id, `sources[${i}] 必须 https：${url}`);
      if (seen.has(url)) add('warning', 'SOURCE_DUPLICATE', file, id, `sources[${i}] URL 重复：${url}`);
      seen.add(url);
      let u;
      try {
        u = new URL(url);
      } catch {
        add('error', 'SOURCE_URL_INVALID', file, id, `sources[${i}] URL 无效：${url}`);
        return;
      }
      const host = u.hostname.replace(/^www\./i, '');
      if (!SOURCE_HOSTS.includes(host)) add('error', 'SOURCE_BAD_DOMAIN', file, id, `sources[${i}] 域名不在白名单：${host}`);
      if (host === 'github.com' && !/^\/spring-projects\//i.test(u.pathname)) {
        add('error', 'SOURCE_GITHUB_ORG', file, id, `sources[${i}] github 仅允许 spring-projects：${url}`);
      }
      if (u.pathname === '/' || u.pathname === '' || (u.pathname === '/' && !u.search)) {
        add('error', 'SOURCE_HOMEPAGE', file, id, `sources[${i}] 不允许只链首页：${url}`);
      }
    });
  }
  const content = String(item.content || '');
  if (!content.trim()) {
    add('error', 'CONTENT_EMPTY', file, id, 'content 为空');
    return;
  }
  if (content.includes('```') === false) add('error', 'FENCE_MISSING', file, id, 'content 至少要有 1 段三反引号代码围栏');
  const headingRe = /^##\s+(.+?)\s*$/gm;
  const headings = [...content.matchAll(headingRe)].map((m) => m[1].trim());
  if (headings.length !== 4 || headings.some((h, i) => h !== SECTIONS[i])) {
    add('error', 'SECTION_STRUCTURE', file, id, `必须 4 个固定小节且顺序为 ${SECTIONS.join(' / ')}，实际：${headings.join(' / ') || '(无)'}`);
  }
  const cjk = cjkCount(content);
  if (cjk < 500 || cjk > 1800) add('error', 'CONTENT_CJK', file, id, `正文汉字数需 500–1800，实际 ${cjk}`);
  for (const phrase of BANNED_PHRASES) {
    if (content.includes(phrase)) add('error', 'BANNED_PHRASE', file, id, `出现禁止话术：${phrase}`);
  }
  for (const w of HYPE_WORDS) {
    if (content.includes(w)) add('warning', 'HYPE_WORD', file, id, `疑似营销词：${w}`);
  }

  // 围栏抽取与比对
  const fenceRe = /^```([^\n`]*)\n([\s\S]*?)^```\s*$/gm;
  const fences = [...content.matchAll(fenceRe)];
  const fenceChecks = [];
  fences.forEach((m, idx) => {
    const lang = (m[1] || '').trim().toLowerCase().split(/\s+/)[0];
    if (!ALLOWED_LANGS.has(lang)) add('warning', 'FENCE_LANG_UNKNOWN', file, id, `代码围栏 #${idx + 1} 语言未知：${lang}`);
    if (lang === 'bash' || lang === 'shell') {
      checkBashFence(m[2], idx, project, item, file, id);
      fenceChecks.push({ id, index: idx + 1, lang, verdict: 'SKIP_BASH' });
      return;
    }
    const r = compareFence(m[2], lang, idx, project, id, file);
    fenceChecks.push({ id, index: idx + 1, lang, verdict: r.verdict, file: r.file || null });
  });

  // 行内引用：真实文件路径
  const inlineTokens = [...content.matchAll(/`([^`\n]+)`/g)].map((m) => m[1].trim());
  const pathRefs = new Set();
  const missingPaths = [];
  for (const tok of inlineTokens) {
    if ((/\.(?:java|xml|yml|yaml|mjs|md|json)$/i.test(tok) || /(^|\/)pom\.xml$/.test(tok)) && !/\s/.test(tok) && !/^(?:node|mvn|java|npm|curl)/.test(tok)) {
      pathRefs.add(tok);
      const abs = resolveRefPath(tok, opts.projectDir, opts.repoRoot);
      if (!abs) missingPaths.push(tok);
    }
  }
  const existingRefs = [...pathRefs].filter((p) => resolveRefPath(p, opts.projectDir, opts.repoRoot));
  if (existingRefs.length < 2) add('error', 'INLINE_PATH_MISSING', file, id, `至少 2 处行内代码引用真实工程文件路径，实际有效 ${existingRefs.length} 处`);
  for (const p of missingPaths) add('error', 'INLINE_PATH_NOT_FOUND', file, id, `行内引用路径不存在：${p}`);

  // 行内标识符 / 类名 / 方法名 / 注解 真实性
  for (const tok of inlineTokens) {
    if (/\.(?:java|xml|yml|yaml|mjs|md|json)$/i.test(tok) || tok.includes('/')) continue;
    if (tok.startsWith('@')) {
      const name = tok.slice(1).replace(/\(.*$/, '');
      if (/^[A-Z]\w*$/.test(name) && !project.annotations.has(name)) add('info', 'ANNOTATION_MENTION_NOT_IN_SOURCE', file, id, `注解 @${name} 未在工程源码中出现（若文中是“无需/不必使用”则属正常）`);
      continue;
    }
    let m = tok.match(/^([A-Z][A-Za-z0-9]*)\.([a-z][A-Za-z0-9]*)\(\)$/);
    if (m) {
      const word = project.words.has(m[1]);
      if (!word) add('warning', 'CLASS_NOT_IN_SOURCE', file, id, `类 ${m[1]} 未在工程源码中出现`);
      else if (!project.methods.has(m[2])) add('warning', 'METHOD_NOT_IN_SOURCE', file, id, `方法 ${m[1]}.${m[2]} 未在工程源码中出现`);
      continue;
    }
    m = tok.match(/^([a-z][A-Za-z0-9_]*)\(\)$/);
    if (m && !project.methods.has(m[1])) add('warning', 'METHOD_NOT_IN_SOURCE', file, id, `方法 ${m[1]}() 未在工程源码中出现`);
    m = tok.match(/^([A-Z][A-Za-z0-9]+)$/);
    if (m && !JAVA_TYPES.has(m[1]) && !project.classes.has(m[1]) && !/^[A-Z][a-z]/.test(m[1])) {
      const word = project.words.has(m[1]);
      if (!word) add('warning', 'CLASS_NOT_IN_SOURCE', file, id, `类/类型 ${m[1]} 未在工程源码中出现`);
    }
  }

  // 正文中的接口路径与已知映射对比
  const endpointRe = /\b(GET|POST|PUT|PATCH|DELETE)\s+(\/api\/tasks[^\s`'"]*)/g;
  for (const m of content.matchAll(endpointRe)) {
    const method = (m[1] || 'GET').toUpperCase();
    const p = m[2].replace(/[?.].*$/, '').replace(/\/$/, '');
    if (!endpointExists(project.endpoints, method, p)) {
      add('warning', 'ENDPOINT_UNKNOWN', file, id, `正文出现接口路径 ${method} ${p}，工程映射中未找到`);
    }
  }
  item._fenceChecks = fenceChecks;
  item._cjk = cjk;
  item._inlinePaths = existingRefs;
}

function endpointExists(set, method, p) {
  const norm = (s) => s.replace(/\{[^}]*\}/g, '{}').replace(/\d+/g, '{}');
  const np = norm(p);
  for (const e of set) {
    const [m, ep] = e.split(' ');
    if (m === method && norm(ep) === np) return true;
  }
  return false;
}

function checkBashFence(block, idx, project, item, file, id) {
  const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (/^node\s+/.test(line)) {
      const m = line.match(/^node\s+([^\s]+)/);
      if (m && !resolveRefPath(m[1], path.join(HERE, '..', '..'), path.join(HERE, '..', '..'))) {
        add('warning', 'BASH_NODE_TARGET_MISSING', file, id, `第 ${idx + 1} 段 bash 中的 node 脚本不存在：${m[1]}`);
      }
    }
    if (/java\s+-jar\s+/.test(line)) {
      const m = line.match(/java\s+-jar\s+([^\s]+)/);
      if (m) {
        const jar = m[1].replace(/^target\//, '');
        if (project.artifactId && !jar.includes(project.artifactId)) add('warning', 'BASH_JAR_MISMATCH', file, id, `jar 名与 pom artifactId 不一致：${m[1]}`);
        if (project.version && !jar.includes(project.version)) add('info', 'BASH_JAR_VERSION', file, id, `jar 名未含 pom version ${project.version}：${m[1]}`);
      }
    }
    if (/^curl\s/.test(line) || /\bcurl\s+-/.test(line)) {
      const methodM = line.match(/-X\s+(GET|POST|PUT|PATCH|DELETE)/i);
      const urlM = line.match(/https?:\/\/[^\s"'`]+/);
      if (urlM) {
        try {
          const u = new URL(urlM[0]);
          let method = (methodM && methodM[1].toUpperCase()) || 'GET';
      if (!methodM && /\s-(?:d|F|T)|--data/.test(line)) method = 'POST';
          if (u.pathname.startsWith('/api/tasks') && !endpointExists(project.endpoints, method, u.pathname)) {
            add('warning', 'BASH_CURL_ENDPOINT_UNKNOWN', file, id, `curl 请求 ${method} ${u.pathname} 不在工程映射中`);
          }
          if (![18080, 18081, 8080].includes(Number(u.port))) add('info', 'BASH_CURL_PORT', file, id, `curl 端口 ${u.port || '(默认)'} 与文档约定 18080/18081/8080 不同`);
        } catch {
          /* ignore */
        }
      }
    }
  }
}

// ---------- 链接检查 ----------
function loadCache(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return {};
  }
}
function saveCache(file, data) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}
async function checkLink(url, opts, cache, cacheFile) {
  const now = Date.now();
  const hit = cache[url];
  if (!opts.refreshLinks && hit && now - hit.fetchedAt < 7 * 86400000 && hit.status !== 0) return hit;
  let status = 0;
  let error = '';
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(opts.timeout), headers: { 'user-agent': 'Mozilla/5.0 project-qa-audit' } });
    status = res.status;
    if (opts.verbose) console.log(`  link ${status} ${url}`);
  } catch (e) {
    error = String(e && e.message ? e.message : e);
  }
  const rec = { status, error, fetchedAt: now };
  cache[url] = rec;
  saveCache(cacheFile, cache);
  return rec;
}

// ---------- 主流程 ----------
const opts = parseArgs(process.argv);
const cacheFile = path.join(HERE, '.cache', 'links.json');
const report = {
  schemaVersion: 1,
  tool: 'project-audit/audit.mjs',
  generatedAt: new Date().toISOString(),
  options: { ...opts },
  summary: {},
  projectChecks: {},
  perFile: [],
  sample: [],
  linkChecks: [],
  fenceChecks: [],
  issues: [],
};

function finishAndWrite() {
  report.issues = issues;
  const byCode = {};
  for (const it of issues) byCode[it.code] = (byCode[it.code] || 0) + 1;
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const infos = issues.filter((i) => i.severity === 'info').length;
  report.summary = {
    files: report.perFile.length,
    items: report.perFile.reduce((n, f) => n + (f.count || 0), 0),
    errors,
    warnings,
    infos,
    byCode,
    sampleSize: report.sample.length,
    linkChecks: report.summary.linkChecks,
    fence: report.summary.fence,
    verdict: errors > 0 ? 'needs-fix' : warnings > 0 ? 'review-warnings' : 'pass',
  };
  ensureDir(path.dirname(opts.json));
  fs.writeFileSync(opts.json, JSON.stringify(report, null, 2));
  writeMarkdown(report);
  const line = `项目审计：${report.summary.files} 文件，${report.summary.items} 篇；错误 ${errors} / 存疑 ${warnings} / 建议 ${infos}；抽样 ${report.sample.length}；结论 ${report.summary.verdict}`;
  console.log(line);
  if (report.summary.linkChecks) console.log(`链接：${report.summary.linkChecks.total} 个，200 ${report.summary.linkChecks.ok}，失败 ${report.summary.linkChecks.failed}，不可达 ${report.summary.linkChecks.unreachable}`);
  if (report.summary.fence) console.log(`代码围栏：${report.summary.fence.blocks} 段，逐字匹配 ${report.summary.fence.matched}，节选/不一致 ${report.summary.fence.mismatched}，跳过 ${report.summary.fence.skipped}`);
  console.log(`报告：${opts.json}`);
  process.exit(errors > 0 ? 1 : 0);
}

function writeMarkdown(r) {
  const lines = [];
  lines.push('# 项目实例审计报告（自动生成）', '');
  lines.push(`- 生成时间：${r.generatedAt}`);
  lines.push(`- 结论：**${r.summary.verdict}**（错误 ${r.summary.errors} / 存疑 ${r.summary.warnings} / 建议 ${r.summary.infos}；抽样 ${r.summary.sampleSize}/10）`);
  lines.push('');
  lines.push('| 文件 | 作者 | 篇数 | 错误 | 存疑 | 建议 |', '| --- | --- | --- | --- | --- | --- |');
  for (const f of r.perFile) {
    const fi = r.issues.filter((i) => i.file === f.file);
    lines.push(`| ${f.file} | ${f.author} | ${f.count} | ${fi.filter((i) => i.severity === 'error').length} | ${fi.filter((i) => i.severity === 'warning').length} | ${fi.filter((i) => i.severity === 'info').length} |`);
  }
  lines.push('');
  if (r.perFile.some((f) => f.fences)) {
    lines.push('## 代码围栏与源码比对', '');
    for (const f of r.fenceChecks) lines.push(`- ${f.id} #${f.index} (${f.lang}): ${f.verdict}${f.file ? ' → ' + f.file : ''}`);
    lines.push('');
  }
  const groups = [['error', '错误'], ['warning', '存疑'], ['info', '建议']];
  for (const [sev, label] of groups) {
    const list = r.issues.filter((i) => i.severity === sev);
    if (!list.length) continue;
    lines.push(`## ${label}（${list.length}）`, '');
    for (const i of list) lines.push(`- [${i.code}] ${i.file}${i.id ? ' / ' + i.id : ''}: ${i.message}`);
    lines.push('');
  }
  fs.writeFileSync(opts.md, lines.join('\n'));
}

async function main() {
  const project = buildProjectIndex(opts.projectDir, opts.repoRoot);
  report.projectChecks = {
    projectDir: opts.projectDir,
    fileCount: project.projectFiles.length,
    classes: project.classes.size,
    annotations: project.annotations.size,
    endpoints: [...project.endpoints].sort(),
    artifactId: project.artifactId,
    version: project.version,
    evidenceDoc: fs.existsSync(path.join(opts.repoRoot, 'docs', 'PROJECT-EVIDENCE.md')),
    verifyScript: fs.existsSync(path.join(opts.repoRoot, 'tools/project-example/verify.mjs')),
  };
  if (!report.projectChecks.verifyScript) add('error', 'VERIFY_SCRIPT_MISSING', 'tools/project-example/verify.mjs', null, 'verify.mjs 不存在');
  if (!report.projectChecks.evidenceDoc) add('warning', 'EVIDENCE_DOC_MISSING', 'docs/PROJECT-EVIDENCE.md', null, 'PROJECT-EVIDENCE.md 尚未生成（builder 交付项）');

  const allItems = [];
  for (const spec of SPEC_FILES) {
    const p = path.join(opts.dataDir, spec.file);
    const perFile = { file: spec.file, author: spec.author, exists: fs.existsSync(p), count: 0 };
    if (!fs.existsSync(p)) {
      add(opts.allowMissing ? 'warning' : 'error', 'FILE_MISSING', spec.file, null, `${spec.file} 不存在`);
      report.perFile.push(perFile);
      continue;
    }
    let data;
    try {
      data = readJson(p);
    } catch (e) {
      add('error', 'JSON_PARSE', spec.file, null, `JSON 解析失败：${e.message}`);
      report.perFile.push(perFile);
      continue;
    }
    if (data.topic !== 'project') add('error', 'TOPIC_INVALID', spec.file, null, `topic 必须为 "project"，实际 ${data.topic}`);
    if (!data.generatedBy) add('error', 'GENERATED_BY_MISSING', spec.file, null, 'generatedBy 为空');
    else if (data.generatedBy !== spec.author) add('warning', 'GENERATED_BY_MISMATCH', spec.file, null, `generatedBy=${data.generatedBy}，规范作者为 ${spec.author}`);
    if (!Array.isArray(data.items)) {
      add('error', 'ITEMS_TYPE', spec.file, null, 'items 必须是数组');
      report.perFile.push(perFile);
      continue;
    }
    perFile.count = data.items.length;
    if (data.items.length !== 5) add('error', 'ITEM_COUNT', spec.file, null, `${spec.file} 必须 5 篇，实际 ${data.items.length}`);
    const seen = new Set();
    data.items.forEach((it) => {
      const key = `${spec.file}:${it && it.id}`;
      if (seen.has(key)) add('error', 'DUPLICATE_ID', spec.file, it && it.id, '同文件 id 重复');
      seen.add(key);
      checkItem(it, spec, project, opts);
      if (it && it.id) allItems.push({ file: spec.file, id: it.id, item: it });
    });
    report.perFile.push(perFile);
  }

  // 全局 id 重复
  const idMap = new Map();
  for (const { id } of allItems) idMap.set(id, (idMap.get(id) || 0) + 1);
  for (const [id, n] of idMap) if (n > 1) add('error', 'GLOBAL_DUPLICATE_ID', '(merged)', id, `全站 id 重复 ${n} 次`);
  const gotIds = new Set(allItems.map((x) => x.id));
  for (const id of ALL_IDS) if (!gotIds.has(id)) add('error', 'ID_MISSING', '(merged)', id, `缺少规范要求的 id：${id}`);

  // 抽样 40%，每文件至少 2 篇
  report.sample = report.perFile.flatMap((f) => {
    const items = allItems.filter((x) => x.file === f.file);
    const k = Math.max(2, Math.round(items.length * opts.sampleRatio));
    return items
      .slice()
      .sort((a, b) => fnv1a(a.file + ':' + a.id) - fnv1a(b.file + ':' + b.id))
      .slice(0, k)
      .map((x) => ({ file: x.file, id: x.id, title: x.item.title }));
  });

  // 围栏结果
  report.fenceChecks = allItems.flatMap(({ item }) => item._fenceChecks || []);
  const matched = report.fenceChecks.filter((f) => ['MATCH', 'SUBSET'].includes(f.verdict)).length;
  const skipped = report.fenceChecks.filter((f) => String(f.verdict).startsWith('SKIP')).length;
  report.summary.fence = { blocks: report.fenceChecks.length, matched, mismatched: report.fenceChecks.length - matched - skipped, skipped };

  // 链接
  const urls = new Set();
  for (const { item } of allItems) for (const s of item.sources || []) if (s && s.url) urls.add(String(s.url));
  if (!opts.skipLinks) {
    const cache = loadCache(cacheFile);
    ensureDir(path.dirname(cacheFile));
    const list = [...urls];
    const linkStats = { enabled: true, total: list.length, ok: 0, failed: 0, unreachable: 0, cached: 0 };
    const results = [];
    let cursor = 0;
    async function worker() {
      while (cursor < list.length) {
        const url = list[cursor++];
        const wasCached = cache[url] && Date.now() - cache[url].fetchedAt < 7 * 86400000;
        const rec = await checkLink(url, opts, cache, cacheFile);
        if (wasCached) linkStats.cached++;
        let verdict = 'OK';
        if (rec.status === 0) {
          verdict = 'UNREACHABLE';
          linkStats.unreachable++;
          add('warning', 'LINK_UNREACHABLE', '(merged)', null, `来源不可达（环境网络？）：${url}`);
        } else if (rec.status === 404 || rec.status === 410) {
          verdict = 'NOT_FOUND';
          linkStats.failed++;
          add('error', 'LINK_NOT_FOUND', '(merged)', null, `来源 ${rec.status}：${url}`);
        } else if (!(rec.status >= 200 && rec.status < 400)) {
          verdict = 'HTTP_OTHER';
          linkStats.failed++;
          add('warning', 'LINK_HTTP_OTHER', '(merged)', null, `来源 HTTP ${rec.status}：${url}`);
        } else linkStats.ok++;
        results.push({ url, status: rec.status, verdict, cached: !!wasCached, error: rec.error || '' });
      }
    }
    await Promise.all(Array.from({ length: Math.max(1, opts.concurrency) }, worker));
    report.summary.linkChecks = linkStats;
    report.linkChecks = results.sort((a, b) => a.url.localeCompare(b.url));
  } else {
    report.summary.linkChecks = { enabled: false, total: urls.size, ok: 0, failed: 0, unreachable: 0, cached: 0 };
    if (urls.size) add('info', 'LINKS_SKIPPED', '(merged)', null, `--skip-links：${urls.size} 个来源链接未联网核对`);
  }

  // 文章总量与 id 覆盖
  report.perFile = report.perFile.map((f) => ({ ...f, items: undefined }));
  if (allItems.length !== 10) add('error', 'TOTAL_ITEMS', '(merged)', null, `文章总数应为 10，实际 ${allItems.length}`);
  finishAndWrite();
}

main().catch((e) => {
  console.error('审计运行失败：', e && e.stack ? e.stack : e);
  process.exit(2);
});