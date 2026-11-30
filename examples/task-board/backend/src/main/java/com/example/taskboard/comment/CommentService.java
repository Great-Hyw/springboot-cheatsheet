package com.example.taskboard.comment;

import com.example.taskboard.comment.dto.CommentCreateRequest;
import com.example.taskboard.comment.dto.CommentResponse;
import com.example.taskboard.common.CurrentUser;
import com.example.taskboard.common.PageResponse;

public interface CommentService {

    PageResponse<CommentResponse> list(CurrentUser currentUser, Long taskId, int page, int size);

    CommentResponse create(CurrentUser currentUser, Long taskId, CommentCreateRequest request);

    void delete(CurrentUser currentUser, Long commentId);
}