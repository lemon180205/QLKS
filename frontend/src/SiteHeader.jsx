import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import './site-header.css'

export default function SiteHeader({ auth, onHome, onLogout }) {
  const [loggingOut, setLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')

  const displayName = auth
    ? auth.user.first_name || auth.user.username
    : ''

  async function handleLogout() {
    if (loggingOut) return

    setLoggingOut(true)
    setLogoutError('')

    try {
      await onLogout()
    } catch {
      setLogoutError('Không thể đăng xuất. Vui lòng thử lại.')
    } finally {
      setLoggingOut(false)
    }
  }

  function closeAccountMenu(event) {
    const menu = event.currentTarget.closest('details')

    if (menu) menu.open = false
  }

  return (
    <header className="site-header">
      <div className="container site-header-inner">
        <Link
          className="brand"
          to="/"
          onClick={onHome}
          aria-label="An Nhiên — Trang chủ"
        >
          <span className="brand-mark" aria-hidden="true">
            A
          </span>

          <span>
            An Nhiên
            <small>HOTEL &amp; RETREAT</small>
          </span>
        </Link>

        <nav
          className="site-navigation"
          aria-label="Điều hướng chính"
        >
          <NavLink
            className="site-nav-link"
            to="/"
            end
            onClick={onHome}
          >
            Trang chủ
          </NavLink>

          <NavLink
            className="site-nav-link"
            to="/dat-phong-cua-toi"
          >
            Đặt phòng của tôi
          </NavLink>
        </nav>

        <div className="site-header-actions">
          {auth ? (
            <details className="site-account" key={auth.user.id}>
              <summary>
                <span
                  className="site-avatar"
                  aria-hidden="true"
                >
                  {displayName.slice(0, 1).toLocaleUpperCase('vi-VN')}
                </span>

                <span className="site-account-name">
                  {displayName}
                </span>

                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </summary>

              <div className="site-account-panel">
                <p className="site-account-caption">
                  Tài khoản của bạn
                </p>

                <p className="site-account-username">
                  {auth.user.username}
                </p>

                <Link
                  to="/dat-phong-cua-toi"
                  onClick={closeAccountMenu}
                >
                  Đặt phòng của tôi
                </Link>

                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                >
                  {loggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}
                </button>

                {logoutError && (
                  <p className="form-errors" role="alert">
                    {logoutError}
                  </p>
                )}
              </div>
            </details>
          ) : (
            <>
              <NavLink
                className="site-nav-link"
                to="/dang-nhap"
              >
                Đăng nhập
              </NavLink>

              <Link className="button" to="/dang-ky">
                Đăng ký
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}