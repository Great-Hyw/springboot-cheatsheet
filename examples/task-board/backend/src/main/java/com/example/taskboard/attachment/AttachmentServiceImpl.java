package com.example.taskboard.attachment;

import com.example.taskboard.attachment.dto.AttachmentResponse;
import com.example.taskboard.common.ApiException;
import com.example.taskboard.common.CurrentUser;
import com.example.taskboard.common.ForbiddenException;
import com.example.taskboard.common.NotFoundException;
import com.example.taskboard.task.Task;
import com.example.taskboard.task.TaskRepository;
import com.example.taskboard.user.User;
import com.example.taskboard.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.UUID;

@Service
public class AttachmentServiceImpl implements AttachmentService {

    private static final Logger log = LoggerFactory.getLogger(AttachmentServiceImpl.class);
    private static final long MAX_SIZE_BYTES = 5L * 1024 * 1024;

    private final AttachmentRepository attachmentRepository;
    private final TaskRepository taskRepository;
    private final UserRepository userRepository;
    private final Path storageRoot;

    public AttachmentServiceImpl(AttachmentRepository attachmentRepository,
                                 TaskRepository taskRepository,
                                 UserRepository userRepository,
                                 @Value("${app.storage.dir:./uploads}") String storageDir) {
        this.attachmentRepository = attachmentRepository;
        this.taskRepository = taskRepository;
        this.userRepository = userRepository;
        this.storageRoot = Paths.get(storageDir).toAbsolutePath().normalize();
        try {
            Files.createDirectories(storageRoot);
        } catch (IOException e) {
            throw new UncheckedIOException("无法创建附件存储目录: " + storageRoot, e);
        }
    }

    @Override
    @Transactional
    public AttachmentResponse upload(CurrentUser currentUser, Long taskId, MultipartFile file) {
        Task task = requireVisibleTask(currentUser, taskId);
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "上传文件不能为空");
        }
        if (file.getSize() > MAX_SIZE_BYTES) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "附件大小不能超过 5MB");
        }
        User uploader = userRepository.findById(currentUser.id())
                .orElseThrow(() -> new NotFoundException("用户不存在"));
        String storageKey = UUID.randomUUID().toString();
        String originalName = sanitizeName(file.getOriginalFilename());
        String contentType = file.getContentType();
        if (contentType == null || contentType.isBlank()) {
            contentType = "application/octet-stream";
        }
        try {
            Files.copy(file.getInputStream(), resolve(storageKey));
        } catch (IOException e) {
            throw new UncheckedIOException("保存附件失败", e);
        }
        Attachment attachment = new Attachment(task, uploader, originalName, contentType, file.getSize(), storageKey);
        attachmentRepository.saveAndFlush(attachment);
        return AttachmentResponse.from(attachment);
    }

    @Override
    @Transactional(readOnly = true)
    public List<AttachmentResponse> list(CurrentUser currentUser, Long taskId) {
        Task task = requireVisibleTask(currentUser, taskId);
        return attachmentRepository.findByTaskIdOrderByUploadedAtAscIdAsc(task.getId())
                .stream()
                .map(AttachmentResponse::from)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public AttachmentDownload download(CurrentUser currentUser, Long attachmentId) {
        Attachment attachment = requireVisibleAttachment(currentUser, attachmentId);
        Path path = resolve(attachment.getStorageKey());
        byte[] bytes;
        try {
            bytes = Files.readAllBytes(path);
        } catch (IOException e) {
            throw new NotFoundException("附件文件已丢失: " + attachment.getOriginalName());
        }
        return new AttachmentDownload(attachment.getOriginalName(), attachment.getContentType(), bytes);
    }

    @Override
    @Transactional
    public void delete(CurrentUser currentUser, Long attachmentId) {
        Attachment attachment = requireVisibleAttachment(currentUser, attachmentId);
        boolean isUploader = attachment.getUploader().getId().equals(currentUser.id());
        if (!isUploader && !currentUser.isAdmin()) {
            throw new ForbiddenException("只有上传者或管理员可以删除附件");
        }
        deleteFile(attachment.getStorageKey());
        attachmentRepository.delete(attachment);
        attachmentRepository.flush();
    }

    @Override
    @Transactional
    public void deleteAllForTask(Long taskId) {
        List<Attachment> attachments = attachmentRepository.findByTaskIdOrderByUploadedAtAscIdAsc(taskId);
        attachments.forEach(attachment -> deleteFile(attachment.getStorageKey()));
        attachmentRepository.deleteByTaskId(taskId);
    }

    private Attachment requireVisibleAttachment(CurrentUser currentUser, Long attachmentId) {
        Attachment attachment = attachmentRepository.findById(attachmentId)
                .orElseThrow(() -> new NotFoundException("附件不存在: " + attachmentId));
        if (!currentUser.canAccess(attachment.getTask().getOwner().getId())) {
            throw new ForbiddenException("无权访问该附件");
        }
        return attachment;
    }

    private Task requireVisibleTask(CurrentUser currentUser, Long taskId) {
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> new NotFoundException("任务不存在: " + taskId));
        if (!currentUser.canAccess(task.getOwner().getId())) {
            throw new ForbiddenException("无权访问该任务");
        }
        return task;
    }

    private String sanitizeName(String originalName) {
        if (originalName == null || originalName.isBlank()) {
            return "file";
        }
        String name = Paths.get(originalName).getFileName().toString();
        return name.isBlank() ? "file" : name;
    }

    private Path resolve(String storageKey) {
        Path path = storageRoot.resolve(storageKey).normalize();
        if (!path.startsWith(storageRoot)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "非法的附件路径");
        }
        return path;
    }

    private void deleteFile(String storageKey) {
        try {
            Files.deleteIfExists(resolve(storageKey));
        } catch (IOException e) {
            log.warn("删除附件文件失败 storageKey={}", storageKey, e);
        }
    }
}