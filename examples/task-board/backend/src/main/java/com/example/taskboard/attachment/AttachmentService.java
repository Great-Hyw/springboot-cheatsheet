package com.example.taskboard.attachment;

import com.example.taskboard.attachment.dto.AttachmentResponse;
import com.example.taskboard.common.CurrentUser;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

public interface AttachmentService {

    AttachmentResponse upload(CurrentUser currentUser, Long taskId, MultipartFile file);

    List<AttachmentResponse> list(CurrentUser currentUser, Long taskId);

    AttachmentDownload download(CurrentUser currentUser, Long attachmentId);

    void delete(CurrentUser currentUser, Long attachmentId);

    void deleteAllForTask(Long taskId);

    record AttachmentDownload(String originalName, String contentType, byte[] bytes) {
    }
}