// Verifies that every item section in docs/METHOD-EVIDENCE.md has at least 5 javap signature lines.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const md = fs.readFileSync(path.join(repoRoot, 'docs/METHOD-EVIDENCE.md'), 'utf8')
const heads = [...md.matchAll(/^### (\d+)\. ([a-z0-9-]+) —/gm)].map((m) => ({ n: Number(m[1]), id: m[2], index: m.index }))
const bad = []
for (let i = 0; i < heads.length; i++) {
  const start = heads[i].index
  const end = i + 1 < heads.length ? heads[i + 1].index : md.length
  const section = md.slice(start, end)
  const fenceStart = section.indexOf('```text')
  const fenceEnd = section.indexOf('```', fenceStart + 7)
  const block = section.slice(fenceStart + 7, fenceEnd)
  const sig = block
    .split('\n')
    .filter((l) => /^\s{2,}(public|protected|default|static|final|abstract|<)/.test(l) || /^public (class|interface|enum|@interface)/.test(l))
  if (sig.length < 5) bad.push([heads[i].id, sig.length])
}
console.log('headings:', heads.length, '| <5 signature lines:', JSON.stringify(bad))
if (heads.length !== 24 || bad.length) process.exitCode = 1