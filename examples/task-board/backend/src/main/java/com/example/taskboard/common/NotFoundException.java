package com.example.taskboard.common;

import org.springframework.http.HttpStatus;

/**
 * 资源不存在 → 404。
 */
public class NotFoundException extends ApiException {

    public NotFoundException(String detail) {
        super(HttpStatus.NOT_FOUND, detail);
    }
}