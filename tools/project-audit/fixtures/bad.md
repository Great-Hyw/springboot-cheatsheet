# 项目实例审计报告（自动生成）

- 生成时间：2026-11-27T05:29:33.647Z
- 结论：**needs-fix**（错误 50 / 存疑 10 / 建议 1；抽样 4/10）

| 文件 | 作者 | 篇数 | 错误 | 存疑 | 建议 |
| --- | --- | --- | --- | --- | --- |
| topics-project-a.json | project-writer-a | 5 | 25 | 5 | 0 |
| topics-project-b.json | project-writer-b | 5 | 25 | 5 | 0 |

## 错误（50）

- [SOURCE_BAD_DOMAIN] topics-project-a.json / project-overview: sources[0] 域名不在白名单：w3schools.com
- [SECTION_STRUCTURE] topics-project-a.json / project-overview: 必须 4 个固定小节且顺序为 这一章做什么 / 代码怎么写 / 怎么验证 / 常见坑，实际：代码怎么写 / 怎么验证 / 常见坑
- [CONTENT_CJK] topics-project-a.json / project-overview: 正文汉字数需 500–1800，实际 60
- [BANNED_PHRASE] topics-project-a.json / project-overview: 出现禁止话术：全网最全
- [INLINE_PATH_MISSING] topics-project-a.json / project-overview: 至少 2 处行内代码引用真实工程文件路径，实际有效 0 处
- [SOURCE_BAD_DOMAIN] topics-project-a.json / project-skeleton: sources[0] 域名不在白名单：w3schools.com
- [SECTION_STRUCTURE] topics-project-a.json / project-skeleton: 必须 4 个固定小节且顺序为 这一章做什么 / 代码怎么写 / 怎么验证 / 常见坑，实际：代码怎么写 / 怎么验证 / 常见坑
- [CONTENT_CJK] topics-project-a.json / project-skeleton: 正文汉字数需 500–1800，实际 60
- [BANNED_PHRASE] topics-project-a.json / project-skeleton: 出现禁止话术：全网最全
- [INLINE_PATH_MISSING] topics-project-a.json / project-skeleton: 至少 2 处行内代码引用真实工程文件路径，实际有效 0 处
- [SOURCE_BAD_DOMAIN] topics-project-a.json / project-entity: sources[0] 域名不在白名单：w3schools.com
- [SECTION_STRUCTURE] topics-project-a.json / project-entity: 必须 4 个固定小节且顺序为 这一章做什么 / 代码怎么写 / 怎么验证 / 常见坑，实际：代码怎么写 / 怎么验证 / 常见坑
- [CONTENT_CJK] topics-project-a.json / project-entity: 正文汉字数需 500–1800，实际 60
- [BANNED_PHRASE] topics-project-a.json / project-entity: 出现禁止话术：全网最全
- [INLINE_PATH_MISSING] topics-project-a.json / project-entity: 至少 2 处行内代码引用真实工程文件路径，实际有效 0 处
- [SOURCE_BAD_DOMAIN] topics-project-a.json / project-dto: sources[0] 域名不在白名单：w3schools.com
- [SECTION_STRUCTURE] topics-project-a.json / project-dto: 必须 4 个固定小节且顺序为 这一章做什么 / 代码怎么写 / 怎么验证 / 常见坑，实际：代码怎么写 / 怎么验证 / 常见坑
- [CONTENT_CJK] topics-project-a.json / project-dto: 正文汉字数需 500–1800，实际 60
- [BANNED_PHRASE] topics-project-a.json / project-dto: 出现禁止话术：全网最全
- [INLINE_PATH_MISSING] topics-project-a.json / project-dto: 至少 2 处行内代码引用真实工程文件路径，实际有效 0 处
- [SOURCE_BAD_DOMAIN] topics-project-a.json / project-repository: sources[0] 域名不在白名单：w3schools.com
- [SECTION_STRUCTURE] topics-project-a.json / project-repository: 必须 4 个固定小节且顺序为 这一章做什么 / 代码怎么写 / 怎么验证 / 常见坑，实际：代码怎么写 / 怎么验证 / 常见坑
- [CONTENT_CJK] topics-project-a.json / project-repository: 正文汉字数需 500–1800，实际 60
- [BANNED_PHRASE] topics-project-a.json / project-repository: 出现禁止话术：全网最全
- [INLINE_PATH_MISSING] topics-project-a.json / project-repository: 至少 2 处行内代码引用真实工程文件路径，实际有效 0 处
- [SOURCE_BAD_DOMAIN] topics-project-b.json / project-service: sources[0] 域名不在白名单：w3schools.com
- [SECTION_STRUCTURE] topics-project-b.json / project-service: 必须 4 个固定小节且顺序为 这一章做什么 / 代码怎么写 / 怎么验证 / 常见坑，实际：代码怎么写 / 怎么验证 / 常见坑
- [CONTENT_CJK] topics-project-b.json / project-service: 正文汉字数需 500–1800，实际 60
- [BANNED_PHRASE] topics-project-b.json / project-service: 出现禁止话术：全网最全
- [INLINE_PATH_MISSING] topics-project-b.json / project-service: 至少 2 处行内代码引用真实工程文件路径，实际有效 0 处
- [SOURCE_BAD_DOMAIN] topics-project-b.json / project-controller: sources[0] 域名不在白名单：w3schools.com
- [SECTION_STRUCTURE] topics-project-b.json / project-controller: 必须 4 个固定小节且顺序为 这一章做什么 / 代码怎么写 / 怎么验证 / 常见坑，实际：代码怎么写 / 怎么验证 / 常见坑
- [CONTENT_CJK] topics-project-b.json / project-controller: 正文汉字数需 500–1800，实际 60
- [BANNED_PHRASE] topics-project-b.json / project-controller: 出现禁止话术：全网最全
- [INLINE_PATH_MISSING] topics-project-b.json / project-controller: 至少 2 处行内代码引用真实工程文件路径，实际有效 0 处
- [SOURCE_BAD_DOMAIN] topics-project-b.json / project-error: sources[0] 域名不在白名单：w3schools.com
- [SECTION_STRUCTURE] topics-project-b.json / project-error: 必须 4 个固定小节且顺序为 这一章做什么 / 代码怎么写 / 怎么验证 / 常见坑，实际：代码怎么写 / 怎么验证 / 常见坑
- [CONTENT_CJK] topics-project-b.json / project-error: 正文汉字数需 500–1800，实际 60
- [BANNED_PHRASE] topics-project-b.json / project-error: 出现禁止话术：全网最全
- [INLINE_PATH_MISSING] topics-project-b.json / project-error: 至少 2 处行内代码引用真实工程文件路径，实际有效 0 处
- [SOURCE_BAD_DOMAIN] topics-project-b.json / project-test: sources[0] 域名不在白名单：w3schools.com
- [SECTION_STRUCTURE] topics-project-b.json / project-test: 必须 4 个固定小节且顺序为 这一章做什么 / 代码怎么写 / 怎么验证 / 常见坑，实际：代码怎么写 / 怎么验证 / 常见坑
- [CONTENT_CJK] topics-project-b.json / project-test: 正文汉字数需 500–1800，实际 60
- [BANNED_PHRASE] topics-project-b.json / project-test: 出现禁止话术：全网最全
- [INLINE_PATH_MISSING] topics-project-b.json / project-test: 至少 2 处行内代码引用真实工程文件路径，实际有效 0 处
- [SOURCE_BAD_DOMAIN] topics-project-b.json / project-run: sources[0] 域名不在白名单：w3schools.com
- [SECTION_STRUCTURE] topics-project-b.json / project-run: 必须 4 个固定小节且顺序为 这一章做什么 / 代码怎么写 / 怎么验证 / 常见坑，实际：代码怎么写 / 怎么验证 / 常见坑
- [CONTENT_CJK] topics-project-b.json / project-run: 正文汉字数需 500–1800，实际 60
- [BANNED_PHRASE] topics-project-b.json / project-run: 出现禁止话术：全网最全
- [INLINE_PATH_MISSING] topics-project-b.json / project-run: 至少 2 处行内代码引用真实工程文件路径，实际有效 0 处

## 存疑（10）

- [FENCE_MISMATCH] topics-project-a.json / project-overview: 代码围栏 #1（java）未在 examples/task-board 找到对应源码片段（首行: public class NotInProject { void nope() {} }）
- [FENCE_MISMATCH] topics-project-a.json / project-skeleton: 代码围栏 #1（java）未在 examples/task-board 找到对应源码片段（首行: public class NotInProject { void nope() {} }）
- [FENCE_MISMATCH] topics-project-a.json / project-entity: 代码围栏 #1（java）未在 examples/task-board 找到对应源码片段（首行: public class NotInProject { void nope() {} }）
- [FENCE_MISMATCH] topics-project-a.json / project-dto: 代码围栏 #1（java）未在 examples/task-board 找到对应源码片段（首行: public class NotInProject { void nope() {} }）
- [FENCE_MISMATCH] topics-project-a.json / project-repository: 代码围栏 #1（java）未在 examples/task-board 找到对应源码片段（首行: public class NotInProject { void nope() {} }）
- [FENCE_MISMATCH] topics-project-b.json / project-service: 代码围栏 #1（java）未在 examples/task-board 找到对应源码片段（首行: public class NotInProject { void nope() {} }）
- [FENCE_MISMATCH] topics-project-b.json / project-controller: 代码围栏 #1（java）未在 examples/task-board 找到对应源码片段（首行: public class NotInProject { void nope() {} }）
- [FENCE_MISMATCH] topics-project-b.json / project-error: 代码围栏 #1（java）未在 examples/task-board 找到对应源码片段（首行: public class NotInProject { void nope() {} }）
- [FENCE_MISMATCH] topics-project-b.json / project-test: 代码围栏 #1（java）未在 examples/task-board 找到对应源码片段（首行: public class NotInProject { void nope() {} }）
- [FENCE_MISMATCH] topics-project-b.json / project-run: 代码围栏 #1（java）未在 examples/task-board 找到对应源码片段（首行: public class NotInProject { void nope() {} }）

## 建议（1）

- [LINKS_SKIPPED] (merged): --skip-links：1 个来源链接未联网核对
