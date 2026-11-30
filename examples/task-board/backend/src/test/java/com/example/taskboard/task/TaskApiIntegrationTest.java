package com.example.taskboard.task;

import com.example.taskboard.support.BaseApiTest;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@DisplayName("任务 API：CRUD / 筛选分页 / 状态机 / 统计")
class TaskApiIntegrationTest extends BaseApiTest {

    private long createTask(String token, String title, String description, String priority, LocalDate dueDate)
            throws Exception {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("title", title);
        payload.put("description", description);
        payload.put("priority", priority);
        if (dueDate != null) {
            payload.put("dueDate", dueDate.toString());
        }
        ResultActions result = mockMvc.perform(bearer(post("/api/tasks"), token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isCreated());
        return body(result).get("id").asLong();
    }

    private ResultActions patchStatus(String token, long taskId, String target) throws Exception {
        return mockMvc.perform(bearer(patch("/api/tasks/" + taskId + "/status"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("status", target))));
    }

    @Test
    @DisplayName("创建任务返回 201、默认状态 TODO 与 owner 摘要")
    void createTask_returns201() throws Exception {
        String token = newUserToken("task");
        Map<String, Object> payload = Map.of(
                "title", "写测试",
                "description", "覆盖任务创建",
                "priority", "HIGH",
                "dueDate", "2026-12-31");
        mockMvc.perform(bearer(post("/api/tasks"), token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.title").value("写测试"))
                .andExpect(jsonPath("$.status").value("TODO"))
                .andExpect(jsonPath("$.priority").value("HIGH"))
                .andExpect(jsonPath("$.dueDate").value("2026-12-31"))
                .andExpect(jsonPath("$.version").value(0))
                .andExpect(jsonPath("$.owner.username").isNotEmpty());
    }

    @Test
    @DisplayName("列表支持 status/priority/keyword 筛选")
    void listTasks_supportsFilters() throws Exception {
        String token = newUserToken("filter");
        createTask(token, "Alpha 需求", "整理产品需求", "HIGH", null);
        long betaId = createTask(token, "Beta 重构", "拆分服务模块", "LOW", null);
        createTask(token, "Gamma 文档", "补充使用说明", "MEDIUM", null);
        patchStatus(token, betaId, "DOING").andExpect(status().isOk());

        JsonNode todo = body(mockMvc.perform(bearer(get("/api/tasks?status=TODO"), token))
                .andExpect(status().isOk()));
        assertThat(todo.get("totalElements").asLong()).isEqualTo(2);

        JsonNode low = body(mockMvc.perform(bearer(get("/api/tasks?priority=LOW"), token))
                .andExpect(status().isOk()));
        assertThat(low.get("totalElements").asLong()).isEqualTo(1);

        JsonNode keyword = body(mockMvc.perform(bearer(get("/api/tasks?keyword=beta"), token))
                .andExpect(status().isOk()));
        assertThat(keyword.get("totalElements").asLong()).isEqualTo(1);
        assertThat(keyword.get("content").get(0).get("title").asText()).contains("Beta");
    }

    @Test
    @DisplayName("列表分页与排序参数生效")
    void listTasks_supportsPaginationAndSort() throws Exception {
        String token = newUserToken("page");
        createTask(token, "P1", "first", "LOW", null);
        createTask(token, "P2", "second", "LOW", null);
        createTask(token, "P3", "third", "LOW", null);

        JsonNode firstPage = body(mockMvc.perform(bearer(get("/api/tasks?page=0&size=2&sort=title,asc"), token))
                .andExpect(status().isOk()));
        assertThat(firstPage.get("content").size()).isEqualTo(2);
        assertThat(firstPage.get("totalElements").asLong()).isEqualTo(3);
        assertThat(firstPage.get("totalPages").asInt()).isEqualTo(2);
        assertThat(firstPage.get("first").asBoolean()).isTrue();
        assertThat(firstPage.get("last").asBoolean()).isFalse();
        assertThat(firstPage.get("content").get(0).get("title").asText()).isEqualTo("P1");

        JsonNode secondPage = body(mockMvc.perform(bearer(get("/api/tasks?page=1&size=2&sort=title,asc"), token))
                .andExpect(status().isOk()));
        assertThat(secondPage.get("content").size()).isEqualTo(1);
        assertThat(secondPage.get("last").asBoolean()).isTrue();
    }

    @Test
    @DisplayName("其他用户的任务返回 403")
    void getTask_otherUserTask_returns403() throws Exception {
        String owner = newUserToken("owner");
        String other = newUserToken("other");
        long taskId = createTask(owner, "私有任务", "别人不可见", "MEDIUM", null);
        mockMvc.perform(bearer(get("/api/tasks/" + taskId), other))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(403));
    }

    @Test
    @DisplayName("ADMIN 可以读取任意用户的任务")
    void admin_canReadOthersTask() throws Exception {
        String owner = newUserToken("adminview");
        long taskId = createTask(owner, "管理员可见任务", "ADMIN 全量可见", "HIGH", null);
        String adminToken = login("admin", "Admin@123");
        mockMvc.perform(bearer(get("/api/tasks/" + taskId), adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(taskId));
    }

    @Test
    @DisplayName("不存在的任务返回 404 ProblemDetail")
    void getMissingTask_returns404() throws Exception {
        String token = newUserToken("missing");
        mockMvc.perform(bearer(get("/api/tasks/999999"), token))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(404));
    }

    @Test
    @DisplayName("PUT 更新字段并递增 version")
    void updateTask_changesFieldsAndVersion() throws Exception {
        String token = newUserToken("update");
        long taskId = createTask(token, "旧标题", "旧描述", "LOW", null);
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("title", "新标题");
        payload.put("description", "新描述");
        payload.put("priority", "HIGH");
        payload.put("dueDate", "2026-12-24");
        payload.put("version", 0);
        mockMvc.perform(bearer(put("/api/tasks/" + taskId), token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("新标题"))
                .andExpect(jsonPath("$.description").value("新描述"))
                .andExpect(jsonPath("$.priority").value("HIGH"))
                .andExpect(jsonPath("$.dueDate").value("2026-12-24"))
                .andExpect(jsonPath("$.version").value(1));
    }

    @Test
    @DisplayName("删除任务返回 204，随后查询 404")
    void deleteTask_returns204Then404() throws Exception {
        String token = newUserToken("del");
        long taskId = createTask(token, "待删除", "删除后不可见", "MEDIUM", null);
        mockMvc.perform(bearer(delete("/api/tasks/" + taskId), token))
                .andExpect(status().isNoContent());
        mockMvc.perform(bearer(get("/api/tasks/" + taskId), token))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("合法状态流转 TODO→DOING→DONE→DOING→TODO 均返回 200")
    void statusTransitions_validPath_returns200() throws Exception {
        String token = newUserToken("flow");
        long taskId = createTask(token, "状态机", "合法流转", "MEDIUM", null);
        patchStatus(token, taskId, "DOING")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DOING"));
        patchStatus(token, taskId, "DONE")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DONE"));
        patchStatus(token, taskId, "DOING")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DOING"));
        patchStatus(token, taskId, "TODO")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("TODO"));
    }

    @Test
    @DisplayName("非法状态流转 TODO→DONE 返回 409")
    void statusTransition_todoToDone_returns409() throws Exception {
        String token = newUserToken("illegal");
        long taskId = createTask(token, "非法流转", "TODO 不能直接 DONE", "MEDIUM", null);
        patchStatus(token, taskId, "DONE")
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(409));
    }

    @Test
    @DisplayName("统计返回各状态数量、逾期数与优先级分布")
    void stats_countsStatusesAndOverdue() throws Exception {
        String token = newUserToken("stats");
        createTask(token, "统计-过期", "昨天到期且未完成", "HIGH", LocalDate.now().minusDays(1));
        long doingId = createTask(token, "统计-进行中", "进行中", "HIGH", null);
        patchStatus(token, doingId, "DOING");
        long doneId = createTask(token, "统计-完成", "已完成", "MEDIUM", null);
        patchStatus(token, doneId, "DOING");
        patchStatus(token, doneId, "DONE");

        mockMvc.perform(bearer(get("/api/tasks/stats"), token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(3))
                .andExpect(jsonPath("$.todo").value(1))
                .andExpect(jsonPath("$.doing").value(1))
                .andExpect(jsonPath("$.done").value(1))
                .andExpect(jsonPath("$.overdue").value(1))
                .andExpect(jsonPath("$.byPriority.HIGH").value(2))
                .andExpect(jsonPath("$.byPriority.MEDIUM").value(1))
                .andExpect(jsonPath("$.byPriority.LOW").value(0));
    }

    @Test
    @DisplayName("非法分页参数返回 400")
    void invalidPagination_returns400() throws Exception {
        String token = newUserToken("badpage");
        mockMvc.perform(bearer(get("/api/tasks?size=100"), token))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        mockMvc.perform(bearer(get("/api/tasks?page=-1"), token))
                .andExpect(status().isBadRequest());
    }
}