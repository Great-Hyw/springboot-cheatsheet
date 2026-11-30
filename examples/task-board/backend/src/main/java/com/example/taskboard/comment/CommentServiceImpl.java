package com.example.taskboard.comment;

import com.example.taskboard.comment.dto.CommentCreateRequest;
import com.example.taskboard.comment.dto.CommentResponse;
import com.example.taskboard.common.CurrentUser;
import com.example.taskboard.common.ForbiddenException;
import com.example.taskboard.common.NotFoundException;
import com.example.taskboard.common.PageResponse;
import com.example.taskboard.task.Task;
import com.example.taskboard.task.TaskRepository;
import com.example.taskboard.user.User;
import com.example.taskboard.user.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CommentServiceImpl implements CommentService {

    private final CommentRepository commentRepository;
    private final TaskRepository taskRepository;
    private final UserRepository userRepository;

    public CommentServiceImpl(CommentRepository commentRepository,
                          TaskRepository taskRepository,
                          UserRepository userRepository) {
        this.commentRepository = commentRepository;
        this.taskRepository = taskRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public PageResponse<CommentResponse> list(CurrentUser currentUser, Long taskId, int page, int size) {
        Task task = requireVisibleTask(currentUser, taskId);
        Page<Comment> result = commentRepository.findByTaskId(
                task.getId(),
                PageRequest.of(page, size, Sort.by(Sort.Direction.ASC, "createdAt", "id")));
        return PageResponse.from(result, CommentResponse::from);
    }

    @Transactional
    public CommentResponse create(CurrentUser currentUser, Long taskId, CommentCreateRequest request) {
        Task task = requireVisibleTask(currentUser, taskId);
        User author = userRepository.findById(currentUser.id())
                .orElseThrow(() -> new NotFoundException("用户不存在"));
        Comment comment = new Comment(task, author, request.content().trim());
        commentRepository.saveAndFlush(comment);
        return CommentResponse.from(comment);
    }

    @Transactional
    public void delete(CurrentUser currentUser, Long commentId) {
        Comment comment = commentRepository.findById(commentId)
                .orElseThrow(() -> new NotFoundException("评论不存在: " + commentId));
        boolean isAuthor = comment.getAuthor().getId().equals(currentUser.id());
        if (!isAuthor && !currentUser.isAdmin()) {
            throw new ForbiddenException("只有评论作者或管理员可以删除评论");
        }
        commentRepository.delete(comment);
        commentRepository.flush();
    }

    private Task requireVisibleTask(CurrentUser currentUser, Long taskId) {
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> new NotFoundException("任务不存在: " + taskId));
        if (!currentUser.canAccess(task.getOwner().getId())) {
            throw new ForbiddenException("无权访问该任务");
        }
        return task;
    }
}