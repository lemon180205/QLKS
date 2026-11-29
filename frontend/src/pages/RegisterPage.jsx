import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router-dom'

import RegisterForm from '../RegisterForm'
import '../auth.css'

export default function RegisterPage({ auth, onRegistered }) {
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
              Kỳ nghỉ an nhiên,
              <br />
              bắt đầu từ đây.
            </h1>

            <p>
              Tạo tài khoản để lựa chọn phòng nghỉ, gửi yêu cầu
              đặt phòng và theo dõi lịch lưu trú của bạn.
            </p>
          </div>

          <Link to="/">← Khám phá phòng nghỉ</Link>
        </aside>

        <div className="auth-panel">
          <RegisterForm
            onRegistered={(user) => {
              onRegistered(user)

              navigate('/dang-nhap', {
                replace: true,
                state: { from: destination },
              })
            }}
          />

          <p className="auth-switch">
            Đã có tài khoản?{' '}
            <Link
              to="/dang-nhap"
              state={{ from: destination }}
            >
              Đăng nhập
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}