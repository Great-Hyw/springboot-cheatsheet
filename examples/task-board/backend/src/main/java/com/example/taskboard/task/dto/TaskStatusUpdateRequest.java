package com.example.taskboard.task.dto;

import com.example.taskboard.task.TaskStatus;
import jakarta.validation.constraints.NotNull;

public record TaskStatusUpdateRequest(
        @NotNull(message = "状态不能为空")
        TaskStatus status) {
}