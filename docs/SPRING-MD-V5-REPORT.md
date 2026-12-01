# Spring 全家桶 Markdown v5 重写与验收报告

> 时间：2026-12-01（Asia/Shanghai） · 范围：`src/content/` 下 6 个 topic 共 36 篇 ·
> 契约：`docs/SPRING-MD-SPEC.md`（v5） · 校验：`scripts/check-spring-md.mjs`（v5）

## 一、这一版改了什么

v4 的契约要求每篇至少一段 ```` ```java ```` 且 `javac --release 17` 真编译，Spring 依赖不在
classpath，示例只能退化成「纯 JDK 手写 Demo」。v5 把这条根因换掉，改为四条硬规则：

1. **不要纯 Java**：示例必须是 Spring 真实写法（`org.springframework.*`），禁止 `System.out.println`、
   `XxxDemo`、`javac` 自造 API；带 `main` 只允许 `@SpringBootApplication`。
2. **配置讲全**：固定「配置清单」小节，四列表格（配置项 / 默认值 / 作用 / 备注）≥ 8 行；
   Actuator 篇两张表——25 个端点逐端点总表 + 全局配置表，不允许再用散文带过。
3. **每知识点一个示例**：「用法与示例」按 `###` 拆知识点（≥ 4 个，Actuator ≥ 6 个），每个先写
   ≥ 15 字说明再给一段围栏，围栏内至少 2 行中文注释解释「这是干嘛的」。
4. **底层只讲用途**：「底层它是干嘛的」60–400 字、禁止代码，只说它解决什么问题、在链路里负责什么。

结构上把旧的「展开讲」拆成「配置清单 + 用法与示例 + 底层它是干嘛的」，其余三节保留，共 6 个固定 H2。

## 二、篇目与体量

| topic | 篇数 | 正文汉字 | 示例围栏 |
| --- | --- | --- | --- |
| spring-core | 6 | 8158 | 28 |
| spring-boot | 6 | 10195 | 34 |
| spring-mvc | 6 | 8382 | 30 |
| spring-cloud | 7 | 9967 | 35 |
| spring-security | 5 | 6771 | 26 |
| spring-data | 6 | 8714 | 31 |
| **合计** | **36** | **52187** | **184** |

配置清单表格共 37 张（Actuator 多一张端点总表），每张 4 列、列数与行数由脚本校验。

## 三、校验方式（v5 脚本）

`node scripts/check-spring-md.mjs --strict` 逐篇检查：

- frontmatter（id / topic / title / level / readingMinutes 4–12 / summary / tags / sources / related）；
- 6 个 H2 齐全且顺序固定、正文 CJK 700–2800；
- 配置清单表格结构，配置项必须是真实 `spring.*` / `management.*` / `server.*` 属性或注解，
  逐条对照 `tmp/all-props35.txt`、`tmp/management-props35.txt`（Boot 3.5 官方属性附录抽取）核对，
  `management.*` 未知即 error、`spring.*` 未知即 warn；
- Actuator 专项：25 个端点 id 一个不漏，且必须出现 exposure.include、access.default、health.show-details；
- 每个 `###` 知识点必须带围栏、≥ 15 字说明、围栏内 ≥ 2 行中文注释；java 围栏必须出现
  `org.springframework`，全文至少 1 段 java + 1 段 yaml/properties；
- 「底层它是干嘛的」字数与禁代码；「别踩的坑」每条含现象 / 原因 / 修法；
- sources 1–3 条、https 白名单、related 存在、禁用话术与「纯 JDK 模拟」话术。

## 四、事实核查与修复

独立核查基于 Boot 3.5 官方文档原文（`tmp/ep35.txt`、`tmp/props35.txt`、deprecated 属性附录（tmp/dep35.html））：

- 25 个端点集合与 3.5 侧栏一致，逐个核对默认开发状态：仅 health 默认 HTTP/JMX 暴露；
  access 仅 `shutdown`、`heapdump` 为 none，其余 unrestricted；sbom、prometheus 等按 3.5 写。
- 修正 Actuator 篇 5 类问题：`management.info.git.mode` 默认 `simple`（不是 short）；
  `management.endpoints.access.default` 默认未设、`max-permitted` 默认 unrestricted；
  去掉已废弃的 `management.endpoint.<id>.enabled` 列与示例；`status.http-mapping.*` 改为
  「按状态键覆盖、未配置保留内置」；`cache.time-to-live` 默认 0ms；暴露关系改动需重启才生效；
  新增「Security 默认开 CSRF，POST 类端点 403」的坑。
- 修正 3 条 404 的来源链接（多写了 `/reference/` 段，3.5 的 api / appendix / specification 在版本根下）；
  `@Order` 默认值统一为 `LOWEST_PRECEDENCE`；若干配置清单首列由类名 / Maven 坐标换成真实属性；
  `spring.mvc.throw-exception-if-no-handler-found`（3.2 起弃用、3.5 附录已无）从配置表移除，只在追问里讲历史。

## 五、验收记录

- `node scripts/check-spring-md.mjs --strict`：36 篇全部通过，0 error / 0 warning。
- `npx vite build`：成功（仅 chunk 体积提示，与内容无关）。
- `node scripts/render-check.mjs --all`：无头 Chrome 巡检 502 个页面（含 36 篇 md 详情页的桌面/手机两档），
  问题 0 个：控制台无错误、无横向溢出、标题与列表均正常渲染（截图在 `tmp/screens/`，报告 `tmp/render-report.json`）。
- 所有 Markdown 为 UTF-8 + LF；36 篇经 `marked({gfm:true})` 解析后每篇 6 个 H2、表格全部渲染为 `<table>`。

## 六、取舍与后续

- 示例保留真实 Spring API 写法但不保证可编译（无依赖 classpath），这是 v5 的刻意取舍；
  能编译的老 Demo 正是用户要删掉的东西。
- `src/data/knowledge-b.json` 里的 Actuator 知识条目属于「知识库」线，不在全家桶 36 篇范围内，未改动。
- `dist/` 已随本次构建刷新；是否提交由维护者按发布方式决定。