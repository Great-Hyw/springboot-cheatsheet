-- Seed data (Flyway V2). Passwords are real BCrypt(strength 10) hashes:
--   admin / Admin@123   demo / Demo@123
INSERT INTO users (username, password_hash, display_name, role, enabled, created_at) VALUES
    ('admin', '$2a$10$xu6iz6biEg9m/xcZm.UCDuOa2Uu9SHPs5F85./FWopyWtnAXoZhkS', '管理员', 'ADMIN', TRUE, CURRENT_TIMESTAMP),
    ('demo',  '$2a$10$gvrKBUiGV6q7iCZbI48SKOH9XW9.8qeOvyOo61r0pQQd/m68fr1EK', '演示用户', 'USER',  TRUE, CURRENT_TIMESTAMP);

INSERT INTO tasks (title, description, status, priority, due_date, owner_id, created_at, updated_at, version)
VALUES
    ('整理项目周报', '汇总本周进展与下周计划', 'TODO', 'HIGH', '2026-12-05',
     (SELECT id FROM users WHERE username = 'admin'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 0),
    ('评审数据库迁移脚本', '检查 V1/V2 在 H2 与 MySQL 上的一致性', 'DOING', 'MEDIUM', '2026-12-02',
     (SELECT id FROM users WHERE username = 'admin'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 0),
    ('补充接口文档', 'OpenAPI 注释与示例补全', 'DONE', 'LOW', '2026-11-20',
     (SELECT id FROM users WHERE username = 'admin'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 0),
    ('联调前端看板', '验证三列看板与状态机按钮', 'TODO', 'HIGH', '2026-11-25',
     (SELECT id FROM users WHERE username = 'demo'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 0),
    ('修复附件下载文件名', '中文文件名需要正确编码', 'DOING', 'MEDIUM', '2026-11-28',
     (SELECT id FROM users WHERE username = 'demo'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 0),
    ('编写 README', '5 分钟跑起来与常见问题', 'DONE', 'LOW', '2026-11-18',
     (SELECT id FROM users WHERE username = 'demo'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 0);