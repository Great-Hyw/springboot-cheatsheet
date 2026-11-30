package com.example.taskboard.auth.dto;

import com.example.taskboard.user.User;
import com.example.taskboard.user.UserRole;

public record UserResponse(
        Long id,
        String username,
        String displayName,
        UserRole role) {

    public static UserResponse from(User user) {
        return new UserResponse(user.getId(), user.getUsername(), user.getDisplayName(), user.getRole());
    }
}