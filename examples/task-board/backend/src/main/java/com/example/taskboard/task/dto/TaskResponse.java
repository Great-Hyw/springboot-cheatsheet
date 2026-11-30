package com.example.taskboard.task.dto;

import com.example.taskboard.task.Task;
import com.example.taskboard.task.TaskPriority;
import com.example.taskboard.task.TaskStatus;
import com.example.taskboard.user.User;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record TaskResponse(
        Long id,
        String title,
        String description,
        TaskStatus status,
        TaskPriority priority,
        LocalDate dueDate,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        Long version,
        OwnerSummary owner) {

    public record OwnerSummary(Long id, String username, String displayName) {
        public static OwnerSummary from(User user) {
            return new OwnerSummary(user.getId(), user.getUsername(), user.getDisplayName());
        }
    }

    public static TaskResponse from(Task task) {
        return new TaskResponse(
                task.getId(),
                task.getTitle(),
                task.getDescription(),
                task.getStatus(),
                task.getPriority(),
                task.getDueDate(),
                task.getCreatedAt(),
                task.getUpdatedAt(),
                task.getVersion(),
                OwnerSummary.from(task.getOwner()));
    }
}