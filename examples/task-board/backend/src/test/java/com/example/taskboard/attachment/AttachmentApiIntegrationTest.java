package com.example.taskboard.attachment;

import com.example.taskboard.support.BaseApiTest;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Comparator;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@DisplayName("附件 API：上传 / 列表 / 下载 / 删除 / 限额")
@TestPropertySource(properties = "app.storage.dir=target/test-uploads")
class AttachmentApiIntegrationTest extends BaseApiTest {

    private static final Path STORAGE_DIR = Paths.get("target/test-uploads").toAbsolutePath().normalize();

    @BeforeAll
    static void cleanStorage() throws IOException {
        if (Files.exists(STORAGE_DIR)) {
            try (var walk = Files.walk(STORAGE_DIR)) {
                walk.sorted(Comparator.reverseOrder()).forEach(path -> {
                    try {
                        Files.deleteIfExists(path);
                    } catch (IOException ignored) {
                        // best effort cleanup
                    }
                });
            }
        }
        Files.createDirectories(STORAGE_DIR);
    }

    private long createTask(String token, String title) throws Exception {
        String response = mockMvc.perform(bearer(post("/api/tasks"), token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("title", title))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response).get("id").asLong();
    }

    private MockMultipartFile file(String name, String contentType, byte[] bytes) {
        return new MockMultipartFile("file", name, contentType, bytes);
    }

    @Test
    @DisplayName("上传→列表→下载→删除 全链路（中文文件名正确编码）")
    void uploadListDownloadDelete_roundTrip() throws Exception {
        String token = newUserToken("att");
        long taskId = createTask(token, "附件任务");
        byte[] payload = "hello 附件内容".getBytes(StandardCharsets.UTF_8);

        String uploadResponse = mockMvc.perform(bearer(multipart("/api/tasks/" + taskId + "/attachments")
                        .file(file("需求说明.txt", "text/plain", payload)), token))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.originalName").value("需求说明.txt"))
                .andExpect(jsonPath("$.contentType").value("text/plain"))
                .andExpect(jsonPath("$.sizeBytes").value(payload.length))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        long attachmentId = objectMapper.readTree(uploadResponse).get("id").asLong();

        JsonNode list = objectMapper.readTree(mockMvc.perform(
                        bearer(get("/api/tasks/" + taskId + "/attachments"), token))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
        assertThat(list.size()).isEqualTo(1);
        assertThat(list.get(0).get("id").asLong()).isEqualTo(attachmentId);

        byte[] downloaded = mockMvc.perform(bearer(get("/api/attachments/" + attachmentId + "/content"), token))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION,
                        org.hamcrest.Matchers.containsString("attachment")))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION,
                        org.hamcrest.Matchers.containsString("filename*=UTF-8''")))
                .andExpect(content().contentTypeCompatibleWith("text/plain"))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(downloaded).isEqualTo(payload);

        mockMvc.perform(bearer(delete("/api/attachments/" + attachmentId), token))
                .andExpect(status().isNoContent());
        mockMvc.perform(bearer(get("/api/attachments/" + attachmentId + "/content"), token))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("超过 5MB 的文件返回 400")
    void upload_oversize_returns400() throws Exception {
        String token = newUserToken("big");
        long taskId = createTask(token, "大文件任务");
        byte[] tooLarge = new byte[5 * 1024 * 1024 + 1];
        mockMvc.perform(bearer(multipart("/api/tasks/" + taskId + "/attachments")
                        .file(file("big.bin", "application/octet-stream", tooLarge)), token))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(400));
    }

    @Test
    @DisplayName("空文件返回 400")
    void upload_empty_returns400() throws Exception {
        String token = newUserToken("empty");
        long taskId = createTask(token, "空文件任务");
        mockMvc.perform(bearer(multipart("/api/tasks/" + taskId + "/attachments")
                        .file(file("empty.txt", "text/plain", new byte[0])), token))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("上传到他人任务返回 403")
    void upload_toOthersTask_returns403() throws Exception {
        String owner = newUserToken("attowner");
        String other = newUserToken("attother");
        long taskId = createTask(owner, "他人附件任务");
        mockMvc.perform(bearer(multipart("/api/tasks/" + taskId + "/attachments")
                        .file(file("x.txt", "text/plain", "x".getBytes(StandardCharsets.UTF_8))), other))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("下载不存在附件返回 404")
    void download_missing_returns404() throws Exception {
        String token = newUserToken("attmissing");
        mockMvc.perform(bearer(get("/api/attachments/999999/content"), token))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    @DisplayName("非上传者删除附件返回 403")
    void delete_byOtherUser_returns403() throws Exception {
        String uploader = newUserToken("attup");
        long taskId = createTask(uploader, "删除权限任务");
        String response = mockMvc.perform(bearer(multipart("/api/tasks/" + taskId + "/attachments")
                        .file(file("perm.txt", "text/plain", "perm".getBytes(StandardCharsets.UTF_8))), uploader))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long attachmentId = objectMapper.readTree(response).get("id").asLong();

        String stranger = newUserToken("attstranger");
        mockMvc.perform(bearer(delete("/api/attachments/" + attachmentId), stranger))
                .andExpect(status().isForbidden());
    }
}