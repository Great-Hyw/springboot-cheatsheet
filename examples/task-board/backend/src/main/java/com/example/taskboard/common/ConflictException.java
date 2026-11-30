package com.example.taskboard.common;

import org.springframework.http.HttpStatus;

/**
 * 资源冲突（用户名重复、非法状态流转、乐观锁失败）→ 409。
 */
public class ConflictException extends ApiException {

    public ConflictException(String detail) {
        super(HttpStatus.CONFLICT, detail);
    }
}