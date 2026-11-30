// Compiles every ```java example from src/data/methods.json against the Boot 3.5.16 classpath.
// Members-mode examples are inserted as class bodies; statement examples go into void run().
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// Resolve paths from the script location so it works from any cwd.
const auditDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const root = fs.realpathSync(path.join(auditDir, '../..'))
const cp = fs.readFileSync(path.join(auditDir, 'target/cp.txt'), 'utf8').trim()
const data = JSON.parse(fs.readFileSync(path.join(root, 'src/data/methods.json'), 'utf8'))

const membersMode = new Set([
  'response-entity',
  'problem-detail',
  'response-entity-exception-handler',
  'application-event-publisher',
  'binding-result',
  'validator',
  'mock-mvc',
])

const imports = [
  'java.net.URI',
  'java.util.List',
  'java.util.Map',
  'java.util.Optional',
  'java.util.UUID',
  'jakarta.validation.Valid',
  'org.springframework.beans.factory.ObjectProvider',
  'org.springframework.boot.test.web.client.TestRestTemplate',
  'org.springframework.context.ApplicationEventPublisher',
  'org.springframework.context.event.EventListener',
  'org.springframework.core.env.Environment',
  'org.springframework.data.domain.Page',
  'org.springframework.data.domain.PageRequest',
  'org.springframework.data.domain.Pageable',
  'org.springframework.data.domain.Sort',
  'org.springframework.data.jpa.domain.Specification',
  'org.springframework.data.jpa.repository.JpaRepository',
  'org.springframework.data.jpa.repository.JpaSpecificationExecutor',
  'org.springframework.http.HttpEntity',
  'org.springframework.http.HttpHeaders',
  'org.springframework.http.HttpMethod',
  'org.springframework.http.HttpStatus',
  'org.springframework.http.HttpStatusCode',
  'org.springframework.http.MediaType',
  'org.springframework.http.ProblemDetail',
  'org.springframework.http.ResponseEntity',
  'org.springframework.web.client.DefaultResponseErrorHandler',
  'org.springframework.jdbc.core.JdbcTemplate',
  'org.springframework.test.web.servlet.MockMvc',
  'org.springframework.test.web.servlet.setup.MockMvcBuilders',
  'org.springframework.transaction.TransactionDefinition',
  'org.springframework.transaction.event.TransactionalEventListener',
  'org.springframework.transaction.event.TransactionPhase',
  'org.springframework.transaction.support.TransactionTemplate',
  'org.springframework.util.Assert',
  'org.springframework.util.StringUtils',
  'org.springframework.validation.BindingResult',
  'org.springframework.validation.Errors',
  'org.springframework.validation.FieldError',
  'org.springframework.validation.Validator',
  'org.springframework.web.bind.MethodArgumentNotValidException',
  'org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler',
  'org.springframework.web.bind.annotation.ExceptionHandler',
  'org.springframework.web.bind.annotation.GetMapping',
  'org.springframework.web.bind.annotation.PathVariable',
  'org.springframework.web.bind.annotation.PostMapping',
  'org.springframework.web.bind.annotation.RequestBody',
  'org.springframework.web.bind.annotation.RestControllerAdvice',
  'org.springframework.web.client.RestClient',
  'org.springframework.web.client.RestTemplate',
  'org.springframework.web.context.request.WebRequest',
  'org.springframework.web.reactive.function.client.WebClient',
  'org.springframework.web.util.UriComponents',
  'org.springframework.web.util.UriComponentsBuilder',
  'reactor.core.publisher.Flux',
  'reactor.core.publisher.Mono',
]

const staticImports = [
  'org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*',
  'org.springframework.test.web.servlet.result.MockMvcResultHandlers.*',
  'org.springframework.test.web.servlet.result.MockMvcResultMatchers.*',
]

const fixtures = `
    static class User {
        private final Long id;
        private final String name;

        User(Long id, String name) {
            this.id = id;
            this.name = name;
        }

        Long getId() {
            return id;
        }

        String getName() {
            return name;
        }
    }

    interface UserRepository extends JpaRepository<User, Long>, JpaSpecificationExecutor<User> {
    }

    static class UserController {
        @GetMapping("/users/1")
        public User one() {
            return new User(1L, "Tom");
        }

        @PostMapping("/users")
        public ResponseEntity<User> create(@RequestBody User user) {
            return ResponseEntity.ok(user);
        }
    }

    static class UserRegisteredEvent {
        private final Long userId;

        UserRegisteredEvent(Long userId) {
            this.userId = userId;
        }

        Long userId() {
            return userId;
        }
    }

    static UserRepository userRepository;
    static JdbcTemplate jdbcTemplate;
    static RestTemplate restTemplate = new RestTemplate();
    static TestRestTemplate testRestTemplate = new TestRestTemplate();
    static Environment environment;
    static ObjectProvider<User> userProvider;
    static ApplicationEventPublisher publisher = event -> {
    };
    static TransactionTemplate transactionTemplate;
`

function wrap(item, body) {
  const head = [
    ...imports.map((i) => `import ${i};`),
    ...staticImports.map((i) => `import static ${i};`),
    '',
    `public class ${className(item.id)} {`,
  ].join('\n')
  const code = membersMode.has(item.id) ? body : `\n    void run() throws Exception {\n${indent(body)}\n    }\n`
  return head + fixtures + code + '}\n'
}

function indent(code) {
  return code
    .split('\n')
    .map((l) => (l.trim().length ? '        ' + l : l))
    .join('\n')
}

function className(id) {
  return 'Ex' + String(data.items.findIndex((x) => x.id === id) + 1).padStart(2, '0')
}

function extractExample(item) {
  const m = item.example.match(/```java\n([\s\S]*?)\n```/)
  if (!m) throw new Error(`no java fence in ${item.id}`)
  return m[1]
}

const outDir = path.join(auditDir, 'target/examples')
fs.rmSync(outDir, { recursive: true, force: true })
fs.mkdirSync(outDir, { recursive: true })

const results = []
const sources = []
for (const item of data.items) {
  const name = className(item.id)
  const file = path.join(outDir, name + '.java')
  const code = wrap(item, extractExample(item))
  fs.writeFileSync(file, code, 'utf8')
  sources.push(file)
  try {
    execFileSync('javac', ['--release', '17', '-encoding', 'UTF-8', '-cp', cp, '-d', outDir, file], {
      encoding: 'utf8',
    })
    results.push(`OK   ${name} ${item.id}`)
  } catch (e) {
    results.push(`FAIL ${name} ${item.id}\n${String(e.stdout || '')}${String(e.stderr || '')}`)
  }
}

fs.writeFileSync(path.join(auditDir, 'target/example-compile.txt'), results.join('\n') + '\n', 'utf8')
const failed = results.filter((r) => r.startsWith('FAIL'))
console.log(results.join('\n'))
console.log(`\n${data.items.length - failed.length}/${data.items.length} examples compiled`)
if (failed.length) process.exitCode = 1