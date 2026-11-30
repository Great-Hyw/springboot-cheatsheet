#!/usr/bin/env bash
# 后端 curl 断言矩阵（H2 默认实例或 MySQL profile 实例通用）—— 真实执行后输出断言清单。
# 用法：
#   bash scripts/curl-matrix.sh                                  # 打 H2 实例（18080）
#   LOG=target/curl-mysql.log bash scripts/curl-matrix.sh         # 打 MySQL profile 实例
# 说明：Git Bash 向 Windows 原生 curl.exe 传含中文的参数会被按 ANSI 转码，
# 因此所有 JSON 请求体一律用「ASCII 的 \uXXXX 转义 + --data-binary @文件」，
# 中文文件名用 python 预生成 multipart 体，保证发送的是真 UTF-8 字节。
set -u
cd "$(dirname "$0")/.."
mkdir -p target/tmp
B=${B:-http://127.0.0.1:18080}
LOG=${LOG:-target/curl-h2.log}
: > "$LOG"
fails=0
checks=0

say() { echo "$@" | tee -a "$LOG"; }
check_code() { # label expected actual
  checks=$((checks + 1))
  if [ "$2" = "$3" ]; then
    say "PASS [$1] expected=$2 actual=$3"
  else
    say "FAIL [$1] expected=$2 actual=$3"
    fails=$((fails + 1))
  fi
}
check_contains() { # label expected_substr file
  checks=$((checks + 1))
  if grep -q "$2" "$3"; then
    say "PASS [$1] contains: $2"
  else
    say "FAIL [$1] missing: $2 (body: $(head -c 300 "$3"))"
    fails=$((fails + 1))
  fi
}
jget() { python -c "import json,sys;d=json.load(open('target/tmp/body.json',encoding='utf-8'));print(d[sys.argv[1]])" "$1"; }

# 生成 multipart 上传体（ASCII 源码里的 \u 转义 => 真 UTF-8 文件名/内容）
python - <<'PY'
boundary = '----taskboardboundary'
name = '\u9700\u6c42\u8bf4\u660e.txt'
content = 'hello \u9644\u4ef6\u5185\u5bb9'.encode('utf-8')
parts = b''
parts += ('--%s\r\n' % boundary).encode()
parts += ('Content-Disposition: form-data; name="file"; filename="%s"\r\n' % name).encode('utf-8')
parts += b'Content-Type: text/plain\r\n\r\n' + content + b'\r\n'
parts += ('--%s--\r\n' % boundary).encode()
open('target/tmp/upload.mp', 'wb').write(parts)
open('target/tmp/up-content.bin', 'wb').write(content)

big = b'0' * (5 * 1024 * 1024 + 1)
parts = b''
parts += ('--%s\r\n' % boundary).encode()
parts += b'Content-Disposition: form-data; name="file"; filename="big.bin"\r\n'
parts += b'Content-Type: application/octet-stream\r\n\r\n' + big + b'\r\n'
parts += ('--%s--\r\n' % boundary).encode()
open('target/tmp/upload-big.mp', 'wb').write(parts)
PY

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' "$B/actuator/health")
check_code "GET /actuator/health 公开" 200 "$code"
check_contains "health 状态 UP" '"status":"UP"' target/tmp/body.json

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' "$B/v3/api-docs")
check_code "GET /v3/api-docs 公开" 200 "$code"
check_contains "OpenAPI 文档含 /api/tasks" '/api/tasks' target/tmp/body.json

code=$(curl -s -o target/tmp/body.json -D target/tmp/headers.txt -w '%{http_code}' "$B/api/tasks")
check_code "未登录 GET /api/tasks" 401 "$code"
checks=$((checks + 1))
if python -c "
import json, sys
d = json.load(open('target/tmp/body.json', encoding='utf-8'))
sys.exit(0 if d.get('title') == '\u672a\u8ba4\u8bc1' else 1)"; then
  say "PASS [401 ProblemDetail title] title=\u672a\u8ba4\u8bc1"
else
  say "FAIL [401 ProblemDetail title] $(head -c 300 target/tmp/body.json)"
  fails=$((fails + 1))
fi
check_contains "401 Content-Type" 'application/problem+json' target/tmp/headers.txt

u1="curl_$(date +%s%N)"
printf '%s' "{\"username\":\"$u1\",\"password\":\"Passw0rd123\",\"displayName\":\"curl user\"}" > target/tmp/register.json
code=$(curl -s -o target/tmp/body.json -w '%{http_code}' -X POST "$B/api/auth/register" \
  -H 'Content-Type: application/json' --data-binary @target/tmp/register.json)
check_code "POST /api/auth/register 新用户" 201 "$code"
check_contains "注册返回 role=USER" '"role":"USER"' target/tmp/body.json

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' -X POST "$B/api/auth/register" \
  -H 'Content-Type: application/json' --data-binary @target/tmp/register.json)
check_code "POST /api/auth/register 重复用户名" 409 "$code"

printf '%s' "{\"username\":\"weak_$(date +%s)\",\"password\":\"short\",\"displayName\":\"weak\"}" > target/tmp/weak.json
code=$(curl -s -o target/tmp/body.json -w '%{http_code}' -X POST "$B/api/auth/register" \
  -H 'Content-Type: application/json' --data-binary @target/tmp/weak.json)
check_code "POST /api/auth/register 弱密码" 400 "$code"
check_contains "校验错误含 errors" '"errors"' target/tmp/body.json
check_contains "校验错误字段 password" '"password"' target/tmp/body.json

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' -X POST "$B/api/auth/login" \
  -H 'Content-Type: application/json' -d '{"username":"demo","password":"Demo@123"}')
check_code "POST /api/auth/login 种子 demo" 200 "$code"
check_contains "登录返回 tokenType Bearer" '"tokenType":"Bearer"' target/tmp/body.json
check_contains "登录 expiresIn=7200" '"expiresIn":7200' target/tmp/body.json
demo=$(jget accessToken)
say "demo token prefix: ${demo:0:24}..."

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' -X POST "$B/api/auth/login" \
  -H 'Content-Type: application/json' -d '{"username":"admin","password":"Admin@123"}')
check_code "POST /api/auth/login 种子 admin" 200 "$code"
admin=$(jget accessToken)
code=$(curl -s -o target/tmp/body.json -w '%{http_code}' -X POST "$B/api/auth/login" \
  -H 'Content-Type: application/json' -d '{"username":"admin","password":"WrongPass123"}')
check_code "POST /api/auth/login 错误密码" 401 "$code"

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' "$B/api/auth/me" -H "Authorization: Bearer $admin")
check_code "GET /api/auth/me" 200 "$code"
check_contains "me 返回 admin" '"username":"admin"' target/tmp/body.json

printf '%s' '{"title":"curl task","description":"curl verify","priority":"HIGH","dueDate":"2026-12-31"}' > target/tmp/task.json
code=$(curl -s -o target/tmp/body.json -w '%{http_code}' -X POST "$B/api/tasks" \
  -H "Authorization: Bearer $demo" -H 'Content-Type: application/json' --data-binary @target/tmp/task.json)
check_code "POST /api/tasks 创建任务" 201 "$code"
check_contains "创建任务默认 TODO" '"status":"TODO"' target/tmp/body.json
task_id=$(jget id)
say "created task id=$task_id"

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' "$B/api/tasks/$task_id" -H "Authorization: Bearer $demo")
check_code "GET /api/tasks/{id}" 200 "$code"
check_contains "查询任务标题" 'curl task' target/tmp/body.json

printf '%s' '{"title":"curl task updated","description":"updated","priority":"MEDIUM","dueDate":"2026-12-30","version":0}' > target/tmp/task-put.json
code=$(curl -s -o target/tmp/body.json -w '%{http_code}' -X PUT "$B/api/tasks/$task_id" \
  -H "Authorization: Bearer $demo" -H 'Content-Type: application/json' --data-binary @target/tmp/task-put.json)
check_code "PUT /api/tasks/{id}" 200 "$code"
check_contains "更新后标题" 'curl task updated' target/tmp/body.json
check_contains "乐观锁 version 递增" '"version":1' target/tmp/body.json

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' "$B/api/tasks?keyword=curl&page=0&size=2" -H "Authorization: Bearer $demo")
check_code "GET /api/tasks 关键字筛选" 200 "$code"
check_contains "分页字段 totalElements" '"totalElements"' target/tmp/body.json
check_contains "关键字命中" 'curl task updated' target/tmp/body.json

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' "$B/api/tasks?status=TODO&priority=MEDIUM&sort=title,asc" -H "Authorization: Bearer $demo")
check_code "GET /api/tasks status+priority+sort" 200 "$code"

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' -X PATCH "$B/api/tasks/$task_id/status" \
  -H "Authorization: Bearer $demo" -H 'Content-Type: application/json' -d '{"status":"DOING"}')
check_code "PATCH status TODO→DOING 合法" 200 "$code"
check_contains "状态变为 DOING" '"status":"DOING"' target/tmp/body.json

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' -X PATCH "$B/api/tasks/$task_id/status" \
  -H "Authorization: Bearer $demo" -H 'Content-Type: application/json' -d '{"status":"DONE"}')
check_code "PATCH status DOING→DONE 合法" 200 "$code"

printf '%s' '{"title":"illegal transition task","priority":"LOW"}' > target/tmp/task2.json
code=$(curl -s -o target/tmp/body.json -w '%{http_code}' -X POST "$B/api/tasks" \
  -H "Authorization: Bearer $demo" -H 'Content-Type: application/json' --data-binary @target/tmp/task2.json)
check_code "POST /api/tasks 创建第二个任务" 201 "$code"
task2=$(jget id)
code=$(curl -s -o target/tmp/body.json -w '%{http_code}' -X PATCH "$B/api/tasks/$task2/status" \
  -H "Authorization: Bearer $demo" -H 'Content-Type: application/json' -d '{"status":"DONE"}')
check_code "PATCH status TODO→DONE 非法" 409 "$code"
check_contains "409 ProblemDetail" '"status":409' target/tmp/body.json

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' "$B/api/tasks/stats" -H "Authorization: Bearer $demo")
check_code "GET /api/tasks/stats" 200 "$code"
check_contains "stats total" '"total"' target/tmp/body.json
check_contains "stats overdue" '"overdue"' target/tmp/body.json
check_contains "stats byPriority" '"byPriority"' target/tmp/body.json

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' "$B/api/tasks/999999" -H "Authorization: Bearer $demo")
check_code "GET /api/tasks/999999 不存在" 404 "$code"
check_contains "404 ProblemDetail" '"status":404' target/tmp/body.json

u2="other_$(date +%s%N)"
printf '%s' "{\"username\":\"$u2\",\"password\":\"Passw0rd123\",\"displayName\":\"other user\"}" > target/tmp/register2.json
curl -s -o /dev/null -X POST "$B/api/auth/register" -H 'Content-Type: application/json' --data-binary @target/tmp/register2.json
printf '%s' "{\"username\":\"$u2\",\"password\":\"Passw0rd123\"}" > target/tmp/login2.json
curl -s -o target/tmp/body.json -X POST "$B/api/auth/login" -H 'Content-Type: application/json' --data-binary @target/tmp/login2.json
other=$(jget accessToken)
code=$(curl -s -o target/tmp/body.json -w '%{http_code}' "$B/api/tasks/$task_id" -H "Authorization: Bearer $other")
check_code "GET 他人任务 USER" 403 "$code"
check_contains "403 ProblemDetail" '"status":403' target/tmp/body.json

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' -X POST "$B/api/tasks/$task_id/comments" \
  -H "Authorization: Bearer $demo" -H 'Content-Type: application/json' -d '{"content":"curl comment"}')
check_code "POST /comments 创建评论" 201 "$code"
comment_id=$(jget id)
code=$(curl -s -o target/tmp/body.json -w '%{http_code}' "$B/api/tasks/$task_id/comments?page=0&size=10" -H "Authorization: Bearer $demo")
check_code "GET /comments 列表" 200 "$code"
check_contains "评论列表含内容" 'curl comment' target/tmp/body.json
code=$(curl -s -o /dev/null -w '%{http_code}' -X DELETE "$B/api/comments/$comment_id" -H "Authorization: Bearer $demo")
check_code "DELETE /api/comments/{id}" 204 "$code"

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' -X POST "$B/api/tasks/$task_id/attachments" \
  -H "Authorization: Bearer $demo" -H 'Content-Type: multipart/form-data; boundary=----taskboardboundary' \
  --data-binary @target/tmp/upload.mp)
check_code "POST 附件上传（UTF-8 文件名）" 201 "$code"
checks=$((checks + 1))
if python -c "
import json, sys
d = json.load(open('target/tmp/body.json', encoding='utf-8'))
sys.exit(0 if d.get('originalName') == '\u9700\u6c42\u8bf4\u660e.txt' else 1)"; then
  say "PASS [附件原文件名 UTF-8 无损] originalName=\u9700\u6c42\u8bf4\u660e.txt"
else
  say "FAIL [附件原文件名] $(head -c 300 target/tmp/body.json)"
  fails=$((fails + 1))
fi
att_id=$(jget id)
code=$(curl -s -o target/tmp/body.json -w '%{http_code}' "$B/api/tasks/$task_id/attachments" -H "Authorization: Bearer $demo")
check_code "GET 附件列表" 200 "$code"
check_contains "附件列表含 id" "\"id\":$att_id" target/tmp/body.json

code=$(curl -s -o target/tmp/dl.bin -D target/tmp/headers.txt -w '%{http_code}' "$B/api/attachments/$att_id/content" -H "Authorization: Bearer $demo")
check_code "GET 附件下载" 200 "$code"
check_contains "下载 Content-Disposition attachment" 'attachment' target/tmp/headers.txt
check_contains "下载文件名 UTF-8 编码" "filename\*=UTF-8''" target/tmp/headers.txt
checks=$((checks + 1))
if cmp -s target/tmp/up-content.bin target/tmp/dl.bin; then
  say "PASS [下载内容与上传一致]"
else
  say "FAIL [下载内容与上传不一致]"
  fails=$((fails + 1))
fi
code=$(curl -s -o /dev/null -w '%{http_code}' -X DELETE "$B/api/attachments/$att_id" -H "Authorization: Bearer $demo")
check_code "DELETE 附件" 204 "$code"
code=$(curl -s -o /dev/null -w '%{http_code}' "$B/api/attachments/$att_id/content" -H "Authorization: Bearer $demo")
check_code "删除后下载附件" 404 "$code"

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' -X POST "$B/api/tasks/$task_id/attachments" \
  -H "Authorization: Bearer $demo" -H 'Content-Type: multipart/form-data; boundary=----taskboardboundary' \
  --data-binary @target/tmp/upload-big.mp)
check_code "POST 附件 >5MB" 400 "$code"
check_contains "超限提示" '5MB' target/tmp/body.json

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' -X POST "$B/api/tasks" \
  -H "Authorization: Bearer $demo" -H 'Content-Type: application/json' -d '{"title":"","priority":"HIGH"}')
check_code "POST /api/tasks 空标题校验" 400 "$code"
check_contains "校验 errors.title" 'errors' target/tmp/body.json

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' "$B/api/definitely-not-exist" -H "Authorization: Bearer $demo")
check_code "GET 未知路径" 404 "$code"
check_contains "未知路径 ProblemDetail" '"status":404' target/tmp/body.json

code=$(curl -s -o target/tmp/body.json -w '%{http_code}' "$B/actuator/metrics")
check_code "GET /actuator/metrics 未认证" 401 "$code"

say ""
say "TOTAL checks=$checks fails=$fails"