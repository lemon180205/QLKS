async function sessionRequest(path, body = {}) {
  const csrfResponse = await fetch('/api/auth/csrf/', {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  })

  if (!csrfResponse.ok) {
    throw new Error('Không thể kết nối máy chủ. Vui lòng thử lại.')
  }

  const { csrfToken } = await csrfResponse.json()

  return fetch(`/api/auth/session/${path}/`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-CSRFToken': csrfToken,
    },
    body: JSON.stringify(body),
  })
}

async function loadProfile(accessToken) {
  const response = await fetch('/api/auth/me/', {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  })

  if (!response.ok) {
    throw new Error('Không thể tải thông tin tài khoản.')
  }

  return response.json()
}

async function readAccessToken(response) {
  const data = await response.json()

  if (typeof data.access !== 'string' || !data.access) {
    throw new Error('Máy chủ trả về thông tin đăng nhập không hợp lệ.')
  }

  return data.access
}

export async function login(username, password) {
  const response = await sessionRequest('login', {
    username,
    password,
  })

  if (!response.ok) {
    if (response.status === 400 || response.status === 401) {
      throw new Error('Tên đăng nhập hoặc mật khẩu không hợp lệ.')
    }

    throw new Error('Không thể đăng nhập. Vui lòng thử lại.')
  }

  const accessToken = await readAccessToken(response)
  const user = await loadProfile(accessToken)

  return { user, accessToken }
}

export async function refreshAuth(auth) {
  const response = await sessionRequest('refresh')

  if (!response.ok) {
    throw new Error('Không thể gia hạn phiên đăng nhập. Vui lòng đăng nhập lại.')
  }

  const accessToken = await readAccessToken(response)

  return { ...auth, accessToken }
}

export async function restoreAuth() {
  const response = await sessionRequest('refresh')

  if (response.status === 401) {
    return null
  }

  if (!response.ok) {
    throw new Error('Không thể khôi phục phiên đăng nhập.')
  }

  const accessToken = await readAccessToken(response)
  const user = await loadProfile(accessToken)

  return { user, accessToken }
}

export async function logout() {
  const response = await sessionRequest('logout')

  if (!response.ok) {
    throw new Error('Không thể đăng xuất. Vui lòng thử lại.')
  }
}