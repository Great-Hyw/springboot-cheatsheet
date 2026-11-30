package com.example.taskboard.auth;

import com.example.taskboard.support.BaseApiTest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import java.util.Map;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@DisplayName("认证 API：注册 / 登录 / 当前用户")
class AuthApiIntegrationTest extends BaseApiTest {

    @Test
    @DisplayName("注册成功返回 201 且不泄露密码")
    void register_success_returns201() throws Exception {
        String username = uniqueUsername("reg");
        register(username, "注册用户")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.username").value(username))
                .andExpect(jsonPath("$.displayName").value("注册用户"))
                .andExpect(jsonPath("$.role").value("USER"))
                .andExpect(jsonPath("$.password").doesNotExist())
                .andExpect(jsonPath("$.passwordHash").doesNotExist());
    }

    @Test
    @DisplayName("重复用户名返回 409 ProblemDetail")
    void register_duplicateUsername_returns409() throws Exception {
        String username = uniqueUsername("dup");
        register(username, "第一个").andExpect(status().isCreated());
        register(username, "第二个")
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(409));
    }

    @Test
    @DisplayName("弱密码返回 400 且 errors 指出 password 字段")
    void register_weakPassword_returns400() throws Exception {
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", uniqueUsername("weak"),
                                "password", "short",
                                "displayName", "弱密码用户"))))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.errors.password").exists());
    }

    @Test
    @DisplayName("种子账号 admin/Admin@123 可登录并拿到 Bearer token")
    void login_seedAdmin_succeeds() throws Exception {
        String token = login("admin", "Admin@123");
        loginRequest("admin", "Admin@123")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.expiresIn").value(7200))
                .andExpect(jsonPath("$.user.username").value("admin"))
                .andExpect(jsonPath("$.user.role").value("ADMIN"));
        org.assertj.core.api.Assertions.assertThat(token).isNotBlank();
    }

    @Test
    @DisplayName("种子账号 demo/Demo@123 可登录且角色为 USER")
    void login_seedDemo_succeeds() throws Exception {
        loginRequest("demo", "Demo@123")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.user.role").value("USER"));
    }

    @Test
    @DisplayName("错误密码返回 401")
    void login_wrongPassword_returns401() throws Exception {
        loginRequest("admin", "WrongPass123")
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    @DisplayName("GET /api/auth/me 返回当前用户")
    void me_returnsCurrentUser() throws Exception {
        String token = newUserToken("me");
        String username = body(mockMvc.perform(bearer(get("/api/auth/me"), token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("USER")))
                .get("username").asText();
        org.assertj.core.api.Assertions.assertThat(username).startsWith("me_");
    }
}