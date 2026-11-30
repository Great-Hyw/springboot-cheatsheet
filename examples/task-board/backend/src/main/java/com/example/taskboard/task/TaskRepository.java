package com.example.taskboard.task;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;

public interface TaskRepository extends JpaRepository<Task, Long>, JpaSpecificationExecutor<Task> {

    Page<Task> findByOwnerIdAndStatus(Long ownerId, TaskStatus status, Pageable pageable);

    @Query("""
            select t from Task t
            where t.owner.id = :ownerId
              and (lower(t.title) like lower(concat('%', :keyword, '%'))
                   or lower(coalesce(t.description, '')) like lower(concat('%', :keyword, '%')))
            """)
    Page<Task> searchByOwnerAndKeyword(@Param("ownerId") Long ownerId,
                                       @Param("keyword") String keyword,
                                       Pageable pageable);

    long countByOwnerId(Long ownerId);

    long countByOwnerIdAndStatus(Long ownerId, TaskStatus status);

    long countByStatus(TaskStatus status);

    long countByOwnerIdAndPriority(Long ownerId, TaskPriority priority);

    long countByPriority(TaskPriority priority);

    long countByOwnerIdAndDueDateBeforeAndStatusNot(Long ownerId, LocalDate dueDate, TaskStatus status);

    long countByDueDateBeforeAndStatusNot(LocalDate dueDate, TaskStatus status);
}