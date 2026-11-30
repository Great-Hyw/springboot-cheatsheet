package com.example.taskboard.attachment;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AttachmentRepository extends JpaRepository<Attachment, Long> {

    List<Attachment> findByTaskIdOrderByUploadedAtAscIdAsc(Long taskId);

    long deleteByTaskId(Long taskId);
}