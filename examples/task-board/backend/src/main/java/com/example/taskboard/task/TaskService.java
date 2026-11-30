package com.example.taskboard.task;

import com.example.taskboard.common.CurrentUser;
import com.example.taskboard.common.PageResponse;
import com.example.taskboard.task.dto.TaskCreateRequest;
import com.example.taskboard.task.dto.TaskResponse;
import com.example.taskboard.task.dto.TaskStatsResponse;
import com.example.taskboard.task.dto.TaskUpdateRequest;

public interface TaskService {

    TaskResponse create(CurrentUser user, TaskCreateRequest request);

    PageResponse<TaskResponse> list(CurrentUser user, TaskStatus status, TaskPriority priority,
                                    String keyword, int page, int size, String sort);

    TaskResponse get(CurrentUser user, Long id);

    TaskResponse update(CurrentUser user, Long id, TaskUpdateRequest request);

    void delete(CurrentUser user, Long id);

    TaskResponse updateStatus(CurrentUser user, Long id, TaskStatus status);

    TaskStatsResponse stats(CurrentUser user);
}