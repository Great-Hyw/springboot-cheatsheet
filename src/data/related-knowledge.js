/**
 * 知识库文章 → 专题文章 的静态映射（「相关专题」区用）。
 *
 * 为什么单独放一份：知识库文档（src/data/knowledge-*.json）与专题文章分属不同数据源，
 * 但「知识库讲原理、专题讲实现」需要互相串联。知识库条目里没有 related 字段，
 * 所以由这里维护 knowledge id → ['topic/articleId', ...] 的映射。
 *
 * 约定（与 docs/DESIGN-V4.md §7.3 / §8 一致）：
 * - key 是知识库文章 id（knowledge-*.json 的 item.id）。
 * - value 是专题文章引用数组，格式 `<topicId>/<articleId>`；
 * - 引用的专题不存在时，resolveRelated 会自动丢弃，不会渲染死链；
 *   （少数引用是「前向引用」：内容同事还在写的新篇落盘后卡片会自动出现，不影响当前渲染）
 * - 未列出的知识库 id 不渲染「相关专题」区块（缺失映射 = 不显示）。
 */

export const KNOWLEDGE_RELATED = {
  'ioc-and-di': [
    'spring-core/spring-ioc-di',
    'spring-core/spring-bean-lifecycle',
    'interview/interview-ioc-bean-lifecycle',
  ],
  'bean-lifecycle': [
    'spring-core/spring-bean-lifecycle',
    'project/project-lifecycle',
    'interview/interview-ioc-bean-lifecycle',
  ],
  'circular-dependency': [
    'spring-core/spring-circular-dependency',
    'interview/interview-circular-dependency',
  ],
  'aop-proxy': [
    'spring-core/spring-aop',
    'spring-core/spring-transaction',
    'interview/interview-aop-proxy',
  ],
  'mvc-request-flow': [
    'spring-mvc/spring-mvc-request-flow',
    'project/project-controller',
    'project/project-lifecycle',
  ],
  'global-exception': [
    'spring-mvc/spring-mvc-exception',
    'layers/layers-exception-errorcode',
  ],
  'transaction-failure': [
    'spring-core/spring-transaction',
    'spring-data/spring-data-transaction-propagation',
    'interview/interview-transaction-failure',
  ],
  'jpa-vs-mybatis': [
    'spring-data/spring-data-jpa-basics',
    'spring-data/spring-data-mybatis',
  ],
  'validation-in-practice': [
    'spring-mvc/spring-mvc-validation',
    'conventions/conventions-dto-validation',
  ],
  'auto-configuration': [
    'spring-boot/spring-boot-auto-config',
    'spring-boot/spring-boot-conditional',
    'interview/interview-auto-configuration',
  ],
  'startup-flow': [
    'spring-boot/spring-boot-startup',
    'spring-core/spring-container-refresh',
    'project/project-lifecycle',
  ],
  'config-priority': [
    'spring-boot/spring-boot-config-binding',
    'interview/interview-config-priority',
  ],
  'interceptor-filter-aop': [
    'spring-mvc/spring-mvc-interceptor-filter',
    'interview/interview-filter-interceptor',
  ],
  'async-threadpool': [
    'interview/interview-async-threadpool',
    'project/project-service',
  ],
  'packaging-deploy': [
    'project/project-deploy',
    'conventions/conventions-dependency',
  ],
  'actuator-monitoring': [
    'spring-boot/spring-boot-actuator',
    'project/project-test',
  ],
  'redis-basics': ['spring-data/spring-data-redis'],
  'redis-data-types': ['spring-data/spring-data-redis'],
  'redis-cache-problems': ['spring-data/spring-data-cache'],
  'redis-expiration-eviction': ['spring-data/spring-data-cache'],
  'redis-persistence': [
    'spring-data/spring-data-redis',
    'knowledge/redis-replication-cluster',
    'knowledge/redis-ops',
  ],
  'redis-distributed-lock': [
    'spring-data/spring-data-redis',
    'knowledge/redis-expiration-eviction',
    'knowledge/redis-basics',
  ],
  'redis-replication-cluster': [
    'spring-data/spring-data-redis',
    'knowledge/redis-persistence',
    'knowledge/redis-ops',
  ],
  'redis-spring-data': [
    'spring-data/spring-data-redis',
    'spring-boot/spring-boot-auto-config',
    'knowledge/redis-cache-problems',
  ],
  'redis-pubsub-streams': [
    'spring-data/spring-data-redis',
    'knowledge/redis-data-types',
  ],
  'redis-ops': [
    'spring-data/spring-data-redis',
    'knowledge/redis-persistence',
    'knowledge/redis-replication-cluster',
  ],
  'scheduled-tasks': [
    'spring-boot/spring-boot-startup',
    'project/project-service',
  ],
  'bean-scopes': ['spring-core/spring-bean-lifecycle', 'interview/interview-bean-scope'],
  'cors-in-spring-boot': [
    'spring-security/spring-security-filter-chain',
    'spring-mvc/spring-mvc-request-flow',
    'spring-security/spring-security-cors-csrf',
  ],
  'logging-config': ['conventions/conventions-logging'],
  'version-migration': ['spring-boot/spring-boot-config-binding'],
}

/**
 * 取某篇知识库文章的相关专题引用。
 * @param {string} id 知识库文章 id
 * @returns {string[]} 形如 ['spring-core/spring-ioc-di', ...]；无映射时返回空数组
 */
export function getKnowledgeRelated(id) {
  const key = String(id || '')
  const list = KNOWLEDGE_RELATED[key]
  return Array.isArray(list) ? list.slice() : []
}