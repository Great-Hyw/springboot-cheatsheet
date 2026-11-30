package com.example.taskboard.comment.dto;

import com.example.taskboard.comment.Comment;
import com.example.taskboard.user.User;

import java.time.LocalDateTime;

public record CommentResponse(
        Long id,
        Long taskId,
        String content,
        LocalDateTime createdAt,
        AuthorSummary author) {

    public record AuthorSummary(Long id, String username, String displayName) {
        public static AuthorSummary from(User user) {
            return new AuthorSummary(user.getId(), user.getUsername(), user.getDisplayName());
        }
    }

    public static CommentResponse from(Comment comment) {
        return new CommentResponse(
                comment.getId(),
                comment.getTask().getId(),
                comment.getContent(),
                comment.getCreatedAt(),
                AuthorSummary.from(comment.getAuthor()));
    }
}