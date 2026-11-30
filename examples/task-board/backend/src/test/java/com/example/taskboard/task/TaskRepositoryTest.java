package com.example.taskboard.task;

import com.example.taskboard.user.User;
import com.example.taskboard.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:taskboard-repo;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=validate",
        "spring.flyway.enabled=true",
        "spring.flyway.locations=classpath:db/migration"
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@DisplayName("TaskRepository：派生查询 / @Query 关键字 / 分页")
class TaskRepositoryTest {

    @Autowired
    private TaskRepository taskRepository;

    @Autowired
    private UserRepository userRepository;

    private User demo;

    @BeforeEach
    void setUp() {
        demo = userRepository.findByUsername("demo").orElseThrow();
    }

    private Task saveTask(String title, String description, TaskStatus status, TaskPriority priority) {
        Task task = new Task(title, description, priority, LocalDate.now().plusDays(7), demo);
        task.setStatus(status);
        return taskRepository.saveAndFlush(task);
    }

    @Test
    @DisplayName("findByOwnerIdAndStatus 只返回指定状态的任务")
    void derivedQuery_filtersByOwnerAndStatus() {
        Task todo = saveTask("仓库-TODO", "待办", TaskStatus.TODO, TaskPriority.HIGH);
        saveTask("仓库-DOING", "进行中", TaskStatus.DOING, TaskPriority.LOW);

        Page<Task> todoPage = taskRepository.findByOwnerIdAndStatus(
                demo.getId(), TaskStatus.TODO, PageRequest.of(0, 10, Sort.by("id")));
        assertThat(todoPage.getContent()).extracting(Task::getId).contains(todo.getId());
        assertThat(todoPage.getContent()).allMatch(task -> task.getStatus() == TaskStatus.TODO);
        // 种子数据 demo 已有 1 个 TODO 任务，本次新增 1 个
        assertThat(todoPage.getTotalElements()).isEqualTo(2);
    }

    @Test
    @DisplayName("@Query searchByOwnerAndKeyword 同时匹配标题与描述（忽略大小写）")
    void query_searchByOwnerAndKeyword() {
        saveTask("Zeta 标题匹配", "普通描述", TaskStatus.TODO, TaskPriority.MEDIUM);
        saveTask("普通标题", "描述里有 Quasar 关键字", TaskStatus.TODO, TaskPriority.MEDIUM);

        Page<Task> byTitle = taskRepository.searchByOwnerAndKeyword(
                demo.getId(), "zeta", PageRequest.of(0, 10));
        assertThat(byTitle.getTotalElements()).isEqualTo(1);
        assertThat(byTitle.getContent().get(0).getTitle()).contains("Zeta");

        Page<Task> byDescription = taskRepository.searchByOwnerAndKeyword(
                demo.getId(), "quasar", PageRequest.of(0, 10));
        assertThat(byDescription.getTotalElements()).isEqualTo(1);

        Page<Task> none = taskRepository.searchByOwnerAndKeyword(
                demo.getId(), "不存在的关键字xyz", PageRequest.of(0, 10));
        assertThat(none.getTotalElements()).isZero();
    }

    @Test
    @DisplayName("count 派生查询按状态/优先级统计正确")
    void counts_byStatusAndPriority() {
        saveTask("仓库统计-TODO", "统计", TaskStatus.TODO, TaskPriority.HIGH);

        assertThat(taskRepository.countByOwnerIdAndStatus(demo.getId(), TaskStatus.TODO)).isEqualTo(2);
        assertThat(taskRepository.countByOwnerIdAndStatus(demo.getId(), TaskStatus.DOING)).isEqualTo(1);
        assertThat(taskRepository.countByOwnerIdAndStatus(demo.getId(), TaskStatus.DONE)).isEqualTo(1);
        assertThat(taskRepository.countByOwnerIdAndPriority(demo.getId(), TaskPriority.HIGH)).isEqualTo(2);
        assertThat(taskRepository.countByOwnerId(demo.getId())).isEqualTo(4);
        assertThat(taskRepository.countByOwnerIdAndDueDateBeforeAndStatusNot(
                demo.getId(), LocalDate.of(2000, 1, 1), TaskStatus.DONE)).isZero();
        // 种子数据里 demo 有两个 2026-11 到期的未完成任务，相对 today(2026-11-30) 为逾期
        assertThat(taskRepository.countByOwnerIdAndDueDateBeforeAndStatusNot(
                demo.getId(), LocalDate.now(), TaskStatus.DONE)).isEqualTo(2);
    }

    @Test
    @DisplayName("分页查询返回请求页大小并按标题排序")
    void pagination_returnsRequestedPage() {
        saveTask("R-A", "分页", TaskStatus.TODO, TaskPriority.LOW);
        saveTask("R-B", "分页", TaskStatus.TODO, TaskPriority.LOW);
        saveTask("R-C", "分页", TaskStatus.TODO, TaskPriority.LOW);

        Page<Task> page0 = taskRepository.findByOwnerIdAndStatus(
                demo.getId(), TaskStatus.TODO, PageRequest.of(0, 2, Sort.by("title")));
        List<String> titles = page0.getContent().stream().map(Task::getTitle).toList();
        assertThat(titles).containsExactly("R-A", "R-B");
        assertThat(page0.getTotalElements()).isEqualTo(4);
        assertThat(page0.getTotalPages()).isEqualTo(2);

        Page<Task> page1 = taskRepository.findByOwnerIdAndStatus(
                demo.getId(), TaskStatus.TODO, PageRequest.of(1, 2, Sort.by("title")));
        assertThat(page1.getContent().stream().map(Task::getTitle).toList())
                .containsExactly("R-C", "联调前端看板");
    }
}