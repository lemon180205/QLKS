async function csrfToken() {
  const response = await fetch('/api/admin/auth/csrf/', {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) throw new Error('Không lấy được mã bảo vệ phiên.')
  return (await response.json()).csrfToken
}

async function sessionPost(action, body = {}) {
  const token = await csrfToken()
  return fetch(`/api/admin/auth/${action}/`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-CSRFToken': token,
    },
    body: JSON.stringify(body),
  })
}

async function profile(accessToken) {
  const response = await fetch('/api/admin/me/', {
    headers: { Accept: 'application/json', Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) throw new Error('Tài khoản không có quyền truy cập Admin React.')
  return response.json()
}

export async function adminLogin(username, password) {
  const response = await sessionPost('login', { username, password })
  if (!response.ok) {
    if (response.status === 401 || response.status === 400) {
      throw new Error('Thông tin đăng nhập không hợp lệ hoặc tài khoản chưa được cấp quyền nhân viên.')
    }
    throw new Error('Không thể đăng nhập. Vui lòng thử lại.')
  }
  const data = await response.json()
  return { accessToken: data.access, user: await profile(data.access) }
}

export async function restoreAdmin() {
  const response = await sessionPost('refresh')
  if (response.status === 401) return null
  if (!response.ok) throw new Error('Không thể khôi phục phiên nhân viên.')
  const data = await response.json()
  return { accessToken: data.access, user: await profile(data.access) }
}

export async function adminLogout() {
  const response = await sessionPost('logout')
  if (!response.ok) throw new Error('Không thể đăng xuất. Vui lòng thử lại.')
}

export async function adminFetch(auth, path, options = {}) {
  const send = (accessToken) => fetch(`/api/admin/${path}`, {
    ...options,
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      ...(options.body && !(options.body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : {}),
      Authorization: `Bearer ${accessToken}`,
      ...options.headers,
    },
  })
  let response = await send(auth.accessToken)
  if (response.status === 401) {
    const refreshed = await sessionPost('refresh')
    if (!refreshed.ok) throw new Error('Phiên nhân viên đã hết hạn. Hãy đăng nhập lại.')
    const data = await refreshed.json()
    auth.accessToken = data.access
    response = await send(auth.accessToken)
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    const messages = Object.values(data)
      .flat(Infinity)
      .filter((value) => typeof value === 'string')
    throw new Error(messages.join(' ') || `Yêu cầu thất bại (${response.status}).`)
  }
  if (response.status === 204) return null
  return response.json()
}
