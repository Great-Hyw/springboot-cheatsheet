#!/usr/bin/env node
// 校验脚本（零依赖，可在仓库内复跑）：
// 零依赖解析 examples/task-board/docker-compose.yml（仅覆盖该文件用到的 YAML 子集），
// 断言三服务、端口映射、依赖、healthcheck、卷、环境变量与 .env.example 的对应关系。
import { readFileSync } from 'node:fs';
import path from 'node:path';

const repoRoot = process.cwd();
const exampleDir = path.join(repoRoot, 'examples', 'task-board');
const composePath = path.join(exampleDir, 'docker-compose.yml');
const envPath = path.join(exampleDir, '.env.example');

let pass = 0;
let fail = 0;
const failures = [];

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
function check(name, fn) {
  try {
    const detail = fn();
    pass += 1;
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (e) {
    fail += 1;
    failures.push({ name, message: e.message });
    console.log(`FAIL  ${name} — ${e.message}`);
  }
}

// ---- 最小 YAML 子集解析：block map / block seq / flow seq / 引号标量 ----
function splitFlow(value) {
  const inner = value.trim();
  assert(inner.startsWith('[') && inner.endsWith(']'), `不是 flow 序列：${value}`);
  const parts = [];
  let current = '';
  let quote = null;
  for (let i = 1; i < inner.length - 1; i += 1) {
    const ch = inner[i];
    if (quote) {
      current += ch;
      if (quote === '"' && ch === '\\') {
        current += inner[++i];
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
    } else if (ch === ',') {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  assert(quote === null, `flow 序列引号未闭合：${value}`);
  if (current.trim()) parts.push(current.trim());
  return parts.map(parseScalar);
}

function parseScalar(raw) {
  const value = raw.trim();
  if (value.startsWith('[')) return splitFlow(value);
  if (value.startsWith('"')) {
    assert(value.endsWith('"') && value.length >= 2, `双引号未闭合：${value}`);
    let out = '';
    for (let i = 1; i < value.length - 1; i += 1) {
      const ch = value[i];
      if (ch !== '\\') {
        out += ch;
        continue;
      }
      const next = value[++i];
      const escapes = { n: '\n', r: '\r', t: '\t', '"': '"', '\\': '\\', '/': '/' };
      assert(Object.hasOwn(escapes, next), `不支持的 YAML 转义 \\${next}`);
      out += escapes[next];
    }
    return out;
  }
  if (value.startsWith("'")) {
    assert(value.endsWith("'"), `单引号未闭合：${value}`);
    return value.slice(1, -1).replace(/''/g, "'");
  }
  assert(!value.includes(': '), `不支持的行内结构：${value}`);
  return value;
}

function parseYaml(text) {
  const lines = text
    .split(/\r?\n/)
    .map((raw, index) => {
      const content = raw.replace(/\s+$/, '');
      if (!content.trim() || content.trim().startsWith('#')) return null;
      const indent = content.length - content.trimStart().length;
      assert(!content.slice(0, indent).includes('\t'), `第 ${index + 1} 行含 tab 缩进`);
      return { indent, content: content.trim(), line: index + 1 };
    })
    .filter(Boolean);

  let i = 0;
  function parseBlock(indent) {
    assert(lines[i] && lines[i].indent === indent, `第 ${lines[i]?.line} 行缩进异常，期望 ${indent}`);
    return lines[i].content.startsWith('- ') ? parseSeq(indent) : parseMap(indent);
  }
  function parseSeq(indent) {
    const arr = [];
    while (i < lines.length && lines[i].indent === indent && lines[i].content.startsWith('- ')) {
      arr.push(parseScalar(lines[i].content.slice(2)));
      i += 1;
    }
    return arr;
  }
  function parseMap(indent) {
    const map = {};
    while (i < lines.length) {
      const entry = lines[i];
      if (entry.indent < indent) break;
      assert(entry.indent === indent, `第 ${entry.line} 行缩进异常，期望 ${indent}，实际 ${entry.indent}`);
      assert(!entry.content.startsWith('- '), `第 ${entry.line} 行 unexpected sequence`);
      const matched = entry.content.match(/^([^:]+):(?=\s|$)(?:\s+(.*))?$/);
      assert(matched, `第 ${entry.line} 行不是 key: value：${entry.content}`);
      const key = matched[1].trim();
      const rest = (matched[2] ?? '').trim();
      i += 1;
      if (rest === '') {
        map[key] = i < lines.length && lines[i].indent > indent ? parseBlock(lines[i].indent) : null;
      } else {
        map[key] = parseScalar(rest);
      }
    }
    return map;
  }

  const doc = parseBlock(lines[0].indent);
  assert(i === lines.length, `解析结束后仍有 ${lines.length - i} 行未消费（第 ${lines[i]?.line} 行起）`);
  return doc;
}

// ---- 实际校验 ----
const composeText = readFileSync(composePath, 'utf8');
const envText = readFileSync(envPath, 'utf8');
let compose;
check('docker-compose.yml 可被 YAML 子集解析器完整解析', () => {
  compose = parseYaml(composeText);
  assert(compose.services, '缺少 services');
  return `${Object.keys(compose.services).length} 个服务，${composeText.split('\n').length} 行`;
});

const services = compose.services;
check('服务集合 = {mysql, backend, frontend}', () => {
  assert(JSON.stringify(Object.keys(services).sort()) === JSON.stringify(['backend', 'frontend', 'mysql']),
    `实际 ${Object.keys(services).sort().join(',')}`);
  return 'mysql / backend / frontend';
});

const mysql = services.mysql;
check('mysql: image mysql:8.0 + 环境变量全部来自 .env', () => {
  assert(mysql.image === 'mysql:8.0', `image=${mysql.image}`);
  for (const key of ['MYSQL_ROOT_PASSWORD', 'MYSQL_DATABASE', 'MYSQL_USER', 'MYSQL_PASSWORD']) {
    assert(key in mysql.environment, `缺少 ${key}`);
  }
  assert(mysql.environment.MYSQL_ROOT_PASSWORD === '${MYSQL_ROOT_PASSWORD}', 'ROOT 密码应取自 .env');
  assert(mysql.environment.MYSQL_DATABASE === '${MYSQL_DATABASE:-taskboard}', '数据库名默认 taskboard');
  assert(mysql.volumes.includes('mysql-data:/var/lib/mysql'), '缺少 mysql-data 数据卷挂载');
  return 'mysql:8.0，env 4 项，volume mysql-data:/var/lib/mysql';
});

check('mysql healthcheck 使用 mysqladmin ping 且密码转义 $$', () => {
  const test = mysql.healthcheck.test;
  assert(test[0] === 'CMD-SHELL', `test[0]=${test[0]}`);
  assert(test[1].includes('mysqladmin ping'), `test=${test[1]}`);
  assert(test[1].includes('$$MYSQL_ROOT_PASSWORD'), '密码应写 $$MYSQL_ROOT_PASSWORD 交给容器内 shell 展开');
  for (const field of ['interval', 'timeout', 'retries', 'start_period']) {
    assert(mysql.healthcheck[field], `healthcheck 缺少 ${field}`);
  }
  return `interval=${mysql.healthcheck.interval} retries=${mysql.healthcheck.retries}`;
});

const backend = services.backend;
check('backend: build ./backend + mysql profile + 容器内 8080', () => {
  assert(backend.build.context === './backend', `context=${backend.build.context}`);
  assert(backend.environment.SPRING_PROFILES_ACTIVE === 'mysql', 'SPRING_PROFILES_ACTIVE 应为 mysql');
  assert(backend.environment.SERVER_PORT === '8080', `SERVER_PORT=${backend.environment.SERVER_PORT}`);
  assert(backend.environment.APP_STORAGE_DIR === '/app/uploads', '附件目录应为 /app/uploads');
  return './backend，SPRING_PROFILES_ACTIVE=mysql，SERVER_PORT=8080';
});

check('backend: JDBC 指向 mysql:3306 + 凭据来自 .env', () => {
  const url = backend.environment.SPRING_DATASOURCE_URL;
  assert(url.startsWith('jdbc:mysql://mysql:3306/'), `url=${url}`);
  assert(url.includes('${MYSQL_DATABASE:-taskboard}'), '数据库名应引用 MYSQL_DATABASE');
  assert(url.includes('allowPublicKeyRetrieval=true'), 'MySQL 8 caching_sha2 需要 allowPublicKeyRetrieval');
  assert(backend.environment.SPRING_DATASOURCE_USERNAME === '${MYSQL_USER:-taskboard}', '用户名应引用 MYSQL_USER');
  assert(backend.environment.SPRING_DATASOURCE_PASSWORD === '${MYSQL_PASSWORD}', '密码应引用 MYSQL_PASSWORD');
  assert(backend.environment.APP_JWT_SECRET === '${APP_JWT_SECRET}', 'JWT 密钥应引用 APP_JWT_SECRET');
  return 'jdbc:mysql://mysql:3306/${MYSQL_DATABASE:-taskboard}?...allowPublicKeyRetrieval=true';
});

check('backend: depends_on mysql condition=service_healthy', () => {
  assert(backend.depends_on.mysql.condition === 'service_healthy',
    `depends_on=${JSON.stringify(backend.depends_on)}`);
  return 'mysql: service_healthy';
});

check('backend: 端口 ${BACKEND_PORT:-18080}:8080 + attachments 卷 + healthcheck', () => {
  assert(backend.ports.includes('${BACKEND_PORT:-18080}:8080'), `ports=${JSON.stringify(backend.ports)}`);
  assert(backend.volumes.includes('attachments:/app/uploads'), '缺少 attachments 卷挂载');
  const test = backend.healthcheck.test;
  assert(test[0] === 'CMD' && test[1] === 'bash' && test[2] === '-c', `healthcheck.test=${JSON.stringify(test)}`);
  const script = test[3];
  assert(script.includes('/dev/tcp/127.0.0.1/8080'), '未探测容器内 8080');
  assert(script.includes('GET /actuator/health'), '未请求 /actuator/health');
  assert(script.includes('\\r\\n'), 'printf 的 CRLF 应为字面量 \\r\\n（YAML 双引号已转义）');
  assert(script.includes('"status":"UP"'), '未校验 status=UP');
  return `${backend.healthcheck.interval} 间隔，脚本 ${JSON.stringify(script).length} 字符`;
});

const frontend = services.frontend;
check('frontend: build ./frontend + 端口 ${FRONTEND_PORT:-18081}:80 + depends_on backend', () => {
  assert(frontend.build.context === './frontend', `context=${frontend.build.context}`);
  assert(frontend.ports.includes('${FRONTEND_PORT:-18081}:80'), `ports=${JSON.stringify(frontend.ports)}`);
  assert(Array.isArray(frontend.depends_on) && frontend.depends_on.includes('backend'), 'depends_on 应包含 backend');
  return './frontend，${FRONTEND_PORT:-18081}:80，depends_on backend';
});

check('三服务都声明 restart: unless-stopped', () => {
  for (const [name, service] of Object.entries(services)) {
    assert(service.restart === 'unless-stopped', `${name}.restart=${service.restart}`);
  }
  return 'mysql/backend/frontend 均为 unless-stopped';
});

check('顶层 volumes 声明 mysql-data 与 attachments', () => {
  assert(compose.volumes && 'mysql-data' in compose.volumes && 'attachments' in compose.volumes,
    `volumes=${JSON.stringify(compose.volumes)}`);
  return Object.keys(compose.volumes).join(', ');
});

check('顶层 networks 声明 taskboard bridge', () => {
  assert(compose.networks?.taskboard?.driver === 'bridge', `networks=${JSON.stringify(compose.networks)}`);
  return 'taskboard (bridge)';
});

// ---- .env.example 与 compose 占位符一一对应 ----
const env = new Map();
for (const line of envText.split('\n')) {
  if (!line.trim() || line.trim().startsWith('#')) continue;
  const matched = line.match(/^([A-Z0-9_]+)=(.*)$/);
  assert(matched, `.env.example 行格式异常：${line}`);
  assert(!env.has(matched[1]), `.env.example 重复变量 ${matched[1]}`);
  env.set(matched[1], matched[2].trim());
}

check('.env.example：7 个必需变量 + JWT 密钥 ≥32 字符', () => {
  for (const key of ['MYSQL_ROOT_PASSWORD', 'MYSQL_DATABASE', 'MYSQL_USER', 'MYSQL_PASSWORD',
    'APP_JWT_SECRET', 'BACKEND_PORT', 'FRONTEND_PORT']) {
    assert(env.has(key), `缺少 ${key}`);
  }
  assert(env.get('MYSQL_DATABASE') === 'taskboard', 'MYSQL_DATABASE 应为 taskboard');
  assert(env.get('BACKEND_PORT') === '18080', 'BACKEND_PORT 应为 18080');
  assert(env.get('FRONTEND_PORT') === '18081', 'FRONTEND_PORT 应为 18081');
  assert((env.get('APP_JWT_SECRET') ?? '').length >= 32,
    `APP_JWT_SECRET 长度 ${(env.get('APP_JWT_SECRET') ?? '').length} < 32`);
  assert(envText.includes('cp .env.example .env'), '缺少 cp .env.example .env 提示');
  return `${env.size} 个变量，JWT 密钥 ${env.get('APP_JWT_SECRET').length} 字符`;
});

check('compose 中所有 ${VAR} 占位符都在 .env.example 有定义', () => {
  const referenced = new Set();
  for (const matched of composeText.matchAll(/\$\{([A-Z0-9_]+)(?::-([^}]*))?\}/g)) referenced.add(matched[1]);
  const missing = [...referenced].filter((name) => !env.has(name));
  assert(missing.length === 0, `缺失：${missing.join(', ')}`);
  return [...referenced].sort().join(', ');
});

check('宿主端口只映射 backend/frontend，MySQL 不暴露', () => {
  assert(backend.ports.length === 1 && frontend.ports.length === 1, '每个服务应只映射一个宿主端口');
  assert(!('ports' in mysql), 'mysql 不应暴露宿主端口');
  return 'mysql 仅容器网络内 3306；backend 18080；frontend 18081';
});

// ---- 汇总 ----
console.log('');
console.log(`YAML 解析：成功（完整消费 ${composeText.split('\n').length} 行）`);
console.log(`静态断言：PASS ${pass} / FAIL ${fail}`);
if (fail > 0) {
  console.log('失败明细：');
  for (const failure of failures) console.log(`  ✗ ${failure.name}: ${failure.message}`);
  process.exitCode = 1;
} else {
  console.log('结论：compose 结构、端口、依赖、healthcheck、卷与 .env 变量对应关系全部符合 SPEC §5；本机无 Docker，未实跑。');
}