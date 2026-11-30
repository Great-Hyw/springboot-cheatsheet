import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import jakarta.validation.Valid;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.core.env.Environment;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.client.DefaultResponseErrorHandler;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.util.Assert;
import org.springframework.util.StringUtils;
import org.springframework.validation.BindingResult;
import org.springframework.validation.Errors;
import org.springframework.validation.FieldError;
import org.springframework.validation.Validator;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.util.UriComponents;
import org.springframework.web.util.UriComponentsBuilder;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultHandlers.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

public class Ex11 {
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

    void run() throws Exception {
        Integer total = jdbcTemplate.queryForObject("select count(*) from users", Integer.class);
        List<String> names = jdbcTemplate.query("select name from users", (rs, rowNum) -> rs.getString("name"));
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("select * from users");
        int updated = jdbcTemplate.update("update users set name = ? where id = ?", "Tom", 42);
        int[] batch = jdbcTemplate.batchUpdate("insert into users(name) values (?)");
        jdbcTemplate.execute("create table if not exists audit_log (id int)");
    }
}
