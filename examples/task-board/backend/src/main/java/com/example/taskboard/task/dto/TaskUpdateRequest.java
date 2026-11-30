package com.example.taskboard.task.dto;

import com.example.taskboard.task.TaskPriority;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/**
 * PUT 更新：title 必填；priority 为 null 时保留原值；dueDate 为 null 表示清空截止日。
 * version 可选，传入时做乐观锁校验（不一致返回 409）。
 */
public record TaskUpdateRequest(
        @NotBlank(message = "标题不能为空")
        @Size(max = 120, message = "标题长度不能超过 120")
        String title,

        @Size(max = 2000, message = "描述长度不能超过 2000")
        String description,

        TaskPriority priority,

        LocalDate dueDate,

        Long version) {
}