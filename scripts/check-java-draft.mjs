#!/usr/bin/env node
/**
 * 校验 Java 面经草稿：把每篇文章里的 ```java 围栏抽出来，用 javac --release 17 真实编译。
 *
 * 用法：
 *   node scripts/check-java-draft.mjs                       # 检查两个 Java 数据文件
 *   node scripts/check-java-draft.mjs --file topics-java-a.json
 *
 * 规则（与 docs/TOPIC-SPEC.md §3.3.1 一致）：
 *   - 每篇文章至少 1 段 ```java 围栏
 *   - 每段围栏是一个完整编译单元：至少一个有名字的类型声明（class/interface/enum/record）
 *   - 一段围栏里最多一个 public 类型（Java 文件名由它决定，多 public 无法编译）
 *   - 用 javac --release 17 编译通过（警告不算错，错误算错）
 *   - 机器上没有 javac 时打印 SKIP 并以 0 退出（不阻断写作）
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

const ROOT = process.cwd()
const DATA_DIR = path.join(ROOT, 'src', 'data')
const FILES = ['topics-java-a.json', 'topics-java-b.json']

const args = process.argv.slice(2)
const fileArgIdx = args.indexOf('--file')
const files = fileArgIdx >= 0 && args[fileArgIdx + 1] ? [args[fileArgIdx + 1]] : FILES

const TYPE_RE = /(?:^|\n)\s*(?:@\w+(?:\([^)]*\))?\s*)*(?:public\s+|protected\s+|private\s+)?(?:final\s+|abstract\s+|sealed\s+|non-sealed\s+|static\s+)*(class|interface|enum|record)\s+(\w+)/g
const PUBLIC_TYPE_RE = /public\s+(?:final\s+|abstract\s+|sealed\s+|non-sealed\s+|static\s+)*(?:class|interface|enum|record)\s+(\w+)/g

const errors = []
const fail = (msg) => errors.push(msg)

function fencesOf(content) {
  const out = []
  const re = /```([^\n`]*)\n([\s\S]*?)```/g
  let m
  while ((m = re.exec(content || ''))) out.push({ lang: m[1].trim(), code: m[2] })
  return out
}

function javaFences(content) {
  return fencesOf(content).filter((f) => f.lang === 'java')
}

const javacCheck = spawnSync('javac', ['-version'], { encoding: 'utf8' })
if (javacCheck.status !== 0) {
  console.log('SKIP：本机没有可用的 javac，跳过 Java 代码编译校验（不影响内容校验）')
  process.exit(0)
}
const javacVersion = (javacCheck.stdout || javacCheck.stderr || '').trim().split('\n')[0]
console.log(`javac：${javacVersion}`)

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'java-draft-'))
let itemTotal = 0
let fenceTotal = 0
let compiled = 0

function compileSnippet(code, at, idx) {
  const PUBLIC_COUNT = (code.match(PUBLIC_TYPE_RE) || []).length
  if (PUBLIC_COUNT > 1) {
    fail(`${at} 第 ${idx} 段 java 围栏：出现 ${PUBLIC_COUNT} 个 public 类型，一段围栏最多一个 public 类型`)
    return
  }
  const pub = new RegExp(PUBLIC_TYPE_RE.source).exec(code)
  const anyType = new RegExp(TYPE_RE.source).exec(code)
  if (!pub && !anyType) {
    fail(`${at} 第 ${idx} 段 java 围栏：没有找到类型声明（class/interface/enum/record），不是完整编译单元`)
    return
  }
  const name = pub ? pub[1] : anyType[2]
  const dir = fs.mkdtempSync(path.join(tmp, 'snippet-'))
  const src = path.join(dir, `${name}.java`)
  fs.writeFileSync(src, code.endsWith('\n') ? code : code + '\n', 'utf8')
  const res = spawnSync('javac', ['--release', '17', '-encoding', 'UTF-8', '-d', dir, src], {
    encoding: 'utf8',
    timeout: 60000,
  })
  if (res.status !== 0) {
    const detail = (res.stderr || res.stdout || '').trim().split('\n').slice(0, 8).join('\n    ')
    fail(`${at} 第 ${idx} 段 java 围栏（${name}.java）编译失败：\n    ${detail}`)
  } else {
    compiled++
  }
}

for (const file of files) {
  const filePath = path.join(DATA_DIR, file)
  if (!fs.existsSync(filePath)) {
    console.log(`- 跳过 ${file}（还没创建）`)
    continue
  }
  let doc
  try {
    doc = JSON.parse(fs.readFileSync(filePath, 'utf8'))
  } catch (e) {
    fail(`${file}: JSON 解析失败 — ${e.message}`)
    continue
  }
  console.log(`\n${file}：topic=${doc.topic} generatedBy=${doc.generatedBy} items=${(doc.items || []).length}`)
  ;(doc.items || []).forEach((it, i) => {
    itemTotal++
    const at = `${file} items[${i}] (${it.id || '无 id'})`
    const jf = javaFences(it.content)
    if (!jf.length) {
      fail(`${at}: 没有 \`\`\`java 代码围栏`)
      return
    }
    jf.forEach((f, fi) => {
      fenceTotal++
      compileSnippet(f.code, at, fi + 1)
    })
  })
}

fs.rmSync(tmp, { recursive: true, force: true })

console.log(`\n==== Java 草稿编译校验 ====`)
console.log(`文章 ${itemTotal} 篇，java 围栏 ${fenceTotal} 段，编译通过 ${compiled} 段`)
if (errors.length) {
  console.log(`\n❌ ${errors.length} 个错误`)
  errors.forEach((e) => console.log('  - ' + e))
  process.exit(1)
}
console.log('✅ 全部通过：每篇都有 java 围栏，且都能用 javac --release 17 编译')