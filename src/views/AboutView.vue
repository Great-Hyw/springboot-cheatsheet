<script setup>
import { computed } from 'vue'
import { auditSummary, knowledge, stats } from '../data'
import { commandStats } from '../data/commands'
import { topicStats } from '../data/topics'
import { sqlStats } from '../data/sql'
import { methodsStats } from '../data/methods'

const s = computed(() => auditSummary || {})
const redisCount = computed(() => knowledge.filter((k) => k.category === 'redis').length)

// 数字统一从数据模块取，避免正文与真实内容脱节。
const numbers = computed(() => [
  { label: '注解', value: s.value.annotationCount ?? stats.annotations },
  { label: '知识文章', value: s.value.knowledgeCount ?? stats.knowledge },
  { label: 'Redis 文章', value: redisCount.value },
  { label: 'Linux / Git 命令', value: commandStats.total },
  { label: 'SQL 语句', value: sqlStats.total },
  { label: '常用类与方法', value: methodsStats.total },
  { label: '专题文章', value: topicStats.total },
  { label: '专题分块', value: topicStats.blocks },
])

const provenance = computed(() => [
  { label: '反射扫描的 Jar', value: s.value.jarsScanned ?? 115 },
  { label: '索引到的注解类', value: s.value.indexAnnotations ?? 1109 },
  { label: '文档 / 来源链接', value: s.value.docsLinks ?? '—' },
  { label: '去重后的官方页面', value: s.value.uniqueDocs ?? '—' },
  { label: '核查后修正的问题', value: s.value.fixedIssues ?? '—' },
])

const commands = `npm run validate        # schema / 包名 / 属性 / 链接
npm run validate:sql    # 70 条 SQL 示例回真实 MySQL 执行
npm run validate:topics # 专题分块与相关引用
npm run render-check    # 全站逐页渲染检查`
</script>

<template>
  <div class="page">
    <div class="wrap">
      <header class="page-head">
        <p class="eyebrow">About / 关于</p>
        <h1 class="page-title">不瞎写，比写得多重要。</h1>
        <p class="deck">
          这是一个「注解 + 知识 + 命令 + SQL + 专题」的 Spring 速查站。每一条内容都能追到官方文档、真实源码或一次可复现的执行，而不是凭印象补全。
        </p>
      </header>

      <div class="prose">
        <section>
          <h2>这个站是什么</h2>
          <p>
            主线是 Spring Boot 3.5：注解与原理面向刚上手的后端同学，讲清楚「什么时候该用、为什么这么设计」；知识库把 IoC、AOP、事务、自动配置、Redis 缓存这些绕不开的原理拆成短篇；命令、SQL、常用类与方法按场景收口；专题则把工程实践、Spring 全家桶、Java 核心与求职面试分成四条线。
          </p>
          <ul>
            <li><strong>注解</strong>：大白话解释、关键点、真实属性表、可读代码、常见坑与官方链接。</li>
            <li><strong>知识文章</strong>：每篇 2–8 分钟，固定「一句话结论 / 它怎么工作 / 怎么用 / 常见坑」。</li>
            <li><strong>命令与 SQL</strong>：Linux 与 Git 各自独立；SQL 按查询、写入、建表、索引、事务、函数、运维七组整理，示例真跑过。</li>
            <li><strong>专题</strong>：开发规范、项目结构、企业分层、Maven 坐标、全栈项目实例、Docker 容器化，以及 Spring / Java 面经。</li>
          </ul>
          <p>
            搜索用 <kbd>⌘K</kbd> / <kbd>Ctrl K</kbd>，注解、文章、专题、命令一起搜；收藏存在浏览器本地，不需要登录。
          </p>
        </section>

        <section>
          <h2>版本口径</h2>
          <p>
            内容以 <strong>Spring Boot 3.5.x / Spring Framework 6.2.x</strong> 为准，使用 <code>jakarta.*</code> 命名空间；Redis 默认值对照 Redis 7.4 官方 <code>redis.conf</code>；SQL 语法以 MySQL 8.0 手册为准。文档链接优先指向版本化官方页面，避免随版本漂移。若页面与官方文档冲突，<strong>以官方文档为准</strong>。
          </p>
        </section>

        <section>
          <h2>内容规模</h2>
          <div class="about-figures">
            <div v-for="n in numbers" :key="n.label" class="about-figure">
              <strong class="mono">{{ n.value }}</strong>
              <span>{{ n.label }}</span>
            </div>
          </div>
          <p class="mono source-note">数字由数据模块实时计算，与页面内容同源。</p>
        </section>

        <section>
          <h2>「不瞎写」的四道工序</h2>
          <ol class="about-steps">
            <li>
              <h3>建真实索引</h3>
              <p>用 Maven 拉取 Spring Boot 3.5 的完整依赖（{{ provenance[0].value }} 个 jar），再用 Java 反射扫描出 {{ provenance[1].value }} 个注解类的真实包名、<code>@Target</code>、<code>@Retention</code>、属性名与默认值。</p>
            </li>
            <li>
              <h3>按索引写内容</h3>
              <p>属性表只允许出现索引里真实存在的属性；包名逐个比对；示例只用公开 API，不发明不存在的类和方法。</p>
            </li>
            <li>
              <h3>独立核查</h3>
              <p>另一位核查员用独立脚本做全量 schema、包名、属性、链接与重复检查，再人工抽查事务、JPA、安全、异步等重点条目。</p>
            </li>
            <li>
              <h3>发现问题就改</h3>
              <p>错误回到内容文件逐条修正；存疑但无法证实的说法直接删掉，不用「可能是」「一般来说」糊过去。</p>
            </li>
          </ol>
        </section>

        <section>
          <h2>各模块的核对方式</h2>
          <dl class="about-facts">
            <div>
              <dt>命令</dt>
              <dd>选项必须能在 man 页或 git 文档找到；示例可直接敲；破坏性命令写清后果。</dd>
            </div>
            <div>
              <dt>SQL</dt>
              <dd>70 条示例在 MySQL 8.0 实例上逐条执行，<code>UPDATE</code>/<code>DELETE</code> 必须带 <code>WHERE</code>。</dd>
            </div>
            <div>
              <dt>专题</dt>
              <dd>规范、Spring、面经各有官方依据；Maven 坐标逐个查 Central；项目实例重跑 <code>mvn clean test</code> 与前端构建。</dd>
            </div>
            <div>
              <dt>Redis</dt>
              <dd>机制、命令与默认值对照 redis.io 官方文档，版本敏感说法只写有原文依据的部分。</dd>
            </div>
          </dl>
        </section>

        <section>
          <h2>数据来源</h2>
          <dl class="about-facts about-facts--compact">
            <div v-for="p in provenance" :key="p.label">
              <dt>{{ p.label }}</dt>
              <dd class="mono">{{ p.value }}</dd>
            </div>
          </dl>
        </section>

        <section>
          <h2>自己核查</h2>
          <p>仓库自带校验脚本，克隆后按下面顺序跑一遍，就能复现内容检查：</p>
          <pre><code>{{ commands }}</code></pre>
        </section>

        <section>
          <h2>技术栈</h2>
          <p class="mono">Vue 3.5 · Vite 6 · vue-router（hash） · marked + DOMPurify · highlight.js · Fuse.js</p>
          <p>站点是纯静态产物，没有后端运行时；所有内容在构建期进入包内，离线也能读。</p>
        </section>
      </div>
    </div>
  </div>
</template>