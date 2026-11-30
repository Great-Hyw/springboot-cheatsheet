package com.example.taskboard.user;

/**
 * 用户角色。存库用字符串（{@link jakarta.persistence.EnumType#STRING}），
 * 鉴权时映射为 Spring Security 的 {@code ROLE_USER} / {@code ROLE_ADMIN}。
 */
public enum UserRole {
    USER,
    ADMIN
}