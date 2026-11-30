package com.example.taskboard.comment;

import com.example.taskboard.support.BaseApiTest;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@DisplayName("评论 API：创建 / 分页 / 删除权限")
class CommentApiIntegrationTest extends BaseApiTest {

    private long createTask(String token, String title) throws Exception {
        String response = mockMvc.perform(bearer(post("/api/tasks"), token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", title,
                                "description", "评论测试任务"))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response).get("id").asLong();
    }

    private long createComment(String token, long taskId, String content) throws Exception {
        String response = mockMvc.perform(bearer(post("/api/tasks/" + taskId + "/comments"), token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("content", content))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response).get("id").asLong();
    }

    @Test
    @DisplayName("创建评论返回 201 与作者信息")
    void createComment_returns201() throws Exception {
        String token = newUserToken("cmt");
        long taskId = createTask(token, "评论任务");
        mockMvc.perform(bearer(post("/api/tasks/" + taskId + "/comments"), token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("content", "第一条评论"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.taskId").value(taskId))
                .andExpect(jsonPath("$.content").value("第一条评论"))
                .andExpect(jsonPath("$.author.username").isNotEmpty())
                .andExpect(jsonPath("$.createdAt").exists());
    }

    @Test
    @DisplayName("评论列表分页正确")
    void listComments_paginated() throws Exception {
        String token = newUserToken("clist");
        long taskId = createTask(token, "评论分页任务");
        createComment(token, taskId, "c1");
        createComment(token, taskId, "c2");
        createComment(token, taskId, "c3");

        JsonNode page0 = body(mockMvc.perform(bearer(get("/api/tasks/" + taskId + "/comments?page=0&size=2"), token))
                .andExpect(status().isOk()));
        assertThat(page0.get("content").size()).isEqualTo(2);
        assertThat(page0.get("totalElements").asLong()).isEqualTo(3);
        assertThat(page0.get("totalPages").asInt()).isEqualTo(2);

        JsonNode page1 = body(mockMvc.perform(bearer(get("/api/tasks/" + taskId + "/comments?page=1&size=2"), token))
                .andExpect(status().isOk()));
        assertThat(page1.get("content").size()).isEqualTo(1);
    }

    @Test
    @DisplayName("作者删除自己的评论返回 204")
    void deleteComment_byAuthor_returns204() throws Exception {
        String token = newUserToken("cdel");
        long taskId = createTask(token, "删除评论任务");
        long commentId = createComment(token, taskId, "待删除评论");
        mockMvc.perform(bearer(delete("/api/comments/" + commentId), token))
                .andExpect(status().isNoContent());
        JsonNode page = body(mockMvc.perform(bearer(get("/api/tasks/" + taskId + "/comments"), token))
                .andExpect(status().isOk()));
        assertThat(page.get("totalElements").asLong()).isZero();
    }

    @Test
    @DisplayName("非作者 USER 删除他人评论返回 403")
    void deleteComment_byOtherUser_returns403() throws Exception {
        String author = newUserToken("cauthor");
        long taskId = createTask(author, "他人评论任务");
        long commentId = createComment(author, taskId, "只有作者能删");
        String stranger = newUserToken("cstranger");
        mockMvc.perform(bearer(delete("/api/comments/" + commentId), stranger))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    @DisplayName("ADMIN 可以删除任意评论")
    void deleteComment_byAdmin_returns204() throws Exception {
        String author = newUserToken("cadmin");
        long taskId = createTask(author, "管理员删评论任务");
        long commentId = createComment(author, taskId, "管理员可删");
        String adminToken = login("admin", "Admin@123");
        mockMvc.perform(bearer(delete("/api/comments/" + commentId), adminToken))
                .andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("对不存在任务发表评论返回 404")
    void commentOnMissingTask_returns404() throws Exception {
        String token = newUserToken("cmissing");
        mockMvc.perform(bearer(post("/api/tasks/999999/comments"), token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("content", "no task"))))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("空评论内容返回 400 校验错误")
    void createComment_blankContent_returns400() throws Exception {
        String token = newUserToken("cblank");
        long taskId = createTask(token, "空评论任务");
        mockMvc.perform(bearer(post("/api/tasks/" + taskId + "/comments"), token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("content", "   "))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.content").exists());
    }
}