package com.example.taskboard.auth;

import com.example.taskboard.auth.dto.LoginRequest;
import com.example.taskboard.auth.dto.LoginResponse;
import com.example.taskboard.auth.dto.RegisterRequest;
import com.example.taskboard.auth.dto.UserResponse;
import com.example.taskboard.common.ApiException;
import com.example.taskboard.common.ConflictException;
import com.example.taskboard.common.CurrentUser;
import com.example.taskboard.common.NotFoundException;
import com.example.taskboard.security.JwtTokenService;
import com.example.taskboard.user.User;
import com.example.taskboard.user.UserRepository;
import com.example.taskboard.user.UserRole;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenService jwtTokenService;

    public AuthService(UserRepository userRepository, PasswordEncoder passwordEncoder, JwtTokenService jwtTokenService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenService = jwtTokenService;
    }

    @Transactional
    public UserResponse register(RegisterRequest request) {
        String username = request.username().trim();
        if (userRepository.existsByUsername(username)) {
            throw new ConflictException("用户名已存在: " + username);
        }
        User user = new User(username, passwordEncoder.encode(request.password()), request.displayName().trim(), UserRole.USER);
        try {
            userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("用户名已存在: " + username);
        }
        return UserResponse.from(user);
    }

    @Transactional(readOnly = true)
    public LoginResponse login(LoginRequest request) {
        User user = userRepository.findByUsername(request.username().trim())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "用户名或密码错误"));
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "用户名或密码错误");
        }
        if (!user.isEnabled()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "账号已被禁用");
        }
        String token = jwtTokenService.issueToken(user);
        return new LoginResponse(token, "Bearer", jwtTokenService.ttlSeconds(), UserResponse.from(user));
    }

    @Transactional(readOnly = true)
    public UserResponse me(CurrentUser currentUser) {
        return userRepository.findById(currentUser.id())
                .map(UserResponse::from)
                .orElseThrow(() -> new NotFoundException("用户不存在"));
    }
}