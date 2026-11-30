package com.example.taskboard.attachment.dto;

import com.example.taskboard.attachment.Attachment;

import java.time.LocalDateTime;

public record AttachmentResponse(
        Long id,
        Long taskId,
        String originalName,
        String contentType,
        long sizeBytes,
        LocalDateTime uploadedAt) {

    public static AttachmentResponse from(Attachment attachment) {
        return new AttachmentResponse(
                attachment.getId(),
                attachment.getTask().getId(),
                attachment.getOriginalName(),
                attachment.getContentType(),
                attachment.getSizeBytes(),
                attachment.getUploadedAt());
    }
}