package com.example.taskboard.task;

import com.example.taskboard.attachment.AttachmentService;
import com.example.taskboard.comment.CommentRepository;
import com.example.taskboard.common.ApiException;
import com.example.taskboard.common.ConflictException;
import com.example.taskboard.common.CurrentUser;
import com.example.taskboard.common.ForbiddenException;
import com.example.taskboard.common.NotFoundException;
import com.example.taskboard.common.PageResponse;
import com.example.taskboard.task.dto.TaskCreateRequest;
import com.example.taskboard.task.dto.TaskResponse;
import com.example.taskboard.task.dto.TaskStatsResponse;
import com.example.taskboard.task.dto.TaskUpdateRequest;
import com.example.taskboard.user.User;
import com.example.taskboard.user.UserRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class TaskServiceImpl implements TaskService {

    private static final Map<TaskStatus, Set<TaskStatus>> ALLOWED_TRANSITIONS = Map.of(
            TaskStatus.TODO, EnumSet.of(TaskStatus.DOING),
            TaskStatus.DOING, EnumSet.of(TaskStatus.TODO, TaskStatus.DONE),
            TaskStatus.DONE, EnumSet.of(TaskStatus.DOING));

    private static final Set<String> SORTABLE_FIELDS = Set.of(
            "id", "title", "status", "priority", "dueDate", "createdAt", "updatedAt", "version");

    private final TaskRepository taskRepository;
    private final UserRepository userRepository;
    private final CommentRepository commentRepository;
    private final AttachmentService attachmentService;

    public TaskServiceImpl(TaskRepository taskRepository,
                           UserRepository userRepository,
                           CommentRepository commentRepository,
                           AttachmentService attachmentService) {
        this.taskRepository = taskRepository;
        this.userRepository = userRepository;
        this.commentRepository = commentRepository;
        this.attachmentService = attachmentService;
    }

    @Override
    @Transactional
    public TaskResponse create(CurrentUser currentUser, TaskCreateRequest request) {
        User owner = requireUser(currentUser);
        Task task = new Task(
                request.title().trim(),
                request.description(),
                request.priority(),
                request.dueDate(),
                owner);
        taskRepository.saveAndFlush(task);
        return TaskResponse.from(task);
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<TaskResponse> list(CurrentUser currentUser, TaskStatus status, TaskPriority priority,
                                           String keyword, int page, int size, String sort) {
        Pageable pageable = PageRequest.of(page, size, parseSort(sort));
        String trimmedKeyword = keyword == null ? null : keyword.trim();
        Specification<Task> specification = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (!currentUser.isAdmin()) {
                predicates.add(cb.equal(root.get("owner").get("id"), currentUser.id()));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (priority != null) {
                predicates.add(cb.equal(root.get("priority"), priority));
            }
            if (trimmedKeyword != null && !trimmedKeyword.isEmpty()) {
                String pattern = "%" + trimmedKeyword.toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("title")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("description"), "")), pattern)));
            }
            return predicates.isEmpty() ? cb.conjunction() : cb.and(predicates.toArray(new Predicate[0]));
        };
        Page<Task> result = taskRepository.findAll(specification, pageable);
        return PageResponse.from(result, TaskResponse::from);
    }

    @Override
    @Transactional(readOnly = true)
    public TaskResponse get(CurrentUser currentUser, Long id) {
        return TaskResponse.from(requireVisible(currentUser, id));
    }

    @Override
    @Transactional
    public TaskResponse update(CurrentUser currentUser, Long id, TaskUpdateRequest request) {
        Task task = requireVisible(currentUser, id);
        if (request.version() != null && task.getVersion() != null && !request.version().equals(task.getVersion())) {
            throw new ConflictException("任务已被他人修改，请刷新后重试");
        }
        task.setTitle(request.title().trim());
        task.setDescription(request.description());
        if (request.priority() != null) {
            task.setPriority(request.priority());
        }
        task.setDueDate(request.dueDate());
        taskRepository.saveAndFlush(task);
        return TaskResponse.from(task);
    }

    @Override
    @Transactional
    public void delete(CurrentUser currentUser, Long id) {
        Task task = requireVisible(currentUser, id);
        attachmentService.deleteAllForTask(id);
        commentRepository.deleteByTaskId(id);
        taskRepository.delete(task);
        taskRepository.flush();
    }

    @Override
    @Transactional
    public TaskResponse updateStatus(CurrentUser currentUser, Long id, TaskStatus targetStatus) {
        Task task = requireVisible(currentUser, id);
        TaskStatus current = task.getStatus();
        Set<TaskStatus> allowed = ALLOWED_TRANSITIONS.getOrDefault(current, Set.of());
        if (!allowed.contains(targetStatus)) {
            throw new ConflictException("非法状态流转: " + current + " → " + targetStatus);
        }
        task.setStatus(targetStatus);
        taskRepository.saveAndFlush(task);
        return TaskResponse.from(task);
    }

    @Override
    @Transactional(readOnly = true)
    public TaskStatsResponse stats(CurrentUser currentUser) {
        LocalDate today = LocalDate.now();
        long total;
        long todo;
        long doing;
        long done;
        long overdue;
        Map<String, Long> byPriority = new LinkedHashMap<>();
        if (currentUser.isAdmin()) {
            total = taskRepository.count();
            todo = taskRepository.countByStatus(TaskStatus.TODO);
            doing = taskRepository.countByStatus(TaskStatus.DOING);
            done = taskRepository.countByStatus(TaskStatus.DONE);
            overdue = taskRepository.countByDueDateBeforeAndStatusNot(today, TaskStatus.DONE);
            byPriority.put("LOW", taskRepository.countByPriority(TaskPriority.LOW));
            byPriority.put("MEDIUM", taskRepository.countByPriority(TaskPriority.MEDIUM));
            byPriority.put("HIGH", taskRepository.countByPriority(TaskPriority.HIGH));
        } else {
            total = taskRepository.countByOwnerId(currentUser.id());
            todo = taskRepository.countByOwnerIdAndStatus(currentUser.id(), TaskStatus.TODO);
            doing = taskRepository.countByOwnerIdAndStatus(currentUser.id(), TaskStatus.DOING);
            done = taskRepository.countByOwnerIdAndStatus(currentUser.id(), TaskStatus.DONE);
            overdue = taskRepository.countByOwnerIdAndDueDateBeforeAndStatusNot(
                    currentUser.id(), today, TaskStatus.DONE);
            byPriority.put("LOW", taskRepository.countByOwnerIdAndPriority(currentUser.id(), TaskPriority.LOW));
            byPriority.put("MEDIUM", taskRepository.countByOwnerIdAndPriority(currentUser.id(), TaskPriority.MEDIUM));
            byPriority.put("HIGH", taskRepository.countByOwnerIdAndPriority(currentUser.id(), TaskPriority.HIGH));
        }
        return new TaskStatsResponse(total, todo, doing, done, overdue, byPriority);
    }

    private Task requireVisible(CurrentUser currentUser, Long id) {
        Task task = taskRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("任务不存在: " + id));
        if (!currentUser.canAccess(task.getOwner().getId())) {
            throw new ForbiddenException("无权访问该任务");
        }
        return task;
    }

    private User requireUser(CurrentUser currentUser) {
        return userRepository.findById(currentUser.id())
                .orElseThrow(() -> new NotFoundException("用户不存在"));
    }

    private Sort parseSort(String sort) {
        if (sort == null || sort.isBlank()) {
            return Sort.by(Sort.Direction.DESC, "createdAt");
        }
        String[] parts = sort.split(",");
        String field = parts[0].trim();
        if (!SORTABLE_FIELDS.contains(field)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "不支持的排序字段: " + field);
        }
        Sort.Direction direction = Sort.Direction.DESC;
        if (parts.length > 1 && !parts[1].isBlank()) {
            direction = Sort.Direction.fromOptionalString(parts[1].trim())
                    .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "不支持的排序方向: " + parts[1].trim()));
        }
        return Sort.by(direction, field);
    }
}