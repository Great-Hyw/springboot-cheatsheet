package com.example.taskboard.task.dto;

import com.example.taskboard.task.TaskPriority;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record TaskCreateRequest(
        @NotBlank(message = "标题不能为空")
        @Size(max = 120, message = "标题长度不能超过 120")
        String title,

        @Size(max = 2000, message = "描述长度不能超过 2000")
        String description,

        TaskPriority priority,

        LocalDate dueDate) {
}