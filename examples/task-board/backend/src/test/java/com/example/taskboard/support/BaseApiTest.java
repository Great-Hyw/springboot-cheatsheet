package com.example.taskboard.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * 集成测试基类：完整 Spring 上下文 + MockMvc + H2/Flyway，
 * 提供注册/登录拿真实 JWT、拼 Authorization 头等辅助方法。
 */
@SpringBootTest
@AutoConfigureMockMvc
public abstract class BaseApiTest {

    protected static final String PASSWORD = "Passw0rd123";

    @Autowired
    protected MockMvc mockMvc;

    @Autowired
    protected ObjectMapper objectMapper;

    /** 生成唯一用户名（避免共享 H2 内存库下测试互相污染）。 */
    protected String uniqueUsername(String prefix) {
        return prefix + "_" + Long.toString(System.nanoTime(), 36);
    }

    protected ResultActions register(String username, String displayName) throws Exception {
        return mockMvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of(
                        "username", username,
                        "password", PASSWORD,
                        "displayName", displayName))));
    }

    protected ResultActions loginRequest(String username, String password) throws Exception {
        return mockMvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of(
                        "username", username,
                        "password", password))));
    }

    protected String login(String username, String password) throws Exception {
        ResultActions result = loginRequest(username, password).andExpect(status().isOk());
        return body(result).get("accessToken").asText();
    }

    /** 注册一个全新用户并返回其 JWT。 */
    protected String newUserToken(String prefix) throws Exception {
        String username = uniqueUsername(prefix);
        register(username, prefix + "-display").andExpect(status().isCreated());
        return login(username, PASSWORD);
    }

    protected JsonNode body(ResultActions result) throws Exception {
        return objectMapper.readTree(result.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    protected MockHttpServletRequestBuilder bearer(MockHttpServletRequestBuilder builder, String token) {
        assertThat(token).isNotBlank();
        return builder.header("Authorization", "Bearer " + token);
    }
}