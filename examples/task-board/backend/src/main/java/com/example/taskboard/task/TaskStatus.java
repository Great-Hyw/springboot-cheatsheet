package com.example.taskboard.task;

/**
 * 任务状态。允许的流转：TODO→DOING→DONE，DOING→TODO，DONE→DOING；
 * 其它流转（如 TODO→DONE）返回 409。
 */
public enum TaskStatus {
    TODO,
    DOING,
    DONE
}