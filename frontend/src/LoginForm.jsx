import { useState } from 'react'
import { login } from './auth'

export default function LoginForm({ onLogin }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()

    if (loading) return

    const trimmedUsername = username.trim()

    if (!trimmedUsername) {
      setError('Bạn hãy nhập tên đăng nhập.')
      return
    }

    setLoading(true)
    setError('')

    try {
      const result = await login(trimmedUsername, password)

      setPassword('')
      onLogin(result)
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Không kết nối được máy chủ. Vui lòng thử lại.'
          : err.message || 'Không thể đăng nhập. Vui lòng thử lại.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <section aria-labelledby="login-title">
      <h2 id="login-title">Chào mừng bạn trở lại</h2>

      <p className="auth-description">
        Nhập thông tin tài khoản để tiếp tục kỳ nghỉ của bạn.
      </p>

      <form
        className="stacked-form"
        onSubmit={handleSubmit}
        aria-busy={loading}
      >
        <div className="form-field">
          <label htmlFor="login-username">Tên đăng nhập</label>

          <input
            id="login-username"
            name="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Nhập tên đăng nhập"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            disabled={loading}
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="login-password">Mật khẩu</label>

          <div className="auth-password">
            <input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Nhập mật khẩu"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={loading}
              required
            />

            <button
              className="auth-password-toggle"
              type="button"
              aria-label={
                showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'
              }
              aria-controls="login-password"
              aria-pressed={showPassword}
              disabled={loading}
              onClick={() => setShowPassword((previous) => !previous)}
            >
              {showPassword ? 'Ẩn' : 'Hiện'}
            </button>
          </div>
        </div>

        {error && (
          <p className="form-errors" role="alert">
            {error}
          </p>
        )}

        <button
          className="button"
          type="submit"
          disabled={loading}
        >
          {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
      </form>
    </section>
  )
}