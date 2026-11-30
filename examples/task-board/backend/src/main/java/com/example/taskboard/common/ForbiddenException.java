package com.example.taskboard.common;

import org.springframework.http.HttpStatus;

/**
 * 已认证但无权操作 → 403。
 */
public class ForbiddenException extends ApiException {

    public ForbiddenException(String detail) {
        super(HttpStatus.FORBIDDEN, detail);
    }
}