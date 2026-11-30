package com.example.taskboard.common;

import org.springframework.http.HttpStatus;

/**
 * 业务异常基类：携带 HTTP 状态码与 ProblemDetail 的 detail 文案。
 */
public class ApiException extends RuntimeException {

    private final HttpStatus status;

    public ApiException(HttpStatus status, String detail) {
        super(detail);
        this.status = status;
    }

    public HttpStatus getStatus() {
        return status;
    }
}