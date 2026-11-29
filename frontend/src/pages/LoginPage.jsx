import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router-dom'

import LoginForm from '../LoginForm'
import '../auth.css'

export default function LoginPage({ auth, onLogin, notice }) {
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from

  const destination =
    typeof from === 'string' &&
    (
      /^\/dat-phong\/[1-9][0-9]*$/.test(from) ||
      from === '/dat-phong-cua-toi'
    )
      ? from
      : '/'

  if (auth) {
    return <Navigate to={destination} replace />
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <aside className="auth-intro">
          <div>
            <p className="eyebrow">AN NHIÊN HOTEL &amp; RETREAT</p>

            <h1>
              Trở lại An Nhiên,
              <br />
              tiếp nối kỳ nghỉ.
            </h1>

            <p>
              Đăng nhập để đặt phòng và theo dõi những kỳ lưu trú
              của bạn tại An Nhiên.
            </p>
          </div>

          <Link to="/">← Khám phá phòng nghỉ</Link>
        </aside>

        <div className="auth-panel">
          {notice && (
            <p className="message" role="status">
              {notice}
            </p>
          )}

          <LoginForm
            onLogin={(result) => {
              onLogin(result)
              navigate(destination, { replace: true })
            }}
          />

          <p className="auth-switch">
            Chưa có tài khoản?{' '}
            <Link
              to="/dang-ky"
              state={{ from: destination }}
            >
              Đăng ký ngay
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}