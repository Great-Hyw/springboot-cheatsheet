package com.example.taskboard.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RegisterRequest(
        @NotBlank(message = "用户名不能为空")
        @Size(min = 3, max = 50, message = "用户名长度必须为 3-50")
        @Pattern(regexp = "^[a-zA-Z0-9_]+$", message = "用户名只能包含字母、数字、下划线")
        String username,

        @NotBlank(message = "密码不能为空")
        @Size(min = 8, max = 72, message = "密码长度必须为 8-72")
        @Pattern(regexp = "^(?=.*[A-Za-z])(?=.*\\d).*$", message = "密码必须同时包含字母和数字")
        String password,

        @NotBlank(message = "显示名不能为空")
        @Size(max = 80, message = "显示名长度不能超过 80")
        String displayName) {
}