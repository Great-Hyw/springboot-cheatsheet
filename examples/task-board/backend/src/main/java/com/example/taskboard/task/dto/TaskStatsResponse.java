package com.example.taskboard.task.dto;

import java.util.Map;

/**
 * 任务统计：total/todo/doing/done/overdue + 按优先级计数（LOW/MEDIUM/HIGH）。
 * USER 只统计自己的任务，ADMIN 统计全部。
 */
public record TaskStatsResponse(
        long total,
        long todo,
        long doing,
        long done,
        long overdue,
        Map<String, Long> byPriority) {
}