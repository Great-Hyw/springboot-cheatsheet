#!/usr/bin/env node
// tools/project-audit/audit.mjs 自测：good 夹具应 0 错误，bad 夹具应命中预期缺陷
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const PROJECT = path.join(REPO, 'examples', 'task-board');
const FIX = path.join(HERE, 'fixtures');
const AUDIT = path.join(HERE, 'audit.mjs');

const IDS_A = ['project-overview', 'project-skeleton', 'project-entity', 'project-dto', 'project-repository'];
const IDS_B = ['project-service', 'project-controller', 'project-error', 'project-test', 'project-run'];
const SECTIONS = ['这一章做什么', '代码怎么写', '怎么验证', '常见坑'];
const FILLER = '这一章讲清楚一个具体问题并给出可以照着做的实现方式，读完以后能够自己动手完成同样的工作，并且在遇到常见错误时知道如何排查和修正，避免在生产环境里重复踩坑。';

function snippet() {
  const src = fs.readFileSync(path.join(PROJECT, 'src/main/java/com/example/taskboard/task/Task.java'), 'utf8');
  const lines = src.split(/\r?\n/);
  const start = lines.findIndex((l) => l.startsWith('@Entity'));
  const end = lines.findIndex((l, i) => i > start && l.startsWith('public class Task {'));
  return lines.slice(start, end + 1).join('\n');
}

function content(good) {
  const heading = (h) => `## ${h}\n\n`;
  const filler = (good ? FILLER.repeat(8) : '太短了。');
  const code = good ? '```java\n' + snippet() + '\n```\n' : '```java\npublic class NotInProject { void nope() {} }\n```\n';
  const body = [
    heading(SECTIONS[0]) + filler,
    heading(SECTIONS[1]) + '参考 `src/main/java/com/example/taskboard/task/Task.java` 与 `pom.xml` 的实现：\n\n' + code,
    heading(SECTIONS[2]) + '运行 `mvn -q clean test`，预期 Tests run: 12, Failures: 0。',
    heading(SECTIONS[3]) + '- 现象 → 原因 → 改法\n- 字段没写列名 → MySQL 大小写差异 → 显式 @Column\n- 时间字段为 null → 忘了 @PrePersist → 补回调',
  ];
  let text = body.join('\n\n');
  if (!good) {
    // 故意缺失第一节
    text = text.replace(/^## 这一章做什么[\s\S]*?(?=## 代码怎么写)/, '');
    text = text.replace('参考 `src/main/java/com/example/taskboard/task/Task.java` 与 `pom.xml` 的实现：', '看下面的代码：');
    text += String.fromCharCode(10, 10) + '全网最全的教程，必考。';
  }
  return text;
}

function item(id, good, i) {
  return {
    id,
    title: '项目章节：' + id + ' 的说明',
    level: i % 2 ? '进阶' : '入门',
    readingMinutes: 5,
    summary: '这一章说明该部分的工作内容、实现方式、验证命令以及常见问题。',
    tags: ['项目实战', 'Spring Boot'],
    sources: good
      ? [{ label: 'Spring Boot 参考文档', url: 'https://docs.spring.io/spring-boot/reference/web/servlet.html' }]
      : [{ label: '某教程', url: 'https://www.w3schools.com/java/' }],
    content: content(good),
  };
}

function writeFixture(dir, good) {
  fs.mkdirSync(dir, { recursive: true });
  const mk = (file, author, ids) => ({
    generatedBy: author,
    topic: 'project',
    items: ids.map((id, i) => item(id, good, i)),
  });
  fs.writeFileSync(path.join(dir, 'topics-project-a.json'), JSON.stringify(mk('topics-project-a.json', 'project-writer-a', IDS_A), null, 2));
  fs.writeFileSync(path.join(dir, 'topics-project-b.json'), JSON.stringify(mk('topics-project-b.json', 'project-writer-b', IDS_B), null, 2));
}

function run(cwd, args) {
  const r = spawnSync(process.execPath, [AUDIT, ...args], { cwd, encoding: 'utf8' });
  return { status: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

let passed = 0;
let failed = 0;
function check(name, cond, detail) {
  if (cond) {
    passed++;
    console.log(`PASS ${name}`);
  } else {
    failed++;
    console.log(`FAIL ${name}${detail ? ' — ' + detail : ''}`);
  }
}

fs.rmSync(FIX, { recursive: true, force: true });
const goodDir = path.join(FIX, 'good');
const badDir = path.join(FIX, 'bad');
writeFixture(goodDir, true);
writeFixture(badDir, false);

const good = run(REPO, ['--data-dir', goodDir, '--skip-links', '--json', path.join(FIX, 'good.json'), '--md', path.join(FIX, 'good.md')]);
check('good 夹具退出码 0', good.status === 0, `status=${good.status}\n${good.out}`);
check('good 夹具 0 错误', /错误 0/.test(good.out), good.out);
check('good 代码围栏逐字匹配', /逐字匹配 10/.test(good.out), good.out);
const goodReport = JSON.parse(fs.readFileSync(path.join(FIX, 'good.json'), 'utf8'));
check('good 围栏 MATCH', goodReport.fenceChecks.filter((f) => f.verdict === 'MATCH').length === 10, JSON.stringify(goodReport.fenceChecks.map((f) => f.verdict)));

const bad = run(REPO, ['--data-dir', badDir, '--skip-links', '--json', path.join(FIX, 'bad.json'), '--md', path.join(FIX, 'bad.md')]);
check('bad 夹具退出码 1', bad.status === 1, `status=${bad.status}\n${bad.out}`);
const badReport = JSON.parse(fs.readFileSync(path.join(FIX, 'bad.json'), 'utf8'));
const codes = new Set(badReport.issues.map((i) => i.code));
for (const expected of ['SECTION_STRUCTURE', 'CONTENT_CJK', 'SOURCE_BAD_DOMAIN', 'FENCE_MISMATCH', 'BANNED_PHRASE', 'INLINE_PATH_MISSING']) {
  check(`bad 命中 ${expected}`, codes.has(expected), [...codes].join(','));
}
check('bad 命中 ANNOTATION/CLASS 不误报', !codes.has('FILE_MISSING'), [...codes].join(','));

console.log(`\n${passed}/${passed + failed} 通过`);
process.exit(failed ? 1 : 0);