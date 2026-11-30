#!/usr/bin/env node
/**
 * examples/task-board 全栈示例验收脚本。
 *
 * 零第三方依赖：只使用 node: 内置模块（fetch / FormData 由 Node 18+ 提供）。
 *
 * 流程：
 *   1. 打印运行环境（node / java / mvn / docker）
 *   2. mvn clean package（默认跑 42 个测试；--skip-tests 跳过；--skip-build 复用已有 jar）
 *   3. 以 H2 模式启动 jar（默认端口 18080），轮询 /actuator/health 直到 UP
 *   4. 断言认证、权限、任务 CRUD、筛选分页、状态机、统计、评论、附件、ProblemDetail 边界
 *   5. 检查 frontend/dist/index.html 是否存在（缺失时才构建前端）
 *   6. 静态校验 docker-compose.yml 与 .env.example；若 PATH 有 docker 则再跑 docker compose config
 *   7. 停掉自己启动的进程、删除临时附件目录，汇总 PASS/FAIL 并以 0/1 退出
 *
 * 用法（在仓库根目录执行）：
 *   node tools/project-example/verify.mjs
 *   node tools/project-example/verify.mjs --skip-tests
 *   node tools/project-example/verify.mjs --port 18090
 *   node tools/project-example/verify.mjs --skip-build --skip-tests
 *
 * 注意：脚本启动的是本地 H2 模式（不依赖 MySQL / Docker），与 compose 部署链路
 * 只共享同一份后端 jar 与前端 dist；compose 本身在本机无法实跑（未安装 Docker）。
 */

import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const EXAMPLE_DIR = path.join(REPO_ROOT, 'examples', 'task-board');
const BACKEND_DIR = path.join(EXAMPLE_DIR, 'backend');
const FRONTEND_DIR = path.join(EXAMPLE_DIR, 'frontend');
const COMPOSE_PATH = path.join(EXAMPLE_DIR, 'docker-compose.yml');
const ENV_EXAMPLE_PATH = path.join(EXAMPLE_DIR, '.env.example');
const JAR_PATH = path.join(BACKEND_DIR, 'target', 'task-board-1.0.0.jar');
const LOCK_PATH = path.join(REPO_ROOT, 'tmp', 'verify.lock');

const IS_WINDOWS = process.platform === 'win32';
const DEFAULT_PORT = 18080;
const START_TIMEOUT_MS = 120_000;

const opts = parseArgs(process.argv.slice(2));
const BASE_URL = `http://127.0.0.1:${opts.port}`;

// ---------------------------------------------------------------------------
// 参数与通用工具
// ---------------------------------------------------------------------------

function usage() {
  process.stdout.write(
    [
      '用法：node tools/project-example/verify.mjs [选项]',
      '',
      '选项：',
      '  --skip-tests       构建时跳过测试（mvn ... -DskipTests）',
      '  --skip-build       不重新构建，直接复用 backend/target/task-board-1.0.0.jar',
      `  --port <number>    后端监听端口（默认 ${DEFAULT_PORT}，需未被占用）`,
      '  -h, --help         显示本帮助',
      '',
    ].join('\n'),
  );
}

function parseArgs(argv) {
  const parsed = { port: DEFAULT_PORT, skipTests: false, skipBuild: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--skip-tests') {
      parsed.skipTests = true;
    } else if (arg === '--skip-build') {
      parsed.skipBuild = true;
    } else if (arg === '--port' || arg.startsWith('--port=')) {
      const raw = arg === '--port' ? argv[++i] : arg.slice('--port='.length);
      if (!/^\d+$/.test(String(raw ?? ''))) {
        process.stderr.write(`无效的 --port 值：${raw}\n`);
        usage();
        process.exit(2);
      }
      parsed.port = Number(raw);
      if (parsed.port < 1 || parsed.port > 65535) {
        process.stderr.write(`--port 超出范围：${parsed.port}\n`);
        process.exit(2);
      }
    } else if (arg === '-h' || arg === '--help') {
      usage();
      process.exit(0);
    } else {
      process.stderr.write(`未知参数：${arg}\n`);
      usage();
      process.exit(2);
    }
  }
  return parsed;
}

const startedAt = Date.now();
const result = { pass: 0, fail: 0, skip: 0 };
const failures = [];

function out(line = '') {
  process.stdout.write(`${line}\n`);
}

function section(title) {
  out('');
  out(`── ${title} ${'─'.repeat(Math.max(0, 68 - title.length * 2))}`);
}

function clip(text, max = 600) {
  const value = String(text ?? '');
  return value.length <= max ? value : `${value.slice(0, max)}…（共 ${value.length} 字符）`;
}

function tail(text, max = 3000) {
  const value = String(text ?? '');
  return value.length <= max ? value : `…${value.slice(-max)}`;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function kb(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  return `${(bytes / 1024).toFixed(1)} kB`;
}

class FatalError extends Error {}

async function check(name, fn, { fatal = false } = {}) {
  const begin = Date.now();
  try {
    const detail = await fn();
    result.pass += 1;
    const cost = Date.now() - begin;
    out(`PASS  ${name}${detail ? ` — ${detail}` : ''}${cost >= 1000 ? `（${(cost / 1000).toFixed(1)}s）` : ''}`);
    return true;
  } catch (error) {
    result.fail += 1;
    failures.push({ name, message: error.message });
    out(`FAIL  ${name}`);
    out(`      ${error.message.replace(/\n/g, '\n      ')}`);
    if (fatal) throw new FatalError(error.message);
    return false;
  }
}

function skip(name, reason) {
  result.skip += 1;
  out(`SKIP  ${name} — ${reason}`);
}

function commandName(base) {
  return IS_WINDOWS ? `${base}.cmd` : base;
}

function runStreaming(command, args, { cwd = REPO_ROOT, env = process.env } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      // Windows 上 mvn/npm 是 .cmd，Node 20 不再允许直接 spawn，需要走 shell。
      shell: IS_WINDOWS && /\.cmd$/i.test(command),
    });
    let output = '';
    const onData = (chunk) => {
      const text = chunk.toString();
      output += text;
      process.stdout.write(text);
      if (output.length > 2_000_000) output = output.slice(-1_000_000);
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', (error) => {
      output += `\n[spawn error] ${error.message}\n`;
      resolve({ code: -1, output });
    });
    child.on('close', (code) => resolve({ code: code ?? -1, output }));
  });
}

function capture(command, args) {
  try {
    const completed = spawnSync(command, args, {
      encoding: 'utf8',
      windowsHide: true,
      shell: IS_WINDOWS && /\.cmd$/i.test(command),
    });
    const stdout = completed.stdout ?? '';
    const stderr = completed.stderr ?? '';
    return { ok: completed.status === 0, output: `${stdout}${stderr}`, status: completed.status };
  } catch (error) {
    return { ok: false, output: error.message, status: null };
  }
}

function firstLine(text, fallback = '未知') {
  const line = String(text ?? '')
    .split('\n')
    .map((item) => item.trim())
    .find(Boolean);
  return line ?? fallback;
}

// ---------------------------------------------------------------------------
// HTTP 客户端
// ---------------------------------------------------------------------------

async function request(method, urlPath, options = {}) {
  const { token, body, rawBody, headers = {}, timeoutMs = 20_000, raw = false } = options;
  const requestHeaders = { ...headers };
  let payload;
  if (rawBody !== undefined) {
    payload = rawBody;
    requestHeaders['Content-Type'] ??= 'application/json';
  } else if (body !== undefined) {
    if (body instanceof FormData) {
      payload = body;
    } else {
      payload = JSON.stringify(body);
      requestHeaders['Content-Type'] ??= 'application/json';
    }
  }
  if (token) requestHeaders.Authorization = `Bearer ${token}`;

  const response = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers: requestHeaders,
    body: payload,
    signal: AbortSignal.timeout(timeoutMs),
    redirect: 'follow',
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  const text = buffer.toString('utf8');
  let data;
  try {
    data = text.length > 0 ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }
  const normalized = {
    status: response.status,
    ok: response.ok,
    url: response.url,
    headers: response.headers,
    contentType: response.headers.get('content-type') ?? '',
    buffer,
    text,
    data,
  };
  if (raw) normalized.binary = buffer;
  return normalized;
}

function expectStatus(response, expected, label) {
  assert(
    response.status === expected,
    `${label}：期望 HTTP ${expected}，实际 ${response.status}，响应体=${clip(response.text)}`,
  );
}

function expectProblem(response, expectedStatus, expectations = {}) {
  const label = expectations.label ?? '错误响应';
  expectStatus(response, expectedStatus, label);
  assert(
    response.contentType.includes('application/problem+json'),
    `${label}：Content-Type 应为 application/problem+json，实际 ${response.contentType || '(空)'}`,
  );
  assert(response.data && typeof response.data === 'object', `${label}：响应体不是 ProblemDetail JSON`);
  assert(response.data.type === 'about:blank', `${label}：type 应为 about:blank，实际 ${response.data.type}`);
  assert(
    response.data.status === expectedStatus,
    `${label}：body.status 应为 ${expectedStatus}，实际 ${response.data.status}`,
  );
  assert(
    typeof response.data.instance === 'string' && response.data.instance.startsWith('/'),
    `${label}：instance 应为请求路径，实际 ${response.data.instance}`,
  );
  if (expectations.title) {
    assert(
      response.data.title === expectations.title,
      `${label}：title 应为 "${expectations.title}"，实际 "${response.data.title}"`,
    );
  }
  if (expectations.detailIncludes) {
    assert(
      String(response.data.detail ?? '').includes(expectations.detailIncludes),
      `${label}：detail 应包含 "${expectations.detailIncludes}"，实际 "${response.data.detail}"`,
    );
  }
  if (expectations.errorsField) {
    assert(
      response.data.errors && Object.hasOwn(response.data.errors, expectations.errorsField),
      `${label}：errors.${expectations.errorsField} 应存在，实际 ${JSON.stringify(response.data.errors)}`,
    );
  }
}

async function login(username, password) {
  const response = await request('POST', '/api/auth/login', { body: { username, password } });
  expectStatus(response, 200, `登录 ${username}`);
  const token = response.data?.accessToken;
  assert(typeof token === 'string' && token.split('.').length === 3, `登录 ${username}：accessToken 不是 JWT`);
  return response.data;
}

// ---------------------------------------------------------------------------
// 进程与锁
// ---------------------------------------------------------------------------

let serverChild = null;
let serverLog = '';
let serverStartError = null;

function appendServerLog(chunk) {
  serverLog += chunk.toString();
  if (serverLog.length > 400_000) serverLog = serverLog.slice(-200_000);
}

function startServer(storageDir) {
  const env = { ...process.env };
  for (const key of [
    'SPRING_PROFILES_ACTIVE',
    'SERVER_PORT',
    'SPRING_DATASOURCE_URL',
    'SPRING_DATASOURCE_USERNAME',
    'SPRING_DATASOURCE_PASSWORD',
    'SPRING_DATASOURCE_DRIVER_CLASS_NAME',
    'APP_STORAGE_DIR',
    'APP_JWT_SECRET',
    'APP_CORS_ORIGINS',
  ]) {
    delete env[key];
  }
  serverLog = '';
  serverStartError = null;
  const args = ['-jar', JAR_PATH, `--server.port=${opts.port}`, `--app.storage.dir=${storageDir}`];
  out(`> java ${args.join(' ')}`);
  const child = spawn('java', args, {
    cwd: BACKEND_DIR,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stdout.on('data', appendServerLog);
  child.stderr.on('data', appendServerLog);
  child.on('error', (error) => {
    serverStartError = error.message;
  });
  serverChild = child;
  return child;
}

async function waitForHealth(timeoutMs = START_TIMEOUT_MS) {
  const begin = Date.now();
  while (Date.now() - begin < timeoutMs) {
    if (serverStartError) throw new Error(`后端进程启动失败：${serverStartError}`);
    if (serverChild?.exitCode !== null && serverChild?.exitCode !== undefined) {
      throw new Error(
        `后端进程提前退出（exit ${serverChild.exitCode}）。日志尾部：\n${tail(serverLog)}`,
      );
    }
    try {
      const response = await fetch(`${BASE_URL}/actuator/health`, {
        signal: AbortSignal.timeout(2_500),
      });
      const text = await response.text();
      if (response.status === 200 && text.includes('"status":"UP"')) {
        return { elapsed: ((Date.now() - begin) / 1000).toFixed(1), body: text };
      }
    } catch {
      // 还没起来（ECONNREFUSED）或健康检查尚未就绪，继续轮询
    }
    await sleep(1000);
  }
  throw new Error(`等待 /actuator/health 超时（${timeoutMs / 1000}s）。日志尾部：\n${tail(serverLog)}`);
}

async function stopServer() {
  const child = serverChild;
  serverChild = null;
  if (!child || child.exitCode !== null) return;
  out('');
  out(`> 停止后端进程 PID ${child.pid}`);
  if (IS_WINDOWS) {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  } else {
    try {
      child.kill('SIGTERM');
    } catch {
      // 忽略
    }
  }
  const exited = await Promise.race([
    new Promise((resolve) => child.once('exit', () => resolve(true))),
    sleep(5000).then(() => false),
  ]);
  if (!exited) {
    try {
      child.kill('SIGKILL');
    } catch {
      // 忽略
    }
  }
}

function isProcessAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

function acquireLock() {
  mkdirSync(path.dirname(LOCK_PATH), { recursive: true });
  if (existsSync(LOCK_PATH)) {
    const previous = Number.parseInt(readFileSync(LOCK_PATH, 'utf8').trim(), 10);
    if (Number.isInteger(previous) && previous !== process.pid && isProcessAlive(previous)) {
      throw new Error(`另一个 verify.mjs 正在运行（PID ${previous}）。如确认已退出，可删除 ${LOCK_PATH}`);
    }
  }
  writeFileSync(LOCK_PATH, String(process.pid));
}

function releaseLock() {
  try {
    if (existsSync(LOCK_PATH) && readFileSync(LOCK_PATH, 'utf8').trim() === String(process.pid)) {
      rmSync(LOCK_PATH, { force: true });
    }
  } catch {
    // 忽略
  }
}

function findListeningPid(port) {
  try {
    if (IS_WINDOWS) {
      const listing = spawnSync('netstat', ['-ano'], { encoding: 'utf8', windowsHide: true });
      const line = String(listing.stdout ?? '')
        .split('\n')
        .find((item) => new RegExp(`:${port}\\s`).test(item) && /LISTENING/i.test(item));
      if (line) {
        const parts = line.trim().split(/\s+/);
        return parts[parts.length - 1];
      }
      return null;
    }
    const listing = spawnSync('lsof', ['-ti', `tcp:${port}`], { encoding: 'utf8' });
    return listing.status === 0 ? String(listing.stdout).trim().split('\n')[0] || null : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 断言用例
// ---------------------------------------------------------------------------

async function main() {
  out('Task Board 全栈验收（verify.mjs）');
  out(`时间：${new Date().toISOString()}`);
  out(`仓库：${REPO_ROOT}`);
  out(`后端：${BASE_URL}（H2 内存库，不依赖 MySQL / Docker）`);

  acquireLock();
  const storageDir = path.join(BACKEND_DIR, 'target', 'verify-uploads');
  const ctx = {};

  try {
    rmSync(storageDir, { recursive: true, force: true });
    mkdirSync(storageDir, { recursive: true });

    // -- 0. 环境与前置检查 ---------------------------------------------------
    section('0. 运行环境与前置检查');

    await check(
      '运行环境（node / java / mvn / docker）',
      async () => {
        assert(Number(process.versions.node.split('.')[0]) >= 18, `Node 版本过低：${process.version}（需要 18+）`);
        assert(typeof fetch === 'function' && typeof FormData === 'function', '当前 Node 缺少 fetch / FormData');
        const java = capture('java', ['-version']);
        const mvn = capture(commandName('mvn'), ['-version']);
        const npm = capture(commandName('npm'), ['--version']);
        const docker = capture('docker', ['--version']);
        ctx.docker = docker.ok;
        ctx.javaVersion = firstLine(java.output).replace(/^openjdk version\s*/i, '');
        ctx.mvnVersion = firstLine(mvn.output);
        out(`      platform=${process.platform}/${process.arch} cwd=${process.cwd()}`);
        out(`      node ${process.version} | npm ${firstLine(npm.output)} | ${ctx.javaVersion} | ${ctx.mvnVersion}`);
        out(`      docker ${docker.ok ? firstLine(docker.output) : '未安装'}`);
        return `node ${process.version} / ${ctx.javaVersion} / ${ctx.mvnVersion}${docker.ok ? ' / docker 可用' : ' / docker 未安装'}`;
      },
      { fatal: true },
    );

    await check(
      `端口 ${opts.port} 空闲（没有残留的 jar 进程）`,
      async () => {
        let occupied = false;
        try {
          await fetch(`${BASE_URL}/actuator/health`, { signal: AbortSignal.timeout(2000) });
          occupied = true;
        } catch (error) {
          const code = error?.cause?.code ?? error?.code ?? '';
          if (!['ECONNREFUSED', 'ECONNRESET', 'UND_ERR_SOCKET'].includes(code)) occupied = true;
        }
        if (occupied) {
          const pid = findListeningPid(opts.port);
          throw new Error(
            `端口 ${opts.port} 已被占用${pid ? `（PID ${pid}）` : ''}。` +
              `请先停止占用进程：taskkill //PID ${pid ?? 'PID'} //F（Git Bash）或 kill ${pid ?? 'PID'}，然后重试。`,
          );
        }
        return '端口未被占用';
      },
      { fatal: true },
    );

    // -- 1. 构建 -------------------------------------------------------------
    section('1. 后端构建');

    if (opts.skipBuild) {
      await check(
        '复用已有 jar（--skip-build）',
        async () => {
          assert(existsSync(JAR_PATH), `未找到 jar：${JAR_PATH}（去掉 --skip-build 重新构建）`);
          const size = statSync(JAR_PATH).size;
          assert(size > 10 * 1024 * 1024, `jar 体积异常：${size} 字节`);
          out('      注意：--skip-build 使用已有 jar，内容可能与当前源码不一致');
          return `${JAR_PATH}（${kb(size)}）`;
        },
        { fatal: true },
      );
    } else {
      const mvnArgs = ['-B', 'clean', 'package', ...(opts.skipTests ? ['-DskipTests'] : [])];
      out(`> mvn ${mvnArgs.join(' ')}（工作目录 backend/，首次运行需下载依赖）`);
      await check(
        `mvn clean package${opts.skipTests ? ' -DskipTests' : '（含单元测试）'}`,
        async () => {
          const started = Date.now();
          const completed = await runStreaming(commandName('mvn'), mvnArgs, { cwd: BACKEND_DIR });
          assert(
            completed.code === 0,
            `Maven 构建失败（exit ${completed.code}）。日志尾部：\n${tail(completed.output, 4000)}`,
          );
          const testRuns = [...completed.output.matchAll(/Tests run:\s*(\d+),\s*Failures:\s*(\d+),\s*Errors:\s*(\d+),\s*Skipped:\s*(\d+)/g)];
          const costs = ((Date.now() - started) / 1000).toFixed(1);
          if (opts.skipTests) {
            return `BUILD SUCCESS，跳过测试（${costs}s）`;
          }
          assert(testRuns.length > 0, 'Maven 输出中没有找到 surefire 测试统计，无法确认测试是否执行');
          const last = testRuns[testRuns.length - 1];
          const [tests, testFailures, testErrors, testSkipped] = last.slice(1).map(Number);
          assert(testFailures === 0 && testErrors === 0, `测试失败：Failures ${testFailures} / Errors ${testErrors}`);
          assert(tests >= 40, `测试数量异常：只运行了 ${tests} 个（预期 42 个左右）`);
          return `BUILD SUCCESS，测试 ${tests} 个全部通过（跳过 ${testSkipped}，${costs}s）`;
        },
        { fatal: true },
      );

      await check('构建产物 jar 存在且体积正常', async () => {
        assert(existsSync(JAR_PATH), `未找到 ${JAR_PATH}`);
        const size = statSync(JAR_PATH).size;
        assert(size > 10 * 1024 * 1024, `jar 体积异常：${size} 字节`);
        return `${path.relative(REPO_ROOT, JAR_PATH)}（${size.toLocaleString('en-US')} 字节）`;
      }, { fatal: true });
    }

    // -- 2. 启动 -------------------------------------------------------------
    section('2. 启动后端（H2）');

    await check(
      '后端启动且 /actuator/health 返回 UP',
      async () => {
        startServer(storageDir);
        const health = await waitForHealth();
        const startedLine = serverLog.match(/Started TaskBoardApplication in ([\d.]+) seconds/);
        ctx.health = health;
        out(`      health=${clip(health.body, 160)}`);
        return `PID ${serverChild.pid}，就绪 ${health.elapsed}s${startedLine ? `（Spring 启动 ${startedLine[1]}s）` : ''}`;
      },
      { fatal: true },
    );

    // -- 3. 公开端点 ---------------------------------------------------------
    section('3. 公开端点与 ProblemDetail 边界');

    await check('GET /actuator/health 公开且 status=UP', async () => {
      const response = await request('GET', '/actuator/health');
      expectStatus(response, 200, '健康检查');
      assert(response.data?.status === 'UP', `health.status 应为 UP，实际 ${JSON.stringify(response.data)}`);
      return 'HTTP 200 status=UP';
    });

    await check('GET /actuator/info 未认证返回 401 ProblemDetail', async () => {
      const response = await request('GET', '/actuator/info');
      expectProblem(response, 401, { label: 'actuator/info', title: '未认证', detailIncludes: '需要登录' });
      return 'HTTP 401 未认证';
    });

    await check('GET /v3/api-docs 公开且包含核心路径', async () => {
      const response = await request('GET', '/v3/api-docs');
      expectStatus(response, 200, 'OpenAPI 文档');
      assert(response.contentType.includes('json'), `Content-Type 异常：${response.contentType}`);
      const paths = Object.keys(response.data?.paths ?? {});
      for (const expected of ['/api/auth/login', '/api/auth/register', '/api/tasks', '/api/tasks/{id}']) {
        assert(paths.includes(expected), `OpenAPI 缺少路径 ${expected}（实际 ${paths.length} 条）`);
      }
      return `${paths.length} 条路径，包含 /api/auth/login、/api/tasks 等`;
    });

    await check('Swagger UI 可达', async () => {
      const response = await request('GET', '/swagger-ui.html');
      expectStatus(response, 200, 'Swagger UI');
      assert(/swagger-ui/i.test(response.text), 'Swagger UI 页面内容异常');
      return `HTTP 200（${response.url.replace(BASE_URL, '')}）`;
    });

    await check('未认证访问 GET /api/tasks 返回 401', async () => {
      const response = await request('GET', '/api/tasks');
      expectProblem(response, 401, { label: '未认证读接口', title: '未认证', detailIncludes: '需要登录后访问该资源' });
      return 'HTTP 401 未认证';
    });

    await check('未认证访问 POST /api/tasks 返回 401（写接口同样受保护）', async () => {
      const response = await request('POST', '/api/tasks', { body: { title: 'x' } });
      expectProblem(response, 401, { label: '未认证写接口', title: '未认证' });
      return 'HTTP 401 未认证';
    });

    // -- 4. 认证 -------------------------------------------------------------
    section('4. 认证（登录 / 错误密码 / 注册）');

    await check('登录 admin / Admin@123', async () => {
      ctx.admin = await login('admin', 'Admin@123');
      assert(ctx.admin.tokenType === 'Bearer', `tokenType 应为 Bearer，实际 ${ctx.admin.tokenType}`);
      assert(ctx.admin.expiresIn === 7200, `expiresIn 应为 7200，实际 ${ctx.admin.expiresIn}`);
      assert(ctx.admin.user?.role === 'ADMIN', `admin 角色应为 ADMIN，实际 ${ctx.admin.user?.role}`);
      ctx.adminToken = ctx.admin.accessToken;
      return `role=ADMIN，expiresIn=7200，JWT 3 段`;
    });

    await check('登录 demo / Demo@123', async () => {
      ctx.demo = await login('demo', 'Demo@123');
      assert(ctx.demo.user?.role === 'USER', `demo 角色应为 USER，实际 ${ctx.demo.user?.role}`);
      ctx.demoToken = ctx.demo.accessToken;
      return 'role=USER';
    });

    await check('错误密码返回 401 ProblemDetail', async () => {
      const response = await request('POST', '/api/auth/login', {
        body: { username: 'admin', password: 'Wrong@123' },
      });
      expectProblem(response, 401, { label: '错误密码', title: 'Unauthorized', detailIncludes: '用户名或密码错误' });
      return 'HTTP 401 用户名或密码错误';
    });

    await check('注册新用户（201，role=USER，不泄露密码）', async () => {
      ctx.username = `verify_${Date.now().toString(36)}`;
      ctx.password = 'Verify@12345';
      const response = await request('POST', '/api/auth/register', {
        body: { username: ctx.username, password: ctx.password, displayName: '验收用户' },
      });
      expectStatus(response, 201, '注册');
      assert(response.data?.username === ctx.username, `注册返回 username 不符：${response.data?.username}`);
      assert(response.data?.role === 'USER', `新用户 role 应为 USER，实际 ${response.data?.role}`);
      assert(response.data?.displayName === '验收用户', `displayName 不符：${response.data?.displayName}`);
      assert(!('password' in response.data) && !('passwordHash' in response.data), '注册响应不应包含密码字段');
      return `username=${ctx.username}，id=${response.data.id}`;
    });

    await check('重复用户名返回 409', async () => {
      const response = await request('POST', '/api/auth/register', {
        body: { username: ctx.username, password: ctx.password, displayName: '重复用户' },
      });
      expectProblem(response, 409, { label: '重复注册', title: 'Conflict', detailIncludes: '用户名已存在' });
      return 'HTTP 409 用户名已存在';
    });

    await check('弱密码返回 400 且 errors.password 存在', async () => {
      const response = await request('POST', '/api/auth/register', {
        body: { username: `verify_weak_${Date.now().toString(36)}`, password: '12345678', displayName: '弱密码' },
      });
      expectProblem(response, 400, {
        label: '弱密码',
        title: 'Bad Request',
        detailIncludes: '请求参数校验失败',
        errorsField: 'password',
      });
      return `errors.password=${clip(response.data.errors.password, 80)}`;
    });

    await check('新用户登录并 GET /api/auth/me', async () => {
      const session = await login(ctx.username, ctx.password);
      ctx.userToken = session.accessToken;
      const response = await request('GET', '/api/auth/me', { token: ctx.userToken });
      expectStatus(response, 200, 'auth/me');
      assert(response.data?.username === ctx.username, `me.username 不符：${response.data?.username}`);
      assert(response.data?.role === 'USER', `me.role 应为 USER，实际 ${response.data?.role}`);
      return `me.username=${ctx.username}`;
    });

    // -- 5. 任务 CRUD 与校验 -------------------------------------------------
    section('5. 任务 CRUD、筛选分页与校验');

    await check('创建任务（201，默认 TODO）', async () => {
      const response = await request('POST', '/api/tasks', {
        token: ctx.userToken,
        body: {
          title: '验收任务 A',
          description: 'verify.mjs 主流程任务',
          priority: 'HIGH',
          dueDate: '2099-12-01',
        },
      });
      expectStatus(response, 201, '创建任务');
      ctx.taskA = response.data;
      assert(response.data?.status === 'TODO', `新任务 status 应为 TODO，实际 ${response.data?.status}`);
      assert(response.data?.priority === 'HIGH', `priority 不符：${response.data?.priority}`);
      assert(response.data?.owner?.username === ctx.username, `owner 不符：${response.data?.owner?.username}`);
      assert(typeof response.data?.id === 'number', '任务 id 缺失');
      assert(response.data?.version === 0, `新任务 version 应为 0，实际 ${response.data?.version}`);
      return `id=${response.data.id}，status=TODO，owner=${ctx.username}`;
    });

    await check('创建任务 title 为空返回 400（errors.title）', async () => {
      const response = await request('POST', '/api/tasks', {
        token: ctx.userToken,
        body: { title: '', priority: 'HIGH' },
      });
      expectProblem(response, 400, {
        label: '空 title',
        title: 'Bad Request',
        detailIncludes: '请求参数校验失败',
        errorsField: 'title',
      });
      return `errors.title=${clip(response.data.errors.title, 80)}`;
    });

    await check('非法枚举值与坏 JSON 均返回 400', async () => {
      const badEnum = await request('POST', '/api/tasks', {
        token: ctx.userToken,
        body: { title: '非法优先级', priority: 'URGENT' },
      });
      expectProblem(badEnum, 400, {
        label: '非法枚举',
        title: 'Bad Request',
        detailIncludes: '请求体格式错误',
      });
      const badJson = await request('POST', '/api/tasks', {
        token: ctx.userToken,
        rawBody: '{"title": ',
      });
      expectProblem(badJson, 400, {
        label: '坏 JSON',
        title: 'Bad Request',
        detailIncludes: '请求体格式错误',
      });
      return '非法枚举与坏 JSON 都返回 400 application/problem+json';
    });

    await check('非法 sort 字段返回 400', async () => {
      const response = await request('GET', '/api/tasks?sort=password,asc', { token: ctx.userToken });
      expectProblem(response, 400, { label: '非法 sort', title: 'Bad Request', detailIncludes: '不支持的排序字段' });
      return `detail="${response.data.detail}"`;
    });

    await check('size 超上限返回 400（errors.size）', async () => {
      const response = await request('GET', '/api/tasks?size=51', { token: ctx.userToken });
      expectProblem(response, 400, {
        label: 'size=51',
        title: 'Bad Request',
        detailIncludes: '请求参数校验失败',
        errorsField: 'size',
      });
      return `errors.size=${clip(response.data.errors.size, 80)}`;
    });

    await check('非法状态筛选值返回 400', async () => {
      const response = await request('GET', '/api/tasks?status=NOPE', { token: ctx.userToken });
      expectProblem(response, 400, { label: '非法 status', title: 'Bad Request', detailIncludes: '参数 status 取值非法' });
      return `detail="${response.data.detail}"`;
    });

    await check('路径参数类型错误返回 400', async () => {
      const response = await request('GET', '/api/tasks/abc', { token: ctx.userToken });
      expectProblem(response, 400, { label: 'id=abc', title: 'Bad Request', detailIncludes: '参数 id 取值非法' });
      return `detail="${response.data.detail}"`;
    });

    await check('批量创建 4 个任务（用于分页/筛选/统计）', async () => {
      const seeds = [
        { title: '验收分页 1', priority: 'LOW', dueDate: '2000-01-01' },
        { title: '验收分页 2', priority: 'MEDIUM' },
        { title: '验收分页 3', priority: 'HIGH' },
        { title: '验收分页 4', priority: 'LOW' },
      ];
      ctx.pagedTasks = [];
      for (const seed of seeds) {
        const response = await request('POST', '/api/tasks', { token: ctx.userToken, body: seed });
        expectStatus(response, 201, `创建 ${seed.title}`);
        ctx.pagedTasks.push(response.data);
      }
      return `ids=${ctx.pagedTasks.map((task) => task.id).join(',')}`;
    });

    await check('列表筛选：status + keyword + 分页', async () => {
      const keyword = encodeURIComponent('验收分页');
      const page0 = await request('GET', `/api/tasks?status=TODO&keyword=${keyword}&page=0&size=2&sort=createdAt,asc`, {
        token: ctx.userToken,
      });
      expectStatus(page0, 200, '任务列表 page=0');
      assert(page0.data?.totalElements === 4, `totalElements 应为 4，实际 ${page0.data?.totalElements}`);
      assert(page0.data?.totalPages === 2, `totalPages 应为 2，实际 ${page0.data?.totalPages}`);
      assert(page0.data?.content?.length === 2, `page=0 应返回 2 条，实际 ${page0.data?.content?.length}`);
      assert(page0.data?.page === 0 && page0.data?.size === 2, 'page/size 回显不符');
      assert(page0.data?.first === true && page0.data?.last === false, 'first/last 标记不符');
      for (const task of page0.data.content) {
        assert(task.status === 'TODO', `筛选结果 status 应为 TODO，实际 ${task.status}`);
        assert(task.title.includes('验收分页'), `keyword 筛选结果标题不符：${task.title}`);
      }

      const page1 = await request('GET', `/api/tasks?status=TODO&keyword=${keyword}&page=1&size=2&sort=createdAt,asc`, {
        token: ctx.userToken,
      });
      expectStatus(page1, 200, '任务列表 page=1');
      assert(page1.data?.content?.length === 2, `page=1 应返回 2 条，实际 ${page1.data?.content?.length}`);
      assert(page1.data?.first === false && page1.data?.last === true, 'page=1 的 first/last 标记不符');
      return 'totalElements=4 / totalPages=2 / 两页各 2 条';
    });

    await check('列表筛选：priority + keyword', async () => {
      const keyword = encodeURIComponent('验收分页');
      const response = await request('GET', `/api/tasks?priority=HIGH&keyword=${keyword}`, { token: ctx.userToken });
      expectStatus(response, 200, 'priority 筛选');
      assert(response.data?.totalElements === 1, `priority=HIGH 应命中 1 条，实际 ${response.data?.totalElements}`);
      assert(response.data?.content?.[0]?.priority === 'HIGH', 'priority 筛选结果不符');
      return 'priority=HIGH 命中 1 条';
    });

    await check('查询任务详情（GET /api/tasks/{id}）', async () => {
      const response = await request('GET', `/api/tasks/${ctx.taskA.id}`, { token: ctx.userToken });
      expectStatus(response, 200, '任务详情');
      assert(response.data?.id === ctx.taskA.id, '详情 id 不符');
      assert(response.data?.title === '验收任务 A', `详情 title 不符：${response.data?.title}`);
      return `id=${ctx.taskA.id}`;
    });

    await check('更新任务（合法 version）并返回新版本', async () => {
      const response = await request('PUT', `/api/tasks/${ctx.taskA.id}`, {
        token: ctx.userToken,
        body: {
          title: '验收任务 A（已更新）',
          description: 'updated by verify.mjs',
          priority: 'LOW',
          dueDate: '2099-12-31',
          version: ctx.taskA.version,
        },
      });
      expectStatus(response, 200, '更新任务');
      assert(response.data?.title === '验收任务 A（已更新）', `更新后 title 不符：${response.data?.title}`);
      assert(response.data?.priority === 'LOW', `更新后 priority 应为 LOW，实际 ${response.data?.priority}`);
      assert(response.data?.version > ctx.taskA.version, `version 应递增，实际 ${response.data?.version}`);
      ctx.taskAUpdated = response.data;
      return `title 已更新，version ${ctx.taskA.version} → ${response.data.version}`;
    });

    await check('过期 version 更新返回 409', async () => {
      const response = await request('PUT', `/api/tasks/${ctx.taskA.id}`, {
        token: ctx.userToken,
        body: { title: '并发覆盖尝试', version: ctx.taskA.version },
      });
      expectProblem(response, 409, {
        label: '过期 version',
        title: 'Conflict',
        detailIncludes: '任务已被他人修改',
      });
      return 'HTTP 409 任务已被他人修改，请刷新后重试';
    });

    // -- 6. 状态机与统计 -----------------------------------------------------
    section('6. 状态机与统计');

    await check('创建状态机专用任务', async () => {
      const response = await request('POST', '/api/tasks', {
        token: ctx.userToken,
        body: { title: '验收状态机任务', priority: 'MEDIUM' },
      });
      expectStatus(response, 201, '创建状态机任务');
      ctx.stateTask = response.data;
      return `id=${response.data.id}，status=TODO`;
    });

    await check('状态机：TODO → DONE 非法返回 409', async () => {
      const response = await request('PATCH', `/api/tasks/${ctx.stateTask.id}/status`, {
        token: ctx.userToken,
        body: { status: 'DONE' },
      });
      expectProblem(response, 409, {
        label: '非法状态流转',
        title: 'Conflict',
        detailIncludes: '非法状态流转: TODO → DONE',
      });
      return 'HTTP 409 非法状态流转: TODO → DONE';
    });

    await check('状态机：TODO→DOING→DONE→DOING→TODO 全部合法', async () => {
      const transitions = ['DOING', 'DONE', 'DOING', 'TODO'];
      let current = 'TODO';
      for (const target of transitions) {
        const response = await request('PATCH', `/api/tasks/${ctx.stateTask.id}/status`, {
          token: ctx.userToken,
          body: { status: target },
        });
        expectStatus(response, 200, `状态流转 ${current} → ${target}`);
        assert(response.data?.status === target, `流转后 status 应为 ${target}，实际 ${response.data?.status}`);
        current = target;
      }
      return transitions.join(' → ');
    });

    await check('统计接口 /api/tasks/stats（普通用户只看自己）', async () => {
      const response = await request('GET', '/api/tasks/stats', { token: ctx.userToken });
      expectStatus(response, 200, 'stats');
      const stats = response.data;
      assert(stats?.total === 6, `total 应为 6（1 主任务 + 4 分页 + 1 状态机），实际 ${stats?.total}`);
      assert(stats?.todo === 6, `todo 应为 6，实际 ${stats?.todo}`);
      assert(stats?.doing === 0, `doing 应为 0，实际 ${stats?.doing}`);
      assert(stats?.done === 0, `done 应为 0，实际 ${stats?.done}`);
      assert(stats?.overdue === 1, `overdue 应为 1（dueDate=2000-01-01），实际 ${stats?.overdue}`);
      const byPriority = stats?.byPriority ?? {};
      const prioritySum = Object.values(byPriority).reduce((sum, value) => sum + Number(value), 0);
      assert(prioritySum === stats?.total, `byPriority 合计 ${prioritySum} 与 total ${stats?.total} 不一致`);
      assert(byPriority.LOW === 3 && byPriority.MEDIUM === 2 && byPriority.HIGH === 1,
        `byPriority 期望 {LOW:3,MEDIUM:2,HIGH:1}，实际 ${JSON.stringify(byPriority)}`);
      ctx.userStats = stats;
      return `total=6 todo=6 doing=0 done=0 overdue=1 byPriority={LOW:3,MEDIUM:2,HIGH:1}`;
    });

    await check('统计接口：ADMIN 可见全部用户任务', async () => {
      const response = await request('GET', '/api/tasks/stats', { token: ctx.adminToken });
      expectStatus(response, 200, 'admin stats');
      const stats = response.data;
      assert(stats?.total >= ctx.userStats.total + 6, `admin total 应 ≥ ${ctx.userStats.total + 6}（含 6 条种子数据），实际 ${stats?.total}`);
      assert(stats?.total === stats?.todo + stats?.doing + stats?.done, 'total 应等于 todo+doing+done');
      return `total=${stats.total}（含种子数据），todo/doing/done 自洽`;
    });

    // -- 7. 权限与 404 -------------------------------------------------------
    section('7. 权限隔离与 404');

    await check('USER 访问他人任务返回 403', async () => {
      const response = await request('GET', `/api/tasks/${ctx.taskA.id}`, { token: ctx.demoToken });
      expectProblem(response, 403, { label: '越权访问', title: 'Forbidden', detailIncludes: '无权访问该任务' });
      return 'HTTP 403 无权访问该任务';
    });

    await check('ADMIN 可以访问他人任务', async () => {
      const response = await request('GET', `/api/tasks/${ctx.taskA.id}`, { token: ctx.adminToken });
      expectStatus(response, 200, 'ADMIN 访问他人任务');
      assert(response.data?.id === ctx.taskA.id, 'ADMIN 返回任务 id 不符');
      return `id=${ctx.taskA.id}`;
    });

    await check('不存在的任务返回 404', async () => {
      const response = await request('GET', '/api/tasks/999999', { token: ctx.userToken });
      expectProblem(response, 404, { label: '不存在任务', title: 'Not Found', detailIncludes: '任务不存在: 999999' });
      return 'HTTP 404 任务不存在: 999999';
    });

    // -- 8. 评论 -------------------------------------------------------------
    section('8. 评论');

    await check('评论创建 / 列表 / 删除', async () => {
      const created = await request('POST', `/api/tasks/${ctx.taskA.id}/comments`, {
        token: ctx.userToken,
        body: { content: '验收评论：状态机与统计都通过' },
      });
      expectStatus(created, 201, '创建评论');
      ctx.comment = created.data;
      assert(created.data?.taskId === ctx.taskA.id, `评论 taskId 不符：${created.data?.taskId}`);
      assert(created.data?.author?.username === ctx.username, `评论作者不符：${created.data?.author?.username}`);

      const list = await request('GET', `/api/tasks/${ctx.taskA.id}/comments?page=0&size=10`, { token: ctx.userToken });
      expectStatus(list, 200, '评论列表');
      assert(list.data?.totalElements === 1, `评论 totalElements 应为 1，实际 ${list.data?.totalElements}`);
      assert(list.data?.content?.[0]?.id === ctx.comment.id, '评论列表内容不符');

      const removed = await request('DELETE', `/api/comments/${ctx.comment.id}`, { token: ctx.userToken });
      expectStatus(removed, 204, '删除评论');
      assert(removed.text === '', `204 响应体应为空，实际 ${clip(removed.text)}`);

      const after = await request('GET', `/api/tasks/${ctx.taskA.id}/comments`, { token: ctx.userToken });
      assert(after.data?.totalElements === 0, `删除后评论 totalElements 应为 0，实际 ${after.data?.totalElements}`);
      return `评论 id=${ctx.comment.id} 创建→列表→删除（204）→列表为空`;
    });

    await check('评论删除权限：非作者 403，重复删除 404', async () => {
      const created = await request('POST', `/api/tasks/${ctx.taskA.id}/comments`, {
        token: ctx.userToken,
        body: { content: '权限校验评论' },
      });
      expectStatus(created, 201, '创建权限校验评论');
      const commentId = created.data.id;

      const forbidden = await request('DELETE', `/api/comments/${commentId}`, { token: ctx.demoToken });
      expectProblem(forbidden, 403, {
        label: '非作者删除评论',
        title: 'Forbidden',
        detailIncludes: '只有评论作者或管理员可以删除评论',
      });

      const removed = await request('DELETE', `/api/comments/${commentId}`, { token: ctx.userToken });
      expectStatus(removed, 204, '作者删除评论');

      const again = await request('DELETE', `/api/comments/${commentId}`, { token: ctx.userToken });
      expectProblem(again, 404, { label: '重复删除评论', title: 'Not Found', detailIncludes: `评论不存在: ${commentId}` });
      return '非作者 403 → 作者 204 → 重复删除 404';
    });

    // -- 9. 附件 -------------------------------------------------------------
    section('9. 附件');

    await check('附件上传（multipart）/ 列表 / 下载字节一致 / 删除', async () => {
      const content = Buffer.from('task-board verify attachment payload 中文内容', 'utf8');
      const form = new FormData();
      form.append('file', new Blob([content], { type: 'text/plain' }), 'verify-attachment.txt');

      const upload = await request('POST', `/api/tasks/${ctx.taskA.id}/attachments`, {
        token: ctx.userToken,
        body: form,
      });
      expectStatus(upload, 201, '附件上传');
      ctx.attachment = upload.data;
      assert(upload.data?.originalName === 'verify-attachment.txt', `originalName 不符：${upload.data?.originalName}`);
      assert(upload.data?.sizeBytes === content.length, `sizeBytes 应为 ${content.length}，实际 ${upload.data?.sizeBytes}`);
      assert(String(upload.data?.contentType).startsWith('text/plain'), `contentType 不符：${upload.data?.contentType}`);

      const list = await request('GET', `/api/tasks/${ctx.taskA.id}/attachments`, { token: ctx.userToken });
      expectStatus(list, 200, '附件列表');
      assert(Array.isArray(list.data) && list.data.length === 1, `附件列表应为 1 条，实际 ${list.data?.length}`);
      assert(list.data[0].id === ctx.attachment.id, '附件列表 id 不符');

      const download = await request('GET', `/api/attachments/${ctx.attachment.id}/content`, {
        token: ctx.userToken,
        raw: true,
      });
      expectStatus(download, 200, '附件下载');
      assert(download.buffer.equals(content), '下载字节与上传内容不一致');
      assert(
        Number(download.headers.get('content-length')) === content.length,
        `Content-Length 应为 ${content.length}，实际 ${download.headers.get('content-length')}`,
      );
      const disposition = download.headers.get('content-disposition') ?? '';
      assert(/attachment/i.test(disposition), `Content-Disposition 应含 attachment，实际 ${disposition}`);
      assert(/filename\*=UTF-8''/i.test(disposition), `Content-Disposition 应含 filename*=UTF-8''，实际 ${disposition}`);

      const removed = await request('DELETE', `/api/attachments/${ctx.attachment.id}`, { token: ctx.userToken });
      expectStatus(removed, 204, '附件删除');

      const after = await request('GET', `/api/attachments/${ctx.attachment.id}/content`, { token: ctx.userToken });
      expectProblem(after, 404, { label: '删除后下载', title: 'Not Found', detailIncludes: '附件不存在' });
      return `id=${ctx.attachment.id}，${content.length} 字节原样下载，删除后 404`;
    });

    await check('上传超过 5MB 的附件返回 400', async () => {
      const oversized = Buffer.alloc(5 * 1024 * 1024 + 1, 0x61);
      const form = new FormData();
      form.append('file', new Blob([oversized], { type: 'application/octet-stream' }), 'too-large.bin');
      const response = await request('POST', `/api/tasks/${ctx.taskA.id}/attachments`, {
        token: ctx.userToken,
        body: form,
        timeoutMs: 30_000,
      });
      expectProblem(response, 400, { label: '超大附件', title: 'Bad Request', detailIncludes: '5MB' });
      return `HTTP 400 ${response.data.detail}`;
    });

    // -- 10. 删除任务与统计收敛 ---------------------------------------------
    section('10. 删除任务');

    await check('删除任务（204）后查询 404、列表与统计收敛', async () => {
      const removed = await request('DELETE', `/api/tasks/${ctx.taskA.id}`, { token: ctx.userToken });
      expectStatus(removed, 204, '删除任务');
      assert(removed.text === '', `204 响应体应为空，实际 ${clip(removed.text)}`);

      const detail = await request('GET', `/api/tasks/${ctx.taskA.id}`, { token: ctx.userToken });
      expectProblem(detail, 404, { label: '删除后查询', title: 'Not Found', detailIncludes: `任务不存在: ${ctx.taskA.id}` });

      const stats = await request('GET', '/api/tasks/stats', { token: ctx.userToken });
      expectStatus(stats, 200, '删除后统计');
      assert(stats.data?.total === 5, `删除后 total 应为 5，实际 ${stats.data?.total}`);
      assert(stats.data?.todo === 5, `删除后 todo 应为 5，实际 ${stats.data?.todo}`);

      const again = await request('DELETE', `/api/tasks/${ctx.taskA.id}`, { token: ctx.userToken });
      expectProblem(again, 404, { label: '重复删除任务', title: 'Not Found', detailIncludes: `任务不存在: ${ctx.taskA.id}` });
      return '204 → 404 → stats total=5 → 重复删除 404';
    });

    // -- 11. 前端产物 --------------------------------------------------------
    section('11. 前端构建产物');

    await check('frontend/dist/index.html 存在且引用构建资源', async () => {
      const distDir = path.join(FRONTEND_DIR, 'dist');
      const indexFile = path.join(distDir, 'index.html');
      if (!existsSync(indexFile)) {
        out('      dist 不存在，尝试执行前端构建（npm ci / npm run build）');
        if (!existsSync(path.join(FRONTEND_DIR, 'node_modules'))) {
          const installed = await runStreaming(commandName('npm'), ['ci', '--no-audit', '--no-fund'], {
            cwd: FRONTEND_DIR,
          });
          assert(installed.code === 0, `npm ci 失败（exit ${installed.code}）`);
        }
        const built = await runStreaming(commandName('npm'), ['run', 'build'], { cwd: FRONTEND_DIR });
        assert(built.code === 0, `npm run build 失败（exit ${built.code}）。日志尾部：\n${tail(built.output, 3000)}`);
      }
      assert(existsSync(indexFile), `未找到 ${indexFile}`);
      const html = readFileSync(indexFile, 'utf8');
      assert(/<div\s+id="app"/.test(html), 'dist/index.html 缺少 <div id="app">');
      assert(/assets\/[\w.-]+\.js/.test(html), 'dist/index.html 未引用 JS 资源');
      const assets = readdirSync(path.join(distDir, 'assets'));
      assert(assets.some((name) => name.endsWith('.js')), 'dist/assets 缺少 JS 文件');
      assert(assets.some((name) => name.endsWith('.css')), 'dist/assets 缺少 CSS 文件');
      return `${path.relative(REPO_ROOT, indexFile)}（${kb(statSync(indexFile).size)}），assets ${assets.length} 个文件`;
    });

    // -- 12. 部署文件静态检查 ------------------------------------------------
    section('12. 部署文件静态检查（本机无 Docker，compose 未实跑）');

    await check('docker-compose.yml 三服务 / 端口 / 依赖 / healthcheck 结构', async () => {
      assert(existsSync(COMPOSE_PATH), `未找到 ${COMPOSE_PATH}`);
      const yaml = readFileSync(COMPOSE_PATH, 'utf8');
      assert(/^\s{2}mysql:\s*$/m.test(yaml), 'compose 缺少 mysql 服务');
      assert(/^\s{2}backend:\s*$/m.test(yaml), 'compose 缺少 backend 服务');
      assert(/^\s{2}frontend:\s*$/m.test(yaml), 'compose 缺少 frontend 服务');
      assert(/image:\s*["']?mysql:8\.0/.test(yaml), 'mysql 镜像应为 mysql:8.0');
      assert(/context:\s*["']?\.\/backend/.test(yaml), 'backend build context 应为 ./backend');
      assert(/context:\s*["']?\.\/frontend/.test(yaml), 'frontend build context 应为 ./frontend');
      assert(/SPRING_PROFILES_ACTIVE:\s*["']?mysql/.test(yaml), 'backend 应启用 mysql profile');
      assert(/SERVER_PORT:\s*["']?8080/.test(yaml), 'backend 容器内 SERVER_PORT 应为 8080');
      assert(/MYSQL_ROOT_PASSWORD/.test(yaml), 'mysql 未引用 MYSQL_ROOT_PASSWORD');
      assert(/SPRING_DATASOURCE_URL/.test(yaml), 'backend 未注入 SPRING_DATASOURCE_URL');
      assert(/condition:\s*service_healthy/.test(yaml), 'backend 应等待 mysql healthy');
      assert(/mysqladmin ping/.test(yaml), 'mysql healthcheck 应使用 mysqladmin ping');
      assert(/\/dev\/tcp\/127\.0\.0\.1\/8080/.test(yaml), 'backend healthcheck 应探测 8080 端口');
      assert(/\$\{BACKEND_PORT:-18080\}:8080/.test(yaml), 'backend 端口应为 ${BACKEND_PORT:-18080}:8080');
      assert(/\$\{FRONTEND_PORT:-18081\}:80/.test(yaml), 'frontend 端口应为 ${FRONTEND_PORT:-18081}:80');
      const restartCount = (yaml.match(/restart:\s*unless-stopped/g) ?? []).length;
      assert(restartCount === 3, `restart: unless-stopped 应出现 3 次，实际 ${restartCount}`);
      assert(/mysql-data:/.test(yaml) && /attachments:/.test(yaml), '缺少 mysql-data / attachments 卷声明');
      return '3 服务、mysql:8.0、18080/18081 端口映射、service_healthy 依赖、双 healthcheck';
    });

    await check('.env.example 变量与 compose 占位符一一对应', async () => {
      assert(existsSync(ENV_EXAMPLE_PATH), `未找到 ${ENV_EXAMPLE_PATH}`);
      const yaml = readFileSync(COMPOSE_PATH, 'utf8');
      const envText = readFileSync(ENV_EXAMPLE_PATH, 'utf8');
      assert(/cp\s+\.env\.example\s+\.env/.test(envText), '.env.example 应说明 cp .env.example .env');

      const defined = new Map();
      for (const line of envText.split('\n')) {
        if (!line.trim() || line.trim().startsWith('#')) continue;
        const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
        if (match) defined.set(match[1], match[2].trim());
      }
      for (const required of [
        'MYSQL_ROOT_PASSWORD',
        'MYSQL_DATABASE',
        'MYSQL_USER',
        'MYSQL_PASSWORD',
        'APP_JWT_SECRET',
        'BACKEND_PORT',
        'FRONTEND_PORT',
      ]) {
        assert(defined.has(required), `.env.example 缺少 ${required}`);
      }
      assert(defined.get('MYSQL_DATABASE') === 'taskboard', `MYSQL_DATABASE 应为 taskboard，实际 ${defined.get('MYSQL_DATABASE')}`);
      assert(defined.get('BACKEND_PORT') === '18080', `BACKEND_PORT 应为 18080，实际 ${defined.get('BACKEND_PORT')}`);
      assert(defined.get('FRONTEND_PORT') === '18081', `FRONTEND_PORT 应为 18081，实际 ${defined.get('FRONTEND_PORT')}`);
      const jwtSecret = defined.get('APP_JWT_SECRET') ?? '';
      assert(jwtSecret.length >= 32, `APP_JWT_SECRET 至少 32 字符，实际 ${jwtSecret.length}`);

      const referenced = new Set();
      for (const match of yaml.matchAll(/\$\{([A-Z0-9_]+)(?::-([^}]*))?\}/g)) referenced.add(match[1]);
      const missing = [...referenced].filter((name) => !defined.has(name));
      assert(missing.length === 0, `compose 引用了 .env.example 中不存在的变量：${missing.join(', ')}`);
      return `${referenced.size} 个 compose 占位符全部有定义，APP_JWT_SECRET ${jwtSecret.length} 字符`;
    });

    if (ctx.docker) {
      await check('docker compose config 校验通过', async () => {
        const completed = await runStreaming('docker', ['compose', '-f', COMPOSE_PATH, 'config'], { cwd: EXAMPLE_DIR });
        assert(completed.code === 0, `docker compose config 失败（exit ${completed.code}）`);
        return 'docker compose config OK';
      });
    } else {
      skip('docker compose config 校验', 'skipped: docker not installed（本机无 Docker，compose 未实跑）');
    }
  } catch (error) {
    if (error instanceof FatalError) {
      out('');
      out(`致命错误，后续断言跳过：${error.message.split('\n')[0]}`);
    } else {
      result.fail += 1;
      failures.push({ name: '未预期错误', message: error.stack ?? String(error) });
      out('');
      out(`未预期错误：${error.stack ?? error}`);
    }
  } finally {
    await stopServer();
    rmSync(storageDir, { recursive: true, force: true });
    releaseLock();
  }

  printSummary();
  process.exitCode = result.fail === 0 ? 0 : 1;
}

function printSummary() {
  const cost = ((Date.now() - startedAt) / 1000).toFixed(1);
  out('');
  out('════════════════════════════════════════════════════════════');
  out(`耗时：${cost}s`);
  out(`断言：PASS ${result.pass} / FAIL ${result.fail} / SKIP ${result.skip}`);
  out(`后端：${BASE_URL}（H2，进程已停止）`);
  if (result.fail > 0) {
    out('');
    out('失败明细：');
    for (const failure of failures) {
      out(`  ✗ ${failure.name}`);
      out(`    ${failure.message.replace(/\n/g, '\n    ')}`);
    }
  }
  out(result.fail === 0 ? '结果：全部通过（exit 0）' : '结果：存在失败（exit 1）');
  out('════════════════════════════════════════════════════════════');
}

// 中断时尽量清理自己启动的进程与锁
let shuttingDown = false;
async function gracefulShutdown(signal, code) {
  if (shuttingDown) return;
  shuttingDown = true;
  out(`\n收到 ${signal}，正在清理…`);
  await stopServer();
  releaseLock();
  process.exit(code);
}
process.on('SIGINT', () => void gracefulShutdown('SIGINT', 130));
process.on('SIGTERM', () => void gracefulShutdown('SIGTERM', 143));
process.on('exit', () => {
  if (serverChild && IS_WINDOWS) {
    spawnSync('taskkill', ['/PID', String(serverChild.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  }
  releaseLock();
});

main().catch(async (error) => {
  out('');
  out(`脚本异常退出：${error.stack ?? error}`);
  await stopServer();
  releaseLock();
  process.exitCode = 1;
});