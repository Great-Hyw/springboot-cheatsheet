import { clearSession, getToken } from './auth.js'

const API_BASE = '/api'

/**
 * 后端统一错误结构（RFC 9457 ProblemDetail）：
 * { type, title, status, detail, instance, errors?: { field: message } }
 */
export class ApiError extends Error {
  constructor(status, problem, fallback) {
    super(problem?.detail || fallback || `请求失败（HTTP ${status}）`)
    this.name = 'ApiError'
    this.status = status
    this.title = problem?.title || ''
    this.detail = problem?.detail || ''
    this.errors = problem?.errors || null
  }
}

/** 把 ProblemDetail 变成一行可读文案，errors 字段拼在后面。 */
export function errorText(err) {
  if (!err) return ''
  if (err.errors && typeof err.errors === 'object') {
    const parts = Object.entries(err.errors).map(([field, msg]) => `${field}: ${msg}`)
    if (parts.length > 0) return parts.join('；')
  }
  return err.detail || err.message || '请求失败'
}

let redirecting = false
let unauthorizedHandler = null

/**
 * 由 main.js 注入「跳登录」的具体实现，避免 api.js 直接 import router 造成循环依赖。
 */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler
}

/** 401 统一清态并跳登录。 */
async function handleUnauthorized() {
  clearSession()
  if (redirecting) return
  redirecting = true
  try {
    if (unauthorizedHandler) {
      await unauthorizedHandler()
    } else {
      window.location.assign('/login')
    }
  } finally {
    redirecting = false
  }
}

function buildUrl(path, query) {
  const url = new URL(`${API_BASE}${path}`, window.location.origin)
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value))
      }
    })
  }
  return url.toString()
}

async function readProblem(res) {
  const contentType = res.headers.get('content-type') || ''
  try {
    if (contentType.includes('json')) return await res.json()
    const text = await res.text()
    return text ? { detail: text } : null
  } catch {
    return null
  }
}

/**
 * 底层请求：自动带 Bearer、JSON 序列化、ProblemDetail 解析。
 * opts: { body, form, query }
 */
async function request(method, path, opts = {}) {
  const { body, form, query } = opts
  const headers = { Accept: 'application/json, application/problem+json' }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let payload
  if (form !== undefined && form !== null) {
    payload = form // multipart/form-data 交给浏览器设置 boundary
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  let res
  try {
    res = await fetch(buildUrl(path, query), { method, headers, body: payload })
  } catch {
    throw new ApiError(0, null, '无法连接后端服务，请确认后端已在 http://127.0.0.1:18080 启动')
  }

  // 登录/注册失败本身就是 401，不应触发「清态跳登录」
  const isAuthEndpoint = path.startsWith('/auth/login') || path.startsWith('/auth/register')
  if (res.status === 401 && token && !isAuthEndpoint) {
    await handleUnauthorized()
    throw new ApiError(401, null, '登录状态已失效，请重新登录')
  }

  if (res.status === 204) return null

  const data = await readProblem(res)
  if (!res.ok) throw new ApiError(res.status, data, data?.detail)
  return data
}

export const authApi = {
  register: (payload) => request('POST', '/auth/register', { body: payload }),
  login: (payload) => request('POST', '/auth/login', { body: payload }),
  me: () => request('GET', '/auth/me'),
}

export const taskApi = {
  // query: { status, priority, keyword, page, size, sort }
  list: (query) => request('GET', '/tasks', { query }),
  create: (payload) => request('POST', '/tasks', { body: payload }),
  update: (id, payload) => request('PUT', `/tasks/${id}`, { body: payload }),
  updateStatus: (id, status) => request('PATCH', `/tasks/${id}/status`, { body: { status } }),
  remove: (id) => request('DELETE', `/tasks/${id}`),
  stats: () => request('GET', '/tasks/stats'),
  get: (id) => request('GET', `/tasks/${id}`),
}

export const commentApi = {
  list: (taskId, query) => request('GET', `/tasks/${taskId}/comments`, { query }),
  create: (taskId, content) => request('POST', `/tasks/${taskId}/comments`, { body: { content } }),
  remove: (commentId) => request('DELETE', `/comments/${commentId}`),
}

export const attachmentApi = {
  list: (taskId) => request('GET', `/tasks/${taskId}/attachments`),
  upload: (taskId, file) => {
    const form = new FormData()
    form.append('file', file)
    return request('POST', `/tasks/${taskId}/attachments`, { form })
  },
  remove: (attachmentId) => request('DELETE', `/attachments/${attachmentId}`),
  /**
   * 下载受 Bearer 保护的文件流：先 fetch 成 blob 再触发浏览器下载。
   */
  async download(attachmentId, filename) {
    const token = getToken()
    const headers = {}
    if (token) headers.Authorization = `Bearer ${token}`
    let res
    try {
      res = await fetch(`${API_BASE}/attachments/${attachmentId}/content`, { headers })
    } catch {
      throw new ApiError(0, null, '无法连接后端服务')
    }
    if (res.status === 401) {
      await handleUnauthorized()
      throw new ApiError(401, null, '登录状态已失效，请重新登录')
    }
    if (!res.ok) {
      const problem = await readProblem(res)
      throw new ApiError(res.status, problem, '下载失败')
    }
    const blob = await res.blob()
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = filename || 'attachment'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
  },
}