package com.example.taskboard.common;

import com.example.taskboard.user.UserRole;
import org.springframework.security.oauth2.jwt.Jwt;

import java.io.Serializable;

/**
 * 从 JWT 解析出来的当前登录用户快照，供 service 层做归属/角色判断。
 * claims：{@code sub}=username、{@code uid}、{@code name}、{@code role}。
 */
public record CurrentUser(Long id, String username, String displayName, UserRole role) implements Serializable {

    public static CurrentUser from(Jwt jwt) {
        Number uid = jwt.getClaim("uid");
        String roleClaim = jwt.getClaimAsString("role");
        UserRole role = roleClaim == null ? UserRole.USER : UserRole.valueOf(roleClaim);
        return new CurrentUser(
                uid == null ? null : uid.longValue(),
                jwt.getSubject(),
                jwt.getClaimAsString("name"),
                role);
    }

    public boolean isAdmin() {
        return role == UserRole.ADMIN;
    }

    /**
     * 可见性规则：ADMIN 可见全部，USER 只能访问自己 owner 的任务。
     */
    public boolean canAccess(Long ownerId) {
        return isAdmin() || (id != null && id.equals(ownerId));
    }
}