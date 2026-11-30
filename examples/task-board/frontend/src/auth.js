// 登录态只落 localStorage：token 用于请求头，user 用于界面展示。
// 键名与 docs/PROJECT-SPEC.md §4 约定一致。
const TOKEN_KEY = 'taskboard.token'
const USER_KEY = 'taskboard.user'

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function getUser() {
  try {
    const raw = localStorage.getItem(USER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export function saveSession(token, user) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
  } catch {
    // 隐私模式等场景写入失败时忽略，页面仍可凭内存态使用
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  } catch {
    // ignore
  }
}

export function isLoggedIn() {
  return Boolean(getToken())
}

export function isAdmin() {
  return getUser()?.role === 'ADMIN'
}